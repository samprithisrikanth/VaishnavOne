import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, CalendarDays, GraduationCap, Loader2, RefreshCw, UserCheck } from 'lucide-react';
import type { Role, User } from '@/types';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';

type Tab = 'attendance' | 'timetable' | 'exams' | 'assignments';
type AcademicProfile = { id: string; name: string; department_id: string | null; department_name: string; academic_program: string; academic_year: string; section: string; register_number: string };
type AcademicStudent = { id: string; name: string; register_number: string; academic_program: string; academic_year: string; section: string };
type Department = { id: string; name: string; code?: string };
type AttendanceRecord = { student_id: string; student_name: string; register_number?: string; status: 'present' | 'absent' | 'excused' };
type AttendanceSession = { id: string; course: string; session_date: string; department_name: string; academic_program: string; academic_year: string; section: string; records: AttendanceRecord[]; marked_by_name: string };
type TimetableEntry = { id: string; course: string; weekday?: string; start_time?: string; end_time?: string; venue: string; academic_program: string; academic_year: string; section: string; department_id?: string; semester?: number; day_order?: number; period_start?: number; period_end?: number };
type ExamEntry = { id: string; title: string; course: string; exam_type: string; exam_date: string; start_time: string; end_time: string; venue: string; academic_program: string; academic_year: string; section: string };
type AssignmentEntry = { id: string; title: string; course: string; description: string; due_at: string; resource_url?: string; academic_program: string; academic_year: string; section: string };
type AcademicData = { profile: AcademicProfile; attendance: AttendanceSession[]; timetable: TimetableEntry[]; exams: ExamEntry[]; assignments: AssignmentEntry[] };

const tabs: { id: Tab; label: string; icon: typeof CalendarDays }[] = [
  { id: 'attendance', label: 'Attendance', icon: UserCheck },
  { id: 'timetable', label: 'Timetable', icon: CalendarDays },
  { id: 'exams', label: 'Exam Schedule', icon: GraduationCap },
  { id: 'assignments', label: 'Assignments', icon: BookOpen },
];
const managedRoles: Role[] = ['staff', 'hod', 'campus_admin', 'super_admin'];
const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
const input = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const formatDate = (value?: string) => value ? new Date(value.length === 10 ? `${value}T12:00:00+05:30` : value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: value?.length === 10 ? undefined : 'short' }) : '—';

export function AcademicPage({ user, embedded = false }: { user: User; embedded?: boolean }) {
  const canManage = managedRoles.includes(user.role);
  const [activeTab, setActiveTab] = useState<Tab>('attendance');
  const [data, setData] = useState<AcademicData | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [students, setStudents] = useState<AcademicStudent[]>([]);
  const [studentLoading, setStudentLoading] = useState(false);
  const [attendanceMarks, setAttendanceMarks] = useState<Record<string, string>>({});
  const [cohort, setCohort] = useState({ department_id: '', academic_program: '', academic_year: '', section: '' });
  const [selectedSemester, setSelectedSemester] = useState('4');
  const [editingCell, setEditingCell] = useState<{ dayOrder: number; periodStart: number; entry?: TimetableEntry } | null>(null);
  const [cellDraft, setCellDraft] = useState({ course: '', venue: '', periodEnd: '1' });
  const [attendanceCourse, setAttendanceCourse] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(today);
  const [examDraft, setExamDraft] = useState({ title: '', course: '', exam_type: 'End Semester', exam_date: '', start_time: '', end_time: '', venue: '' });
  const [assignmentDraft, setAssignmentDraft] = useState({ title: '', course: '', description: '', due_at: '', resource_url: '' });

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [profileResult, attendanceResult, timetableResult, examsResult, assignmentsResult] = await Promise.all([
        api.academics.get('/profile'), api.academics.get('/attendance'), api.academics.get('/timetable'), api.academics.get('/exams'), api.academics.get('/assignments'),
      ]);
      setData({ profile: profileResult.data, attendance: attendanceResult.data || [], timetable: timetableResult.data || [], exams: examsResult.data || [], assignments: assignmentsResult.data || [] });
      setCohort((value) => ({ ...value, department_id: value.department_id || profileResult.data.department_id || '', ...(user.role === 'student' ? { academic_program: profileResult.data.academic_program || '', academic_year: profileResult.data.academic_year || '', section: profileResult.data.section || '' } : {}) }));
    } catch (cause) { toast(cause instanceof Error ? cause.message : 'Unable to load Academic Hub.', 'error'); }
    finally { setLoading(false); }
  }, [user.role]);

  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    if (!canManage || !['campus_admin', 'super_admin'].includes(user.role)) return;
    let active = true;
    void api.from('departments').select('*').order('name').then(({ data: rows, error }: { data: Department[] | null; error: { message: string } | null }) => {
      if (active && error) toast(error.message || 'Unable to load departments.', 'error');
      if (active) setDepartments(rows || []);
    });
    return () => { active = false; };
  }, [canManage, user.role]);

  const departmentId = cohort.department_id || data?.profile.department_id || '';
  const attendanceRate = useMemo(() => {
    const own = data?.attendance.flatMap((session) => session.records || []) || [];
    const marked = own.filter((record) => record.status !== 'excused');
    return { present: marked.filter((record) => record.status === 'present').length, total: marked.length, percent: marked.length ? Math.round(marked.filter((record) => record.status === 'present').length / marked.length * 100) : 0 };
  }, [data?.attendance]);

  async function loadStudentList() {
    if (!departmentId) { toast('Choose a department before loading students.', 'error'); return; }
    setStudentLoading(true);
    try {
      const params = new URLSearchParams({ department_id: departmentId });
      if (cohort.academic_program) params.set('program', cohort.academic_program);
      if (cohort.academic_year) params.set('year', cohort.academic_year);
      if (cohort.section) params.set('section', cohort.section);
      const result = await api.academics.get(`/students?${params.toString()}`);
      setStudents(result.data || []);
      setAttendanceMarks(Object.fromEntries((result.data || []).map((student: AcademicStudent) => [student.id, ''])));
      if (!result.data?.length) toast('No active students match this class selection.', 'info');
    } catch (cause) { toast(cause instanceof Error ? cause.message : 'Unable to load students.', 'error'); }
    finally { setStudentLoading(false); }
  }

  async function createRecord(path: string, payload: Record<string, unknown>, reset: () => void) {
    setSaving(true);
    try { await api.academics.post(path, payload); toast('Academic update published and students notified.', 'success'); reset(); await reload(); }
    catch (cause) { toast(cause instanceof Error ? cause.message : 'Unable to publish this update.', 'error'); }
    finally { setSaving(false); }
  }

  async function saveAttendance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!students.length || students.some((student) => !attendanceMarks[student.id])) { toast('Mark every student present, absent, or excused first.', 'error'); return; }
    await createRecord('/attendance', { ...cohort, department_id: departmentId, course: attendanceCourse, session_date: attendanceDate, records: students.map((student) => ({ student_id: student.id, status: attendanceMarks[student.id] })) }, () => { setStudents([]); setAttendanceMarks({}); setAttendanceCourse(''); });
  }

  const audienceFields = <>
    {['campus_admin', 'super_admin'].includes(user.role) && <label className="text-sm font-medium text-slate-700">Department<select required value={cohort.department_id} onChange={(event) => { setCohort({ ...cohort, department_id: event.target.value }); setStudents([]); }} className={`${input} mt-1`}><option value="">Select department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>}
    <label className="text-sm font-medium text-slate-700">Programme<input value={cohort.academic_program} onChange={(event) => setCohort({ ...cohort, academic_program: event.target.value })} className={`${input} mt-1`} placeholder="All programmes"/></label>
    <label className="text-sm font-medium text-slate-700">Year<input value={cohort.academic_year} onChange={(event) => setCohort({ ...cohort, academic_year: event.target.value })} className={`${input} mt-1`} placeholder="All years"/></label>
    <label className="text-sm font-medium text-slate-700">Section<input value={cohort.section} onChange={(event) => setCohort({ ...cohort, section: event.target.value })} className={`${input} mt-1`} placeholder="All sections"/></label>
  </>;

  const audienceName = (item: { academic_program?: string; academic_year?: string; section?: string }) => [item.academic_program, item.academic_year, item.section && `Section ${item.section}`].filter(Boolean).join(' · ') || 'Department cohort';
  const semesterNames = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  const periodNames = ['I', 'II', 'III', 'IV', 'V'];
  const timetableCohort = user.role === 'student' ? data?.profile : cohort;
  const timetableReady = Boolean(departmentId && timetableCohort?.academic_program && timetableCohort?.academic_year);
  const timetableEntries = useMemo(() => (data?.timetable || []).filter((entry) => {
    if (Number(entry.semester) !== Number(selectedSemester) || !entry.day_order || !entry.period_start) return false;
    if (entry.department_id && entry.department_id !== departmentId) return false;
    return (['academic_program', 'academic_year', 'section'] as const).every((key) => {
      const value = timetableCohort?.[key] || '';
      return value ? !entry[key] || entry[key] === value : !entry[key];
    });
  }).sort((left, right) => Number(left.day_order) - Number(right.day_order) || Number(left.period_start) - Number(right.period_start)), [data?.timetable, departmentId, selectedSemester, timetableCohort]);
  const legacyTimetableEntries = (data?.timetable || []).filter((entry) => !entry.day_order && entry.weekday && (!entry.department_id || entry.department_id === departmentId) && (['academic_program', 'academic_year', 'section'] as const).every((key) => { const value = timetableCohort?.[key] || ''; return value ? !entry[key] || entry[key] === value : !entry[key]; }));

  function openTimetableCell(dayOrder: number, periodStart: number, entry?: TimetableEntry) {
    if (!canManage || !timetableReady) return;
    setEditingCell({ dayOrder, periodStart, entry });
    setCellDraft({ course: entry?.course || '', venue: entry?.venue || '', periodEnd: String(entry?.period_end || periodStart) });
  }

  async function saveTimetableCell(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingCell || !timetableCohort) return;
    const payload = {
      department_id: departmentId,
      academic_program: editingCell.entry?.academic_program || timetableCohort.academic_program,
      academic_year: editingCell.entry?.academic_year || timetableCohort.academic_year,
      section: editingCell.entry?.section ?? timetableCohort.section,
      semester: Number(selectedSemester), day_order: editingCell.dayOrder,
      period_start: editingCell.periodStart, period_end: Number(cellDraft.periodEnd),
      course: cellDraft.course, venue: cellDraft.venue,
    };
    setSaving(true);
    try {
      if (editingCell.entry) await api.academics.patch(`/timetable/${encodeURIComponent(editingCell.entry.id)}`, payload);
      else await api.academics.post('/timetable', payload);
      toast('Timetable updated and students notified.', 'success');
      setEditingCell(null);
      await reload();
    } catch (cause) { toast(cause instanceof Error ? cause.message : 'Unable to save this timetable cell.', 'error'); }
    finally { setSaving(false); }
  }

  async function removeTimetableCell() {
    if (!editingCell?.entry) return;
    setSaving(true);
    try {
      await api.academics.delete(`/timetable/${encodeURIComponent(editingCell.entry.id)}`);
      toast('Timetable cell cleared and students notified.', 'success');
      setEditingCell(null);
      await reload();
    } catch (cause) { toast(cause instanceof Error ? cause.message : 'Unable to clear this timetable cell.', 'error'); }
    finally { setSaving(false); }
  }

  return <div className="space-y-5">
    {!embedded && <header className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-violet-500 pl-4">
      <div><h1 className="text-2xl font-bold text-slate-900">Academic Hub</h1><p className="mt-1 text-sm text-slate-500">Attendance, class schedule, exams, and assignment updates.</p>{data?.profile.department_name && <p className="mt-1 text-xs text-violet-700">{data.profile.department_name}{data.profile.academic_year ? ` · ${data.profile.academic_year}` : ''}{data.profile.section ? ` · Section ${data.profile.section}` : ''}</p>}</div>
      <button type="button" onClick={() => void reload()} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}><RefreshCw size={16}/>Refresh</button>
    </header>}

    <div className={embedded ? 'flex flex-wrap items-center justify-between gap-2' : ''}>
      <nav aria-label="Academic Hub sections" className="grid flex-1 grid-cols-2 gap-2 lg:grid-cols-4">
        {tabs.map((tab) => { const Icon = tab.icon; return <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} aria-current={activeTab === tab.id ? 'page' : undefined} className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition ${activeTab === tab.id ? 'border-violet-300 bg-violet-100 text-violet-950' : 'border-violet-100 bg-white text-slate-600 hover:bg-violet-50'}`}><Icon size={16}/>{tab.label}</button>; })}
      </nav>
      {embedded && <button type="button" onClick={() => void reload()} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}><RefreshCw size={16}/>Refresh</button>}
    </div>

    {loading ? <div className="rounded-2xl border border-violet-200 bg-white"><Loading/></div> : <>
      {activeTab === 'attendance' && <div className="space-y-4">
        {user.role === 'student' && <section className="grid gap-3 sm:grid-cols-3"><Stat label="Attendance" value={`${attendanceRate.percent}%`}/><Stat label="Present sessions" value={attendanceRate.present}/><Stat label="Sessions recorded" value={attendanceRate.total}/></section>}
        {canManage && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5"><h2 className="font-semibold text-violet-950">Record class attendance</h2><p className="mt-1 text-xs text-slate-600">Load the selected class, mark each student, and save the session.</p><form onSubmit={saveAttendance} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{audienceFields}<label className="text-sm font-medium text-slate-700">Course / Subject<input required value={attendanceCourse} onChange={(event) => setAttendanceCourse(event.target.value)} className={`${input} mt-1`} placeholder="e.g. Data Structures"/></label><label className="text-sm font-medium text-slate-700">Class date<input required type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} className={`${input} mt-1`}/></label><div className="flex items-end"><button type="button" disabled={!departmentId || studentLoading} onClick={() => void loadStudentList()} className={`${button} w-full border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}>{studentLoading ? <Loader2 size={15} className="animate-spin"/> : <UserCheck size={15}/>}Load class list</button></div>
          {students.length > 0 && <div className="space-y-2 sm:col-span-2 lg:col-span-3">{students.map((student) => <div key={student.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-100 bg-white px-3 py-2"><span className="min-w-0 text-sm font-medium text-slate-800">{student.name}<span className="ml-2 font-normal text-slate-500">{student.register_number}</span></span><div className="flex gap-1">{(['present', 'absent', 'excused'] as const).map((mark) => <button key={mark} type="button" onClick={() => setAttendanceMarks({ ...attendanceMarks, [student.id]: mark })} className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize ${attendanceMarks[student.id] === mark ? mark === 'present' ? 'bg-emerald-600 text-white' : mark === 'absent' ? 'bg-rose-600 text-white' : 'bg-slate-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-violet-100'}`}>{mark}</button>)}</div></div>)}<button type="submit" disabled={saving || students.some((student) => !attendanceMarks[student.id])} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{saving ? 'Saving…' : 'Save attendance'}</button></div>}
        </form></section>}
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title={user.role === 'student' ? 'My attendance records' : 'Class attendance records'}/>{data?.attendance.length ? <div className="divide-y divide-violet-100">{data.attendance.map((session) => { const present = session.records.filter((record) => record.status === 'present').length; const absent = session.records.filter((record) => record.status === 'absent').length; return <article key={session.id} className="px-4 py-4 transition hover:bg-violet-50/70 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-slate-900">{session.course}</p><p className="mt-1 text-xs text-slate-500">{formatDate(session.session_date)} · {audienceName(session)}</p></div>{user.role === 'student' ? <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${session.records[0]?.status === 'present' ? 'bg-emerald-50 text-emerald-700' : session.records[0]?.status === 'absent' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{session.records[0]?.status || 'No record'}</span> : <span className="text-xs text-slate-500">{present} present · {absent} absent</span>}</div></article>; })}</div> : <Empty>No attendance sessions have been recorded yet.</Empty>}</section>
      </div>}

      {activeTab === 'timetable' && <div className="space-y-4">
        <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-semibold text-violet-950">Semester timetable</h2><p className="mt-1 text-sm text-slate-600">{canManage ? 'Select a class and click a period cell to add or edit its schedule.' : 'Choose a semester to view your class schedule.'}</p></div>
            <label className="min-w-40 text-sm font-medium text-violet-950">Semester<select value={selectedSemester} onChange={(event) => setSelectedSemester(event.target.value)} className={`${input} mt-1`}>{semesterNames.map((name, index) => <option key={name} value={index + 1}>Semester {name}</option>)}</select></label>
          </div>
          {canManage && <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {['campus_admin', 'super_admin'].includes(user.role) && <label className="text-sm font-medium text-slate-700">Department<select required value={cohort.department_id} onChange={(event) => setCohort({ ...cohort, department_id: event.target.value })} className={`${input} mt-1`}><option value="">Select department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>}
            <label className="text-sm font-medium text-slate-700">Programme<input required value={cohort.academic_program} onChange={(event) => setCohort({ ...cohort, academic_program: event.target.value })} className={`${input} mt-1`} placeholder="e.g. BSc Computer Science"/></label>
            <label className="text-sm font-medium text-slate-700">Year<input required value={cohort.academic_year} onChange={(event) => setCohort({ ...cohort, academic_year: event.target.value })} className={`${input} mt-1`} placeholder="e.g. IInd Year"/></label>
            <label className="text-sm font-medium text-slate-700">Section <span className="font-normal text-slate-400">(optional)</span><input value={cohort.section} onChange={(event) => setCohort({ ...cohort, section: event.target.value })} className={`${input} mt-1`} placeholder="Blank for all sections"/></label>
          </div>}
          {user.role === 'student' && <p className="mt-3 text-xs text-violet-800">{data?.profile.department_name}{data?.profile.academic_program ? ` · ${data.profile.academic_program}` : ''}{data?.profile.academic_year ? ` · ${data.profile.academic_year}` : ''}{data?.profile.section ? ` · Section ${data.profile.section}` : ''}</p>}
        </section>

        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
          <PanelTitle title={`Semester ${semesterNames[Number(selectedSemester) - 1]} · Class timetable`}/>
          {!timetableReady ? <Empty>{user.role === 'student' ? 'Add your programme and year to your student profile to view the timetable.' : 'Choose a department, programme, and year to manage the timetable.'}</Empty> : <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead><tr className="bg-violet-100/70 text-xs font-semibold uppercase tracking-wide text-violet-950"><th className="w-28 border border-violet-200 px-4 py-3">Day order</th>{periodNames.map((period) => <th key={period} className="border border-violet-200 px-3 py-3 text-center">{period}</th>)}</tr></thead>
              <tbody>{Array.from({ length: 6 }, (_, dayIndex) => {
                const dayOrder = dayIndex + 1;
                const rowEntries = timetableEntries.filter((entry) => Number(entry.day_order) === dayOrder);
                const cells = [];
                for (let period = 1; period <= 5;) {
                  const entry = rowEntries.find((item) => Number(item.period_start) === period);
                  const covered = rowEntries.some((item) => Number(item.period_start) < period && Number(item.period_end || item.period_start) >= period);
                  if (covered) { period += 1; continue; }
                  const span = entry ? Number(entry.period_end || entry.period_start) - period + 1 : 1;
                  cells.push(<td key={`${dayOrder}-${period}`} colSpan={span} className="border border-violet-200 p-1.5">
                    <button type="button" onClick={() => openTimetableCell(dayOrder, period, entry)} disabled={!canManage} aria-label={`${canManage ? 'Edit' : 'View'} Day order ${dayOrder}, period ${period}${entry ? `, ${entry.course}` : ', empty'}`} className={`flex min-h-[72px] w-full flex-col items-center justify-center rounded-lg px-2 py-2 text-center transition ${entry ? 'bg-violet-50 text-violet-950 hover:bg-violet-100' : canManage ? 'border border-dashed border-violet-200 text-slate-400 hover:border-violet-400 hover:bg-violet-50 hover:text-violet-700' : 'text-slate-300'} ${canManage ? 'cursor-pointer' : 'cursor-default'}`}>
                      {entry ? <><span className="font-semibold">{entry.course}</span><span className="mt-1 text-xs text-violet-700">{entry.venue}</span>{canManage && <span className="mt-1 text-[10px] font-medium text-violet-500">Click to edit</span>}</> : canManage ? <span className="text-xs">+ Add schedule</span> : <span className="text-xs">—</span>}
                    </button>
                  </td>);
                  period += span;
                }
                return <tr key={dayOrder}><th scope="row" className="border border-violet-200 bg-violet-50 px-4 py-3 text-center font-semibold text-violet-950">D{dayOrder}</th>{cells}</tr>;
              })}</tbody>
            </table>
          </div>}
        </section>

        {legacyTimetableEntries.length > 0 && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><PanelTitle title="Previously published schedules · Semester not assigned"/><div className="divide-y divide-slate-100">{legacyTimetableEntries.map((entry) => <article key={entry.id} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[1fr_1fr_1.3fr] sm:px-5"><span className="font-medium text-slate-800">{entry.course}</span><span className="text-slate-600">{entry.weekday}</span><span className="text-slate-600">{entry.start_time}–{entry.end_time} · {entry.venue}</span></article>)}</div></section>}

        {editingCell && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setEditingCell(null); }}><section role="dialog" aria-modal="true" aria-labelledby="timetable-cell-title" className="w-full max-w-lg rounded-2xl border border-violet-200 bg-white p-5 shadow-2xl sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h2 id="timetable-cell-title" className="text-lg font-semibold text-violet-950">{editingCell.entry ? 'Edit timetable cell' : 'Add to timetable'}</h2><p className="mt-1 text-sm text-slate-500">Semester {semesterNames[Number(selectedSemester) - 1]} · Day order D{editingCell.dayOrder} · Period {periodNames[editingCell.periodStart - 1]}</p></div><button type="button" onClick={() => setEditingCell(null)} disabled={saving} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-violet-50 hover:text-violet-800" aria-label="Close">×</button></div>
          <form onSubmit={saveTimetableCell} className="mt-5 space-y-4"><label className="block text-sm font-medium text-slate-700">Subject / activity<input required maxLength={120} autoFocus value={cellDraft.course} onChange={(event) => setCellDraft({ ...cellDraft, course: event.target.value })} className={`${input} mt-1`} placeholder="e.g. RDBMS Lab"/></label><label className="block text-sm font-medium text-slate-700">Room / venue<input required maxLength={120} value={cellDraft.venue} onChange={(event) => setCellDraft({ ...cellDraft, venue: event.target.value })} className={`${input} mt-1`} placeholder="e.g. GB2"/></label><label className="block text-sm font-medium text-slate-700">Continue through period<select value={cellDraft.periodEnd} onChange={(event) => setCellDraft({ ...cellDraft, periodEnd: event.target.value })} className={`${input} mt-1`}>{periodNames.slice(editingCell.periodStart - 1).map((period, index) => <option key={period} value={editingCell.periodStart + index}>{period}{editingCell.periodStart + index > editingCell.periodStart ? ' (merge)' : ''}</option>)}</select></label><div className="flex flex-wrap justify-between gap-2 pt-2">{editingCell.entry && <button type="button" disabled={saving} onClick={() => void removeTimetableCell()} className={`${button} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}>Clear cell</button>}<div className="ml-auto flex gap-2"><button type="button" disabled={saving} onClick={() => setEditingCell(null)} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}>Cancel</button><button type="submit" disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{saving ? 'Saving…' : 'Save schedule'}</button></div></div></form>
        </section></div>}
      </div>}

      {activeTab === 'exams' && <div className="space-y-4">
        {canManage && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5"><h2 className="font-semibold text-violet-950">Publish an exam schedule</h2><form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => { event.preventDefault(); void createRecord('/exams', { ...cohort, department_id: departmentId, ...examDraft }, () => setExamDraft({ title: '', course: '', exam_type: 'End Semester', exam_date: '', start_time: '', end_time: '', venue: '' })); }}>
          {audienceFields}<label className="text-sm font-medium text-slate-700">Exam name<input required value={examDraft.title} onChange={(event) => setExamDraft({ ...examDraft, title: event.target.value })} className={`${input} mt-1`} placeholder="e.g. Semester examination"/></label><label className="text-sm font-medium text-slate-700">Course / Subject<input required value={examDraft.course} onChange={(event) => setExamDraft({ ...examDraft, course: event.target.value })} className={`${input} mt-1`}/></label><label className="text-sm font-medium text-slate-700">Exam type<select value={examDraft.exam_type} onChange={(event) => setExamDraft({ ...examDraft, exam_type: event.target.value })} className={`${input} mt-1`}>{['End Semester', 'Internal', 'Model', 'Practical', 'Other'].map((kind) => <option key={kind}>{kind}</option>)}</select></label><label className="text-sm font-medium text-slate-700">Date<input required type="date" value={examDraft.exam_date} onChange={(event) => setExamDraft({ ...examDraft, exam_date: event.target.value })} className={`${input} mt-1`}/></label><label className="text-sm font-medium text-slate-700">Start time<input required type="time" value={examDraft.start_time} onChange={(event) => setExamDraft({ ...examDraft, start_time: event.target.value })} className={`${input} mt-1`}/></label><label className="text-sm font-medium text-slate-700">End time<input required type="time" value={examDraft.end_time} onChange={(event) => setExamDraft({ ...examDraft, end_time: event.target.value })} className={`${input} mt-1`}/></label><label className="text-sm font-medium text-slate-700">Venue<input required value={examDraft.venue} onChange={(event) => setExamDraft({ ...examDraft, venue: event.target.value })} className={`${input} mt-1`}/></label><div className="flex items-end"><button disabled={saving || !departmentId} className={`${button} w-full bg-violet-700 text-white hover:bg-violet-800`}>{saving ? 'Publishing…' : 'Publish exam schedule'}</button></div>
        </form></section>}
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title="Exam schedule"/>{data?.exams.length ? <div className="divide-y divide-violet-100">{data.exams.map((exam) => <article key={exam.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 transition hover:bg-violet-50/70 sm:px-5"><div><p className="font-semibold text-slate-900">{exam.title} <span className="ml-1 text-sm font-normal text-violet-700">· {exam.exam_type}</span></p><p className="mt-1 text-sm text-slate-600">{exam.course} · {audienceName(exam)}</p></div><div className="text-sm text-slate-600"><p>{formatDate(exam.exam_date)} · {exam.start_time}–{exam.end_time}</p><p className="mt-1 text-xs text-slate-500">{exam.venue}</p></div></article>)}</div> : <Empty>No exam schedules are available.</Empty>}</section>
      </div>}

      {activeTab === 'assignments' && <div className="space-y-4">
        {canManage && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5"><h2 className="font-semibold text-violet-950">Post an assignment update</h2><form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => { event.preventDefault(); void createRecord('/assignments', { ...cohort, department_id: departmentId, ...assignmentDraft, due_at: new Date(assignmentDraft.due_at).toISOString() }, () => setAssignmentDraft({ title: '', course: '', description: '', due_at: '', resource_url: '' })); }}>
          {audienceFields}<label className="text-sm font-medium text-slate-700">Assignment title<input required maxLength={180} value={assignmentDraft.title} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, title: event.target.value })} className={`${input} mt-1`}/></label><label className="text-sm font-medium text-slate-700">Course / Subject<input required value={assignmentDraft.course} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, course: event.target.value })} className={`${input} mt-1`}/></label><label className="text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-3">Details<textarea required maxLength={4000} rows={3} value={assignmentDraft.description} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, description: event.target.value })} className={`${input} mt-1 resize-y`}/></label><label className="text-sm font-medium text-slate-700">Due date and time<input required type="datetime-local" value={assignmentDraft.due_at} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, due_at: event.target.value })} className={`${input} mt-1`}/></label><label className="text-sm font-medium text-slate-700">Resource link <span className="font-normal text-slate-400">(optional)</span><input type="url" value={assignmentDraft.resource_url} onChange={(event) => setAssignmentDraft({ ...assignmentDraft, resource_url: event.target.value })} className={`${input} mt-1`} placeholder="https://…"/></label><div className="flex items-end"><button disabled={saving || !departmentId} className={`${button} w-full bg-violet-700 text-white hover:bg-violet-800`}>{saving ? 'Publishing…' : 'Publish assignment update'}</button></div>
        </form></section>}
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title="Assignment updates"/>{data?.assignments.length ? <div className="divide-y divide-violet-100">{data.assignments.map((assignment) => <article key={assignment.id} className="px-4 py-4 transition hover:bg-violet-50/70 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold text-slate-900">{assignment.title}</p><p className="mt-1 text-sm text-violet-700">{assignment.course} · {audienceName(assignment)}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{assignment.description}</p>{assignment.resource_url && <a className="mt-2 inline-block text-sm font-semibold text-violet-700 underline" href={assignment.resource_url} target="_blank" rel="noreferrer">Open assignment resource</a>}</div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">Due {formatDate(assignment.due_at)}</span></div></article>)}</div> : <Empty>No assignment updates are available.</Empty>}</section>
      </div>}
    </>}
  </div>;
}

function Stat({ label, value }: { label: string; value: string | number }) { return <section className="rounded-xl border border-violet-200 bg-white p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{value}</p></section>; }
function PanelTitle({ title }: { title: string }) { return <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3"><h2 className="font-semibold text-violet-950">{title}</h2></div>; }
function Empty({ children }: { children: string }) { return <p className="px-4 py-10 text-center text-sm text-slate-500">{children}</p>; }
function Loading() { return <p className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500"><Loader2 size={16} className="animate-spin text-violet-700"/>Loading Academic Hub…</p>; }
