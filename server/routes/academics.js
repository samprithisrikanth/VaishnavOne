import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { publishNotification } from '../services/liveNotifications.js';
import { classRosters } from '../data/class-rosters.js';
import fs from 'node:fs';
import path from 'node:path';
import { generateImageAI } from '../services/aiAssistant.js';

const router = Router();
const academicRoles = ['student', 'staff', 'hod', 'campus_admin', 'super_admin'];
const managers = ['staff', 'hod', 'campus_admin', 'super_admin'];
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const allowed = (...roles) => (req, res, next) => roles.includes(req.user?.role)
  ? next() : res.status(403).json({ error: 'You do not have permission to access Academic Hub.' });
const deptOf = (user) => user.department_id || user.academic_department_id || null;
const clean = (doc) => {
  const row = doc?.toObject ? doc.toObject() : { ...doc };
  if (!row) return row;
  row.id = String(row._id);
  delete row._id;
  delete row.__v;
  return row;
};
const trim = (value, max = 180) => String(value || '').trim().slice(0, max);
const validDate = (value) => {
  const date = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T12:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
};
const validTime = (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
const departmentScopedRoles = ['staff', 'hod'];

function cohortFilter(departmentId, cohort = {}) {
  const filter = { department_id: String(departmentId) };
  for (const key of ['academic_program', 'academic_year', 'section']) {
    const value = trim(cohort[key], 120);
    if (value) filter[key] = { $in: [value, '', null] };
  }
  return filter;
}

async function resolveCohort(req, body) {
  const assignedDepartment = deptOf(req.user);
  const departmentId = departmentScopedRoles.includes(req.user.role)
    ? assignedDepartment
    : String(body.department_id || assignedDepartment || '').trim();
  if (!departmentId) throw Object.assign(new Error('Assign this account to a department first.'), { status: 400 });
  if (assignedDepartment && departmentScopedRoles.includes(req.user.role) && String(assignedDepartment) !== String(departmentId)) {
    throw Object.assign(new Error('You can only manage students in your assigned department.'), { status: 403 });
  }
  const department = await modelFor('departments').findById(departmentId).select('name is_active').lean();
  if (!department || department.is_active === false) throw Object.assign(new Error('Select an active department.'), { status: 400 });
  return {
    department_id: String(department._id), department_name: department.name,
    academic_program: trim(body.academic_program, 120),
    academic_year: trim(body.academic_year, 80), section: trim(body.section, 40) === '-' ? '' : trim(body.section, 40),
  };
}

async function studentsForCohort(cohort) {
  const filter = { role: 'student', is_active: { $ne: false }, $or: [{ department_id: cohort.department_id }, { academic_department_id: cohort.department_id }] };
  for (const key of ['academic_program', 'academic_year', 'section']) {
    if (cohort[key]) filter[key] = cohort[key];
  }
  const users = await User.find(filter).select('_id full_name register_number email department_id academic_department_id academic_program academic_year section').sort({ full_name: 1 }).lean();
  const department = await modelFor('departments').findById(cohort.department_id).select('name code').lean();
  const roster = classRosters.find((item) =>
    String(item.department_code).toLowerCase() === String(department?.code || department?.name || '').toLowerCase() &&
    (!cohort.academic_program || cohort.academic_program === item.academic_program) &&
    (!cohort.academic_year || cohort.academic_year === item.academic_year) &&
    (!cohort.section || cohort.section === item.section)
  );
  if (!roster) return users;

  const rosterRegisters = new Set(roster.students.map((student) => student.register_number.toUpperCase()));
  const nonDemoAccountFor = (student) => users.find((user) =>
    user.register_number?.toUpperCase() === student.register_number &&
    !String(user.email || '').endsWith('@demo.vaishnavone.test')
  );
  const rosterRows = roster.students.map((student) => {
    const account = users.find((user) => user.email.toLowerCase() === student.email) || nonDemoAccountFor(student);
    return {
      _id: account?._id || `roster:${student.email}`,
      full_name: student.name,
      email: student.email,
      register_number: student.register_number,
      department_id: cohort.department_id,
      academic_department_id: cohort.department_id,
      academic_program: roster.academic_program,
      academic_year: roster.academic_year,
      section: roster.section || null,
      is_roster_entry: !account,
    };
  });
  const remainingUsers = users.filter((user) => {
    if (!user.register_number || !rosterRegisters.has(user.register_number.toUpperCase())) return true;
    return false;
  });
  return [...remainingUsers, ...rosterRows].sort((left, right) => left.full_name.localeCompare(right.full_name));
}

async function notifyCohort(cohort, title, messageFor) {
  const students = (await studentsForCohort(cohort)).filter((student) => !student.is_roster_entry && !String(student._id).startsWith('roster:'));
  if (!students.length) return;
  const createdAt = new Date().toISOString();
  const Notification = modelFor('event_notifications');
  const saved = await Notification.insertMany(students.map((student) => ({
    user_id: String(student._id), title, message: typeof messageFor === 'function' ? messageFor(student) : String(messageFor || ''), is_read: false,
    created_at: createdAt, updated_at: createdAt,
  })));
  saved.forEach((notification) => publishNotification(String(notification.user_id), clean(notification)));
}

function audienceForStudent(user, departmentId) {
  const filter = cohortFilter(departmentId, {
    academic_program: user.academic_program,
    academic_year: user.academic_year,
    section: user.section,
  });
  filter.status = { $ne: 'cancelled' };
  return filter;
}

router.get('/profile', allowed(...academicRoles), asyncRoute(async (req, res) => {
  const user = await User.findById(req.user.id).select('full_name department_id academic_department_id academic_program academic_year section register_number').lean();
  if (!user) return res.status(404).json({ error: 'Academic profile not found.' });
  const departmentId = user.department_id || user.academic_department_id || null;
  const department = departmentId ? await modelFor('departments').findById(departmentId).select('name').lean() : null;
  res.json({ data: {
    id: String(user._id), name: user.full_name,
    department_id: departmentId, department_name: department?.name || '',
    academic_program: user.academic_program || '', academic_year: user.academic_year || '',
    section: user.section || '', register_number: user.register_number || '',
  } });
}));

router.get('/students', allowed(...managers), asyncRoute(async (req, res) => {
  const assignedDepartment = deptOf(req.user);
  const departmentId = ['staff', 'hod'].includes(req.user.role)
    ? assignedDepartment : String(req.query.department_id || assignedDepartment || '').trim();
  if (!departmentId) return res.status(400).json({ error: 'Choose a department to load its student list.' });
  if (assignedDepartment && ['staff', 'hod'].includes(req.user.role) && String(assignedDepartment) !== departmentId) return res.status(403).json({ error: 'You can only view students in your department.' });
  const section = trim(req.query.section, 120);
  const cohort = {
    department_id: departmentId,
    academic_program: trim(req.query.program, 120),
    academic_year: trim(req.query.year, 120),
    section: section === '-' ? '' : section,
  };
  const rows = await studentsForCohort(cohort);
  res.json({ data: rows.slice(0, 1500).map((student) => ({ id: String(student._id), name: student.full_name, email: student.email || '', register_number: student.register_number || '', academic_program: student.academic_program || '', academic_year: student.academic_year || '', section: student.section || '' })) });
}));

const collections = {
  attendance: 'academic_attendance_sessions',
  timetable: 'academic_timetables',
  exams: 'academic_exams',
  assignments: 'academic_assignments',
};

for (const [kind, collection] of Object.entries(collections)) {
  router.get(`/${kind}`, allowed(...academicRoles), asyncRoute(async (req, res) => {
    const Model = modelFor(collection);
    const departmentId = deptOf(req.user);
    let filter = {};
    if (req.user.role === 'student') {
      if (!departmentId) return res.json({ data: [] });
      filter = audienceForStudent(req.user, departmentId);
    } else if (['staff', 'hod'].includes(req.user.role)) {
      if (!departmentId) return res.json({ data: [] });
      filter = { department_id: String(departmentId) };
    } else if (req.query.department_id) filter = { department_id: String(req.query.department_id) };
    if (kind === 'assignments') filter.$and = [...(filter.$and || []), { status: { $ne: 'deleted' } }];
    let attendanceProfile = null;
    if (kind === 'attendance' && req.user.role === 'student') {
      attendanceProfile = await User.findById(req.user.id).select('register_number email').lean();
      const matches = [{ 'records.student_id': req.user.id }];
      if (attendanceProfile?.register_number) matches.push({ 'records.register_number': attendanceProfile.register_number });
      if (attendanceProfile?.email) matches.push({ 'records.email': attendanceProfile.email.toLowerCase() });
      filter.$and = [...(filter.$and || []), { $or: matches }];
    }
    const rows = await Model.find(filter).sort(kind === 'attendance' ? { session_date: -1, created_at: -1 } : kind === 'timetable' ? { updated_at: -1, day_order: 1, period_start: 1, weekday: 1, start_time: 1 } : kind === 'exams' ? { exam_date: 1, start_time: 1 } : { due_at: 1 }).limit(800).lean();
    const submissionsByAssignment = kind === 'assignments' && req.user.role === 'student' && rows.length
      ? new Map((await modelFor('academic_assignment_submissions').find({ student_id: req.user.id, assignment_id: { $in: rows.map((row) => String(row._id)) } }).lean()).map((submission) => [submission.assignment_id, clean(submission)]))
      : null;
    const data = rows.map((row) => {
      const item = clean(row);
      if (kind === 'attendance' && req.user.role === 'student') item.records = (item.records || []).filter((record) =>
        String(record.student_id) === req.user.id ||
        (attendanceProfile?.register_number && record.register_number === attendanceProfile.register_number) ||
        (attendanceProfile?.email && String(record.email || '').toLowerCase() === attendanceProfile.email.toLowerCase())
      );
      if (submissionsByAssignment) item.my_submission = submissionsByAssignment.get(String(row._id)) || null;
      return item;
    });
    res.json({ data });
  }));
}

router.post('/attendance', allowed(...managers), asyncRoute(async (req, res) => {
  const course = 'Class Attendance';
  const sessionDate = String(req.body?.session_date || '');
  if (!validDate(sessionDate) || !Array.isArray(req.body?.records)) return res.status(400).json({ error: 'Class date and attendance list are required.' });
  const cohort = await resolveCohort(req, req.body);
  const students = await studentsForCohort(cohort);
  if (!students.length) return res.status(400).json({ error: 'No active students match this department and class.' });
  const submitted = new Map(req.body.records.map((record) => [String(record.student_id || ''), String(record.status || '')]));
  if (submitted.size !== students.length || students.some((student) => !submitted.has(String(student._id)))) return res.status(400).json({ error: 'Mark attendance for every student in the selected class.' });
  if ([...submitted.values()].some((status) => !['present', 'absent', 'excused'].includes(status))) return res.status(400).json({ error: 'Attendance status must be present, absent, or excused.' });
  const Model = modelFor('academic_attendance_sessions');
  const duplicate = await Model.exists({ session_date: sessionDate, department_id: cohort.department_id, academic_program: cohort.academic_program, academic_year: cohort.academic_year, section: cohort.section });
  if (duplicate) return res.status(409).json({ error: 'Attendance has already been recorded for this class and date.' });
  const timestamp = new Date().toISOString();
  const session = await Model.create({
    course, session_date: sessionDate, ...cohort, marked_by: req.user.id, marked_by_name: req.user.name,
    records: students.map((student) => ({ student_id: String(student._id), student_name: student.full_name, email: student.email || '', register_number: student.register_number || '', status: submitted.get(String(student._id)), marked_at: timestamp })),
    created_at: timestamp, updated_at: timestamp,
  });
  const statuses = new Map((session.records || []).map((record) => [String(record.student_id), record.status]));
  await notifyCohort(cohort, 'Class attendance recorded', (student) => `Your class attendance on ${sessionDate} was marked ${statuses.get(String(student._id))}.`);
  res.status(201).json({ data: clean(session) });
}));

async function saveTimetableCell(req, body, existing = null) {
  const source = { ...(existing || {}), ...(body || {}) };
  const course = trim(source.course, 120), venue = trim(source.venue, 120);
  const dayOrder = Number(source.day_order);
  const periodStart = Number(source.period_start), periodEnd = Number(source.period_end ?? source.period_start);
  if (!course || !Number.isInteger(dayOrder) || dayOrder < 1 || dayOrder > 6 || !Number.isInteger(periodStart) || periodStart < 1 || periodStart > 5 || !Number.isInteger(periodEnd) || periodEnd < periodStart || periodEnd > 5) {
    throw Object.assign(new Error('Enter a subject, day order, and valid period range.'), { status: 400 });
  }
  const cohort = await resolveCohort(req, { ...source, department_id: source.department_id || existing?.department_id });
  const Model = modelFor('academic_timetables');
  const candidates = await Model.find({ department_id: cohort.department_id, semester: { $exists: false }, day_order: dayOrder, status: { $ne: 'cancelled' } }).lean();
  const cohortKeys = ['academic_program', 'academic_year', 'section'];
  const overlapsCohort = (left, right) => cohortKeys.every((key) => !left[key] || !right[key] || left[key] === right[key]);
  const conflict = candidates.find((row) => String(row._id) !== String(existing?._id || '') && overlapsCohort(row, cohort) && periodStart <= Number(row.period_end || row.period_start) && periodEnd >= Number(row.period_start));
  if (conflict) throw Object.assign(new Error(`Periods ${conflict.period_start}–${conflict.period_end || conflict.period_start} already contain ${conflict.course} for this cohort.`), { status: 409 });
  const timestamp = new Date().toISOString();
  const values = { ...cohort, course, venue, day_order: dayOrder, period_start: periodStart, period_end: periodEnd, created_by: existing?.created_by || req.user.id, created_by_name: existing?.created_by_name || req.user.name, status: 'active', updated_at: timestamp };
  let record;
  if (existing) {
    Object.assign(existing, values);
    record = await existing.save();
    await Model.collection.updateOne({ _id: record._id }, { $unset: { semester: 1 } });
  } else {
    record = await Model.create({ ...values, created_at: timestamp });
  }
  const dayLabel = `Day order ${dayOrder}, periods ${periodStart}–${periodEnd}`;
  await notifyCohort(cohort, 'Timetable updated', `${course} was scheduled for ${dayLabel}.`);
  return record;
}

router.post('/timetable', allowed(...managers), asyncRoute(async (req, res) => {
  const body = req.body || {};
  if (body.day_order !== undefined || body.period_start !== undefined) {
    const record = await saveTimetableCell(req, body);
    return res.status(201).json({ data: clean(record) });
  }
  // Continue accepting the earlier weekday/time timetable format for existing clients.
  const course = trim(body.course, 120), weekday = trim(body.weekday, 20), venue = trim(body.venue, 120);
  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  if (!course || !weekdays.includes(weekday) || !validTime(body.start_time) || !validTime(body.end_time) || body.end_time <= body.start_time || !venue) return res.status(400).json({ error: 'Enter a course, weekday, valid time range, and room.' });
  const cohort = await resolveCohort(req, body);
  const timestamp = new Date().toISOString();
  const record = await modelFor('academic_timetables').create({ ...cohort, course, weekday, start_time: body.start_time, end_time: body.end_time, venue, created_by: req.user.id, created_by_name: req.user.name, status: 'active', created_at: timestamp, updated_at: timestamp });
  await notifyCohort(cohort, 'Timetable updated', `${course} was scheduled for ${weekday}, ${body.start_time}–${body.end_time} in ${venue}.`);
  return res.status(201).json({ data: clean(record) });
}));

router.patch('/timetable/:id', allowed(...managers), asyncRoute(async (req, res) => {
  const Model = modelFor('academic_timetables');
  const existing = await Model.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Timetable cell not found.' });
  if (departmentScopedRoles.includes(req.user.role) && String(existing.department_id) !== String(deptOf(req.user) || '')) return res.status(403).json({ error: 'You can only edit your assigned department timetable.' });
  const record = await saveTimetableCell(req, req.body || {}, existing);
  res.json({ data: clean(record) });
}));

router.delete('/timetable/:id', allowed(...managers), asyncRoute(async (req, res) => {
  const Model = modelFor('academic_timetables');
  const existing = await Model.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Timetable cell not found.' });
  if (departmentScopedRoles.includes(req.user.role) && String(existing.department_id) !== String(deptOf(req.user) || '')) return res.status(403).json({ error: 'You can only edit your assigned department timetable.' });
  await existing.deleteOne();
  const cohort = { department_id: existing.department_id, department_name: existing.department_name, academic_program: existing.academic_program, academic_year: existing.academic_year, section: existing.section };
  await notifyCohort(cohort, 'Timetable updated', `${existing.course} was removed from the year timetable.`);
  res.json({ data: { success: true } });
}));

router.post('/exams', allowed('campus_admin', 'hod'), asyncRoute(async (req, res) => {
  const body = req.body || {};
  const title = trim(body.title, 160), course = trim(body.course, 120), examType = trim(body.exam_type, 60), venue = trim(body.venue, 120);
  if (!title || !course || !examType || !validDate(body.exam_date) || !validTime(body.start_time) || !validTime(body.end_time) || body.end_time <= body.start_time || !venue) return res.status(400).json({ error: 'Complete exam name, course, type, date, time range, and venue.' });
  const cohort = await resolveCohort(req, body);
  const timestamp = new Date().toISOString();
  const record = await modelFor('academic_exams').create({ ...cohort, title, course, exam_type: examType, exam_date: body.exam_date, start_time: body.start_time, end_time: body.end_time, venue, created_by: req.user.id, created_by_name: req.user.name, status: 'active', created_at: timestamp, updated_at: timestamp });
  await notifyCohort(cohort, 'Exam schedule published', `${course}: ${title} is scheduled for ${body.exam_date}, ${body.start_time}–${body.end_time} at ${venue}.`);
  res.status(201).json({ data: clean(record) });
}));

router.post('/assignments', allowed(...managers), asyncRoute(async (req, res) => {
  const body = req.body || {};
  const title = trim(body.title, 180), course = trim(body.course, 120), description = trim(body.description, 4000), dueAt = String(body.due_at || '');
  if (!title || !course || !description || !dueAt || Number.isNaN(Date.parse(dueAt))) return res.status(400).json({ error: 'Enter the assignment title, course, details, and due date.' });
  const submissionMethod = body.submission_method === 'upload' ? 'upload' : 'drive';
  const driveFolderUrl = trim(body.drive_folder_url, 1000);
  if (submissionMethod === 'drive' && !/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/[a-zA-Z0-9_-]+(?:[/?#].*)?$/i.test(driveFolderUrl)) return res.status(400).json({ error: 'Enter the shared Google Drive folder link where students should upload answers.' });
  const cohort = await resolveCohort(req, body);
  if (cohort.academic_program !== 'BSc Computer Science with Cognitive Systems') return res.status(400).json({ error: 'Choose the BSc Computer Science with Cognitive Systems programme.' });
  if (!['Ist Year', 'IInd Year', 'IIIrd Year'].includes(cohort.academic_year)) return res.status(400).json({ error: 'Choose 1st, 2nd, or 3rd year.' });
  const cohortRoster = classRosters.find((item) => item.academic_program === cohort.academic_program && item.academic_year === cohort.academic_year);
  if (cohortRoster?.subjects?.length && !cohortRoster.subjects.includes(course)) return res.status(400).json({ error: `Choose a listed subject for ${cohort.academic_year}.` });
  const paper = body.question_paper && typeof body.question_paper === 'object' ? body.question_paper : null;
  let questionPaper = {};
  if (paper?.path) {
    const storagePath = String(paper.path).replace(/\\/g, '/');
    const relativePath = storagePath.startsWith('academic-assignment-files/') ? storagePath.slice('academic-assignment-files/'.length) : storagePath;
    if (!relativePath.startsWith(`${req.user.id}/questions/`) || relativePath.split('/').some((part) => !part || part === '.' || part === '..')) return res.status(400).json({ error: 'Upload the question paper again before publishing.' });
    const diskPath = path.resolve(process.env.UPLOAD_DIR || 'uploads', 'academic-assignment-files', relativePath);
    if (!diskPath.startsWith(path.resolve(process.env.UPLOAD_DIR || 'uploads', 'academic-assignment-files') + path.sep) || !fs.existsSync(diskPath)) return res.status(400).json({ error: 'The question paper upload could not be found.' });
    questionPaper = { question_paper_path: relativePath, question_paper_name: trim(paper.name, 180), question_paper_type: trim(paper.type, 100) };
  }
  const questionItems = Array.isArray(body.question_items) ? body.question_items.slice(0, 100).map((item) => ({ text: trim(item?.text, 1000), type: item?.type === 'objective' ? 'objective' : 'subjective', format: item?.format === 'multiple_choice' ? 'multiple_choice' : 'fill_blank', options: item?.type === 'objective' && item?.format === 'multiple_choice' && Array.isArray(item.options) ? item.options.slice(0, 8).map((option) => trim(option, 300)).filter(Boolean) : [] })).filter((item) => item.text) : [];
  const timestamp = new Date().toISOString();
  const record = await modelFor('academic_assignments').create({ ...cohort, title, course, description, due_at: dueAt, submission_method: submissionMethod, resource_url: submissionMethod === 'drive' ? driveFolderUrl : '', drive_folder_url: submissionMethod === 'drive' ? driveFolderUrl : '', ...questionPaper, question_items: questionItems, created_by: req.user.id, created_by_name: req.user.full_name, status: 'active', created_at: timestamp, updated_at: timestamp });
  await notifyCohort(cohort, 'New assignment posted', `${course}: ${title} is due ${new Date(dueAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.`);
  res.status(201).json({ data: clean(record) });
}));

router.delete('/assignments/:id', allowed(...managers), asyncRoute(async (req, res) => {
  const assignment = await modelFor('academic_assignments').findById(req.params.id);
  if (!assignment || assignment.status === 'deleted') return res.status(404).json({ error: 'Assignment not found.' });
  if (departmentScopedRoles.includes(req.user.role) && String(assignment.department_id) !== String(deptOf(req.user) || '')) return res.status(403).json({ error: 'You can only delete assignments for your department.' });
  assignment.status = 'deleted';
  assignment.deleted_at = new Date().toISOString();
  await assignment.save();
  res.json({ data: { success: true } });
}));

router.post('/assignments/analyze-paper', allowed(...managers), asyncRoute(async (req, res) => {
  const storedPath = String(req.body?.path || '').replace(/\\/g, '/');
  const prefix = `${req.user.id}/questions/`;
  if (!storedPath.startsWith(prefix) || storedPath.split('/').some((part) => !part || part === '.' || part === '..')) return res.status(400).json({ error: 'Upload a question paper image or PDF before asking AI to review it.' });
  const filePath = path.resolve(process.env.UPLOAD_DIR || 'uploads', 'academic-assignment-files', storedPath);
  const root = path.resolve(process.env.UPLOAD_DIR || 'uploads', 'academic-assignment-files') + path.sep;
  if (!filePath.startsWith(root) || !fs.existsSync(filePath)) return res.status(404).json({ error: 'Question paper upload not found.' });
  const mimeType = String(req.body?.mime_type || '');
  if (!/^image\/(jpeg|png|webp)$/.test(mimeType) && mimeType !== 'application/pdf') return res.status(400).json({ error: 'AI question recognition supports JPEG, PNG, WEBP, or PDF question papers.' });
  const image = fs.readFileSync(filePath);
  if (image.length > 5 * 1024 * 1024) return res.status(413).json({ error: 'For AI review, use a file smaller than 5 MB.' });
  const result = await generateImageAI({
    mimeType,
    ...(mimeType === 'application/pdf' ? { pdfBase64: image.toString('base64'), filename: path.basename(storedPath) } : { imageBase64: image.toString('base64') }),
    prompt: 'Read the uploaded question paper and extract each visible question exactly. Classify objective questions as either multiple_choice (MCQ with its visible answer options) or fill_blank. Classify long-answer questions as subjective. For MCQs include all visible options as an array of strings; do not omit or invent options. Return JSON only as {"questions":[{"text":"...","type":"objective|subjective","format":"multiple_choice|fill_blank","options":["..."]}]}. Do not invent unreadable text; omit unreadable items. A staff member will review and edit all results.',
  });
  const parsed = JSON.parse(String(result.content).replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  const questions = Array.isArray(parsed.questions) ? parsed.questions.slice(0, 100).map((item) => ({ text: trim(item?.text, 1000), type: item?.type === 'objective' ? 'objective' : 'subjective', format: item?.format === 'multiple_choice' ? 'multiple_choice' : 'fill_blank', options: item?.format === 'multiple_choice' && Array.isArray(item.options) ? item.options.slice(0, 8).map((option) => trim(option, 300)).filter(Boolean) : [] })).filter((item) => item.text) : [];
  res.json({ data: { questions, provider: result.provider } });
}));

router.get('/assignments/:id/my-submission', allowed('student'), asyncRoute(async (req, res) => {
  const assignment = await modelFor('academic_assignments').findById(req.params.id).lean();
  if (!assignment || assignment.status !== 'active') return res.status(404).json({ error: 'Assignment not found.' });
  const student = await User.findById(req.user.id).select('department_id academic_department_id academic_program academic_year section').lean();
  if (!student || String(assignment.department_id) !== String(student.department_id || student.academic_department_id || '') || assignment.academic_program !== student.academic_program || assignment.academic_year !== student.academic_year || (assignment.section || '') !== (student.section || '')) return res.status(403).json({ error: 'This assignment is not assigned to your class.' });
  const submission = await modelFor('academic_assignment_submissions').findOne({ assignment_id: String(assignment._id), student_id: req.user.id }).lean();
  res.json({ data: submission ? clean(submission) : null });
}));

router.get('/assignments/:id/submissions', allowed(...managers), asyncRoute(async (req, res) => {
  const assignment = await modelFor('academic_assignments').findById(req.params.id).lean();
  if (!assignment) return res.status(404).json({ error: 'Assignment not found.' });
  const departmentId = deptOf(req.user);
  if (['staff', 'hod'].includes(req.user.role) && String(assignment.department_id) !== String(departmentId || '')) return res.status(403).json({ error: 'You can only view submissions for your department.' });
  const submissions = await modelFor('academic_assignment_submissions').find({ assignment_id: String(assignment._id) }).sort({ submitted_at: -1 }).lean();
  res.json({ data: submissions.map(clean) });
}));

router.post('/assignments/:id/submission', allowed('student'), asyncRoute(async (req, res) => {
  const assignment = await modelFor('academic_assignments').findById(req.params.id).lean();
  if (!assignment || assignment.status !== 'active') return res.status(404).json({ error: 'Assignment not found.' });
  if ((assignment.submission_method || (assignment.drive_folder_url || assignment.resource_url ? 'drive' : 'upload')) === 'drive') return res.status(400).json({ error: 'This assignment uses the shared Google Drive folder for submissions.' });
  if (Date.parse(assignment.due_at) < Date.now()) return res.status(400).json({ error: 'The deadline for this assignment has passed.' });
  const student = await User.findById(req.user.id).select('full_name email department_id academic_department_id academic_program academic_year section').lean();
  if (!student || String(assignment.department_id) !== String(student.department_id || student.academic_department_id || '') || assignment.academic_program !== student.academic_program || assignment.academic_year !== student.academic_year || (assignment.section || '') !== (student.section || '')) return res.status(403).json({ error: 'This assignment is not assigned to your class.' });
  const files = Array.isArray(req.body?.attachments) ? req.body.attachments.slice(0, 5) : [];
  if (!files.length) return res.status(400).json({ error: 'Attach at least one answer image or PDF.' });
  const root = path.resolve(process.env.UPLOAD_DIR || 'uploads', 'academic-assignment-files') + path.sep;
  const attachments = files.map((file) => {
    const storagePath = String(file?.path || '').replace(/\\/g, '/');
    if (!storagePath.startsWith(`${req.user.id}/answers/`) || storagePath.split('/').some((part) => !part || part === '.' || part === '..')) throw Object.assign(new Error('An answer upload reference is invalid.'), { status: 400 });
    const diskPath = path.resolve(process.env.UPLOAD_DIR || 'uploads', 'academic-assignment-files', storagePath);
    if (!diskPath.startsWith(root) || !fs.existsSync(diskPath)) throw Object.assign(new Error('An answer file is missing. Upload it again.'), { status: 400 });
    const size = fs.statSync(diskPath).size;
    if (size > 10 * 1024 * 1024) throw Object.assign(new Error('Each answer file must be 10 MB or smaller.'), { status: 400 });
    return { path: storagePath, name: trim(file.name, 180), type: trim(file.type, 100), size };
  });
  const now = new Date().toISOString();
  const Submission = modelFor('academic_assignment_submissions');
  const current = await Submission.findOne({ assignment_id: String(assignment._id), student_id: req.user.id });
  const fields = { assignment_id: String(assignment._id), student_id: req.user.id, student_name: student.full_name, student_email: student.email, attachments, status: 'submitted', submitted_at: now, department_id: assignment.department_id, updated_at: now };
  const saved = current ? await Submission.findByIdAndUpdate(current._id, { $set: fields }, { new: true }) : await Submission.create({ ...fields, created_at: now });
  res.status(current ? 200 : 201).json({ data: clean(saved) });
}));

export default router;
