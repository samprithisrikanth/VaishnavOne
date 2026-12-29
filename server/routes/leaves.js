import { Router } from 'express';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { publishNotification } from '../services/liveNotifications.js';
import { getInitialLeaveStage, getLeavePeriodRange, summarizeLeaveApplications } from '../utils/leaveWorkflow.js';

const router = Router();
const Leaves = modelFor('leave_applications');
const Types = modelFor('leave_types');
const Balances = modelFor('leave_balances');
const Notifications = modelFor('event_notifications');
const Documents = modelFor('leave_documents');
const DateClaims = modelFor('leave_date_claims');
const documentUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(/^(application\/pdf|image\/(jpeg|png))$/.test(file.mimetype) ? null : new Error('Only PDF, JPG and PNG leave documents are supported.'), /^(application\/pdf|image\/(jpeg|png))$/.test(file.mimetype)) });
const admins = ['campus_admin', 'super_admin'];
const leaveDefaults = [
  { code: 'casual', name: 'Casual Leave', applies_to: 'all', paid: true, requires_document: false },
  { code: 'medical', name: 'Medical Leave', applies_to: 'all', paid: true, requires_document: false },
  { code: 'other', name: 'Other Leave', applies_to: 'all', paid: false },
];
const department = user => String(user.department_id || user.academic_department_id || '');
const error = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = value => { const row = value?.toObject ? value.toObject() : { ...value }; row.id = String(row._id); delete row._id; return row; };
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
const inclusiveDays = (start, end) => Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86400000) + 1;
const replyError = (res, e) => res.status(e.status || 400).json({ error: e.message || 'Leave request failed.' });

async function notify(userIds, title, message, key) {
  const recipients = [...new Set(userIds.map(String).filter(Boolean))];
  const now = new Date().toISOString();
  for (const userId of recipients) {
    const id = `${key}:${userId}`;
    const result = await Notifications.updateOne({ _id: id }, { $setOnInsert: { user_id: userId, title, message, is_read: false, created_at: now, updated_at: now } }, { upsert: true });
    if (result.upsertedCount) publishNotification(userId, { id, user_id: userId, title, message, is_read: false, created_at: now });
  }
}
async function approverIds(stage, dept, excludeUserId = '') {
  const role = stage === 'department_staff' ? 'staff' : stage === 'hod' ? 'hod' : 'campus_admin';
  if (role === 'campus_admin') return (await User.find({ role: { $in: ['campus_admin', 'super_admin'] }, is_active: true }).select('_id').lean()).map(x => String(x._id));
  if (!dept) return [];
  return (await User.find({ role, is_active: true, ...(excludeUserId ? { _id: { $ne: excludeUserId } } : {}), $or: [{ department_id: dept }, { academic_department_id: dept }] }).select('_id').lean()).map(x => String(x._id));
}
async function allTypes() {
  const defaults = new Map(leaveDefaults.map(item => [item.code, item]));
  const stored = (await Types.find({}).sort({ name: 1 }).lean()).map(clean).map(item => {
    const standard = defaults.get(item.code);
    return standard ? { ...item, ...standard, is_active: true, requires_document: false } : item;
  });
  const defined = new Set(stored.map(item => item.code));
  return [...stored, ...leaveDefaults.filter(item => !defined.has(item.code)).map((item, index) => ({ ...item, id: `default-${index}`, is_active: true, requires_document: !!item.requires_document }))];
}
const activeTypes = async () => (await allTypes()).filter(item => item.is_active !== false);
function canSeeApplication(user, row) {
  if (user.role === 'student') return row.applicant_id === user.id;
  if (user.role === 'staff') return row.applicant_id === user.id || (row.applicant_role === 'student' && Number(row.duration_days) <= 2 && row.department_id === department(user));
  if (user.role === 'hod') return !!department(user) && row.department_id === department(user);
  return false;
}
function canApprove(user, row) {
  if (row.applicant_id === user.id) return false;
  if (row.current_stage === 'department_staff') return user.role === 'staff' && row.applicant_role === 'student' && Number(row.duration_days) <= 2 && row.department_id === department(user);
  if (row.current_stage === 'hod' || row.current_stage === 'campus_admin') {
    return user.role === 'hod' && row.department_id === department(user) &&
      (row.applicant_role !== 'student' || Number(row.duration_days) > 2);
  }
  return false;
}

router.post('/upload', documentUpload.single('file'), async (req, res) => {
  try {
    if (req.user.role !== 'student') throw error('Only students can upload leave attachments.', 403);
    if (!req.file) throw error('Choose a PDF, PNG or JPG document.');
    const document = await Documents.create({ uploaded_by: req.user.id, file_name: pathSafeName(req.file.originalname), mime_type: req.file.mimetype, size_bytes: req.file.size, content: req.file.buffer, created_at: new Date().toISOString() });
    res.status(201).json({ data: { id: String(document._id), name: document.file_name, size: document.size_bytes, mime_type: document.mime_type } });
  } catch (e) { replyError(res, e); }
});

function pathSafeName(value) { return String(value || 'supporting-document').replace(/[\\/\r\n\0]/g, '_').slice(0, 180); }

router.get('/stats', async (req, res) => {
  try {
    if (!admins.includes(req.user.role)) throw error('Only Campus Admin and Super Admin can view campus leave statistics.', 403);
    const period = String(req.query.period || '');
    const date = String(req.query.date || new Date().toISOString().slice(0, 10));
    const { from, to } = getLeavePeriodRange(period, date);
    const applications = await Leaves.find({
      status: 'approved',
      applicant_role: 'student',
      start_date: { $lte: to },
      end_date: { $gte: from },
    }).select('department_id reason start_date end_date duration_days').lean();
    const departmentIds = [...new Set(applications.map(row => String(row.department_id || '')).filter(Boolean))];
    const [departments, academicDepartments] = await Promise.all([
      modelFor('departments').find({ _id: { $in: departmentIds } }).select('_id name').lean(),
      modelFor('academic_departments').find({ _id: { $in: departmentIds } }).select('_id name').lean(),
    ]);
    const departmentNames = new Map(
      [...departments, ...academicDepartments].map(row => [String(row._id), row.name])
    );
    res.json({
      data: {
        period,
        from,
        to,
        departments: summarizeLeaveApplications(applications, departmentNames, from, to),
      },
    });
  } catch (e) { replyError(res, e); }
});

router.get('/', async (req, res) => {
  try {
    const user = req.user;
    if (!['student', 'staff', 'hod', ...admins].includes(user.role)) throw error('Leave access denied.', 403);
    if (admins.includes(user.role)) throw error('Administrators can view leave statistics only.', 403);
    const q = req.query;
    const filter = {};
    if (user.role === 'student') filter.applicant_id = user.id;
    else if (user.role === 'staff') filter.$or = [{ applicant_id: user.id }, { applicant_role: 'student', duration_days: { $lte: 2 }, department_id: department(user) }];
    else if (user.role === 'hod') { if (!department(user)) throw error('Department access is not configured.', 403); filter.department_id = department(user); }
    if (q.department) {
      if (user.role === 'hod' && q.department !== department(user)) throw error('Department access denied.', 403);
      if (user.role === 'staff' && q.department !== department(user)) throw error('Department access denied.', 403);
      filter.department_id = String(q.department);
    }
    if (q.status) filter.status = String(q.status);
    if (q.applicant_role && user.role !== 'student') filter.applicant_role = String(q.applicant_role);
    if (q.applicant && admins.includes(user.role)) filter.applicant_id = String(q.applicant);
    if (q.year) filter.academic_year = String(q.year);
    if (q.from || q.to) {
      if ((q.from && !validDate(q.from)) || (q.to && !validDate(q.to)) || (q.from && q.to && q.from > q.to)) throw error('Choose a valid date range.');
      if (q.from && q.to) { filter.start_date = { $lte: String(q.to) }; filter.end_date = { $gte: String(q.from) }; }
      else if (q.from) filter.end_date = { $gte: String(q.from) };
      else filter.start_date = { $lte: String(q.to) };
    }
    const applications = await Leaves.find(filter).sort({ created_at: -1 }).limit(2000).lean();
    const visible = applications.map(clean).map(row => ({ ...row, can_approve: canApprove(user, row) }));
    const types = await allTypes();
    const staffFilter = admins.includes(user.role) ? { role: 'staff' } : user.role === 'hod' ? { role: 'staff', $or: [{ department_id: department(user) }, { academic_department_id: department(user) }] } : null;
    const staff = staffFilter ? await User.find(staffFilter).select('_id full_name email department_id academic_department_id').sort({ full_name: 1 }).lean() : [];
    const balanceFilter = user.role === 'staff' ? { staff_id: user.id } : user.role === 'hod' ? { department_id: department(user) } : admins.includes(user.role) ? {} : { staff_id: '__none__' };
    const balances = ['staff', 'hod', ...admins].includes(user.role) ? (await Balances.find(balanceFilter).sort({ year: -1, staff_name: 1 }).lean()).map(clean) : [];
    res.json({ data: visible, types, balances, staff: staff.map(person => ({ id: String(person._id), name: person.full_name, email: person.email, department_id: String(person.department_id || person.academic_department_id || '') })) });
  } catch (e) { replyError(res, e); }
});

router.post('/', async (req, res) => {
  try {
    const user = req.user;
    if (user.role !== 'student') throw error('Only students can submit leave applications.', 403);
    const body = req.body || {};
    const start = String(body.start_date || ''), end = String(body.end_date || ''), partial = String(body.partial_day || 'full');
    const reason = String(body.reason || '').trim();
    const letterDate = String(body.letter_date || new Date().toISOString().slice(0, 10));
    const letterTo = String(body.letter_to || (user.role === 'student' ? 'The Department Staff and Head of Department' : user.role === 'hod' ? 'The Campus Administrator' : 'The Head of Department and Campus Administrator')).trim();
    const letterSubject = String(body.letter_subject || `Leave request · ${String(body.leave_type || 'Leave')}`).trim();
    if (!validDate(start) || !validDate(end) || end < start) throw error('Enter valid leave dates with an end date on or after the start date.');
    if (!validDate(letterDate) || !letterTo || letterTo.length > 180 || !letterSubject || letterSubject.length > 240) throw error('Enter a valid letter recipient, subject and date.');
    if (!['full', 'first_half', 'second_half'].includes(partial) || (partial !== 'full' && start !== end)) throw error('Partial-day leave must be for one date.');
    if (!reason || reason.length > 3000) throw error('Enter a reason of up to 3000 characters.');
    const types = await activeTypes();
    const leaveType = types.find(item => item.code === String(body.leave_type) || item.name === String(body.leave_type) || item.id === String(body.leave_type));
    if (!leaveType || leaveType.is_active === false) throw error('Select an active leave type.');
    if (leaveType.applies_to && leaveType.applies_to !== 'all' && leaveType.applies_to !== user.role && !(user.role === 'hod' && leaveType.applies_to === 'staff')) throw error('This leave type is not available for your role.');
    const duration = partial === 'full' ? inclusiveDays(start, end) : 0.5;
    if (duration > 366) throw error('A leave application cannot exceed 366 calendar days.');
    const duplicate = await Leaves.findOne({ applicant_id: user.id, status: { $in: ['pending', 'approved'] }, start_date: { $lte: end }, end_date: { $gte: start } }).lean();
    if (duplicate) throw error('You already have a pending or approved leave application that overlaps these dates.', 409);
    const docPath = String(body.document_path || '');
    const uploadedDocument = docPath ? await Documents.findOne({ _id: docPath, uploaded_by: user.id }).select('_id file_name mime_type size_bytes').lean() : null;
    if (docPath && !uploadedDocument) throw error('The supporting document upload was not found or does not belong to your account. Upload it again.');
    const dept = department(user);
    if (!dept) throw error('Your account needs a department before applying for leave.', 403);
    const stage = getInitialLeaveStage(user.role, duration);
    const now = new Date().toISOString();
    const leaveId = randomUUID();
    const days = Array.from({ length: Math.floor(inclusiveDays(start, end)) }, (_, index) => new Date(Date.parse(`${start}T00:00:00.000Z`) + index * 86400000).toISOString().slice(0, 10));
    let row;
    try {
      await DateClaims.insertMany(days.map(date => ({ applicant_id: user.id, date, leave_id: leaveId, created_at: now })), { ordered: true });
      row = await Leaves.create({
        _id: leaveId, applicant_id: user.id, applicant_name: user.name, applicant_email: user.email, applicant_role: user.role,
        department_id: dept, academic_year: user.academic_year || '',
        letter_from: [user.name, user.email, user.register_number || user.employee_id, dept].filter(Boolean).join(' · '),
        letter_to: letterTo, letter_subject: letterSubject, letter_date: letterDate,
        leave_type: leaveType.name, start_date: start, end_date: end,
        partial_day: partial, duration_days: duration, reason, document_path: docPath || null, document_name: uploadedDocument?.file_name || null,
        document_mime_type: uploadedDocument?.mime_type || null, document_size: Number(uploadedDocument?.size_bytes || 0),
        status: 'pending', current_stage: stage, approval_history: [{ action: 'submitted', actor_id: user.id, actor_name: user.name, actor_role: user.role, remarks: '', at: now }], created_at: now, updated_at: now,
      });
    } catch (e) {
      await DateClaims.deleteMany({ leave_id: leaveId });
      if (e.code === 11000) throw error('You already have a pending or approved leave application that overlaps these dates.', 409);
      throw e;
    }
    await notify(await approverIds(stage, dept, user.id), 'Leave request requires review', `${user.name} · ${leaveType.name} · ${start}${end !== start ? ` to ${end}` : ''}`, `leave:${row._id}:submitted`);
    res.status(201).json({ data: clean(row) });
  } catch (e) { replyError(res, e); }
});

router.get('/:id/document', async (req, res) => {
  try {
    const application = await Leaves.findById(req.params.id).lean();
    if (!application || !application.document_path || !canSeeApplication(req.user, application)) throw error('Leave document not found or access denied.', 404);
    const document = await Documents.findById(application.document_path).lean();
    if (!document) throw error('Leave document not found.', 404);
    res.setHeader('Content-Type', document.mime_type || 'application/octet-stream');
    res.setHeader('Content-Length', String(document.size_bytes || document.content?.length || 0));
    res.setHeader('Content-Disposition', `inline; filename="${pathSafeName(document.file_name)}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(document.content);
  } catch (e) { if (!res.headersSent) replyError(res, e); }
});

router.patch('/:id/cancel', async (req, res) => {
  try {
    const existing = await Leaves.findOne({ _id: req.params.id, applicant_id: req.user.id, status: 'pending' }).select('current_stage department_id').lean();
    if (!existing) return res.status(409).json({ error: 'Only your pending leave applications can be cancelled.' });
    const row = await Leaves.findOneAndUpdate({ _id: req.params.id, applicant_id: req.user.id, status: 'pending' }, { $set: { status: 'cancelled', current_stage: 'closed', updated_at: new Date().toISOString() }, $push: { approval_history: { action: 'cancelled', actor_id: req.user.id, actor_name: req.user.name, actor_role: req.user.role, remarks: String(req.body?.remarks || '').slice(0, 1000), at: new Date().toISOString() } } }, { returnDocument: 'after' });
    if (!row) return res.status(409).json({ error: 'Only your pending leave applications can be cancelled.' });
    await DateClaims.deleteMany({ leave_id: String(row._id) });
    await notify([row.applicant_id, ...await approverIds(existing.current_stage, existing.department_id)], 'Leave request cancelled', `${row.applicant_name} · ${row.leave_type} · ${row.start_date}`, `leave:${row._id}:cancelled`);
    res.json({ data: clean(row) });
  } catch (e) { replyError(res, e); }
});

router.patch('/:id/review', async (req, res) => {
  try {
    const row = await Leaves.findById(req.params.id).lean();
    if (!row || !canApprove(req.user, row) || row.status !== 'pending') throw error('This leave request is not available for your approval.', 403);
    const action = String(req.body?.action || ''), remarks = String(req.body?.remarks || '').trim();
    if (!['approve', 'reject'].includes(action)) throw error('Choose approve or reject.');
    if (action === 'reject' && !remarks) throw error('Add a reason when rejecting a leave request.');
    const now = new Date().toISOString();
    let nextStage = row.current_stage;
    let status = row.status;
    if (action === 'reject') { status = 'rejected'; nextStage = 'closed'; }
    else { status = 'approved'; nextStage = 'closed'; }
    const decision = { action, actor_id: req.user.id, actor_name: req.user.name, actor_role: req.user.role, remarks: remarks.slice(0, 1500), at: now };
    const update = { status, current_stage: nextStage, updated_at: now };
    let saved;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        if (status === 'approved' && row.applicant_role === 'staff') {
          const balanceFilter = { staff_id: row.applicant_id, leave_type: row.leave_type, year: row.start_date.slice(0, 4), remaining: { $gte: Number(row.duration_days) } };
          const balance = await Balances.findOneAndUpdate(balanceFilter, { $inc: { used: Number(row.duration_days), remaining: -Number(row.duration_days) }, $set: { updated_by: req.user.id, updated_at: now }, $push: { history: { action: 'leave_approved', leave_id: String(row._id), amount: row.duration_days, by: req.user.id, at: now } } }, { returnDocument: 'after', session });
          const hasBalance = await Balances.exists({ staff_id: row.applicant_id, leave_type: row.leave_type, year: row.start_date.slice(0, 4) }).session(session);
          if (hasBalance && !balance) throw error('Insufficient leave balance for this request.', 409);
        }
        saved = await Leaves.findOneAndUpdate({ _id: row._id, status: 'pending', current_stage: row.current_stage }, { $set: update, $push: { approval_history: decision } }, { returnDocument: 'after', session });
        if (!saved) throw error('This request was updated by another approver. Refresh and try again.', 409);
      });
    } finally { await session.endSession(); }
    if (status === 'rejected') await DateClaims.deleteMany({ leave_id: String(saved._id) });
    await notify([saved.applicant_id], `Leave request ${status === 'pending' ? 'updated' : status}`, `${saved.leave_type} · ${saved.start_date}${saved.end_date !== saved.start_date ? ` to ${saved.end_date}` : ''}${remarks ? ` · ${remarks}` : ''}`, `leave:${saved._id}:${status}:${saved.current_stage}`);
    if (status === 'pending') await notify(await approverIds(nextStage, saved.department_id), 'Leave request requires review', `${saved.applicant_name} · ${saved.leave_type} · ${saved.start_date}`, `leave:${saved._id}:stage:${nextStage}`);
    res.json({ data: clean(saved) });
  } catch (e) { replyError(res, e); }
});

router.post('/types', async (req, res) => {
  try {
    if (!admins.includes(req.user.role)) throw error('Only administrators can manage leave types.', 403);
    const code = String(req.body?.code || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const name = String(req.body?.name || '').trim();
    const appliesTo = String(req.body?.applies_to || 'all');
    if (!/^[a-z0-9_-]{2,40}$/.test(code) || name.length < 2 || name.length > 100 || !['all', 'student', 'staff'].includes(appliesTo)) throw error('Enter a valid leave type name, code and audience.');
    const row = await Types.create({ code, name, applies_to: appliesTo, is_active: true, paid: req.body?.paid !== false, requires_document: !!req.body?.requires_document, created_by: req.user.id, updated_by: req.user.id, created_at: new Date().toISOString() });
    res.status(201).json({ data: clean(row) });
  } catch (e) { replyError(res, e.code === 11000 ? error('A leave type with this code already exists.', 409) : e); }
});
router.patch('/types/:id', async (req, res) => {
  try {
    if (!admins.includes(req.user.role)) throw error('Only administrators can manage leave types.', 403);
    const update = {};
    for (const key of ['name', 'applies_to']) if (req.body?.[key] !== undefined) update[key] = String(req.body[key]).trim();
    for (const key of ['is_active', 'paid', 'requires_document']) if (req.body?.[key] !== undefined) update[key] = !!req.body[key];
    if (update.name !== undefined && (update.name.length < 2 || update.name.length > 100)) throw error('Leave type name is invalid.');
    if (update.applies_to && !['all', 'student', 'staff'].includes(update.applies_to)) throw error('Leave type audience is invalid.');
    update.updated_by = req.user.id; update.updated_at = new Date().toISOString();
    const row = await Types.findByIdAndUpdate(req.params.id, { $set: update }, { returnDocument: 'after' });
    if (!row) throw error('Leave type not found.', 404);
    res.json({ data: clean(row) });
  } catch (e) { replyError(res, e); }
});
router.post('/balances', async (req, res) => {
  try {
    if (admins.includes(req.user.role)) throw error('Administrators can view leave statistics only.', 403);
    if (req.user.role !== 'hod') throw error('Only HODs can manage leave balances.', 403);
    const body = req.body || {}, allocated = Number(body.allocated), year = String(body.year || '');
    const staff = await User.findOne({ _id: String(body.staff_id || ''), role: 'staff' }).lean();
    if (!staff) throw error('Select a staff account.');
    if (req.user.role === 'hod' && department(staff) !== department(req.user)) throw error('HODs can manage balances for their own department only.', 403);
    if (!Number.isFinite(allocated) || allocated < 0 || allocated > 366 || !/^\d{4}$/.test(year) || !String(body.leave_type || '').trim()) throw error('Enter a valid leave type, year and balance.');
    const filter = { staff_id: String(staff._id), leave_type: String(body.leave_type), year };
    const current = await Balances.findOne(filter).lean();
    const used = Number(current?.used || 0);
    if (allocated < used) throw error(`Allocated days cannot be below already used leave (${used}).`);
    const now = new Date().toISOString();
    const update = { staff_id: String(staff._id), staff_name: staff.full_name, department_id: department(staff), leave_type: filter.leave_type, year, allocated, used, remaining: allocated - used, updated_by: req.user.id, updated_at: now };
    const row = await Balances.findOneAndUpdate(filter, { $set: update, ...(current ? { $push: { history: { action: 'balance_updated', allocated, by: req.user.id, at: now } } } : { $setOnInsert: { created_at: now, history: [] } }) }, { upsert: true, returnDocument: 'after' });
    res.json({ data: clean(row) });
  } catch (e) { replyError(res, e.code === 11000 ? error('Balance was changed concurrently. Refresh and retry.', 409) : e); }
});

export default router;
