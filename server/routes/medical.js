import { Router } from 'express';
import crypto from 'node:crypto';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { publishNotification } from '../services/liveNotifications.js';

const router = Router();
const asyncHandler = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
for (const method of ['get', 'post', 'patch']) {
  const register = router[method].bind(router);
  router[method] = (path, ...handlers) => register(path, ...handlers.map((handler, index) => index === handlers.length - 1 ? asyncHandler(handler) : handler));
}
const statuses = new Set([
  'PENDING_STAFF_APPROVAL', 'STAFF_REJECTED', 'PENDING_CARETAKER_APPROVAL',
  'CARETAKER_REJECTED', 'ENTRY_APPROVED', 'CHECKED_IN', 'COMPLETED',
]);
const reasons = new Set([
  'General illness', 'Headache/Fever', 'Stomach pain', 'Injury',
  'Menstrual health concern', 'Other',
]);
const role = (...allowed) => (req, res, next) => allowed.includes(req.user?.role)
  ? next()
  : res.status(403).json({ error: 'You do not have permission to access Apollo Shine.' });
const clean = (doc) => {
  const row = doc?.toObject ? doc.toObject() : { ...doc };
  if (!row) return row;
  row.id = String(row._id);
  delete row._id;
  delete row.__v;
  delete row.entry_pass_code_hash;
  delete row.entry_pass_code_expires_at;
  delete row.entry_pass_code_attempts;
  return row;
};
const MedicalRequest = () => modelFor('medical_requests');
const Announcement = () => modelFor('medical_announcements');
const MedicineStock = () => modelFor('medical_medicine_stocks');
const Notification = () => modelFor('event_notifications');
const now = () => new Date().toISOString();
const departmentOf = (user) => user.department_id || user.academic_department_id || null;
const caretakerCodeChecks = new Map();
const passCodeHash = (code) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`apollo-shine-entry:${code}`).digest('hex');
function allowCaretakerCodeCheck(userId) {
  const timestamp = Date.now();
  const previous = caretakerCodeChecks.get(String(userId));
  if (!previous || timestamp - previous.startedAt >= 5 * 60 * 1000) {
    caretakerCodeChecks.set(String(userId), { startedAt: timestamp, count: 1 });
    return true;
  }
  if (previous.count >= 10) return false;
  previous.count += 1;
  return true;
}
const validAnnouncementDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) && new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) === date;
const validEventTime = (time) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(time || ''));
const isFriday = (date) => validAnnouncementDate(date) && new Date(`${date}T12:00:00Z`).getUTCDay() === 5;
const medicineNames = ['Paracetamol', 'Cetirizine', 'ORS', 'Antacid', 'Antiseptic solution', 'Bandages', 'Cotton', 'Povidone-iodine', 'Pain relief balm', 'Disposable gloves'];

async function ensureMedicineStocks() {
  const timestamp = now();
  await MedicineStock().bulkWrite(medicineNames.map((name) => ({
    updateOne: {
      filter: { medicine_key: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') },
      update: { $setOnInsert: { medicine_key: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, stock_status: 'in_stock', quantity: null, expiry_date: null, created_at: timestamp, updated_at: timestamp } },
      upsert: true,
    },
  })));
}

async function notifyUser(userId, title, message) {
  const record = await Notification().create({ user_id: String(userId), title, message, is_read: false, created_at: now(), updated_at: now() });
  publishNotification(String(userId), clean(record));
}

async function notifyAudience(announcement, title, action) {
  const filter = { role: { $in: ['student', 'staff', 'hod'] }, is_active: { $ne: false } };
  const departments = announcement.audience === 'all'
    ? []
    : (announcement.department_ids || []).filter(Boolean);
  if (announcement.audience !== 'all') {
    if (!departments.length) return;
    filter.$or = [{ department_id: { $in: departments } }, { academic_department_id: { $in: departments } }];
  }
  const students = await User.find(filter).select('_id').lean();
  const message = `${announcement.title}: ${action}`;
  if (students.length) {
    const records = await Notification().insertMany(students.map((student) => ({ user_id: String(student._id), title, message, is_read: false, created_at: now(), updated_at: now() })));
    records.forEach((record) => publishNotification(String(record.user_id), clean(record)));
  }
}

router.get('/profile', role('student'), async (req, res) => {
  const user = await User.findById(req.user.id).select('full_name email department_id academic_department_id register_number academic_year academic_program section').lean();
  if (!user) return res.status(404).json({ error: 'Student profile not found.' });
  const departmentId = user.department_id || user.academic_department_id;
  const department = departmentId ? await modelFor('departments').findById(departmentId).select('name').lean() : null;
  res.json({ data: {
    student_id: String(user._id), full_name: user.full_name,
    register_number: user.register_number || '', department_id: departmentId || null,
    department_name: user.academic_program || department?.name || '', academic_year: user.academic_year || '',
    section: user.section || '',
  } });
});

router.get('/departments', role('apollo_caretaker'), async (_req, res) => {
  const departments = await modelFor('departments').find({ is_active: { $ne: false } }).select('name').sort({ name: 1 }).lean();
  res.json({ data: departments.map((department) => ({ id: String(department._id), name: department.name })) });
});

router.get('/requests', async (req, res) => {
  const user = req.user;
  let filter;
  if (user.role === 'student') filter = { student_id: user.id };
  else if (user.role === 'staff') {
    const departmentId = departmentOf(user);
    filter = departmentId ? { department_id: departmentId } : { _id: '__no_medical_requests__' };
  } else if (user.role === 'apollo_caretaker') filter = {};
  else return res.status(403).json({ error: 'Not authorized.' });
  const requests = await MedicalRequest().find(filter).sort({ created_at: -1 }).limit(500).lean();
  res.json({ data: requests.map(clean) });
});

router.get('/student-records', role('apollo_caretaker'), async (req, res) => {
  const month = String(req.query.month || '');
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) return res.status(400).json({ error: 'Choose a valid month.' });
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  // Medical timestamps are ISO UTC strings; calculate the selected month in India time.
  const indiaOffsetMs = 330 * 60 * 1000;
  const start = new Date(Date.UTC(year, monthIndex, 1) - indiaOffsetMs).toISOString();
  const end = new Date(Date.UTC(year, monthIndex + 1, 1) - indiaOffsetMs).toISOString();
  const records = await MedicalRequest().find({ checked_in_at: { $gte: start, $lt: end } })
    .sort({ checked_in_at: -1 }).limit(5000).lean();
  res.json({ data: records.map(clean) });
});

router.post('/requests', role('student'), async (req, res) => {
  const reason = String(req.body?.reason || '').trim();
  if (!reasons.has(reason)) return res.status(400).json({ error: 'Choose a valid reason for the visit.' });
  const student = await User.findById(req.user.id).lean();
  if (!student || student.role !== 'student') return res.status(403).json({ error: 'Student account required.' });
  const departmentId = student.department_id || student.academic_department_id || null;
  const department = departmentId ? await modelFor('departments').findById(departmentId).select('name').lean() : null;
  const timestamp = now();
  const indiaYear = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(new Date());
  const requestCode = `AS-${indiaYear}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const record = await MedicalRequest().create({
    request_code: requestCode,
    student_id: String(student._id), student_name: student.full_name,
    register_number: student.register_number || '', department_id: departmentId,
    department_name: student.academic_program || department?.name || '', academic_year: student.academic_year || '',
    section: student.section || '', reason,
    description: String(req.body?.description || '').trim().slice(0, 1500),
    status: 'PENDING_STAFF_APPROVAL', requested_at: timestamp,
    approval_history: [{ action: 'Request submitted', actor_id: req.user.id, actor_name: req.user.name, status: 'PENDING_STAFF_APPROVAL', at: timestamp }],
    created_at: timestamp, updated_at: timestamp,
  });
  const dept = departmentId;
  const staff = dept ? await User.find({ role: 'staff', is_active: { $ne: false }, $or: [{ department_id: dept }, { academic_department_id: dept }] }).select('_id').lean() : [];
  if (staff.length) await Notification().insertMany(staff.map((member) => ({ user_id: String(member._id), title: 'Apollo Shine request needs review', message: `${student.full_name} submitted a medical room visit request.`, is_read: false, created_at: timestamp, updated_at: timestamp })));
  res.status(201).json({ data: clean(record) });
});

router.post('/requests/:id/staff-review', role('staff'), async (req, res) => {
  const decision = req.body?.decision;
  if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Choose approve or reject.' });
  const departmentId = departmentOf(req.user);
  if (!departmentId) return res.status(403).json({ error: 'This staff account is not assigned to a department.' });
  const timestamp = now();
  const status = decision === 'approve' ? 'ENTRY_APPROVED' : 'STAFF_REJECTED';
  const remarks = String(req.body?.remarks || '').trim().slice(0, 500);
  const update = { status, staff_reviewed_by: req.user.id, staff_reviewer_name: req.user.name, staff_reviewed_at: timestamp, staff_remarks: remarks, updated_at: timestamp };
  if (decision === 'approve') update.entry_pass_issued_at = timestamp;
  const record = await MedicalRequest().findOneAndUpdate(
    { _id: req.params.id, department_id: departmentId, status: 'PENDING_STAFF_APPROVAL' },
    { $set: update, $push: { approval_history: { action: decision === 'approve' ? 'Staff approved request; entry pass issued' : 'Staff rejected request', actor_id: req.user.id, actor_name: req.user.name, status, remarks, at: timestamp } } },
    { new: true },
  );
  if (!record) {
    const scopedRecord = await MedicalRequest().exists({ _id: req.params.id, department_id: departmentId });
    return scopedRecord
      ? res.status(409).json({ error: 'This request has already been reviewed.' })
      : res.status(404).json({ error: 'Request not found in your department.' });
  }
  await notifyUser(record.student_id, decision === 'approve' ? 'Apollo Shine visit approved' : 'Apollo Shine request update', decision === 'approve' ? `Your request ${record.request_code} was approved by department staff. Your digital entry pass is ready in Apollo Shine Medical.` : `Your request ${record.request_code} was not approved by department staff.${record.staff_remarks ? ` ${record.staff_remarks}` : ''}`);
  if (decision === 'approve') {
    const caretakers = await User.find({ role: 'apollo_caretaker', is_active: { $ne: false } }).select('_id').lean();
    for (const caretaker of caretakers) await notifyUser(String(caretaker._id), 'Apollo Shine entry pass issued', `${record.request_code} has staff approval and is ready for QR verification at check-in.`);
  }
  res.json({ data: clean(record) });
});

router.get('/requests/:id/pass', role('student'), async (req, res) => {
  const request = await MedicalRequest().findOne({
    _id: req.params.id, student_id: req.user.id,
    status: { $in: ['ENTRY_APPROVED', 'PENDING_CARETAKER_APPROVAL'] },
    staff_reviewed_by: { $exists: true, $ne: null },
  }).select('_id request_code').lean();
  if (!request) return res.status(404).json({ error: 'An active approved entry pass was not found.' });
  const code = String(crypto.randomInt(10_000_000, 100_000_000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const record = await MedicalRequest().findOneAndUpdate(
    { _id: request._id, student_id: req.user.id, status: { $in: ['ENTRY_APPROVED', 'PENDING_CARETAKER_APPROVAL'] }, staff_reviewed_by: { $exists: true, $ne: null } },
    { $set: { entry_pass_code_hash: passCodeHash(code), entry_pass_code_expires_at: expiresAt, entry_pass_code_attempts: 0 } },
    { new: true },
  ).select('_id');
  if (!record) return res.status(409).json({ error: 'This entry pass is no longer active. Refresh your requests and try again.' });
  res.json({ data: { request_code: request.request_code, otp: code, expires_at: expiresAt } });
});

router.post('/verify-pass', role('apollo_caretaker'), async (req, res) => {
  const code = String(req.body?.otp || '').trim();
  if (!/^\d{8}$/.test(code)) return res.status(400).json({ error: 'Enter the student’s 8-digit Apollo Shine pass code.' });
  if (!allowCaretakerCodeCheck(req.user.id)) return res.status(429).json({ error: 'Too many pass-code checks. Wait five minutes and try again.' });
  const record = await MedicalRequest().findOne({
    entry_pass_code_hash: passCodeHash(code),
    entry_pass_code_expires_at: { $gt: now() },
    entry_pass_code_attempts: { $lt: 10 },
    status: { $in: ['ENTRY_APPROVED', 'PENDING_CARETAKER_APPROVAL'] },
    staff_reviewed_by: { $exists: true, $ne: null },
    checked_in_at: null,
  }).lean();
  if (!record) return res.status(409).json({ error: 'Invalid or expired code, or the pass has already been used.' });
  res.json({ data: {
    id: String(record._id), request_code: record.request_code, student_name: record.student_name,
    register_number: record.register_number || '', department_name: record.department_name || '',
    academic_year: record.academic_year || '', section: record.section || '', reason: record.reason,
    description: record.description || '', staff_reviewer_name: record.staff_reviewer_name || '',
    staff_reviewed_at: record.staff_reviewed_at, staff_remarks: record.staff_remarks || '',
  } });
});

router.post('/check-in', role('apollo_caretaker'), async (req, res) => {
  const code = String(req.body?.otp || '').trim();
  if (!/^\d{8}$/.test(code)) return res.status(400).json({ error: 'Enter the student’s 8-digit Apollo Shine pass code.' });
  if (!allowCaretakerCodeCheck(req.user.id)) return res.status(429).json({ error: 'Too many pass-code checks. Wait five minutes and try again.' });
  const timestamp = now();
  const record = await MedicalRequest().findOneAndUpdate(
    { entry_pass_code_hash: passCodeHash(code), entry_pass_code_expires_at: { $gt: timestamp }, entry_pass_code_attempts: { $lt: 10 }, status: { $in: ['ENTRY_APPROVED', 'PENDING_CARETAKER_APPROVAL'] }, staff_reviewed_by: { $exists: true, $ne: null }, checked_in_at: null },
    { $set: { status: 'CHECKED_IN', checked_in_at: timestamp, updated_at: timestamp }, $unset: { entry_pass_code_hash: 1, entry_pass_code_expires_at: 1, entry_pass_code_attempts: 1 }, $push: { approval_history: { action: 'Caretaker verified staff approval and checked student in', actor_id: req.user.id, actor_name: req.user.name, status: 'CHECKED_IN', at: timestamp } } },
    { new: true },
  );
  if (!record) return res.status(409).json({ error: 'This pass is already used or the request is no longer approved for entry.' });
  await notifyUser(record.student_id, 'Apollo Shine check-in recorded', `Your visit ${record.request_code} has been checked in.`);
  res.json({ data: clean(record) });
});

router.post('/requests/:id/check-out', role('apollo_caretaker'), async (req, res) => {
  const disposition = String(req.body?.disposition || '');
  if (!['sent_home', 'resting_at_apollo_shine', 'emergency_transfer'].includes(disposition)) return res.status(400).json({ error: 'Choose whether the student is resting, sent home, or transferred for emergency care.' });
  const note = String(req.body?.note || '').trim().slice(0, 500);
  if (disposition === 'emergency_transfer' && !note) return res.status(400).json({ error: 'Enter the destination or emergency transfer details.' });
  const currentVisit = await MedicalRequest().findById(req.params.id).select('status checked_in_at visit_disposition').lean();
  if (!currentVisit || currentVisit.status !== 'CHECKED_IN' || currentVisit.visit_disposition) return res.status(409).json({ error: 'A care outcome has already been recorded for this visit, or the student is no longer checked in.' });
  const timestamp = now();
  const exitAt = new Date(timestamp);
  const staying = disposition === 'resting_at_apollo_shine';
  const labels = { sent_home: 'Student sent home', resting_at_apollo_shine: 'Student resting in Apollo Shine bed', emergency_transfer: 'Student transferred for emergency care' };
  const record = await MedicalRequest().findOneAndUpdate(
    { _id: req.params.id, status: 'CHECKED_IN', checked_in_at: { $ne: null }, $or: [{ visit_disposition: { $exists: false } }, { visit_disposition: null }] },
    { $set: { ...(staying ? {} : { status: 'COMPLETED', checked_out_at: exitAt.toISOString(), visit_exit_at: exitAt.toISOString() }), visit_disposition: disposition, visit_disposition_note: note, visit_disposition_by: req.user.id, visit_disposition_by_name: req.user.name, visit_disposition_at: timestamp, updated_at: timestamp }, ...(staying ? { $unset: { visit_exit_at: 1, checked_out_at: 1 } } : {}), $push: { approval_history: { action: labels[disposition], actor_id: req.user.id, actor_name: req.user.name, status: staying ? 'CHECKED_IN' : 'COMPLETED', remarks: note, at: timestamp } } },
    { new: true },
  );
  if (!record) return res.status(409).json({ error: 'A care outcome has already been recorded for this visit, or the student is no longer checked in.' });
  await notifyUser(record.student_id, staying ? 'Apollo Shine rest recorded' : 'Apollo Shine visit updated', staying ? `Your caretaker recorded that you are resting in an Apollo Shine bed. You remain checked in.` : `${labels[disposition]}.${note ? ` ${note}` : ''}`);
  res.json({ data: clean(record) });
});

router.get('/medicine-stocks', role('apollo_caretaker', 'campus_admin', 'super_admin'), async (_req, res) => {
  await ensureMedicineStocks();
  const stocks = await MedicineStock().find({}).sort({ name: 1 }).lean();
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const soon = new Date(today); soon.setUTCDate(soon.getUTCDate() + 30);
  const dated = stocks.filter((item) => item.expiry_date).map((item) => ({ ...item, expiry: new Date(`${item.expiry_date}T00:00:00Z`) }));
  const analytics = {
    in_stock: stocks.filter((item) => item.stock_status === 'in_stock').length,
    out_of_stock: stocks.filter((item) => item.stock_status === 'out_of_stock').length,
    awaiting_restocking: stocks.filter((item) => item.stock_status === 'out_of_stock').length,
    awaiting_confirmation: stocks.filter((item) => item.stock_status === 'awaiting_caretaker_confirmation').length,
    nearing_expiry: dated.filter((item) => item.expiry >= today && item.expiry <= soon).length,
    expired: dated.filter((item) => item.expiry < today).length,
  };
  res.json({ data: { items: stocks.map(clean), analytics } });
});

router.patch('/medicine-stocks/:id/caretaker-update', role('apollo_caretaker'), async (req, res) => {
  const stock = await MedicineStock().findById(req.params.id);
  if (!stock) return res.status(404).json({ error: 'Medicine record not found.' });
  const nextStatus = String(req.body?.stock_status || stock.stock_status);
  if (!['in_stock', 'out_of_stock'].includes(nextStatus)) return res.status(400).json({ error: 'Choose In Stock or Out of Stock.' });
  if (nextStatus === 'in_stock' && stock.stock_status !== 'in_stock') return res.status(409).json({ error: 'Campus Admin must record the restock first. Confirm it after physically checking the medicine.' });
  const expiry = req.body?.expiry_date === '' ? null : req.body?.expiry_date;
  if (expiry !== null && !validAnnouncementDate(expiry)) return res.status(400).json({ error: 'Enter a valid expiry date.' });
  const wasOut = stock.stock_status === 'out_of_stock';
  const updated = await MedicineStock().findOneAndUpdate(
    { _id: req.params.id, stock_status: stock.stock_status },
    { $set: { stock_status: nextStatus, expiry_date: expiry, updated_by: req.user.id, updated_by_name: req.user.name, updated_at: now(), ...(nextStatus === 'out_of_stock' && !wasOut ? { out_of_stock_reported_at: now() } : {}) } },
    { new: true },
  );
  if (!updated) return res.status(409).json({ error: 'Medicine stock changed while saving. Refresh and try again.' });
  if (nextStatus === 'out_of_stock' && !wasOut) {
    const admins = await User.find({ role: 'campus_admin', is_active: { $ne: false } }).select('_id').lean();
    if (admins.length) await Notification().insertMany(admins.map((admin) => ({ user_id: String(admin._id), title: 'Apollo Shine medicine out of stock', message: `${updated.name} was reported out of stock by the caretaker.`, is_read: false, created_at: now(), updated_at: now() })));
  }
  res.json({ data: clean(updated) });
});

router.post('/medicine-stocks/:id/restock', role('campus_admin'), async (req, res) => {
  const quantity = Number(req.body?.quantity);
  const restockedAt = String(req.body?.restocked_at || '');
  if (!Number.isInteger(quantity) || quantity <= 0 || !validAnnouncementDate(restockedAt)) return res.status(400).json({ error: 'Enter a positive whole quantity and valid restock date.' });
  const stock = await MedicineStock().findOneAndUpdate(
    { _id: req.params.id, stock_status: 'out_of_stock' },
    { $set: { stock_status: 'awaiting_caretaker_confirmation', restocked_quantity: quantity, restocked_at: `${restockedAt}T00:00:00.000Z`, restocked_by: req.user.id, restocked_by_name: req.user.name, updated_by: req.user.id, updated_by_name: req.user.name, updated_at: now() } },
    { new: true },
  );
  if (!stock) return res.status(409).json({ error: 'This medicine is not awaiting restocking. Refresh the list before recording a restock.' });
  const caretakers = await User.find({ role: 'apollo_caretaker', is_active: { $ne: false } }).select('_id').lean();
  if (caretakers.length) await Notification().insertMany(caretakers.map((caretaker) => ({ user_id: String(caretaker._id), title: 'Medicine restock needs confirmation', message: `${stock.name} (${quantity}) was recorded as restocked. Physically verify it and confirm the stock in Apollo Shine.`, is_read: false, created_at: now(), updated_at: now() })));
  res.json({ data: clean(stock) });
});

router.post('/medicine-stocks/:id/confirm-restock', role('apollo_caretaker'), async (req, res) => {
  if (req.body?.physically_verified !== true) return res.status(400).json({ error: 'Confirm only after physically verifying the medicine restock.' });
  const timestamp = now();
  const stock = await MedicineStock().findOneAndUpdate(
    { _id: req.params.id, stock_status: 'awaiting_caretaker_confirmation', restocked_quantity: { $gt: 0 }, restocked_at: { $exists: true, $ne: null } },
    [{ $set: { stock_status: 'in_stock', quantity: '$restocked_quantity', confirmed_at: timestamp, confirmed_by: req.user.id, confirmed_by_name: req.user.name, updated_by: req.user.id, updated_by_name: req.user.name, updated_at: timestamp } }],
    { new: true },
  );
  if (!stock) return res.status(409).json({ error: 'No pending restock was found to confirm.' });
  const admins = await User.find({ role: 'campus_admin', is_active: { $ne: false } }).select('_id').lean();
  if (admins.length) await Notification().insertMany(admins.map((admin) => ({ user_id: String(admin._id), title: 'Apollo Shine restock confirmed', message: `${stock.name} was physically verified and is now marked in stock.`, is_read: false, created_at: timestamp, updated_at: timestamp })));
  res.json({ data: clean(stock) });
});

router.get('/announcements', async (req, res) => {
  if (!['student', 'staff', 'hod', 'apollo_caretaker', 'campus_admin', 'super_admin'].includes(req.user.role)) return res.status(403).json({ error: 'Not authorized.' });
  let filter;
  if (req.user.role === 'apollo_caretaker') filter = { created_by: req.user.id };
  else if (['campus_admin', 'super_admin'].includes(req.user.role)) filter = {};
  else {
    const departmentId = departmentOf(req.user);
    filter = { status: 'active', $and: [
      { $or: [{ approval_status: 'approved' }, { approval_status: { $exists: false } }] },
      { $or: [{ audience: 'all' }, { department_ids: departmentId || '__no_department__' }] },
    ] };
  }
  const records = await Announcement().find(filter).sort({ event_date: 1, created_at: -1 }).limit(250).lean();
  res.json({ data: records.map(clean) });
});

router.post('/announcements', role('apollo_caretaker'), async (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const description = String(body.description || '').trim();
  const category = String(body.category || '');
  const eventDate = String(body.event_date || '').trim();
  const eventTime = String(body.event_time || '').trim();
  const venue = String(body.venue || '').trim();
  const allowedCategories = ['Gynaecologist Visit', 'Special Health Checkup', 'Health Awareness', 'General Medical Update'];
  if (!title || !description || !allowedCategories.includes(category) || (eventDate && !validAnnouncementDate(eventDate)) || (eventTime && !validEventTime(eventTime))) {
    return res.status(400).json({ error: 'Complete the title, details and category. Any date or time provided must be valid.' });
  }
  if (category === 'Gynaecologist Visit' && eventDate && !isFriday(eventDate)) return res.status(400).json({ error: 'Gynaecologist visits must be scheduled on a Friday.' });
  const audience = body.audience === 'department' ? 'department' : 'all';
  const departmentIds = audience === 'department' && Array.isArray(body.department_ids) ? [...new Set(body.department_ids.map(String))] : [];
  if (audience === 'department' && !departmentIds.length) return res.status(400).json({ error: 'Select at least one department.' });
  const timestamp = now();
  const announcement = await Announcement().create({
    title: title.slice(0, 160), description: description.slice(0, 3000), category,
    event_date: eventDate, event_time: eventTime, venue: venue.slice(0, 160),
    audience, department_ids: departmentIds, created_by: req.user.id, submitted_by_name: req.user.name || req.user.full_name || 'Apollo Shine Caretaker', updated_by: req.user.id,
    status: 'active', approval_status: 'pending', created_at: timestamp, updated_at: timestamp,
  });
  const admins = await User.find({ role: 'campus_admin', is_active: { $ne: false } }).select('_id').lean();
  if (admins.length) {
    const records = await Notification().insertMany(admins.map((admin) => ({ user_id: String(admin._id), title: 'Apollo Shine update awaiting approval', message: `${title} was submitted by the Apollo Shine caretaker.`, is_read: false, created_at: timestamp, updated_at: timestamp })));
    records.forEach((record) => publishNotification(String(record.user_id), clean(record)));
  }
  res.status(201).json({ data: clean(announcement) });
});

router.patch('/announcements/:id', role('apollo_caretaker'), async (req, res) => {
  const announcement = await Announcement().findOne({ _id: req.params.id, created_by: req.user.id });
  if (!announcement) return res.status(404).json({ error: 'Announcement not found.' });
  const wasApproved = announcement.approval_status === 'approved' || announcement.approval_status == null;
  const body = req.body || {};
  const allowedCategories = ['Gynaecologist Visit', 'Special Health Checkup', 'Health Awareness', 'General Medical Update'];
  for (const key of ['title', 'description', 'category', 'event_date', 'event_time', 'venue']) {
    if (body[key] !== undefined) announcement[key] = String(body[key]).trim();
  }
  if (body.audience !== undefined) announcement.audience = body.audience === 'department' ? 'department' : 'all';
  if (body.department_ids !== undefined) announcement.department_ids = Array.isArray(body.department_ids) ? [...new Set(body.department_ids.map(String))] : [];
  if (body.status !== undefined && ['active', 'cancelled'].includes(body.status)) announcement.status = body.status;
  const eventDate = String(announcement.event_date || '').trim();
  const eventTime = String(announcement.event_time || '').trim();
  if (!String(announcement.title || '').trim() || !String(announcement.description || '').trim() || !allowedCategories.includes(announcement.category) || (eventDate && !validAnnouncementDate(eventDate)) || (eventTime && !validEventTime(eventTime))) return res.status(400).json({ error: 'Announcement details are incomplete or invalid.' });
  if (announcement.category === 'Gynaecologist Visit' && eventDate && !isFriday(eventDate)) return res.status(400).json({ error: 'Gynaecologist visits must be scheduled on a Friday.' });
  if (announcement.audience === 'department' && !announcement.department_ids?.length) return res.status(400).json({ error: 'Select at least one department.' });
  const contentChanged = ['title', 'description', 'category', 'event_date', 'event_time', 'venue', 'audience', 'department_ids'].some((key) => body[key] !== undefined);
  if (contentChanged && announcement.status !== 'cancelled') {
    announcement.approval_status = 'pending';
    announcement.reviewed_by = null;
    announcement.reviewer_name = null;
    announcement.review_remarks = null;
    announcement.reviewed_at = null;
  }
  announcement.updated_by = req.user.id;
  announcement.updated_at = now();
  await announcement.save();
  if (announcement.status === 'cancelled' && wasApproved) await notifyAudience(announcement, 'Apollo Shine announcement cancelled', `${announcement.title} has been cancelled.`);
  if (contentChanged && announcement.status !== 'cancelled') {
    const admins = await User.find({ role: 'campus_admin', is_active: { $ne: false } }).select('_id').lean();
    if (admins.length) {
      const records = await Notification().insertMany(admins.map((admin) => ({ user_id: String(admin._id), title: 'Apollo Shine update awaiting approval', message: `${announcement.title} was updated and resubmitted for approval.`, is_read: false, created_at: announcement.updated_at, updated_at: announcement.updated_at })));
      records.forEach((record) => publishNotification(String(record.user_id), clean(record)));
    }
  }
  res.json({ data: clean(announcement) });
});

router.post('/announcements/:id/review', role('campus_admin'), async (req, res) => {
  const decision = String(req.body?.decision || '');
  if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Choose approve or reject.' });
  const timestamp = now();
  const approvalStatus = decision === 'approve' ? 'approved' : 'rejected';
  const remarks = String(req.body?.remarks || '').trim().slice(0, 500);
  const announcement = await Announcement().findOneAndUpdate(
    { _id: req.params.id, approval_status: 'pending' },
    { $set: { approval_status: approvalStatus, reviewed_by: req.user.id, reviewer_name: req.user.name || req.user.full_name || 'Campus Admin', review_remarks: remarks, reviewed_at: timestamp, updated_by: req.user.id, updated_at: timestamp } },
    { new: true },
  );
  if (!announcement) {
    const exists = await Announcement().exists({ _id: req.params.id });
    return exists ? res.status(409).json({ error: 'This announcement has already been reviewed.' }) : res.status(404).json({ error: 'Announcement not found.' });
  }
  const action = decision === 'approve' ? 'Apollo Shine healthcare announcement' : 'Apollo Shine update review';
  const message = decision === 'approve' ? `${announcement.title} is now visible in the Apollo Shine module.` : `${announcement.title} was not approved.${remarks ? ` ${remarks}` : ''}`;
  await notifyUser(announcement.created_by, action, message);
  if (decision === 'approve' && announcement.status === 'active') await notifyAudience(announcement, 'New Apollo Shine announcement', 'An approved announcement is now available in the Apollo Shine module.');
  res.json({ data: clean(announcement) });
});

export default router;
