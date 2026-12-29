import { Router } from 'express';
import { allow } from '../middleware/auth.js';
import { modelFor } from '../models/Record.js';
import User from '../models/User.js';
import { scopeFor } from './data.js';

const router = Router();
const zone = 'Asia/Kolkata';
const count = (name, filter) => modelFor(name).countDocuments(filter);
const rows = (name, filter, fields, sort, limit = 4) =>
  modelFor(name).find(filter).select(fields).sort(sort).limit(limit).lean();

// Resolve the independent, named queries together and retain their field names.
async function queryAll(queries) {
  return Object.fromEntries(await Promise.all(Object.entries(queries).map(async ([key, query]) => [key, await query])));
}

async function facultyOverview(user, date, weekday, dayOrder, now) {
  const department_id = user.department_id || user.academic_department_id || '__no_department__';
  const staff = user.role === 'staff';
  const teaching = { department_id, ...(staff && { created_by: user.id }) };
  const leave = {
    department_id, status: 'pending', applicant_id: { $ne: user.id },
    ...(staff
      ? { current_stage: 'department_staff', applicant_role: 'student', duration_days: { $lte: 2 } }
      : { current_stage: { $in: ['hod', 'campus_admin'] }, $or: [{ applicant_role: { $ne: 'student' } }, { duration_days: { $gt: 2 } }] }),
  };
  const visitors = staff ? { person_to_meet_id: user.id } : { $or: [{ person_to_meet_id: user.id }, { department_id }] };
  const coverage = staff ? { $or: [{ requester_id: user.id }, { substitute_id: user.id }, { candidate_ids: user.id }] } : { department_id };
  const assignments = { ...teaching, status: { $nin: ['deleted', 'cancelled'] }, due_at: { $gte: now } };
  const { sessions, covers, ...metrics } = await queryAll({
    sessions: rows('academic_timetables', {
      ...teaching, status: { $nin: ['deleted', 'cancelled'] },
      $or: [{ weekday, day_order: null }, ...(dayOrder ? [{ day_order: dayOrder }] : [])],
    }, 'course academic_year section venue start_time end_time period_start period_end created_by_name', { period_start: 1, start_time: 1 }, 800),
    tasks: rows('academic_assignments', assignments, 'title course due_at', { due_at: 1 }),
    taskCount: count('academic_assignments', assignments),
    studentLeaves: count('leave_applications', { ...leave, applicant_role: 'student' }),
    staffLeaves: staff ? 0 : count('leave_applications', { ...leave, applicant_role: 'staff' }),
    visits: count('visitors', { ...visitors, status: 'pending_approval' }),
    halls: count('hall_bookings', { ...scopeFor(user, 'hall_bookings'), status: 'pending' }),
    passes: count('gate_pass_requests', { ...scopeFor(user, 'gate_pass_requests'), status: 'pending' }),
    medical: staff ? count('medical_requests', { department_id, status: 'PENDING_STAFF_APPROVAL' }) : 0,
    substitutions: rows('substitute_requests', coverage, 'subject absence_date period status', { updated_at: -1, created_at: -1 }),
    // A timetable can recur. A substitute only covers the specific absence date.
    covers: rows('substitute_requests', { ...coverage, absence_date: date, status: 'accepted' },
      'timetable_id substitute_id substitute_name subject academic_year section period', { period: 1 }, 800),
    substitutePending: count('substitute_requests', {
      ...(staff ? { candidate_ids: user.id } : { department_id }), status: 'pending', absence_date: { $gte: date },
    }),
  });
  const replacements = new Map(covers.map(row => [row.timetable_id, row]));
  const classes = sessions.map(row => ({ ...row, cover: replacements.get(row._id)?.substitute_name }));
  if (staff) {
    for (const row of covers) {
      if (row.substitute_id !== user.id || classes.some(item => item._id === row.timetable_id)) continue;
      const [period_start, period_end] = String(row.period).split('-').map(Number);
      classes.push({ _id: row._id, course: row.subject, academic_year: row.academic_year,
        section: row.section, period_start, period_end, covering: true });
    }
    classes.sort((a, b) => (a.period_start || 0) - (b.period_start || 0));
  }
  return { classes, ...metrics };
}

async function campusOverview(user, date, time) {
  const campus = user.role === 'campus_admin';
  const active = { is_active: true };
  const upcoming = field => ({
    status: 'approved',
    $or: [{ [field]: { $gt: date } }, { [field]: date, end_time: { $gt: time } },
      { [field]: date, end_time: { $in: [null, ''] } }],
  });
  const permissions = async name => {
    if (!campus) return {};
    const config = await modelFor(name).findOne({ setting_key: 'platform' }).select('settings').lean();
    return config?.settings?.campus_admin_permissions ?? {};
  };
  const [eventsPolicy, roomsPolicy] = await Promise.all([permissions('event_management_settings'), permissions('classroom_settings')]);
  const canViewEvents = eventsPolicy.view_all !== false;
  const canReviewEvents = canViewEvents && eventsPolicy.review_events !== false;
  const canViewRooms = roomsPolicy.view_all !== false;
  const { events, bookings, allocations, changes, ...metrics } = await queryAll({
    events: canViewEvents ? rows('events', upcoming('event_date'), 'title event_date start_time venue_id', { event_date: 1, start_time: 1 }) : [],
    bookings: rows('hall_bookings', upcoming('booking_date'), 'event_name event_title booking_date start_time hall_id', { booking_date: 1, start_time: 1 }),
    halls: count('hall_bookings', { status: 'pending' }),
    proposals: canReviewEvents ? count('events', { status: { $in: ['pending_admin', 'pending_hod'] } }) : null,
    allocations: canViewRooms ? count('classroom_allocations', { status: 'pending', requested_by: { $ne: null } }) : 0,
    changes: canViewRooms && roomsPolicy.review_requests !== false ? count('classroom_change_requests', { status: 'pending' }) : 0,
    visits: count('visitors', { status: 'pending_approval' }),
    // Admins have reporting access only. Never include individual leave or substitution records.
    leaves: count('leave_applications', { status: 'pending' }),
    library: count(campus ? 'library_announcements' : 'library_donations', { status: 'pending' }),
    ...(campus ? {
      coverPending: count('substitute_requests', { status: 'pending', absence_date: { $gte: date } }),
      covered: count('substitute_requests', { status: 'accepted', absence_date: date }),
      medicalReviews: count('medical_announcements', { approval_status: 'pending' }),
    } : {
      students: User.countDocuments({ ...active, role: 'student' }),
      staff: User.countDocuments({ ...active, role: { $in: ['staff', 'hod'] } }),
      departments: count('departments', { is_active: { $ne: false } }),
      scholarships: count('scholarships', { status: 'pending' }),
    }),
  });
  const ids = [...events.map(e => e.venue_id), ...bookings.map(b => b.hall_id)].filter(Boolean);
  const venues = await modelFor('campus_halls').find({ _id: { $in: ids } }).select('name').lean();
  const names = new Map(venues.map(v => [v._id, v.name]));
  const agenda = [
    ...events.map(e => ({ id: e._id, title: e.title, day: e.event_date, time: e.start_time, venue: names.get(e.venue_id), type: 'events' })),
    ...bookings.map(b => ({ id: b._id, title: b.event_name || b.event_title, day: b.booking_date, time: b.start_time, venue: names.get(b.hall_id), type: 'hall-booking' })),
  ].sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
  return { agenda, canViewEvents, rooms: canViewRooms ? allocations + changes : null, ...metrics };
}

router.get('/', allow('staff', 'hod', 'campus_admin', 'super_admin'), async (req, res, next) => {
  try {
    const now = new Date();
    const date = now.toLocaleDateString('sv-SE', { timeZone: zone });
    const weekday = now.toLocaleDateString('en-US', { timeZone: zone, weekday: 'long' });
    const time = now.toLocaleTimeString('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' });
    // No rotation calendar is stored. Use Mon–Sat as a suggestion and allow a local override.
    const dayOrder = Number(req.query.order ?? new Date(date).getUTCDay());
    if (!Number.isInteger(dayOrder) || dayOrder < 0 || dayOrder > 6) return res.status(400).json({ error: 'Invalid day order.' });
    const user = req.user;
    const admin = ['campus_admin', 'super_admin'].includes(user.role);
    const scope = name => scopeFor(user, name);
    const [overview, notices, notifications, complaints, openComplaints] = await Promise.all([
      admin ? campusOverview(user, date, time) : facultyOverview(user, date, weekday, dayOrder, now.toISOString()),
      rows('official_information', { ...scope('official_information'), status: { $in: ['published', null] } },
        'title published_at created_at audience author_name', { created_at: -1 }),
      rows('event_notifications', scope('event_notifications'), 'title message is_read created_at', { created_at: -1 }),
      rows('complaints', scope('complaints'), 'code title status updated_at', { updated_at: -1 }),
      count('complaints', { ...scope('complaints'), status: { $nin: ['Resolved', 'Rejected', 'Closed'] } }),
    ]);
    res.set('Cache-Control', 'private, no-store').json({
      date, time, dayOrder, ...overview, notices, notifications, complaints, openComplaints,
    });
  } catch (error) { next(error); }
});

export default router;
