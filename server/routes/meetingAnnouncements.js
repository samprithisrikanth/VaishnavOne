import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { publishNotification } from '../services/liveNotifications.js';

const router = Router();
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const adminOnly = (req, res, next) => ['campus_admin', 'super_admin'].includes(req.user?.role)
  ? next() : res.status(403).json({ error: 'Only Campus Admin and Super Admin can manage meeting announcements.' });
const individualRecipientRoles = ['staff', 'hod', 'maintenance', 'event_coordinator', 'canteen_staff', 'librarian', 'apollo_caretaker', 'security'];
const text = (value, max = 4000) => String(value || '').trim().slice(0, max);
const clean = (doc) => { const row = doc?.toObject ? doc.toObject() : { ...doc }; if (!row) return row; row.id = String(row._id); delete row._id; delete row.__v; return row; };

router.get('/', asyncRoute(async (req, res) => {
  const role = req.user?.role;
  if (!['campus_admin', 'super_admin', ...individualRecipientRoles].includes(role)) {
    return res.status(403).json({ error: 'You are not allowed to view faculty meeting announcements.' });
  }
  const filters = {};
  if (!['campus_admin', 'super_admin'].includes(role)) {
    const userId = String(req.user?.id || req.user?._id || '');
    const departmentId = String(req.user?.department_id || req.user?.academic_department_id || req.user?.department || '');
    filters.$or = [
      { recipient_ids: userId },
      { recipient_id: userId },
      { meeting_type: 'college_roles' },
      ...(departmentId && ['staff', 'hod'].includes(role) ? [{ meeting_type: 'department', department_id: departmentId, target_roles: role }] : []),
    ];
  }
  const meetings = await modelFor('meeting_announcements').find(filters).sort({ event_date: 1, event_time: 1, created_at: -1 }).limit(500).lean();
  res.json({ data: meetings.map(clean) });
}));
router.get('/recipients', adminOnly, asyncRoute(async (_req, res) => {
  const [departments, staff] = await Promise.all([
    modelFor('departments').find({ is_active: { $ne: false } }).select('name').sort({ name: 1 }).lean(),
    User.find({ role: { $in: individualRecipientRoles }, is_active: { $ne: false } }).select('full_name email role department_id academic_department_id').sort({ role: 1, full_name: 1 }).lean(),
  ]);
  res.json({ data: { departments: departments.map((row) => ({ id: String(row._id), name: row.name })), staff: staff.map((row) => ({ id: String(row._id), name: row.full_name, email: row.email, role: row.role, department_id: String(row.department_id || row.academic_department_id || '') })) } });
}));
router.post('/', adminOnly, asyncRoute(async (req, res) => {
  const body = req.body || {};
  const title = text(body.title, 180), message = text(body.message, 5000), venue = text(body.venue, 180);
  const meetingType = String(body.meeting_type || '');
  const eventDate = String(body.event_date || ''), eventTime = String(body.event_time || '');
  if (!title || !message || !venue || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(eventTime)) return res.status(400).json({ error: 'Complete the meeting title, details, date, time, and venue.' });
  if (!['individual_staff', 'department', 'college_roles'].includes(meetingType)) return res.status(400).json({ error: 'Choose an available meeting audience.' });
  let recipients = [], audience = '', departmentId = null, departmentName = '', recipientId = null, recipientName = '';
  if (meetingType === 'individual_staff') {
    recipientId = String(body.recipient_id || '');
    const staff = await User.findOne({ _id: recipientId, role: { $in: individualRecipientRoles }, is_active: { $ne: false } }).select('full_name role').lean();
    if (!staff) return res.status(400).json({ error: 'Choose an active faculty or non-teaching staff account for this meeting.' });
    recipients = [staff]; audience = 'Individual staff'; recipientName = staff.full_name;
  } else if (meetingType === 'department') {
    departmentId = String(body.department_id || '');
    const department = await modelFor('departments').findById(departmentId).select('name').lean();
    if (!department) return res.status(400).json({ error: 'Choose a valid department.' });
    recipients = await User.find({ role: { $in: ['staff', 'hod'] }, is_active: { $ne: false }, $or: [{ department_id: departmentId }, { academic_department_id: departmentId }] }).select('_id full_name').lean();
    if (!recipients.length) return res.status(409).json({ error: 'There are no active HOD or staff accounts in this department.' });
    audience = 'Department HODs and staff'; departmentName = department.name;
  } else {
    recipients = await User.find({ role: { $ne: 'student' }, is_active: { $ne: false } }).select('_id full_name role').lean();
    audience = 'All college roles except students';
  }
  const now = new Date().toISOString();
  const recipientIds = [...new Set(recipients.map((row) => String(row._id)))];
  const meeting = await modelFor('meeting_announcements').create({ title, message, venue, event_date: eventDate, event_time: eventTime, meeting_type: meetingType, audience, department_id: departmentId, department_name: departmentName, recipient_id: recipientId, recipient_name: recipientName, recipient_ids: recipientIds, target_roles: meetingType === 'college_roles' ? ['all_except_student'] : meetingType === 'department' ? ['hod', 'staff'] : [recipients[0]?.role || 'staff'], created_by: req.user.id, created_by_name: req.user.name || req.user.full_name || 'Campus Admin', created_at: now, updated_at: now });
  const notifications = await modelFor('event_notifications').insertMany(recipientIds.map((user_id) => ({ user_id, title: `Meeting announcement: ${title}`, message: `${audience} · ${eventDate} ${eventTime} · ${venue}`, is_read: false, created_at: now, updated_at: now })));
  notifications.forEach((notification) => publishNotification(String(notification.user_id), clean(notification)));
  res.status(201).json({ data: clean(meeting) });
}));

export default router;
