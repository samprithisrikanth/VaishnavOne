import { Loader } from '@/components/ui/Loader';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, UsersRound } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import type { Role } from '@/types';
import { MentorMeetings } from './MentorMeetings';
import { MentorProgress } from './MentorProgress';
import { MentorPrivateNotes } from './MentorPrivateNotes';
import { HodYearAllocations } from './HodYearAllocations';
import { DepartmentAnalytics } from './DepartmentAnalytics';

type Person = { id: string; name: string; email: string; department_id: string; academic_year?: string; register_number?: string };
type Allocation = { id: string; student_id: string; student_name: string; mentor_id: string; mentor_name: string; department_id: string; academic_year: string };
type Workspace = { allocations: Allocation[]; staff: Person[]; students: Person[]; settings: { max_mentees: number; distribution: string }; department_id: string };
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm';
const action = 'rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
export function MentorConnectPage({ role }: { role: Role }) {
  const [data, setData] = useState<Workspace | null>(null);
  const [mentor, setMentor] = useState('');
  const [student, setStudent] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [distributionResult, setDistributionResult] = useState('');
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState<'allocations' | 'manage' | 'settings' | 'meetings' | 'progress' | 'notes'>('allocations');
  const load = useCallback(async () => {
    setLoadError('');
    try {
      const result = await api.mentors.get(role !== 'hod' || tab === 'manage');
      setData(result.data);
    } catch (e) { setLoadError(e instanceof Error ? e.message : 'Unable to load MentorConnect.'); }
  }, [role, tab]);
  useEffect(() => {
    if (role === 'campus_admin' || role === 'super_admin') return;
    setData(null); void load();
  }, [load, role]);
  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try { await fn(); toast(message, 'success'); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Unable to save allocation.', 'error'); }
    finally { setBusy(false); }
  };
  const distribute15 = async () => {
    if (!window.confirm('Replace existing mentor allocations in your scope and randomly assign students again?')) return;
    setBusy(true);
    setDistributionResult('');
    try {
      const result = await api.mentors.post('/reassign-15', { confirm: true });
      setDistributionResult(`${result.data.count} students reassigned; ${result.data.removed} previous allocations removed.`);
      setRevision(v => v + 1);
      toast(`${result.data.count} students reassigned.`, 'success');
      await load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Unable to allocate students.', 'error'); }
    finally { setBusy(false); }
  };
  const groups = useMemo(() => {
    const result: Record<string, Allocation[]> = {};
    for (const row of data?.allocations || []) (result[row.academic_year || 'Year not recorded'] ||= []).push(row);
    return Object.entries(result).sort(([a], [b]) => a.localeCompare(b));
  }, [data]);
  const students = (data?.students || []).filter(p => (p.name + ' ' + p.email + ' ' + (p.register_number || '')).toLowerCase().includes(search.toLowerCase()));
  const mentorGroups = useMemo(() => {
    const grouped = new Map<string, { name: string; students: Allocation[] }>();
    for (const person of data?.staff || []) grouped.set(person.id, { name: person.name, students: [] });
    for (const row of data?.allocations || []) {
      if (!grouped.has(row.mentor_id)) grouped.set(row.mentor_id, { name: row.mentor_name || 'Mentor name unavailable', students: [] });
      grouped.get(row.mentor_id)!.students.push(row);
    }
    return [...grouped.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [data]);
  const automaticPanel = <section className="space-y-3 rounded-xl border border-violet-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold text-violet-950">Random reassignment</h2>
      <p className="mt-1 text-sm text-slate-600">Replace existing allocations with a balanced random mix of years I–III, up to 15 students per mentor.</p></div>
      <button disabled={busy} className={action} onClick={() => void distribute15()}>{busy ? 'Allocating…' : 'Reassign students'}</button>
    </div>
    {distributionResult && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">{distributionResult}</p>}
  </section>;
  if (role === 'campus_admin' || role === 'super_admin') return <main className="space-y-4">
    <header><h1 className="text-2xl font-bold text-slate-900">MentorConnect</h1>
      <p className="text-sm text-slate-600">Progress &amp; analytics</p></header>
    <DepartmentAnalytics/>
  </main>;
  return <main className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">MentorConnect</h1><p className="mt-1 text-sm text-slate-600">Mentor assignments and student support.</p></div><button type="button" onClick={() => void load()} className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-violet-800"><RefreshCw size={16}/></button></header>
    <nav className="flex flex-wrap gap-2">
      <button className={tab === 'allocations' ? action : field + ' !w-auto'} onClick={() => setTab('allocations')}>{role === 'student' ? 'My mentor' : role === 'staff' ? 'My mentees' : 'Allocations'}</button>
      <button className={tab === 'meetings' ? action : field + ' !w-auto'} onClick={() => setTab('meetings')}>Meetings</button>
      <button className={tab === 'progress' ? action : field + ' !w-auto'} onClick={() => setTab('progress')}>Progress &amp; analytics</button>
      {role === 'staff' && <button className={tab === 'notes' ? action : field + ' !w-auto'} onClick={() => setTab('notes')}>Private notes</button>}
      {role === 'hod' && <button className={tab === 'manage' ? action : field + ' !w-auto'} onClick={() => setTab('manage')}>Manage allocations</button>}
    </nav>
    {loadError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
      <p>MentorConnect could not load. {loadError}</p>
      <button className={action + ' mt-3'} onClick={() => void load()}>Retry</button>
    </div> : !data && <p role="status" className="text-sm text-slate-500"><Loader /></p>}
    {tab === 'meetings' && <MentorMeetings role={role} />}
    {data && tab === 'progress' && <MentorProgress role={role} staff={data.staff} />}
    {role === 'staff' && tab === 'notes' && <MentorPrivateNotes />}
    {data && tab === 'allocations' && role === 'hod' && <HodYearAllocations key={revision} revision={revision}/>}
    {data && tab === 'allocations' && role !== 'hod' && <section className="rounded-xl border border-violet-200 bg-white p-5">
      <h2 className="mb-4 flex items-center gap-2 font-semibold text-violet-950"><UsersRound size={18}/>{role === 'student' ? 'Assigned mentor' : role === 'staff' ? 'Mentees by academic year' : 'Mentor allocation overview'}</h2>
      {groups.length ? groups.map(([yearName, rows]) => <section key={yearName} className="mb-4 overflow-hidden rounded-lg border border-violet-100"><h3 className="bg-violet-50 px-4 py-3 font-semibold">{yearName}</h3>{rows.map(row => <div key={row.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 px-4 py-3 text-sm"><span>{role === 'student' ? 'Your mentor' : row.student_name || 'Student name unavailable'}</span><span className="text-violet-800">{row.mentor_name || 'Mentor name unavailable'}</span></div>)}</section>) : <p className="text-sm text-slate-500">No mentor allocations yet.</p>}
    </section>}
    {data && role === 'hod' && tab === 'manage' && <div className="space-y-4">
      <section className="space-y-3 rounded-xl border border-violet-200 bg-white p-4">
        <div><h2 className="font-semibold text-violet-950">Manual assignment</h2>
          <p className="text-sm text-slate-600">Assign a student or update their current mentor.</p></div>
        <div className="grid items-end gap-3 lg:grid-cols-3">
          <label className="space-y-1 text-sm font-medium text-slate-700">Find student
            <input className={field} placeholder="Name or register number" value={search} onChange={e => { setSearch(e.target.value); setStudent(''); }}/>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">Student
            <select className={field} value={student} onChange={e => setStudent(e.target.value)}>
              <option value="">Select student</option>{students.map(p => <option key={p.id} value={p.id}>{p.name} - {p.academic_year || 'Year not recorded'} - {p.register_number || p.email}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-slate-700">Mentor
            <select className={field} value={mentor} onChange={e => setMentor(e.target.value)}>
              <option value="">Select mentor</option>{data.staff.map(p => <option key={p.id} value={p.id}>{p.name} - {p.email}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={busy || !student || !mentor} className={action} onClick={() => void run(() => api.mentors.post('/assign', { student_id: student, mentor_id: mentor, replace: true }), 'Mentor allocation saved.')}>Save assignment</button>
          {student && <span className="text-sm text-slate-600">Current mentor: {data.allocations.find(a => a.student_id === student)?.mentor_name || 'Unassigned'}</span>}
          {!students.length && <span className="text-sm text-slate-600">No matching students.</span>}
        </div>
      </section>
      {automaticPanel}
      <section className="space-y-3 rounded-xl border border-violet-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="font-semibold text-violet-950">Current allocations</h2>
            <p className="text-sm text-slate-600">Mentor-wise assignments in your department.</p></div>
          <span className="rounded-full bg-violet-50 px-3 py-1 text-sm font-medium text-violet-800">{data.allocations.length} assignments</span>
        </div>
        {mentorGroups.length ? <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="bg-violet-50 text-violet-950"><tr><th className="px-3 py-2">Mentor</th><th className="px-3 py-2">Students</th><th className="px-3 py-2">Assignment list</th></tr></thead>
            <tbody>{mentorGroups.map(([id, group]) => <tr key={id} className="border-t border-slate-100 align-top">
              <td className="px-3 py-3 font-medium text-slate-800">{group.name}</td>
              <td className="px-3 py-3 text-slate-700">{group.students.length}</td>
              <td className="px-3 py-3">{group.students.length ? <details>
                <summary className="cursor-pointer font-medium text-violet-800">View students</summary>
                <ul className="mt-2 space-y-1 text-slate-700">{group.students.map(a => <li key={a.id}>{a.student_name || 'Student name unavailable'} - {a.academic_year || 'Year not recorded'}</li>)}</ul>
              </details> : <span className="text-slate-500">No assignments</span>}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="text-sm text-slate-500">No mentors or allocations found.</p>}
      </section>
    </div>}
  </main>;
}
