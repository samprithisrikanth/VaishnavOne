import { Loader } from '@/components/ui/Loader';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';

type Meeting = { id: string; date: string; academic_year: string; status: string; attendees: Array<{ student_id: string; student_name: string }> };
type Note = { id: string; meeting_id: string; student_id: string; note: string; categories: string[]; follow_up_date?: string; follow_up_status: string };
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm';
const button = 'rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';

export function MentorPrivateNotes() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [meeting, setMeeting] = useState('');
  const [student, setStudent] = useState('');
  const [draft, setDraft] = useState({ note: '', categories: '', followUp: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try {
      const [progress, saved] = await Promise.all([api.mentors.progress(), api.mentors.counsellingNotes()]);
      setMeetings(progress.data.meetings || []);
      setNotes(saved.data || []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load private notes.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const attendees = meetings.find(m => m.id === meeting)?.attendees || [];
  const studentName = (n: Note) => meetings.find(m => m.id === n.meeting_id)?.attendees.find(a => a.student_id === n.student_id)?.student_name || n.student_id;
  const save = async () => {
    setBusy(true);
    try {
      await api.mentors.addCounsellingNote(meeting, { student_id: student, note: draft.note,
        categories: draft.categories.split(',').map(v => v.trim()).filter(Boolean), follow_up_date: draft.followUp || null });
      setDraft({ note: '', categories: '', followUp: '' }); setStudent(''); setEditing(false);
      toast('Private note saved.', 'success'); await load();
    } catch (e) { toast(e instanceof Error ? e.message : 'Unable to save note.', 'error'); }
    finally { setBusy(false); }
  };
  const complete = async (id: string) => {
    setBusy(true);
    try { await api.mentors.completeFollowup(id); toast('Follow-up marked complete.', 'success'); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Unable to complete follow-up.', 'error'); }
    finally { setBusy(false); }
  };
  return <section className="space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-violet-950">Private counselling notes</h2>
        <p className="text-sm text-slate-600">Your confidential mentoring notes and follow-ups.</p></div>
      <button className={button} onClick={() => setEditing(!editing)}>{editing ? 'Close form' : 'Add note'}</button>
    </header>
    {loading && <p role="status" className="text-sm text-slate-600"><Loader /></p>}
    {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{error} <button className={button} onClick={() => void load()}>Retry</button></div>}
    {editing && <form className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
      <label className="text-sm">Meeting<select className={field} required value={meeting} onChange={e => { setMeeting(e.target.value); setStudent(''); }}>
        <option value="">Select meeting</option>{meetings.filter(m => m.status !== 'cancelled').map(m => <option key={m.id} value={m.id}>{m.date} · {m.academic_year}</option>)}
      </select></label>
      <label className="text-sm">Student<select className={field} required value={student} onChange={e => setStudent(e.target.value)}>
        <option value="">Select student</option>{attendees.map(a => <option key={a.student_id} value={a.student_id}>{a.student_name}</option>)}
      </select></label>
      <label className="text-sm sm:col-span-2">Private note<textarea className={field} required value={draft.note} onChange={e => setDraft({ ...draft, note: e.target.value })}/></label>
      <label className="text-sm">Discussion categories<input className={field} placeholder="Comma separated" value={draft.categories} onChange={e => setDraft({ ...draft, categories: e.target.value })}/></label>
      <label className="text-sm">Follow-up date<input type="date" className={field} value={draft.followUp} onChange={e => setDraft({ ...draft, followUp: e.target.value })}/></label>
      <button disabled={busy || !student || !draft.note.trim()} className={button + ' justify-self-start'}>Save note</button>
    </form>}
    {!loading && !error && !notes.length && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No private notes recorded.</p>}
    {notes.length > 0 && <div className="divide-y divide-slate-100 rounded-xl border border-violet-200 bg-white">
      {notes.map(n => <details key={n.id} className="p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-violet-950">{studentName(n)} <span className="ml-2 font-normal text-slate-500">{n.follow_up_date ? `Follow-up ${n.follow_up_date}` : 'No follow-up'}</span></summary>
        <p className="mt-2 whitespace-pre-wrap text-slate-700">{n.note}</p>
        {!!n.categories?.length && <p className="mt-1 text-slate-500">{n.categories.join(' · ')}</p>}
        {n.follow_up_status === 'pending' && <button disabled={busy} className={button + ' mt-2'} onClick={() => void complete(n.id)}>Complete follow-up</button>}
      </details>)}
    </div>}
  </section>;
}
