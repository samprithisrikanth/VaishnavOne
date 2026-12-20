import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';

const router = Router();
const M = modelFor;
const adminRoles = ['campus_admin', 'super_admin'];
const defaultSettings = {
  min_notice_hours: 0,
  max_event_capacity: 5000,
  notify_admins_on_submission: true,
  notify_students_on_publish: true,
  notify_registrants_on_reschedule: true,
  campus_admin_permissions: { view_all: true, review_events: true, manage_events: true, manage_notifications: true, view_analytics: true },
};
const ensure = (condition, message, status = 400) => {
  if (!condition) throw Object.assign(new Error(message), { status });
};
const clean = (doc) => {
  const row = doc?.toObject ? doc.toObject() : { ...doc };
  if (row?._id != null) { row.id = String(row._id); delete row._id; }
  delete row?.__v;
  return row;
};
const departmentFor = (user) => user.department_id || user.academic_department_id || null;
async function settings() {
  const row = await M('event_management_settings').findOne({ setting_key: 'platform' }).lean();
  return { ...defaultSettings, ...(row?.settings || {}), campus_admin_permissions: { ...defaultSettings.campus_admin_permissions, ...(row?.settings?.campus_admin_permissions || {}) } };
}
async function permission(user, key) {
  ensure(adminRoles.includes(user.role), 'Administrator access required.', 403);
  if (user.role === 'campus_admin') ensure((await settings()).campus_admin_permissions[key] !== false, 'Super Admin has not granted this event management permission.', 403);
}
async function audit(user, action, eventId, summary, metadata = {}) {
  await M('event_activity_logs').create({ actor_id: user.id, actor_name: user.full_name || user.name || user.email, actor_role: user.role, action, event_id: eventId ? String(eventId) : null, summary, metadata, created_at: new Date().toISOString() });
}
async function notify(userIds, title, message, eventId = null) {
  const ids = [...new Set(userIds.map(String))];
  if (!ids.length) return;
  const now = new Date().toISOString();
  await M('event_notifications').insertMany(ids.map((user_id) => ({ user_id, event_id: eventId ? String(eventId) : null, title, message, is_read: false, created_at: now })));
}
function eventConflict(event, date, start, end, excludedId) {
  return M('events').findOne({ _id: { $ne: excludedId }, venue_id: event.venue_id, event_date: date, status: { $in: ['approved', 'pending_hod', 'pending_admin'] }, start_time: { $lt: end }, end_time: { $gt: start } }).lean();
}

router.get('/workspace', async (req, res, next) => {
  try {
    ensure(adminRoles.includes(req.user.role), 'Administrator access required.', 403);
    if (req.user.role === 'campus_admin') await permission(req.user, 'view_all');
    const [events, halls, departments, registrations, feedback, approvals, setting, logs] = await Promise.all([
      M('events').find({}).sort({ event_date: 1, start_time: 1 }).lean(),
      M('campus_halls').find({}).sort({ name: 1 }).lean(),
      M('departments').find({}).select('name code').lean(),
      M('event_registrations').find({}).select('event_id status attendance_status attended_at').lean(),
      M('event_feedback').find({}).select('event_id rating comments submitted_at').lean(),
      M('event_approvals').find({}).sort({ reviewed_at: -1 }).limit(500).lean(),
      settings(),
      req.user.role === 'super_admin' ? M('event_activity_logs').find({}).sort({ created_at: -1 }).limit(200).lean() : Promise.resolve([]),
    ]);
    const canAnalytics = req.user.role === 'super_admin' || setting.campus_admin_permissions?.view_analytics !== false;
    const reviewerIds = [...new Set(approvals.map((row) => String(row.reviewer_id || '')))].filter(Boolean);
    const reviewers = await User.find({ _id: { $in: reviewerIds } }).select('full_name role').lean();
    const reviewerMap = new Map(reviewers.map((row) => [String(row._id), { name: row.full_name, role: row.role }]));
    const deptMap = new Map(departments.map((row) => [String(row._id), row.name]));
    const hallMap = new Map(halls.map((row) => [String(row._id), row.name]));
    const registrationStats = new Map();
    for (const row of registrations) {
      const stat = registrationStats.get(row.event_id) || { registrations: 0, attendance: 0 };
      if (row.status !== 'cancelled') stat.registrations += 1;
      if (row.attendance_status === 'present') stat.attendance += 1;
      registrationStats.set(row.event_id, stat);
    }
    const feedbackStats = new Map();
    for (const row of feedback) {
      const stat = feedbackStats.get(row.event_id) || { count: 0, ratingTotal: 0, comments: [] };
      stat.count += 1; stat.ratingTotal += Number(row.rating || 0);
      if (row.comments) stat.comments.push({ comment: row.comments, submitted_at: row.submitted_at });
      feedbackStats.set(row.event_id, stat);
    }
    const enrichedEvents = events.map((row) => {
      const reg = registrationStats.get(String(row._id)) || { registrations: 0, attendance: 0 };
      const fb = feedbackStats.get(String(row._id)) || { count: 0, ratingTotal: 0, comments: [] };
      return { ...clean(row), department_name: row.department_scope === 'all' ? 'All departments' : (deptMap.get(String(row.department_id)) || 'College-wide'), venue_name: hallMap.get(String(row.venue_id)) || 'Venue unavailable', ...(canAnalytics ? { registrations: reg.registrations, attendance: reg.attendance, feedback_count: fb.count, average_rating: fb.count ? Number((fb.ratingTotal / fb.count).toFixed(2)) : 0, feedback_comments: fb.comments.slice(-5) } : {}) };
    });
    const published = enrichedEvents.filter((row) => row.status === 'approved');
    const campusStats = {
      events: enrichedEvents.length,
      pending: enrichedEvents.filter((row) => ['pending_hod', 'pending_admin'].includes(row.status)).length,
      registrations: registrations.filter((row) => row.status !== 'cancelled').length,
      attendance: registrations.filter((row) => row.attendance_status === 'present').length,
      feedback: feedback.length,
      average_rating: feedback.length ? Number((feedback.reduce((sum, row) => sum + Number(row.rating || 0), 0) / feedback.length).toFixed(2)) : 0,
      published: published.length,
    };
    const today = new Date();
    const weekStart = new Date(today); weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7)); weekStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const within = (value, from) => { const date = new Date(value || ''); return Number.isFinite(date.getTime()) && date >= from && date <= today; };
    const periodReports = {
      weekly: { events: enrichedEvents.filter((row) => within(row.event_date, weekStart)).length, registrations: registrations.filter((row) => within(row.registered_at, weekStart) && row.status !== 'cancelled').length, attendance: registrations.filter((row) => within(row.attended_at, weekStart) && row.attendance_status === 'present').length },
      monthly: { events: enrichedEvents.filter((row) => within(row.event_date, monthStart)).length, registrations: registrations.filter((row) => within(row.registered_at, monthStart) && row.status !== 'cancelled').length, attendance: registrations.filter((row) => within(row.attended_at, monthStart) && row.attendance_status === 'present').length },
    };
    const departmentStats = departments.map((department) => {
      const deptEvents = enrichedEvents.filter((row) => String(row.department_id || '') === String(department._id));
      return { id: String(department._id), name: department.name, events: deptEvents.length, registrations: deptEvents.reduce((sum, row) => sum + Number(row.registrations || 0), 0), attendance: deptEvents.reduce((sum, row) => sum + Number(row.attendance || 0), 0) };
    });
    res.json({ data: { events: enrichedEvents, halls: halls.map(clean), departments: departments.map((row) => ({ id: String(row._id), name: row.name, code: row.code })), approvals: approvals.map((row) => ({ ...clean(row), reviewer_name: reviewerMap.get(String(row.reviewer_id))?.name || 'Administrator', reviewer_role: reviewerMap.get(String(row.reviewer_id))?.role || 'admin' })), stats: canAnalytics ? campusStats : null, period_reports: canAnalytics ? periodReports : null, department_stats: canAnalytics ? departmentStats : null, can_analytics: canAnalytics, settings: setting, audit_logs: logs.map(clean) } });
  } catch (error) { next(error); }
});

router.patch('/events/:id', async (req, res, next) => {
  try {
    const user = req.user;
    await permission(user, 'manage_events');
    const event = await M('events').findById(req.params.id);
    ensure(event, 'Event not found.', 404);
    const action = String(req.body?.action || '');
    const now = new Date().toISOString();
    if (action === 'cancel') {
      const reason = String(req.body?.reason || '').trim();
      ensure(reason, 'Enter a cancellation reason.');
      ensure(event.status !== 'cancelled', 'This event is already cancelled.');
      event.status = 'cancelled'; event.approval_status = 'cancelled'; event.published = false; event.cancellation_reason = reason; event.cancelled_by = user.id; event.cancelled_at = now; event.updated_at = now;
      await event.save();
      const registrations = await M('event_registrations').find({ event_id: String(event._id), status: { $ne: 'cancelled' } }).select('student_id').lean();
      await notify([event.created_by, ...registrations.map((row) => row.student_id)].filter(Boolean), 'Event cancelled', `${event.title} was cancelled. Reason: ${reason}`, event._id);
      await audit(user, 'event_cancelled', event._id, `Cancelled ${event.title}`, { reason });
    } else if (action === 'reschedule') {
      const date = String(req.body?.event_date || ''), start = String(req.body?.start_time || ''), end = String(req.body?.end_time || ''), venueId = String(req.body?.venue_id || event.venue_id || '');
      ensure(/^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && end > start, 'Enter a valid future date, time and venue.');
      ensure(new Date(`${date}T${start}:00+05:30`) > new Date(), 'The new event time must be in the future.');
      const hall = await M('campus_halls').findById(venueId).lean();
      ensure(hall && hall.is_active !== false, 'Choose an active venue.');
      ensure(Number(event.capacity || 0) <= Number(hall.capacity || 0), `Venue capacity is ${hall.capacity}.`);
      event.venue_id = venueId;
      ensure(!(await eventConflict(event, date, start, end, String(event._id))), 'This venue has an event conflict in the selected time slot.');
      const bookingConflict = await M('hall_bookings').findOne({ hall_id: venueId, booking_date: date, status: { $in: ['approved', 'pending'] }, start_time: { $lt: end }, end_time: { $gt: start } }).lean();
      ensure(!bookingConflict, 'This venue has an approved hall booking in the selected time slot.');
      event.event_date = date; event.start_time = start; event.end_time = end; event.updated_at = now;
      await event.save();
      const setting = await settings();
      if (setting.notify_registrants_on_reschedule) {
        const registrations = await M('event_registrations').find({ event_id: String(event._id), status: { $ne: 'cancelled' } }).select('student_id').lean();
        await notify([event.created_by, ...registrations.map((row) => row.student_id)].filter(Boolean), 'Event rescheduled', `${event.title} is now scheduled for ${date}, ${start}–${end} at ${hall.name}.`, event._id);
      }
      await audit(user, 'event_rescheduled', event._id, `Rescheduled ${event.title}`, { event_date: date, start_time: start, end_time: end, venue_id: venueId });
    } else throw Object.assign(new Error('Choose cancel or reschedule.'), { status: 400 });
    res.json({ data: clean(event) });
  } catch (error) { next(error); }
});

router.post('/notifications', async (req, res, next) => {
  try {
    const user = req.user;
    await permission(user, 'manage_notifications');
    const title = String(req.body?.title || '').trim().slice(0, 120), message = String(req.body?.message || '').trim().slice(0, 2000);
    ensure(title && message, 'Enter a notification title and message.');
    const departmentId = req.body?.department_id ? String(req.body.department_id) : null;
    const audienceQuery = { role: 'student', is_active: true, ...(departmentId ? { $or: [{ department_id: departmentId }, { academic_department_id: departmentId }] } : {}) };
    const students = await User.find(audienceQuery).select('_id').lean();
    ensure(students.length, 'No active students match the selected audience.');
    const eventId = req.body?.event_id ? String(req.body.event_id) : null;
    if (eventId) ensure(await M('events').exists({ _id: eventId }), 'Event not found.', 404);
    await notify(students.map((row) => row._id), title, message, eventId);
    await audit(user, 'event_notification_sent', eventId, `Sent event notification to ${students.length} students`, { title, department_id: departmentId, recipient_count: students.length });
    res.status(201).json({ data: { sent: students.length } });
  } catch (error) { next(error); }
});

router.put('/settings', async (req, res, next) => {
  try {
    ensure(req.user.role === 'super_admin', 'Only Super Admin can configure platform event settings.', 403);
    const nextSettings = req.body?.settings || {};
    const merged = { ...defaultSettings, ...(await settings()), ...nextSettings, campus_admin_permissions: { ...defaultSettings.campus_admin_permissions, ...(nextSettings.campus_admin_permissions || {}) } };
    merged.min_notice_hours = Math.max(0, Math.min(720, Number(merged.min_notice_hours) || 0));
    merged.max_event_capacity = Math.max(1, Math.min(100000, Number(merged.max_event_capacity) || 5000));
    for (const key of Object.keys(defaultSettings.campus_admin_permissions)) merged.campus_admin_permissions[key] = merged.campus_admin_permissions[key] !== false;
    const now = new Date().toISOString();
    await M('event_management_settings').updateOne({ setting_key: 'platform' }, { $set: { settings: merged, updated_by: req.user.id, updated_at: now }, $setOnInsert: { setting_key: 'platform', created_at: now } }, { upsert: true });
    await audit(req.user, 'event_settings_updated', null, 'Updated global event management settings', { settings: merged });
    res.json({ data: merged });
  } catch (error) { next(error); }
});

export default router;
