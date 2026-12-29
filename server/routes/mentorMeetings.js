import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { Meetings, meetingTimes, reserveMeeting, releaseMeeting, sendMeetingNotice, meetingMessage } from '../services/mentorMeetings.js';
import { modelFor } from '../models/Record.js';
import { mentorPeople, meetingPeople } from '../services/mentorPeople.js';

const router = Router();
const Allocation = modelFor('mentor_allocations');
const department = u => String(u.department_id || u.academic_department_id || '');
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const clean = m => { const { _id, ...rest } = m.toObject ? m.toObject() : m; return { ...rest, id: String(_id) }; };
const handle = (res, e) => res.status(e.status || 400).json({ error: e.message });
const open = m => ['scheduled', 'rescheduled'].includes(m.status) && Date.parse(m.ends_at) > Date.now();
function timesFrom(body) {
  const times = meetingTimes(body.date, body.start_time, body.end_time);
  if (!times || Date.parse(times.starts_at) <= Date.now()) fail('Choose a valid future date and time range.');
  return times;
}
async function getOwned(req) {
  if (req.user.role !== 'staff') fail('Only the assigned mentor can manage this meeting.', 403);
  const m = await Meetings.findById(req.params.id).lean();
  if (!m || m.mentor_id !== req.user.id) fail('Meeting not found.', 404);
  if (!open(m)) fail('This meeting is no longer active.', 409);
  return m;
}
async function saveVersion(m, changes) {
  const updated = await Meetings.findOneAndUpdate({ _id: m._id, version: m.version }, { $set: { ...changes, updated_at: new Date().toISOString() }, $inc: { version: 1 } }, { returnDocument: 'after' });
  if (!updated) fail('Meeting changed. Refresh and try again.', 409);
  return updated;
}
router.get('/', async (req, res) => {
  try {
    const u = req.user;
    if (!['staff', 'student', 'hod', 'campus_admin', 'super_admin'].includes(u.role)) fail('Access denied.', 403);
    if (u.role === 'hod' && !department(u)) fail('Department required.', 403);
    const filter = u.role === 'staff' ? { mentor_id: u.id } : u.role === 'student' ? { student_ids: u.id } : u.role === 'hod' ? { department_id: department(u) } : {};
    const rows = await Meetings.find(filter).sort({ starts_at: -1 }).lean();
    const mentees = u.role === 'staff' ? await Allocation.find({ mentor_id: u.id }).lean() : [];
    const people = await mentorPeople([
      ...rows.flatMap(m => [m.mentor_id, ...(m.student_ids || [])]),
      ...mentees.map(a => a.student_id),
    ]);
    const meetings = rows.map(m => {
      const item = clean(meetingPeople(m, people));
      if (u.role === 'student') {
        item.student_ids = [u.id];
        item.attendees = (item.attendees || []).filter(r => r.student_id === u.id);
        item.responses = (item.responses || []).filter(r => r.student_id === u.id);
        item.reschedule_requests = (item.reschedule_requests || []).filter(r => r.student_id === u.id);
        item.attendance = (item.attendance || []).filter(r => r.student_id === u.id);
        delete item.history;
      }
      return item;
    });
    res.json({ data: { meetings, mentees: mentees.map(a => clean({
      ...a,
      student_name: people.get(String(a.student_id))?.full_name || a.student_name || '',
      academic_year: a.academic_year || people.get(String(a.student_id))?.academic_year || '',
    })) } });
  } catch (e) { handle(res, e); }
});
router.post('/', async (req, res) => {
  try {
    const u = req.user, b = req.body || {};
    if (u.role !== 'staff') fail('Only mentors can schedule meetings.', 403);
    const ids = Array.isArray(b.student_ids) ? [...new Set(b.student_ids.map(String))] : [];
    if (!ids.length || !b.academic_year || !String(b.venue || '').trim() || !String(b.agenda || '').trim()) fail('Select mentees and enter the year, venue and agenda.');
    const assigned = await Allocation.find({ mentor_id: u.id, student_id: { $in: ids }, academic_year: b.academic_year }).lean();
    if (assigned.length !== ids.length) fail('Select mentees assigned to you in this academic year.', 403);
    const times = timesFrom(b), id = randomUUID(), token = randomUUID(), now = new Date().toISOString();
    await reserveMeeting(id, token, [u.id, ...ids], times);
    let meeting;
    try {
      meeting = await Meetings.create({ _id: id, mentor_id: u.id, mentor_name: u.name, department_id: assigned[0].department_id, academic_year: b.academic_year, student_ids: ids, attendees: assigned.map(a => ({ student_id: a.student_id, student_name: a.student_name })), ...times, venue: String(b.venue).trim().slice(0, 300), agenda: String(b.agenda).trim().slice(0, 2000), status: 'scheduled', reservation_token: token, version: 1, responses: [], reschedule_requests: [], history: [{ action: 'scheduled', by: u.id, at: now }], created_at: now, updated_at: now });
    } catch (e) { await releaseMeeting(token); throw e; }
    await sendMeetingNotice(ids, 'Mentor meeting scheduled', meetingMessage(meeting), `${id}:scheduled`);
    res.status(201).json({ data: clean(meeting) });
  } catch (e) { handle(res, e); }
});
router.patch('/:id', async (req, res) => {
  try {
    const m = await getOwned(req), b = req.body || {}, u = req.user;
    if (b.action === 'cancel') {
      const updated = await saveVersion(m, { status: 'cancelled', history: [...(m.history || []), { action: 'cancelled', by: u.id, at: new Date().toISOString() }] });
      await releaseMeeting(m.reservation_token);
      await sendMeetingNotice(m.student_ids, 'Mentor meeting cancelled', meetingMessage(m), `${m._id}:cancelled`);
      return res.json({ data: clean(updated) });
    }
    if (b.action !== 'reschedule') fail('Unknown meeting action.');
    const times = timesFrom(b), token = randomUUID();
    await reserveMeeting(String(m._id), token, [m.mentor_id, ...m.student_ids], times);
    let updated;
    try {
      updated = await saveVersion(m, { ...times, venue: String(b.venue || m.venue).trim().slice(0, 300), status: 'rescheduled', reservation_token: token, responses: [], history: [...(m.history || []), { action: 'rescheduled', previous_start: m.starts_at, by: u.id, at: new Date().toISOString() }] });
    } catch (e) { await releaseMeeting(token); throw e; }
    await releaseMeeting(m.reservation_token);
    await sendMeetingNotice(m.student_ids, 'Mentor meeting rescheduled', meetingMessage(updated), `${m._id}:rescheduled:${token}`);
    res.json({ data: clean(updated) });
  } catch (e) { handle(res, e); }
});
router.post('/:id/response', async (req, res) => {
  try {
    const u = req.user, b = req.body || {};
    const m = await Meetings.findById(req.params.id).lean();
    if (u.role !== 'student' || !m?.student_ids.includes(u.id)) fail('Meeting not found.', 404);
    if (!open(m)) fail('Meeting is no longer active.', 409);
    if (b.action === 'acknowledge') {
      const responses = [...(m.responses || []).filter(r => r.student_id !== u.id), { student_id: u.id, status: 'acknowledged', at: new Date().toISOString() }];
      return res.json({ data: clean(await saveVersion(m, { responses })) });
    }
    if (b.action !== 'request_reschedule' || !String(b.reason || '').trim()) fail('Enter a reason for rescheduling.');
    const times = timesFrom(b);
    if ((m.reschedule_requests || []).some(r => r.student_id === u.id && r.status === 'pending')) fail('A rescheduling request is already pending.', 409);
    const request = { id: randomUUID(), student_id: u.id, reason: String(b.reason).trim().slice(0, 1000), ...times, status: 'pending', created_at: new Date().toISOString() };
    const updated = await saveVersion(m, { reschedule_requests: [...(m.reschedule_requests || []), request] });
    await sendMeetingNotice([m.mentor_id], 'Meeting rescheduling requested', `${u.name}: ${request.reason} · ${times.date} ${times.start_time}–${times.end_time}`, request.id);
    res.json({ data: clean(updated) });
  } catch (e) { handle(res, e); }
});
router.post('/:id/review', async (req, res) => {
  try {
    const m = await getOwned(req), b = req.body || {};
    if (!['approve', 'reject'].includes(b.action)) fail('Choose approve or reject.');
    const requests = (m.reschedule_requests || []).map(r => ({ ...r }));
    const request = requests.find(r => r.id === b.request_id && r.status === 'pending');
    if (!request) fail('Pending request not found.', 404);
    request.status = b.action === 'approve' ? 'approved' : 'rejected';
    request.reviewed_by = req.user.id; request.reviewed_at = new Date().toISOString();
    let token;
    const changes = { reschedule_requests: requests };
    if (b.action === 'approve') {
      const times = timesFrom(request);
      token = randomUUID();
      await reserveMeeting(String(m._id), token, [m.mentor_id, ...m.student_ids], times);
      Object.assign(changes, times, { status: 'rescheduled', reservation_token: token, responses: [], history: [...(m.history || []), { action: 'rescheduled', previous_start: m.starts_at, by: req.user.id, at: new Date().toISOString() }] });
    }
    let updated;
    try { updated = await saveVersion(m, changes); } catch (e) { await releaseMeeting(token); throw e; }
    if (token) await releaseMeeting(m.reservation_token);
    await sendMeetingNotice(b.action === 'approve' ? m.student_ids : [request.student_id], `Rescheduling ${request.status}`, meetingMessage(updated), `${request.id}:${request.status}`);
    res.json({ data: clean(updated) });
  } catch (e) { handle(res, e); }
});
export default router;
