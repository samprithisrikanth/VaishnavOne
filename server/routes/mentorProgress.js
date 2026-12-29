import { Router } from 'express';
import { Meetings } from '../services/mentorMeetings.js';
import { modelFor } from '../models/Record.js';
import { mentorPeople, meetingPeople } from '../services/mentorPeople.js';
const Departments = modelFor('departments');
const AcademicDepartments = modelFor('academic_departments');

const router = Router();
const Allocation = modelFor('mentor_allocations');
const Notes = modelFor('mentor_counselling_notes');
const Audit = modelFor('mentor_progress_audit');
const department = u => String(u.department_id || u.academic_department_id || '');
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const clean = m => { const { _id, ...rest } = m.toObject ? m.toObject() : m; return { ...rest, id: String(_id) }; };
const handle = (res, e) => res.status(e.status || 400).json({ error: e.message });
const day = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
async function audit(u, action, m, student, status) {
  const now = new Date().toISOString();
  await Audit.create({ actor_id: u.id, actor_role: u.role, action, meeting_id: String(m._id), student_id: student, mentor_id: m.mentor_id, department_id: m.department_id, status, date: now, created_at: now });
}
async function ownedMeeting(req) {
  if (req.user.role !== 'staff') fail('Only mentors can record attendance or counselling.', 403);
  const m = await Meetings.findById(req.params.id).lean();
  if (!m || m.mentor_id !== req.user.id) fail('Meeting not found.', 404);
  return m;
}
function scope(u, query) {
  const q = {};
  if (u.role === 'hod') {
    if (!department(u)) fail('Department required.', 403);
    q.department_id = department(u);
  } else if (u.role === 'staff') q.mentor_id = u.id;
  else if (u.role === 'student') q.student_ids = u.id;
  else if (!['campus_admin', 'super_admin'].includes(u.role)) fail('Access denied.', 403);
  if (query.department) {
    if (['hod', 'staff', 'student'].includes(u.role)) {
      if (query.department !== department(u)) fail('Department access denied.', 403);
    }
    q.department_id = query.department;
  }
  if (query.year) q.academic_year = query.year;
  if (query.mentor) {
    if (u.role === 'staff' && query.mentor !== u.id) fail('Mentor access denied.', 403);
    q.mentor_id = query.mentor;
  }
  if (query.from || query.to) {
    if ((query.from && !day(query.from)) || (query.to && !day(query.to)) || (query.from && query.to && query.from > query.to)) fail('Choose a valid date range.');
    q.date = {};
    if (query.from) q.date.$gte = query.from;
    if (query.to) q.date.$lte = query.to;
  }
  return q;
}
router.get('/', async (req, res) => {
  try {
    const u = req.user, filter = scope(u, req.query);
    const meetings = await Meetings.find(filter).sort({ date: -1, start_time: -1 }).lean();
    const allocationFilter = {};
    if (u.role === 'hod') allocationFilter.department_id = department(u);
    if (u.role === 'staff') allocationFilter.mentor_id = u.id;
    if (u.role === 'student') allocationFilter.student_id = u.id;
    if (req.query.department) allocationFilter.department_id = req.query.department;
    if (req.query.year) allocationFilter.academic_year = req.query.year;
    if (req.query.mentor) allocationFilter.mentor_id = req.query.mentor;
    const allocations = await Allocation.find(allocationFilter).lean();
    let departmentAnalytics = [];
    if (['campus_admin', 'super_admin'].includes(u.role)) {
      const departments = new Map();
      const group = id => {
        const key = String(id || '');
        if (!departments.has(key)) departments.set(key, { department_id: key, mentees: new Set(), mentors: new Set(), meetings: 0, present: 0, absent: 0, pending_followups: 0 });
        return departments.get(key);
      };
      for (const a of allocations) { const d = group(a.department_id); d.mentees.add(a.student_id); d.mentors.add(a.mentor_id); }
      for (const m of meetings) {
        const d = group(m.department_id);
        if (m.status !== 'cancelled') d.meetings++;
        for (const a of m.attendance || []) {
          if (a.status === 'Present') d.present++;
          if (a.status === 'Absent') d.absent++;
        }
      }
      const ids = [...departments.keys()].filter(Boolean);
      const [primary, academic] = await Promise.all([
        Departments.find({ _id: { $in: ids } }).select('name').lean(),
        AcademicDepartments.find({ _id: { $in: ids } }).select('name').lean(),
      ]);
      const names = new Map([...academic, ...primary].map(d => [String(d._id), d.name]));
      departmentAnalytics = [...departments.values()].map(d => ({
        department_id: d.department_id, department_name: names.get(d.department_id) || d.department_id || 'Unassigned',
        mentees: d.mentees.size, mentors: d.mentors.size, meetings: d.meetings,
        attendance_percent: d.present + d.absent ? Math.round(100 * d.present / (d.present + d.absent)) : null,
        pending_followups: 0,
      }));
    }
    const attendance = meetings.flatMap(m => (m.attendance || []).filter(a => u.role !== 'student' || a.student_id === u.id));
    const present = attendance.filter(a => a.status === 'Present').length;
    const absent = attendance.filter(a => a.status === 'Absent').length;
    const noteFilter = { follow_up_status: 'pending' };
    if (u.role === 'hod') noteFilter.department_id = department(u);
    if (u.role === 'staff') noteFilter.mentor_id = u.id;
    if (u.role === 'student') noteFilter.student_id = u.id;
    if (req.query.department) noteFilter.department_id = req.query.department;
    if (req.query.year) noteFilter.academic_year = req.query.year;
    if (req.query.mentor) noteFilter.mentor_id = req.query.mentor;
    if (filter.date) noteFilter.follow_up_date = filter.date;
    const followups = await Notes.find(noteFilter).select('_id meeting_id mentor_id student_id department_id academic_year follow_up_date follow_up_status').sort({ follow_up_date: 1 }).lean();
    for (const d of departmentAnalytics) d.pending_followups = followups.filter(f => String(f.department_id || '') === d.department_id).length;
    if (req.query.summary === '1' && ['campus_admin', 'super_admin'].includes(u.role)) {
      return res.json({ data: { department_analytics: departmentAnalytics } });
    }
    const followupStudents = await Allocation.find({ student_id: { $in: [...new Set(followups.map(x => x.student_id))] } }).select('student_id student_name').lean();
    const studentNames = new Map(followupStudents.map(x => [x.student_id, x.student_name]));
    const people = await mentorPeople(meetings.flatMap(m => [m.mentor_id, ...(m.student_ids || [])]));
    const safeMeetings = meetings.map(row => meetingPeople(row, people)).map(m => ({
      id: String(m._id), mentor_id: m.mentor_id, mentor_name: m.mentor_name, department_id: m.department_id,
      academic_year: m.academic_year, date: m.date, start_time: m.start_time, end_time: m.end_time, status: m.status,
      attendees: (m.attendees || []).filter(a => u.role !== 'student' || a.student_id === u.id),
      student_ids: u.role === 'student' ? [u.id] : m.student_ids,
      attendance: (m.attendance || []).filter(a => u.role !== 'student' || a.student_id === u.id),
    }));
    const auditFilter = {};
    if (req.query.department) auditFilter.department_id = req.query.department;
    if (req.query.mentor) auditFilter.mentor_id = req.query.mentor;
    if (req.query.from || req.query.to) {
      auditFilter.date = {};
      if (req.query.from) auditFilter.date.$gte = `${req.query.from}T00:00:00.000Z`;
      if (req.query.to) auditFilter.date.$lte = `${req.query.to}T23:59:59.999Z`;
    }
    const audits = u.role === 'super_admin' ? await Audit.find(auditFilter).sort({ date: -1 }).limit(200).lean() : [];
    res.json({ data: {
      stats: { mentees: new Set(allocations.map(a => a.student_id)).size, mentors: new Set(allocations.map(a => a.mentor_id)).size, meetings: meetings.filter(m => m.status !== 'cancelled').length, attendance_percent: present + absent ? Math.round(100 * present / (present + absent)) : null, pending_followups: u.role === 'student' ? 0 : followups.length },
      department_analytics: departmentAnalytics,
      meetings: safeMeetings, followups: u.role === 'student' ? [] : followups.map(x => ({ ...clean(x), student_name: studentNames.get(x.student_id) || x.student_id })), audits: audits.map(clean),
    } });
  } catch (e) { handle(res, e); }
});
router.put('/meetings/:id/attendance', async (req, res) => {
  try {
    const m = await ownedMeeting(req), student = String(req.body.student_id || ''), status = req.body.status;
    if (m.status === 'cancelled' || !m.student_ids.includes(student) || !['Present','Absent','On Leave','Rescheduled'].includes(status)) fail('Choose an attendee and valid attendance status.');
    const attendance = [...(m.attendance || []).filter(a => a.student_id !== student), { student_id: student, status, marked_by: req.user.id, marked_at: new Date().toISOString() }];
    const updated = await Meetings.findOneAndUpdate({ _id: m._id, version: m.version }, { $set: { attendance, updated_at: new Date().toISOString() }, $inc: { version: 1 } }, { returnDocument: 'after' });
    if (!updated) fail('Meeting changed. Refresh and retry.', 409);
    await audit(req.user, 'attendance_marked', m, student, status);
    res.json({ data: clean(updated) });
  } catch (e) { handle(res, e); }
});
router.get('/notes', async (req, res) => {
  try {
    if (req.user.role !== 'staff') fail('Private notes are available only to their author.', 403);
    const filter = { mentor_id: req.user.id };
    if (req.query.student) filter.student_id = req.query.student;
    const notes = await Notes.find(filter).sort({ created_at: -1 }).lean();
    res.json({ data: notes.map(clean) });
  } catch (e) { handle(res, e); }
});
router.post('/meetings/:id/notes', async (req, res) => {
  try {
    const m = await ownedMeeting(req), b = req.body || {}, student = String(b.student_id || '');
    if (!m.student_ids.includes(student)) fail('Student is not an attendee.', 404);
    const note = String(b.note || '').trim();
    const categories = Array.isArray(b.categories) ? [...new Set(b.categories.map(String).map(s => s.trim()).filter(Boolean))].slice(0, 10).map(s => s.slice(0, 80)) : [];
    if (!note || note.length > 5000 || (b.follow_up_date && !day(b.follow_up_date))) fail('Enter a note and valid follow-up date.');
    const row = await Notes.create({ meeting_id: String(m._id), mentor_id: req.user.id, student_id: student, department_id: m.department_id, academic_year: m.academic_year, note, categories, follow_up_date: b.follow_up_date || null, follow_up_status: b.follow_up_date ? 'pending' : 'none' });
    await audit(req.user, 'counselling_record_added', m, student, b.follow_up_date ? 'follow_up_pending' : 'recorded');
    res.status(201).json({ data: clean(row) });
  } catch (e) { handle(res, e); }
});
router.patch('/notes/:id/complete', async (req, res) => {
  try {
    if (req.user.role !== 'staff') fail('Only the author can complete a follow-up.', 403);
    const note = await Notes.findOneAndUpdate({ _id: req.params.id, mentor_id: req.user.id, follow_up_status: 'pending' }, { $set: { follow_up_status: 'completed', completed_at: new Date().toISOString(), updated_at: new Date().toISOString() } }, { returnDocument: 'after' });
    if (!note) fail('Pending follow-up not found.', 404);
    await audit(req.user, 'follow_up_completed', { _id: note.meeting_id, mentor_id: note.mentor_id, department_id: note.department_id }, note.student_id, 'completed');
    res.json({ data: clean(note) });
  } catch (e) { handle(res, e); }
});
export default router;
