import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import meetingRoutes from './mentorMeetings.js';
import progressRoutes from './mentorProgress.js';
import { academicYearNumber, planMentorDistribution } from '../services/mentorDistribution.js';

const router = Router();
router.use('/meetings', meetingRoutes);
router.use('/progress', progressRoutes);
const Allocation = modelFor('mentor_allocations');
const Settings = modelFor('mentor_settings');
const department = (u) => String(u.department_id || u.academic_department_id || '');
const yearNumber = academicYearNumber;
const clean = (row) => { const { _id, ...rest } = row.toObject ? row.toObject() : row; return { ...rest, id: String(_id) }; };
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const userFields = '_id full_name email role department_id academic_department_id academic_year register_number';
const userView = (u) => ({ id: String(u._id), name: u.full_name, email: u.email, department_id: department(u), academic_year: u.academic_year, register_number: u.register_number });
const settings = async () => ({
  max_mentees: 45,
  distribution: 'equal',
  ...((await Settings.findOne({ key: 'platform' }).lean()) || {}),
});
function scope(user, requested) {
  if (['super_admin', 'campus_admin'].includes(user.role)) return requested ? { $or: [{ department_id: requested }, { academic_department_id: requested }] } : {};
  const id = department(user);
  if (!id) fail('Your account has no department.', 403);
  if (requested && requested !== id) fail('Department access denied.', 403);
  return { $or: [{ department_id: id }, { academic_department_id: id }] };
}
function handle(res, error) { res.status(error.status || 400).json({ error: error.message }); }
router.get('/workspace', async (req, res) => {
  try {
    const u = req.user;
    if (!['super_admin', 'campus_admin', 'hod', 'staff', 'student'].includes(u.role)) fail('Access denied.', 403);
    const manager = ['super_admin', 'campus_admin', 'hod'].includes(u.role);
    const filter = manager ? (u.role === 'hod' ? { department_id: department(u) } : {}) : u.role === 'staff' ? { mentor_id: u.id } : { student_id: u.id };
    const allocations = u.role === 'hod' && req.query.include_allocations !== '1'
      ? [] : await Allocation.find(filter).lean();
    const users = manager
      ? await User.find({ ...scope(u), role: { $in: ['staff', 'student'] }, is_active: { $ne: false } }).select(userFields).sort({ full_name: 1 }).lean()
      : await User.find({ _id: { $in: [...new Set([u.id, ...allocations.flatMap(a => [a.student_id, a.mentor_id])].filter(Boolean))] } }).select(userFields).lean();
    const people = new Map(users.map(person => [String(person._id), person]));
    const enriched = allocations.map(row => {
      const allocation = clean(row);
      const student = people.get(allocation.student_id), mentor = people.get(allocation.mentor_id);
      return {
        ...allocation,
        student_name: student?.full_name || allocation.student_name || '',
        mentor_name: mentor?.full_name || allocation.mentor_name || '',
        academic_year: student?.academic_year || allocation.academic_year || '',
      };
    });
    res.json({ data: { allocations: enriched, staff: users.filter(x => x.role === 'staff').map(userView), students: users.filter(x => x.role === 'student').map(userView), settings: await settings(), department_id: department(u) } });
  } catch (e) { handle(res, e); }
});
router.get('/allocations', async (req, res) => {
  try {
    const u = req.user;
    if (u.role !== 'hod') fail('Only HOD can view department allocations here.', 403);
    const year = Number(req.query.year);
    if (![1, 2, 3].includes(year)) fail('Select year I, II or III.');
    scope(u);
    const rows = (await Allocation.find({ department_id: department(u) }).lean())
      .filter(a => yearNumber(a.academic_year) === year);
    const users = await User.find({ _id: { $in: rows.flatMap(a => [a.student_id, a.mentor_id]) } }).select(userFields).lean();
    const names = new Map(users.map(p => [String(p._id), p.full_name]));
    res.json({ data: rows.map(a => ({ ...clean(a), student_name: names.get(a.student_id) || a.student_name, mentor_name: names.get(a.mentor_id) || a.mentor_name })) });
  } catch (e) { handle(res, e); }
});
router.put('/settings', async (req, res) => {
  try {
    if (req.user.role !== 'super_admin') fail('Only Super Admin can change allocation rules.', 403);
    const max = Number(req.body.max_mentees), distribution = req.body.distribution;
    if (!Number.isInteger(max) || max < 1 || max > 500 || !['equal', 'capacity'].includes(distribution)) fail('Enter a valid capacity and distribution rule.');
    const result = await Settings.findOneAndUpdate({ key: 'platform' }, { $set: { max_mentees: max, distribution, updated_by: req.user.id, updated_at: new Date().toISOString() } }, { upsert: true, returnDocument: 'after' });
    res.json({ data: clean(result) });
  } catch (e) { handle(res, e); }
});
async function assign(student, mentor, actor, max, replace = false) {
  const studentId = String(student._id), mentorId = String(mentor._id);
  const existing = await Allocation.findOne({ student_id: studentId });
  if (existing?.mentor_id === mentorId) return clean(existing);
  if (existing && !replace) fail('Student already has an active mentor.', 409);
  const now = new Date().toISOString();
  const history = { previous_mentor_id: existing?.mentor_id || null, mentor_id: mentorId, updated_by: actor.id, date: now };
  for (let slot = 1; slot <= max; slot++) {
    try {
      if (existing) {
        const updated = await Allocation.findOneAndUpdate({ _id: existing._id, mentor_id: existing.mentor_id }, { $set: { mentor_id: mentorId, mentor_name: mentor.full_name, slot, updated_by: actor.id, updated_at: now }, $push: { history } }, { returnDocument: 'after' });
        if (!updated) fail('Allocation changed. Refresh and retry.', 409);
        return clean(updated);
      }
      return clean(await Allocation.create({ student_id: studentId, student_name: student.full_name, mentor_id: mentorId, mentor_name: mentor.full_name, department_id: department(student), academic_year: student.academic_year, status: 'active', slot, updated_by: actor.id, history: [history], created_at: now, updated_at: now }));
    } catch (e) { if (e.code !== 11000) throw e; }
  }
  fail('Mentor capacity is full or the student is already assigned.', 409);
}
async function resolvePair(u, studentId, mentorId) {
  if (u.role !== 'hod') fail('Only HOD can allocate students.', 403);
  const filter = scope(u);
  const [student, mentor] = await Promise.all([
    User.findOne({ _id: studentId, role: 'student', is_active: true, ...filter }).lean(),
    User.findOne({ _id: mentorId, role: 'staff', is_active: true, ...filter }).lean(),
  ]);
  if (!student || !mentor) fail('Select a student and staff mentor from your department.', 404);
  return [student, mentor];
}
router.post('/assign', async (req, res) => {
  try {
    const [student, mentor] = await resolvePair(req.user, req.body.student_id, req.body.mentor_id);
    res.json({ data: await assign(student, mentor, req.user, (await settings()).max_mentees, req.body.replace === true) });
  } catch (e) { handle(res, e); }
});
router.post('/distribute', async (req, res) => {
  try {
    const u = req.user;
    if (u.role !== 'hod') fail('Only HOD can distribute students.', 403);
    const config = await settings(), filter = scope(u);
    const ids = Array.isArray(req.body.mentor_ids) ? [...new Set(req.body.mentor_ids.map(String))] : [];
    const mentors = await User.find({ _id: { $in: ids }, role: 'staff', is_active: true, ...filter }).sort({ full_name: 1 }).lean();
    if (!ids.length || mentors.length !== ids.length) fail('Select valid department mentors.');
    const students = (await User.find({ role: 'student', is_active: true, ...filter }).sort({ register_number: 1, full_name: 1 }).lean()).filter(s => !req.body.year || yearNumber(s.academic_year) === Number(req.body.year));
    const assigned = new Set((await Allocation.find({ department_id: department(u) }).select('student_id').lean()).map(x => x.student_id));
    const counts = await Promise.all(mentors.map(m => Allocation.countDocuments({ mentor_id: String(m._id) })));
    const results = [];
    for (const student of students.filter(s => !assigned.has(String(s._id)))) {
      const choices = mentors.map((m, i) => ({ m, i })).filter(x => counts[x.i] < config.max_mentees);
      if (!choices.length) break;
      if (config.distribution === 'equal') choices.sort((a, b) => counts[a.i] - counts[b.i]);
      const choice = choices[0]; results.push(await assign(student, choice.m, u, config.max_mentees)); counts[choice.i]++;
    }
    res.json({ data: results, unassigned: students.filter(s => !assigned.has(String(s._id))).length - results.length });
  } catch (e) { handle(res, e); }
});
router.post('/auto-assign-15', async (req, res) => {
  try {
    const actor = req.user;
    if (!['super_admin', 'hod'].includes(actor.role)) fail('Only Super Admin or HOD can run automatic allocation.', 403);
    const departmentScope = actor.role === 'hod' ? scope(actor) : {};
    const config = await settings();
    if (config.max_mentees < 15) fail('The configured mentor capacity is below 15. Update allocation rules first.', 409);
    const users = await User.find({ ...departmentScope, role: { $in: ['staff', 'student'] }, is_active: { $ne: false } })
      .select(userFields).lean();
    const staff = users.filter(u => u.role === 'staff');
    const students = users.filter(u => u.role === 'student');
    const ids = users.map(u => String(u._id));
    const existing = await Allocation.find({ $or: [{ student_id: { $in: ids } }, { mentor_id: { $in: ids } }] }).lean();
    const years = new Map(students.map(s => [String(s._id), s.academic_year]));
    const plan = planMentorDistribution(staff, students, existing.map(a => ({
      ...a, academic_year: a.academic_year || years.get(String(a.student_id)),
    })));
    let added = 0, skipped = 0;
    const addedByMentor = new Map();
    for (const { student, mentor } of plan.pairs) {
      try {
        // A concurrent run or manual assignment may have reserved this student.
        if (await Allocation.exists({ student_id: String(student._id) })) { skipped++; continue; }
        await assign(student, mentor, actor, 15);
        added++;
        const id = String(mentor._id);
        addedByMentor.set(id, (addedByMentor.get(id) || 0) + 1);
      } catch (e) {
        if (e.status === 409 || e.code === 11000) { skipped++; continue; }
        throw e;
      }
    }
    res.json({ data: {
      added, skipped,
      mentors: plan.summaries.map(s => ({
        id: String(s.mentor._id), name: s.mentor.full_name, existing: s.existing,
        added: addedByMentor.get(String(s.mentor._id)) || 0,
        shortfall: Math.max(0, 15 - s.existing - (addedByMentor.get(String(s.mentor._id)) || 0)),
      })),
      staffWithoutDepartment: staff.filter(s => !department(s)).length,
    } });
  } catch (e) { handle(res, e); }
});
router.post('/reassign-15', async (req, res) => {
  try {
    const actor = req.user;
    if (!['hod', 'super_admin'].includes(actor.role)) fail('Only HOD or Super Admin can reassign mentors.', 403);
    if (req.body.confirm !== true) fail('Confirm replacement of existing allocations.');
    const filter = actor.role === 'hod' ? scope(actor) : {};
    if ((await settings()).max_mentees < 15) fail('Mentor capacity must be at least 15.', 409);
    const users = await User.find({ ...filter, role: { $in: ['staff', 'student'] }, is_active: { $ne: false } })
      .select(userFields).lean();
    const staff = users.filter(u => u.role === 'staff'), students = users.filter(u => u.role === 'student');
    const allocationFilter = actor.role === 'hod' ? { department_id: department(actor) } : {};
    const previous = await Allocation.find(allocationFilter).lean();
    const outside = actor.role === 'hod'
      ? await Allocation.find({ department_id: { $ne: department(actor) }, student_id: { $in: students.map(s => String(s._id)) } }).lean()
      : [];
    const plan = planMentorDistribution(staff, students, outside);
    if (!plan.pairs.length) fail('No eligible students and mentors found. Existing allocations were kept.', 409);
    const history = new Map(previous.map(a => [String(a.student_id), a]));
    await Allocation.deleteMany(allocationFilter);
    let count = 0;
    for (const { student, mentor } of plan.pairs) {
      const created = await assign(student, mentor, actor, 15);
      const old = history.get(String(student._id));
      if (old) await Allocation.updateOne({ _id: created.id }, { $set: {
        history: [...(old.history || []), { previous_mentor_id: old.mentor_id, mentor_id: String(mentor._id), updated_by: actor.id, date: new Date().toISOString() }],
      } });
      count++;
    }
    res.json({ data: { count, removed: previous.length } });
  } catch (e) { handle(res, e); }
});
router.post('/replace-mentor', async (req, res) => {
  try {
    const u = req.user;
    if (u.role !== 'hod') fail('Only HOD can replace mentors.', 403);
    const filter = scope(u);
    const mentors = await User.find({ _id: { $in: [String(req.body.previous_mentor_id), String(req.body.mentor_id)] }, role: 'staff', is_active: true, ...filter }).lean();
    const mentor = mentors.find(m => String(m._id) === String(req.body.mentor_id));
    if (!mentor || mentors.length !== 2) fail('Select two different department mentors.');
    const assignments = await Allocation.find({ department_id: department(u), mentor_id: String(req.body.previous_mentor_id) }).lean();
    const max = (await settings()).max_mentees;
    if (await Allocation.countDocuments({ mentor_id: String(mentor._id) }) + assignments.length > max) fail('Replacement mentor has insufficient capacity.', 409);
    const results = [];
    for (const row of assignments) {
      const student = await User.findById(row.student_id).lean();
      if (!student) fail('An allocated student no longer exists.', 409);
      results.push(await assign(student, mentor, u, max, true));
    }
    res.json({ data: results });
  } catch (e) { handle(res, e); }
});
router.post('/demo', async (req, res) => {
  try {
    const u = req.user;
    if (u.role !== 'hod') fail('Only HOD can run the demo allocation.', 403);
    const mentor = await User.findOne({ _id: req.body.mentor_id, role: 'staff', is_active: true, ...scope(u) }).lean();
    if (!mentor) fail('Select a department mentor.', 404);
    const students = await User.find({ role: 'student', is_active: true, ...scope(u) }).sort({ register_number: 1, full_name: 1 }).lean();
    const groups = [1, 2, 3].map(y => students.filter(s => yearNumber(s.academic_year) === y).slice(0, 15));
    if (groups.some(g => g.length < 15)) fail('At least 15 existing students in each year are required.');
    const chosen = groups.flat(), existing = await Allocation.find({ student_id: { $in: chosen.map(s => String(s._id)) } }).lean();
    if (existing.some(a => a.mentor_id !== String(mentor._id))) fail('Some selected students already have another mentor. Reassign them first.', 409);
    const max = (await settings()).max_mentees;
    const count = await Allocation.countDocuments({ mentor_id: String(mentor._id) });
    if (count + 45 - existing.length > max) fail('Increase mentor capacity to accommodate 45 students.', 409);
    const results = [];
    for (const s of chosen) results.push(await assign(s, mentor, u, max));
    res.json({ data: results, count: results.length });
  } catch (e) { handle(res, e); }
});
export default router;
