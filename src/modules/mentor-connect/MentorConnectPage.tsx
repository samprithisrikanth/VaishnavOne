import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, UsersRound } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import type { Role } from '@/types';
import { MentorMeetings } from './MentorMeetings';
import { MentorProgress } from './MentorProgress';

type Person = { id: string; name: string; email: string; department_id: string; academic_year?: string; register_number?: string };
type Allocation = { id: string; student_id: string; student_name: string; mentor_id: string; mentor_name: string; department_id: string; academic_year: string };
type Workspace = { allocations: Allocation[]; staff: Person[]; students: Person[]; settings: { max_mentees: number; distribution: string }; department_id: string };
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm';
const action = 'rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
export function MentorConnectPage({ role }: { role: Role }) {
  const [data, setData] = useState<Workspace | null>(null);
  const [mentor, setMentor] = useState('');
  const [previousMentor, setPreviousMentor] = useState('');
  const [replacementMentor, setReplacementMentor] = useState('');
  const [student, setStudent] = useState('');
  const [search, setSearch] = useState('');
  const [year, setYear] = useState('');
  const [mentors, setMentors] = useState<string[]>([]);
  const [max, setMax] = useState(45);
  const [distribution, setDistribution] = useState('equal');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'allocations' | 'manage' | 'settings' | 'meetings' | 'progress'>('allocations');
  const load = useCallback(async () => {
    try {
      const result = await api.mentors.get();
      setData(result.data); setMax(result.data.settings.max_mentees); setDistribution(result.data.settings.distribution);
    } catch (e) { toast(e instanceof Error ? e.message : 'Unable to load MentorConnect.', 'error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try { await fn(); toast(message, 'success'); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Unable to save allocation.', 'error'); }
    finally { setBusy(false); }
  };
  const groups = useMemo(() => {
    const result: Record<string, Allocation[]> = {};
    for (const row of data?.allocations || []) (result[row.academic_year || 'Year not recorded'] ||= []).push(row);
    return Object.entries(result).sort(([a], [b]) => a.localeCompare(b));
  }, [data]);
  const students = (data?.students || []).filter(p => (p.name + ' ' + p.email + ' ' + (p.register_number || '')).toLowerCase().includes(search.toLowerCase()));
  return <main className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">MentorConnect</h1><p className="mt-1 text-sm text-slate-600">Mentor assignments and student support.</p></div><button type="button" onClick={() => void load()} className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-violet-800"><RefreshCw size={16}/></button></header>
    <nav className="flex flex-wrap gap-2">
      <button className={tab === 'allocations' ? action : field + ' !w-auto'} onClick={() => setTab('allocations')}>{role === 'student' ? 'My mentor' : role === 'staff' ? 'My mentees' : 'Allocations'}</button>
      <button className={tab === 'meetings' ? action : field + ' !w-auto'} onClick={() => setTab('meetings')}>Meetings</button>
      <button className={tab === 'progress' ? action : field + ' !w-auto'} onClick={() => setTab('progress')}>Progress &amp; analytics</button>
      {role === 'hod' && <button className={tab === 'manage' ? action : field + ' !w-auto'} onClick={() => setTab('manage')}>Manage allocations</button>}
      {role === 'super_admin' && <button className={tab === 'settings' ? action : field + ' !w-auto'} onClick={() => setTab('settings')}>Allocation rules</button>}
    </nav>
    {!data && <p className="text-sm text-slate-500">Loading mentor data…</p>}
    {tab === 'meetings' && <MentorMeetings role={role} />}
    {data && tab === 'progress' && <MentorProgress role={role} departmentId={data.department_id} staff={data.staff} />}
    {data && tab === 'allocations' && <section className="rounded-xl border border-violet-200 bg-white p-5">
      <h2 className="mb-4 flex items-center gap-2 font-semibold text-violet-950"><UsersRound size={18}/>{role === 'student' ? 'Assigned mentor' : role === 'staff' ? 'Mentees by academic year' : 'Mentor allocation overview'}</h2>
      {groups.length ? groups.map(([yearName, rows]) => <section key={yearName} className="mb-4 overflow-hidden rounded-lg border border-violet-100"><h3 className="bg-violet-50 px-4 py-3 font-semibold">{yearName}</h3>{rows.map(row => <div key={row.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 px-4 py-3 text-sm"><span>{role === 'student' ? 'Your mentor' : row.student_name}</span><span className="text-violet-800">{row.mentor_name}</span></div>)}</section>) : <p className="text-sm text-slate-500">No mentor allocations yet.</p>}
    </section>}
    {data && role === 'hod' && tab === 'manage' && <div className="space-y-4">
      <section className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/50 p-5"><h2 className="font-semibold">Assign or replace a mentor</h2>
        <input className={field} placeholder="Search students by name or register number" value={search} onChange={e => setSearch(e.target.value)}/>
        <select className={field} value={student} onChange={e => setStudent(e.target.value)}><option value="">Select student</option>{students.map(p => <option key={p.id} value={p.id}>{p.name} · {p.academic_year} · {p.register_number || p.email}</option>)}</select>
        <select className={field} value={mentor} onChange={e => setMentor(e.target.value)}><option value="">Select mentor</option>{data.staff.map(p => <option key={p.id} value={p.id}>{p.name} · {p.email}</option>)}</select>
        <button disabled={busy || !student || !mentor} className={action} onClick={() => void run(() => api.mentors.post('/assign', { student_id: student, mentor_id: mentor, replace: true }), 'Mentor allocation saved.')}>Save allocation</button>
      </section>
      <section className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/50 p-5"><h2 className="font-semibold">Automatic distribution</h2>
        <select className={field} value={year} onChange={e => setYear(e.target.value)}><option value="">All academic years</option>{[1,2,3].map(y => <option key={y} value={y}>Year {y}</option>)}</select>
        <div className="grid gap-2 sm:grid-cols-2">{data.staff.map(p => <label key={p.id} className="flex items-center gap-2 rounded-lg bg-white p-2 text-sm"><input type="checkbox" checked={mentors.includes(p.id)} onChange={e => setMentors(e.target.checked ? [...mentors,p.id] : mentors.filter(id => id !== p.id))}/>{p.name}</label>)}</div>
        <button disabled={busy || !mentors.length} className={action} onClick={() => void run(() => api.mentors.post('/distribute', { mentor_ids: mentors, year }), 'Distribution completed.')}>Distribute students</button>
      </section>
      <section className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-5"><h2 className="font-semibold">Hackathon demo allocation</h2><p className="text-sm text-slate-600">Assign 15 existing students from each of years I, II and III to the selected mentor. Repeating this action preserves existing matching assignments.</p>
        <select className={field} value={mentor} onChange={e => setMentor(e.target.value)}><option value="">Select dedicated mentor</option>{data.staff.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <button disabled={busy || !mentor} className={action} onClick={() => void run(() => api.mentors.post('/demo', { mentor_id: mentor }), 'Demo allocation completed.')}>Allocate 45 students</button>
      </section>
      <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-5"><h2 className="font-semibold">Replace a mentor</h2>
        <select className={field} value={previousMentor} onChange={e => setPreviousMentor(e.target.value)}><option value="">Current mentor</option>{data.staff.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select className={field} value={replacementMentor} onChange={e => setReplacementMentor(e.target.value)}><option value="">Replacement mentor</option>{data.staff.filter(p => p.id !== previousMentor).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <button disabled={busy || !previousMentor || !replacementMentor || previousMentor === replacementMentor} className={action} onClick={() => void run(() => api.mentors.post('/replace-mentor', { previous_mentor_id: previousMentor, mentor_id: replacementMentor }), 'Mentor replacement completed.')}>Replace mentor</button>
      </section>
    </div>}
    {data && role === 'super_admin' && tab === 'settings' && <form className="space-y-3 rounded-xl border border-violet-200 bg-white p-5" onSubmit={e => { e.preventDefault(); void run(() => api.mentors.settings({ max_mentees: max, distribution }), 'Allocation rules saved.'); }}>
      <h2 className="font-semibold">System allocation rules</h2><label className="block text-sm">Maximum mentees per mentor<input className={field} type="number" min={1} max={500} required value={max} onChange={e => setMax(Number(e.target.value))}/></label>
      <label className="block text-sm">Distribution<select className={field} value={distribution} onChange={e => setDistribution(e.target.value)}><option value="equal">Equal distribution</option><option value="capacity">Fill up to capacity</option></select></label>
      <button disabled={busy} className={action}>Save rules</button>
    </form>}
  </main>;
}
