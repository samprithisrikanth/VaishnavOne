import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { publishNotification } from '../services/liveNotifications.js';

const router = Router();
const APPROVER_ROLES = ['staff', 'hod', 'campus_admin', 'super_admin'];
const CATEGORIES = ['Meeting', 'Parent / Guardian', 'Vendor', 'Delivery', 'Interview', 'Other'];
const clean = (doc) => {
  const row = doc?.toObject ? doc.toObject() : { ...doc };
  if (!row) return row;
  row.id = String(row._id);
  delete row._id;
  delete row.__v;
  return row;
};
const text = (value, max = 300) => String(value ?? '').trim().slice(0, max);
const validDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
async function saveTransition(visitor, previousStatus, res) {
  const { modifiedCount } = await modelFor('visitors').updateOne(
    { _id: visitor._id, status: previousStatus },
    visitor.$getChanges(),
    { runValidators: true },
  );
  if (!modifiedCount) res.status(409).json({ error: 'The visitor status changed. Refresh the log and try again.' });
  return modifiedCount === 1;
}
const roleAllowed = (req, res, roles) => {
  if (roles.includes(req.user?.role)) return true;
  res.status(403).json({ error: 'You do not have permission to access visitor management.' });
  return false;
};

async function notify(userIds, title, message, visitorId) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (!ids.length) return;
  const now = new Date().toISOString();
  const Notification = modelFor('event_notifications');
  for (const userId of ids) {
    const row = await Notification.create({ user_id: userId, title, message: `${message} [Visitor ${visitorId}]`, is_read: false, created_at: now, updated_at: now });
    publishNotification(userId, clean(row));
  }
}

async function notifyReviewers(visitor) {
  const ids = [visitor.person_to_meet_id];
  if (visitor.department_id) {
    const hods = await User.find({ role: 'hod', is_active: { $ne: false }, $or: [{ department_id: visitor.department_id }, { academic_department_id: visitor.department_id }] }).select('_id').lean();
    ids.push(...hods.map((user) => String(user._id)));
  }
  const admins = await User.find({ role: { $in: ['campus_admin', 'super_admin'] }, is_active: { $ne: false } }).select('_id').lean();
  ids.push(...admins.map((user) => String(user._id)));
  await notify(ids, `Visitor approval requested: ${visitor.visitor_full_name}`, `${visitor.category} visit on ${visitor.visit_date}. Purpose: ${visitor.purpose}.`, String(visitor._id));
}

router.get('/visitors/recipients', (req, res) => {
  if (!roleAllowed(req, res, ['security'])) return;
  void User.find({ role: { $in: ['staff', 'hod', 'campus_admin', 'super_admin'] }, is_active: { $ne: false } }).select('full_name role department_id academic_department_id').sort({ full_name: 1 }).lean().then((rows) => {
    res.json({ data: rows.map((row) => ({ id: String(row._id), full_name: row.full_name, role: row.role, department_id: row.department_id || row.academic_department_id || null })) });
  }).catch((error) => res.status(500).json({ error: error.message || 'Unable to load visitor contacts.' }));
});

router.get('/visitors/stats', async (req, res) => {
  if (!roleAllowed(req, res, ['security'])) return;
  const today = String(req.query.today || '');
  if (!validDate(today)) return res.status(400).json({ error: 'Choose a valid date for visitor statistics.' });
  try {
    const Visitor = modelFor('visitors');
    const [todayVisitors, inside, checkedOut, pending] = await Promise.all([
      Visitor.countDocuments({ visit_date: today }),
      Visitor.countDocuments({ status: 'inside' }),
      Visitor.countDocuments({ status: 'checked_out' }),
      Visitor.countDocuments({ status: 'pending_approval' }),
    ]);
    res.json({ data: { today_visitors: todayVisitors, currently_inside: inside, checked_out: checkedOut, pending_approval: pending } });
  } catch (error) { res.status(500).json({ error: error.message || 'Unable to load visitor statistics.' }); }
});

router.get('/visitors/approvals', async (req, res) => {
  if (!roleAllowed(req, res, APPROVER_ROLES)) return;
  try {
    const filter = { status: 'pending_approval' };
    if (req.user.role === 'staff') filter.person_to_meet_id = req.user.id;
    else if (req.user.role === 'hod') {
      const departmentId = req.user.department_id || req.user.academic_department_id;
      filter.$or = [{ person_to_meet_id: req.user.id }, ...(departmentId ? [{ department_id: departmentId }] : [])];
    }
    const rows = await modelFor('visitors').find(filter).sort({ visit_date: 1, created_at: 1 }).limit(500).lean();
    res.json({ data: rows.map(clean) });
  } catch (error) { res.status(500).json({ error: error.message || 'Unable to load pending visitor approvals.' }); }
});

router.get('/visitors', async (req, res) => {
  if (!roleAllowed(req, res, ['security', 'campus_admin', 'super_admin'])) return;
  try {
    const filter = {};
    const from = String(req.query.from || ''), to = String(req.query.to || ''), search = text(req.query.search, 100);
    if (from && !validDate(from)) return res.status(400).json({ error: 'Enter a valid start date.' });
    if (to && !validDate(to)) return res.status(400).json({ error: 'Enter a valid end date.' });
    if (from || to) filter.visit_date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [{ visitor_full_name: { $regex: escaped, $options: 'i' } }, { mobile_number: { $regex: escaped, $options: 'i' } }];
    }
    const limit = Math.max(1, Math.min(2000, Number(req.query.limit) || 500));
    const rows = await modelFor('visitors').find(filter).sort({ visit_date: -1, created_at: -1 }).limit(limit).lean();
    res.json({ data: rows.map(clean) });
  } catch (error) { res.status(500).json({ error: error.message || 'Unable to load visitor log.' }); }
});

router.post('/visitors', async (req, res) => {
  if (!roleAllowed(req, res, ['security'])) return;
  try {
    const body = req.body || {};
    const visitorName = text(body.visitor_full_name, 120);
    const mobile = text(body.mobile_number, 24);
    const email = text(body.email_address, 254).toLowerCase();
    const category = text(body.category, 40);
    const reason = text(body.reason, 1000);
    const purpose = text(body.purpose, 1000);
    const visitDate = text(body.visit_date, 10);
    const count = Number(body.number_of_visitors);
    const recipientId = text(body.person_to_meet_id, 100);
    if (visitorName.length < 2) return res.status(400).json({ error: 'Enter the visitor’s full name.' });
    if (!/^\+?[0-9][0-9\s()-]{6,19}$/.test(mobile)) return res.status(400).json({ error: 'Enter a valid visitor mobile number.' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address or leave it blank.' });
    if (!CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose a visit category.' });
    if (!reason || !purpose) return res.status(400).json({ error: 'Enter both the reason and purpose of the visit.' });
    if (!validDate(visitDate)) return res.status(400).json({ error: 'Choose a valid visit date.' });
    if (!Number.isInteger(count) || count < 1 || count > 100) return res.status(400).json({ error: 'Number of visitors must be between 1 and 100.' });
    if (!recipientId) return res.status(400).json({ error: 'Choose a staff member, HOD, or administrator to meet.' });
    const recipient = await User.findOne({ _id: recipientId, role: { $in: ['staff', 'hod', 'campus_admin', 'super_admin'] }, is_active: { $ne: false } }).select('full_name role department_id academic_department_id').lean();
    if (!recipient) return res.status(400).json({ error: 'The selected person to meet is unavailable.' });
    const now = new Date().toISOString();
    const row = await modelFor('visitors').create({
      visitor_full_name: visitorName, mobile_number: mobile, email_address: email || null, category,
      reason, person_to_meet_id: String(recipient._id), person_to_meet_name: recipient.full_name,
      person_to_meet_role: recipient.role, department_id: recipient.department_id || recipient.academic_department_id || null,
      visit_date: visitDate, number_of_visitors: count, purpose,
      vehicle_registration_number: text(body.vehicle_registration_number, 30) || null,
      status: 'pending_approval', registered_by: req.user.id, registered_by_name: req.user.name || 'Security staff',
      created_at: now, updated_at: now,
    });
    await notifyReviewers(row);
    res.status(201).json({ data: clean(row) });
  } catch (error) { res.status(500).json({ error: error.message || 'Unable to register this visitor.' }); }
});

router.patch('/visitors/:id/decision', async (req, res) => {
  if (!roleAllowed(req, res, APPROVER_ROLES)) return;
  try {
    const visitor = await modelFor('visitors').findById(req.params.id);
    if (!visitor) return res.status(404).json({ error: 'Visitor registration not found.' });
    const departmentId = req.user.department_id || req.user.academic_department_id;
    const isAdmin = ['campus_admin', 'super_admin'].includes(req.user.role);
    const isPersonToMeet = String(visitor.person_to_meet_id) === String(req.user.id);
    const isDepartmentHod = req.user.role === 'hod' && departmentId && String(visitor.department_id || '') === String(departmentId);
    if (!isAdmin && !isPersonToMeet && !isDepartmentHod) return res.status(403).json({ error: 'Only the selected staff member, assigned HOD, or an administrator can decide this visitor request.' });
    if (visitor.status !== 'pending_approval') return res.status(409).json({ error: 'This visitor request has already been reviewed.' });
    const decision = String(req.body?.decision || '');
    if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ error: 'Choose approved or rejected.' });
    const now = new Date().toISOString();
    visitor.status = decision;
    visitor.reviewed_by = req.user.id;
    visitor.reviewed_by_name = req.user.name || 'Reviewer';
    visitor.reviewed_at = now;
    visitor.decision_remarks = text(req.body?.remarks, 500) || null;
    visitor.updated_at = now;
    if (!await saveTransition(visitor, 'pending_approval', res)) return;
    await notify([visitor.registered_by], `Visitor request ${decision}`, `${visitor.visitor_full_name}’s visit request for ${visitor.visit_date} was ${decision}.${visitor.decision_remarks ? ` Note: ${visitor.decision_remarks}` : ''}`, String(visitor._id));
    res.json({ data: clean(visitor) });
  } catch (error) { res.status(500).json({ error: error.message || 'Unable to review this visitor request.' }); }
});

router.patch('/visitors/:id/check-in', async (req, res) => {
  if (!roleAllowed(req, res, ['security'])) return;
  try {
    const visitor = await modelFor('visitors').findById(req.params.id);
    if (!visitor) return res.status(404).json({ error: 'Visitor registration not found.' });
    if (visitor.status !== 'approved') return res.status(409).json({ error: 'Only approved visitors can check in.' });
    const now = new Date().toISOString();
    visitor.status = 'inside'; visitor.checked_in_at = now; visitor.checked_in_by = req.user.id; visitor.checked_in_by_name = req.user.name || 'Security staff'; visitor.updated_at = now;
    if (!await saveTransition(visitor, 'approved', res)) return;
    await notify([visitor.person_to_meet_id], 'Visitor checked in', `${visitor.visitor_full_name} has checked in to meet you.`, String(visitor._id));
    res.json({ data: clean(visitor) });
  } catch (error) { res.status(500).json({ error: error.message || 'Unable to check in this visitor.' }); }
});

router.patch('/visitors/:id/check-out', async (req, res) => {
  if (!roleAllowed(req, res, ['security'])) return;
  try {
    const visitor = await modelFor('visitors').findById(req.params.id);
    if (!visitor) return res.status(404).json({ error: 'Visitor registration not found.' });
    if (visitor.status !== 'inside') return res.status(409).json({ error: 'Only visitors currently inside can check out.' });
    const now = new Date().toISOString();
    visitor.status = 'checked_out'; visitor.checked_out_at = now; visitor.checked_out_by = req.user.id; visitor.checked_out_by_name = req.user.name || 'Security staff'; visitor.updated_at = now;
    if (!await saveTransition(visitor, 'inside', res)) return;
    await notify([visitor.person_to_meet_id], 'Visitor checked out', `${visitor.visitor_full_name} has checked out.`, String(visitor._id));
    res.json({ data: clean(visitor) });
  } catch (error) { res.status(500).json({ error: error.message || 'Unable to check out this visitor.' }); }
});

export default router;
