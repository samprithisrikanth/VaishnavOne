import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Loader2, MapPin, RefreshCw, Send, Users } from 'lucide-react';
import type { User } from '@/types';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';

type Department = { id: string; name: string };
type Staff = { id: string; name: string; email: string; role: string; department_id: string };
type Meeting = { id: string; title: string; message: string; venue: string; event_date: string; event_time: string; meeting_type: string; audience: string; department_name?: string; recipient_name?: string; created_by_name?: string };
type AudienceType = 'individual_staff' | 'department' | 'college_roles';
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100';

export function MeetingAnnouncementsPage({ user: _user }: { user: User }) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [meetingType, setMeetingType] = useState<AudienceType>('individual_staff');
  const [draft, setDraft] = useState({ title: '', message: '', venue: '', event_date: '', event_time: '', department_id: '', recipient_id: '' });
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [meetingResult, recipientResult] = await Promise.all([api.meetings.get(''), api.meetings.get('/recipients')]);
      setMeetings(meetingResult.data || []);
      setDepartments(recipientResult.data?.departments || []);
      setStaff(recipientResult.data?.staff || []);
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to load meeting announcements.', 'error'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSending(true);
    try {
      await api.meetings.post('', { ...draft, meeting_type: meetingType });
      setDraft({ title: '', message: '', venue: '', event_date: '', event_time: '', department_id: '', recipient_id: '' });
      toast('Meeting announcement sent to the selected participants.', 'success');
      await load();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to publish this meeting announcement.', 'error'); }
    finally { setSending(false); }
  }

  const types: { id: AudienceType; label: string; helper: string; tint: string }[] = [
    { id: 'individual_staff', label: 'Individual staff meeting', helper: 'Send to one staff account.', tint: 'border-violet-200 bg-violet-50 text-violet-900' },
    { id: 'department', label: 'Department meeting', helper: 'Send to the department HOD and staff.', tint: 'border-sky-200 bg-sky-50 text-sky-900' },
    { id: 'college_roles', label: 'College staff and roles', helper: 'Send to active college accounts, excluding students.', tint: 'border-amber-200 bg-amber-50 text-amber-900' },
  ];

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-violet-500 pl-4"><div><h1 className="text-2xl font-bold text-slate-900">Meeting Announcements</h1><p className="mt-1 text-sm text-slate-500">Schedule meetings and notify the selected staff and campus roles.</p></div><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-violet-800"><RefreshCw size={16}/>Refresh</button></header>
    <section className="grid gap-3 md:grid-cols-3">{types.map((type) => <button key={type.id} type="button" onClick={() => setMeetingType(type.id)} aria-pressed={meetingType === type.id} className={`rounded-xl border p-4 text-left transition ${type.tint} ${meetingType === type.id ? 'ring-2 ring-violet-400 ring-offset-2' : 'opacity-80 hover:opacity-100'}`}><span className="font-semibold">{type.label}</span><span className="mt-1 block text-sm opacity-80">{type.helper}</span></button>)}</section>
    <form onSubmit={(event) => void publish(event)} className="rounded-2xl border border-violet-200 bg-white p-4 shadow-sm sm:p-6"><h2 className="flex items-center gap-2 font-semibold text-violet-950"><CalendarDays size={18}/>Create meeting announcement</h2><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium text-slate-700 sm:col-span-2">Meeting title<input required maxLength={180} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className={`${field} mt-1`} placeholder="e.g. Department curriculum review"/></label><label className="text-sm font-medium text-slate-700 sm:col-span-2">Details<textarea required maxLength={5000} rows={4} value={draft.message} onChange={(event) => setDraft({ ...draft, message: event.target.value })} className={`${field} mt-1 resize-y`} placeholder="Purpose and any preparation required"/></label>
    {meetingType === 'individual_staff' && <label className="text-sm font-medium text-slate-700 sm:col-span-2">Faculty or staff member<select required value={draft.recipient_id} onChange={(event) => setDraft({ ...draft, recipient_id: event.target.value })} className={`${field} mt-1`}><option value="">Select faculty or staff member</option>{staff.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.role.replaceAll('_', ' ')} · {person.email}</option>)}</select></label>}
    {meetingType === 'department' && <label className="text-sm font-medium text-slate-700 sm:col-span-2">Department<select required value={draft.department_id} onChange={(event) => setDraft({ ...draft, department_id: event.target.value })} className={`${field} mt-1`}><option value="">Select department</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
    <label className="text-sm font-medium text-slate-700">Date<input required type="date" value={draft.event_date} onChange={(event) => setDraft({ ...draft, event_date: event.target.value })} className={`${field} mt-1`}/></label><label className="text-sm font-medium text-slate-700">Time<input required type="time" value={draft.event_time} onChange={(event) => setDraft({ ...draft, event_time: event.target.value })} className={`${field} mt-1`}/></label><label className="text-sm font-medium text-slate-700 sm:col-span-2">Venue<input required maxLength={180} value={draft.venue} onChange={(event) => setDraft({ ...draft, venue: event.target.value })} className={`${field} mt-1`} placeholder="Room or campus location"/></label></div><p className="mt-3 text-xs text-slate-500">{meetingType === 'college_roles' ? 'Students are excluded from this announcement.' : meetingType === 'department' ? 'The selected department’s HOD and staff will be notified.' : 'Only the selected faculty or staff member will be notified.'}</p><button disabled={sending} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{sending ? <Loader2 size={16} className="animate-spin"/> : <Send size={16}/>}Publish meeting</button></form>
    <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3"><h2 className="font-semibold text-violet-950">Meeting history</h2><p className="mt-1 text-xs text-slate-600">Published meetings and their intended audience.</p></div>{loading ? <div className="flex justify-center p-10"><Loader2 className="animate-spin text-violet-700"/></div> : meetings.length ? <div className="divide-y divide-violet-100">{meetings.map((meeting) => <article key={meeting.id} className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5"><div className="min-w-0"><h3 className="font-semibold text-slate-900">{meeting.title}</h3><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{meeting.message}</p><p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><span className="inline-flex items-center gap-1"><CalendarDays size={13}/>{meeting.event_date} · {meeting.event_time}</span><span className="inline-flex items-center gap-1"><MapPin size={13}/>{meeting.venue}</span></p></div><span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800"><Users size={13}/>{meeting.audience}{meeting.department_name ? ` · ${meeting.department_name}` : ''}{meeting.recipient_name ? ` · ${meeting.recipient_name}` : ''}</span></article>)}</div> : <p className="p-8 text-center text-sm text-slate-500">No meeting announcements have been published.</p>}</section>
  </div>;
}
