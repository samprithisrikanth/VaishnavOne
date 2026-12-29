import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { publishNotification } from '../services/liveNotifications.js';

const router = Router();
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const clean = (doc) => { const row = doc?.toObject ? doc.toObject() : { ...doc }; if (!row) return row; row.id = String(row._id); delete row._id; delete row.__v; return row; };
const text = (value, max = 180) => String(value || '').trim().slice(0, max);
const serviceForRole = (role) => role === 'librarian' ? 'library' : role === 'apollo_caretaker' ? 'apollo_shine' : null;
const feedbackSubmitter = (role, service) => role === 'student' || (service === 'library' && ['staff', 'hod'].includes(role));
const notify = async (userId, title, message) => {
  const now = new Date().toISOString();
  const item = await modelFor('event_notifications').create({ user_id: String(userId), title, message, is_read: false, created_at: now, updated_at: now });
  publishNotification(String(userId), clean(item));
};

router.get('/', asyncRoute(async (req, res) => {
  const requestedService = text(req.query.service, 30);
  if (!['library', 'apollo_shine', 'canteen'].includes(requestedService)) {
    return res.status(400).json({ error: 'Select a valid feedback service.' });
  }
  const assignedService = serviceForRole(req.user.role);
  const filter = assignedService
    ? assignedService === requestedService ? { service: requestedService } : null
    : ['campus_admin', 'super_admin'].includes(req.user.role)
      ? { service: requestedService }
    : ['student', 'staff', 'hod'].includes(req.user.role)
      ? { student_id: req.user.id, service: requestedService }
      : null;
  if (!filter) return res.status(403).json({ error: 'Only students and service managers can access suggestions and feedback.' });
  const rows = await modelFor('service_feedback').find(filter).sort({ created_at: -1 }).limit(500).lean();
  res.json({ data: rows.map(clean) });
}));

router.post('/', asyncRoute(async (req, res) => {
  const service = text(req.body?.service, 30);
  if (!feedbackSubmitter(req.user.role, service)) return res.status(403).json({ error: 'Only students can submit feedback, except Library feedback which is open to students and faculty.' });
  const feedbackType = text(req.body?.feedback_type, 30);
  const title = text(req.body?.title, 140);
  const message = text(req.body?.message, 3000);
  if (!['library', 'apollo_shine', 'canteen'].includes(service) || !['suggestion', 'feedback'].includes(feedbackType) || !title || !message) {
    return res.status(400).json({ error: 'Choose a service and feedback type, then enter a title and message.' });
  }
  const student = await User.findById(req.user.id).select('full_name department_id academic_department_id role').lean();
  const now = new Date().toISOString();
  const record = await modelFor('service_feedback').create({
    service, feedback_type: feedbackType, student_id: req.user.id, student_name: student?.full_name || req.user.name, submitter_role: student?.role || req.user.role,
    ...(service === 'canteen' && req.body?.outlet_id ? { outlet_id: text(req.body.outlet_id, 100), outlet_name: text(req.body.outlet_name, 180) } : {}),
    department_id: String(student?.department_id || student?.academic_department_id || ''), title, message,
    status: 'new', created_at: now, updated_at: now,
  });
  const recipients = service === 'canteen'
    ? await User.find({ role: { $in: ['campus_admin', 'super_admin'] }, is_active: { $ne: false } }).select('_id').lean()
    : await User.find({ role: service === 'library' ? 'librarian' : 'apollo_caretaker', is_active: { $ne: false } }).select('_id').lean();
  for (const recipient of recipients) await notify(recipient._id, `New ${service === 'library' ? 'Library' : 'Apollo Shine'} ${record.submitter_role === 'student' ? 'student' : 'faculty'} ${feedbackType}`, `${record.student_name}: ${title}`);
  res.status(201).json({ data: clean(record) });
}));

router.patch('/:id', asyncRoute(async (req, res) => {
  const service = serviceForRole(req.user.role);
  if (!service) return res.status(403).json({ error: 'Only the service manager can respond to this feedback.' });
  const status = text(req.body?.status, 20);
  const response = text(req.body?.staff_response, 1000);
  if (!['reviewed', 'new'].includes(status)) return res.status(400).json({ error: 'Choose new or reviewed status.' });
  const now = new Date().toISOString();
  const record = await modelFor('service_feedback').findOneAndUpdate(
    { _id: req.params.id, service },
    { $set: { status, staff_response: response, reviewed_by: req.user.id, reviewed_by_name: req.user.name, reviewed_at: now, updated_at: now } },
    { returnDocument: 'after' },
  );
  if (!record) return res.status(404).json({ error: 'Feedback entry not found.' });
  if (response) await notify(record.student_id, `${service === 'library' ? 'Library' : 'Apollo Shine'} feedback update`, `There is a response to “${record.title}”.`);
  res.json({ data: clean(record) });
}));

export default router;
