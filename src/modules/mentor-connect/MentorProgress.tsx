import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import type { Role } from '@/types';

type Attendee = { student_id: string; student_name: string };
type Attendance = { student_id: string; status: string; marked_at?: string };
type Meeting = { id: string; mentor_id: string; mentor_name: string; department_id: string; academic_year: string; date: string; start_time: string; end_time: string; status: string; attendees: Attendee[]; attendance: Attendance[] };
type Followup = { id: string; meeting_id: string; mentor_id: string; student_id: string; student_name: string; department_id: string; academic_year: string; follow_up_date: string; follow_up_status: string };
type Note = { id: string; meeting_id: string; student_id: string; note: string; categories: string[]; follow_up_date?: string; follow_up_status: string; completed_at?: string };
type Payload = { stats: { mentees: number; mentors: number; meetings: number; attendance_percent: number | null; pending_followups: number }; meetings: Meeting[]; followups: Followup[]; audits: Array<Record<string, any>> };
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const statuses = ['Present', 'Absent', 'On Leave', 'Rescheduled'];
const dateText = (value?: string) => value ? new Date(value).toLocaleString() : '—';

export function MentorProgress({ role, departmentId, staff }: { role: Role; departmentId: string; staff: Array<{ id: string; name: string; department_id: string; academic_year?: string }> }) {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [filters, setFilters] = useState({ department: '', year: '', mentor: '', from: '', to: '' });
  const [busy, setBusy] = useState(false);
  const [noteDraft, setNoteDraft] = useState<Record<string, { note: string; categories: string; follow_up_date: string }>>({});
  const isStudent = role === 'student';
  const query = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    return params.toString();
  }, [filters]);
  const load = useCallback(async () => {
    try {
      const [progress, privateNotes] = await Promise.all([
        api.mentors.progress(query),
        role === 'staff' ? api.mentors.counsellingNotes() : Promise.resolve({ data: [] }),
      ]);
      setPayload(progress.data);
      setNotes(privateNotes.data || []);
    } catch (e) { toast(e instanceof Error ? e.message : 'Unable to load mentoring progress.', 'error'); }
  }, [query, role]);
  useEffect(() => { void load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try { await fn(); toast(message, 'success'); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Unable to save mentoring progress.', 'error'); }
    finally { setBusy(false); }
  };
  const people = useMemo(() => new Map(staff.map(p => [p.id, p.name])), [staff]);
  const meetings = payload?.meetings || [];
  const studentLabel = (meeting: Meeting, id: string) => meeting.attendees.find(a => a.student_id === id)?.student_name || id;
  const statItems = [
    ['Total mentees', payload?.stats.mentees ?? '—'], ['Mentors', payload?.stats.mentors ?? '—'],
    ['Meetings', payload?.stats.meetings ?? '—'], ['Attendance', payload?.stats.attendance_percent == null ? '—' : `${payload.stats.attendance_percent}%`],
    ['Pending follow-ups', payload?.stats.pending_followups ?? '—'],
  ];
  return <section className="space-y-5">
    <header><h2 className="text-xl font-bold text-violet-950">Mentoring progress</h2><p className="text-sm text-slate-600">Attendance, meeting history and follow-up monitoring.</p></header>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{statItems.map(([label, value]) => <article key={String(label)} className="rounded-xl border border-violet-200 bg-violet-50/60 p-4"><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-bold text-violet-950">{value}</p></article>)}</div>
    {!isStudent && <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
      {['campus_admin','super_admin'].includes(role) && <label className="text-xs font-semibold text-slate-600">Department<select className={field} value={filters.department} onChange={e => setFilters({ ...filters, department: e.target.value })}><option value="">All departments</option>{[...new Set(staff.map(p => p.department_id).filter(Boolean))].map(d => <option key={d} value={d}>{d}</option>)}</select></label>}
      <label className="text-xs font-semibold text-slate-600">Academic year<select className={field} value={filters.year} onChange={e => setFilters({ ...filters, year: e.target.value })}><option value="">All years</option>{[...new Set(meetings.map(m => m.academic_year).filter(Boolean))].map(y => <option key={y} value={y}>{y}</option>)}</select></label>
      {role !== 'staff' && <label className="text-xs font-semibold text-slate-600">Mentor<select className={field} value={filters.mentor} onChange={e => setFilters({ ...filters, mentor: e.target.value })}><option value="">All mentors</option>{staff.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <label className="text-xs font-semibold text-slate-600">From<input className={field} type="date" value={filters.from} onChange={e => setFilters({ ...filters, from: e.target.value })}/></label>
      <label className="text-xs font-semibold text-slate-600">To<input className={field} type="date" value={filters.to} onChange={e => setFilters({ ...filters, to: e.target.value })}/></label>
    </div>}
    <section className="space-y-3"><h3 className="font-semibold text-slate-900">{isStudent ? 'My mentoring history' : 'Meeting attendance'}</h3>
      {meetings.length ? meetings.map(m => <article key={m.id} className="space-y-3 rounded-xl border border-violet-200 bg-white p-4">
        <div className="flex flex-wrap justify-between gap-2"><div><h4 className="font-semibold text-violet-950">{isStudent ? `Mentor: ${m.mentor_name}` : `${m.mentor_name} · ${m.academic_year}`}</h4><p className="text-sm text-slate-600">{m.date} · {m.start_time}–{m.end_time} · {m.status}</p></div><span className="rounded-full bg-violet-50 px-3 py-1 text-xs text-violet-800">{m.department_id}</span></div>
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-100">{m.attendees.map(a => { const current = m.attendance.find(x => x.student_id === a.student_id); return <div key={a.student_id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"><span>{isStudent ? 'Your attendance' : studentLabel(m, a.student_id)}</span>{role === 'staff' ? <select aria-label={`Attendance for ${a.student_name}`} className={field + ' !w-auto'} value={current?.status || ''} disabled={busy || m.status === 'cancelled'} onChange={e => { if (e.target.value) void run(() => api.mentors.attendance(m.id, { student_id: a.student_id, status: e.target.value }), 'Attendance saved.'); }}><option value="" disabled>Not recorded</option>{statuses.map(s => <option key={s}>{s}</option>)}</select> : <span className="font-medium text-violet-800">{current?.status || 'Not recorded'}</span>}</div>; })}</div>
        {role === 'staff' && m.attendees.map(a => { const key = `${m.id}:${a.student_id}`, draft = noteDraft[key] || { note: '', categories: '', follow_up_date: '' }; return <details key={key} className="rounded-lg bg-amber-50/70 p-3"><summary className="cursor-pointer text-sm font-semibold text-amber-950">Private counselling note · {a.student_name}</summary><form className="mt-3 grid gap-2" onSubmit={e => { e.preventDefault(); void run(() => api.mentors.addCounsellingNote(m.id, { student_id: a.student_id, note: draft.note, categories: draft.categories.split(',').map(v => v.trim()).filter(Boolean), follow_up_date: draft.follow_up_date || null }), 'Private note saved.'); }}><textarea required className={field} placeholder="Private note (visible only to you)" value={draft.note} onChange={e => setNoteDraft({ ...noteDraft, [key]: { ...draft, note: e.target.value } })}/><input className={field} placeholder="Discussion categories, comma separated" value={draft.categories} onChange={e => setNoteDraft({ ...noteDraft, [key]: { ...draft, categories: e.target.value } })}/><label className="text-xs">Follow-up date<input className={field} type="date" value={draft.follow_up_date} onChange={e => setNoteDraft({ ...noteDraft, [key]: { ...draft, follow_up_date: e.target.value } })}/></label><button disabled={busy} className={button}>Save private note</button></form></details>; })}
      </article>) : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No meeting history matches these filters.</p>}</section>
    {role === 'staff' && <section className="space-y-3"><h3 className="font-semibold">My private notes and follow-ups</h3>{notes.length ? notes.map(n => <article key={n.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{meetings.find(m => m.id === n.meeting_id)?.attendees.find(a => a.student_id === n.student_id)?.student_name || n.student_id}</strong><span className="text-xs text-slate-600">{n.follow_up_date ? `Follow-up ${n.follow_up_date} · ${n.follow_up_status}` : 'No follow-up scheduled'}</span></div><p className="mt-2 whitespace-pre-wrap text-sm">{n.note}</p>{!!n.categories.length && <p className="mt-2 text-xs text-slate-600">{n.categories.join(' · ')}</p>}{n.follow_up_status === 'pending' && <button disabled={busy} className={button + ' mt-3'} onClick={() => void run(() => api.mentors.completeFollowup(n.id), 'Follow-up marked complete.')}>Mark follow-up complete</button>}</article>) : <p className="text-sm text-slate-500">No counselling notes recorded.</p>}</section>}
    {!isStudent && role !== 'staff' && <section className="space-y-3"><h3 className="font-semibold">Pending follow-ups</h3>{payload?.followups.length ? payload.followups.map(f => <article key={f.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm"><span>{f.student_name} · {f.academic_year}</span><span>{people.get(f.mentor_id) || 'Mentor'} · due {f.follow_up_date}</span></article>) : <p className="text-sm text-slate-500">No pending follow-ups in this view.</p>}</section>}
    {role === 'super_admin' && <section className="space-y-3"><h3 className="font-semibold">Mentoring audit activity</h3>{payload?.audits.length ? <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50"><tr>{['Action','Actor role','Department','Student','Status','Date'].map(x => <th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{payload.audits.map((a, i) => <tr key={a.id || i} className="border-t border-slate-100"><td className="p-3">{a.action}</td><td className="p-3">{a.actor_role}</td><td className="p-3">{a.department_id}</td><td className="p-3">{a.student_id}</td><td className="p-3">{a.status}</td><td className="p-3">{dateText(a.date || a.created_at)}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate-500">No audit activity recorded.</p>}</section>}
  </section>;
}
