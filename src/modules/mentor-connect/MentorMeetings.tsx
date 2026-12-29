import { Loader } from '@/components/ui/Loader';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import { todayInIndia } from '@/lib/date';
import type { Role } from '@/types';

type Mentee = { student_id: string; student_name: string; academic_year: string };
type Response = { student_id: string; status: string };
type Review = { id: string; student_id: string; reason: string; date: string; start_time: string; end_time: string; status: string };
type Meeting = { id: string; mentor_id: string; mentor_name: string; academic_year: string; student_ids: string[]; attendees?: Mentee[]; date: string; start_time: string; end_time: string; starts_at: string; venue: string; agenda: string; status: string; responses?: Response[]; reschedule_requests?: Review[] };
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-semibold text-violet-800';
const blank = { date: '', start_time: '', end_time: '', venue: '', agenda: '' };
export function MentorMeetings({ role }: { role: Role }) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [mentees, setMentees] = useState<Mentee[]>([]);
  const [year, setYear] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState('');
  const [proposal, setProposal] = useState({ date: '', start_time: '', end_time: '', reason: '', venue: '' });
  const load = useCallback(async () => {
    setLoadError('');
    try { const r = await api.mentors.meetings(); setMeetings(r.data.meetings || []); setMentees(r.data.mentees || []); setLoaded(true); }
    catch (e) { setLoadError(e instanceof Error ? e.message : 'Unable to load meetings.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try { await fn(); toast(message, 'success'); setEditing(''); setProposal({ ...blank, reason: '' }); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Meeting action failed.', 'error'); }
    finally { setBusy(false); }
  };
  const years = [...new Set(mentees.map(m => m.academic_year).filter(Boolean))].sort();
  const students = mentees.filter(m => m.academic_year === year);
  const visible = meetings.filter(m => filter === 'all' || (filter === 'upcoming' ? ['scheduled','rescheduled'].includes(m.status) : m.status === filter));
  return <div className="space-y-5">
    {loadError && <div role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-900">{loadError} <button className={secondary} onClick={() => void load()}>Retry</button></div>}
    {!loaded && !loadError && <p role="status" className="text-sm text-slate-600"><Loader /></p>}
    {loaded && role === 'staff' && <form className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/50 p-5" onSubmit={e => {
      e.preventDefault(); void run(async () => { await api.mentors.post('/meetings', { ...form, academic_year: year, student_ids: selected }); setForm(blank); setSelected([]); }, 'Meeting scheduled.');
    }}>
      <h2 className="font-semibold text-violet-950">Schedule a meeting</h2>
      <label className="block text-sm">Academic year<select required className={field} value={year} onChange={e => { setYear(e.target.value); setSelected([]); }}><option value="">Select year</option>{years.map(y => <option key={y}>{y}</option>)}</select></label>
      {!!year && <div className="space-y-2 rounded-lg bg-white p-3"><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={students.length > 0 && selected.length === students.length} onChange={e => setSelected(e.target.checked ? students.map(s => s.student_id) : [])}/>All {students.length} mentees</label>
        <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">{students.map(s => <label key={s.student_id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(s.student_id)} onChange={e => setSelected(e.target.checked ? [...selected, s.student_id] : selected.filter(id => id !== s.student_id))}/>{s.student_name}</label>)}</div></div>}
      <div className="grid gap-3 sm:grid-cols-3">{(['date','start_time','end_time'] as const).map(k => <label key={k} className="text-sm capitalize">{k.replace('_',' ')}<input required type={k === 'date' ? 'date' : 'time'} min={k === 'date' ? todayInIndia() : undefined} className={field} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })}/></label>)}</div>
      <label className="block text-sm">Venue<input required className={field} value={form.venue} onChange={e => setForm({ ...form, venue: e.target.value })}/></label>
      <label className="block text-sm">Agenda<textarea required className={field} value={form.agenda} onChange={e => setForm({ ...form, agenda: e.target.value })}/></label>
      <button disabled={busy || !selected.length} className={button}>Schedule meeting</button>
    </form>}
    {loaded && <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Meeting schedule</h2><select className={field + ' !w-auto'} value={filter} onChange={e => setFilter(e.target.value)}>{['all','upcoming','completed','cancelled','rescheduled'].map(s => <option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select></div>
      {visible.length ? visible.map(m => <article key={m.id} className="space-y-3 rounded-xl border border-violet-200 bg-white p-5">
        <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-semibold text-violet-950">{m.mentor_name} · {m.academic_year}</h3><p className="mt-1 text-sm text-slate-600">{m.date} · {m.start_time}–{m.end_time} (IST) · {m.venue}</p></div><span className="h-fit rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold capitalize text-violet-800">{m.status === 'scheduled' ? 'Upcoming' : m.status}</span></div>
        <p className="text-sm text-slate-700">{m.agenda}</p><p className="text-xs text-slate-500">{role === 'student' ? (m.responses?.[0]?.status || 'Awaiting acknowledgement') : `${m.student_ids.length} mentees · ${m.responses?.length || 0} responses`}</p>
        {role === 'student' && (m.reschedule_requests || []).map(r => <p key={r.id} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Rescheduling {r.status} · {r.date} {r.start_time}–{r.end_time} · {r.reason}</p>)}
        {role !== 'student' && !!m.attendees?.length && <details className="text-sm text-slate-600"><summary className="cursor-pointer font-semibold text-violet-800">Meeting attendees</summary><div className="mt-2 flex flex-wrap gap-2">{m.attendees.map(a => <span key={a.student_id} className="rounded-full bg-violet-50 px-3 py-1">{a.student_name}</span>)}</div></details>}
        {['scheduled','rescheduled'].includes(m.status) && <div className="flex flex-wrap gap-2">
          {role === 'student' && <><button disabled={busy} className={button} onClick={() => void run(() => api.mentors.post(`/meetings/${m.id}/response`, { action: 'acknowledge' }), 'Meeting acknowledged.')}>Acknowledge</button><button className={secondary} onClick={() => setEditing(editing === m.id ? '' : m.id)}>Request rescheduling</button></>}
          {role === 'staff' && <><button className={secondary} onClick={() => setEditing(editing === m.id ? '' : m.id)}>Reschedule</button><button disabled={busy} className={secondary} onClick={() => { if (window.confirm('Cancel this meeting?')) void run(() => api.mentors.meetingAction(m.id, { action: 'cancel' }), 'Meeting cancelled.'); }}>Cancel meeting</button></>}
        </div>}
        {role === 'staff' && (m.reschedule_requests || []).filter(r => r.status === 'pending').map(r => <div key={r.id} className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm"><p>{mentees.find(s => s.student_id === r.student_id)?.student_name || r.student_id} · {r.reason}</p><p>{r.date} {r.start_time}–{r.end_time}</p><div className="flex gap-2">{(['approve','reject'] as const).map(action => <button key={action} disabled={busy} className={secondary} onClick={() => void run(() => api.mentors.post(`/meetings/${m.id}/review`, { action, request_id: r.id }), 'Request reviewed.')}>{action}</button>)}</div></div>)}
        {editing === m.id && <form className="space-y-2 rounded-lg bg-violet-50 p-3" onSubmit={e => { e.preventDefault(); void run(() => role === 'student' ? api.mentors.post(`/meetings/${m.id}/response`, { ...proposal, action: 'request_reschedule' }) : api.mentors.meetingAction(m.id, { ...proposal, action: 'reschedule' }), 'Rescheduling saved.'); }}>
          {(['date','start_time','end_time'] as const).map(k => <label key={k} className="block text-sm capitalize">{k.replace('_',' ')}<input required type={k === 'date' ? 'date' : 'time'} min={k === 'date' ? todayInIndia() : undefined} className={field} value={proposal[k]} onChange={e => setProposal({ ...proposal, [k]: e.target.value })}/></label>)}
          {role === 'student' ? <label className="block text-sm">Reason<textarea required className={field} value={proposal.reason} onChange={e => setProposal({ ...proposal, reason: e.target.value })}/></label> : <label className="block text-sm">Venue<input className={field} placeholder={m.venue} value={proposal.venue} onChange={e => setProposal({ ...proposal, venue: e.target.value })}/></label>}
          <button disabled={busy} className={button}>Submit</button>
        </form>}
      </article>) : <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">No meetings in this view.</p>}
    </section>}
  </div>;
}
