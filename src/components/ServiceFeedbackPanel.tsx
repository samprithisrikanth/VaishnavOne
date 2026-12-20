import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Send } from 'lucide-react';
import type { User } from '@/types';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';

type Service = 'library' | 'apollo_shine';
type Feedback = { id: string; feedback_type: 'suggestion' | 'feedback'; title: string; message: string; student_name: string; submitter_role?: 'student' | 'staff' | 'hod'; status: 'new' | 'reviewed'; staff_response?: string; created_at: string };
const input = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100';
const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';

export function ServiceFeedbackPanel({ user, service, audience }: { user: User; service: Service; audience?: 'students' | 'faculty' }) {
  const isSubmitter = user.role === 'student' || (service === 'library' && ['staff', 'hod'].includes(user.role));
  const canRespond = user.role === 'librarian' || user.role === 'apollo_caretaker';
  const isStudent = user.role === 'student';
  const serviceLabel = service === 'library' ? 'Library' : 'Apollo Shine';
  const [items, setItems] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({ feedback_type: 'suggestion' as 'suggestion' | 'feedback', title: '', message: '' });
  const [responses, setResponses] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    setLoading(true);
    try { const result = await api.serviceFeedback.get(service); setItems((result.data || []).filter((item: Feedback) => !audience || (audience === 'students' ? !item.submitter_role || item.submitter_role === 'student' : ['staff', 'hod'].includes(item.submitter_role || '')))); }
    catch (error) { toast(error instanceof Error ? error.message : `Unable to load ${serviceLabel} feedback.`, 'error'); }
    finally { setLoading(false); }
  }, [service, serviceLabel, audience]);
  useEffect(() => { void load(); }, [load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try {
      await api.serviceFeedback.post({ service, ...draft });
      toast('Your message was sent to the service team.', 'success');
      setDraft({ feedback_type: 'suggestion', title: '', message: '' });
      await load();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to submit your message.', 'error'); }
    finally { setSaving(false); }
  }

  async function review(item: Feedback) {
    setSaving(true);
    try { await api.serviceFeedback.patch(item.id, { status: 'reviewed', staff_response: responses[item.id] || '' }); toast('Feedback marked as reviewed.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to update feedback.', 'error'); }
    finally { setSaving(false); }
  }

  return <div className="space-y-4">
    {isSubmitter && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5">
      <div><h2 className="font-semibold text-violet-950">{isStudent ? 'Student' : 'Faculty'} suggestions & feedback</h2><p className="mt-1 text-sm text-slate-600">Share an idea or feedback with the {serviceLabel} team. Avoid including private medical details.</p></div>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium text-slate-700">Type<select value={draft.feedback_type} onChange={(event) => setDraft({ ...draft, feedback_type: event.target.value as 'suggestion' | 'feedback' })} className={input}><option value="suggestion">Suggestion</option><option value="feedback">Feedback</option></select></label>
        <label className="space-y-1 text-sm font-medium text-slate-700">Title<input required maxLength={140} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} className={input} placeholder="Brief subject"/></label>
        <label className="space-y-1 text-sm font-medium text-slate-700 sm:col-span-2">Message<textarea required maxLength={3000} rows={3} value={draft.message} onChange={(event) => setDraft({ ...draft, message: event.target.value })} className={`${input} resize-y`} placeholder="Write your suggestion or feedback"/></label>
        <div className="sm:col-span-2"><button disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{saving ? <Loader2 size={16} className="animate-spin"/> : <Send size={16}/>}Send to {serviceLabel}</button></div>
      </form>
    </section>}
    <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
      <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3"><h2 className="font-semibold text-violet-950">{isSubmitter ? 'My submissions' : `${audience === 'faculty' ? 'Faculty' : 'Student'} ${serviceLabel} suggestions & feedback`}</h2><p className="mt-1 text-xs text-slate-600">{isSubmitter ? 'Your messages and any response from the service team.' : `Review ${audience === 'faculty' ? 'faculty' : 'student'} messages and leave a response when useful.`}</p></div>
      {loading ? <p className="flex justify-center py-10"><Loader2 className="animate-spin text-violet-700"/></p> : items.length ? <div className="divide-y divide-violet-100">{items.map((item) => <article key={item.id} className="space-y-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-violet-700">{item.feedback_type}</p><h3 className="mt-1 font-semibold text-slate-900">{item.title}</h3><p className="mt-1 text-xs text-slate-500">{isSubmitter ? 'Submitted' : `From ${item.student_name}${item.submitter_role && item.submitter_role !== 'student' ? ` · ${item.submitter_role.toUpperCase()}` : ''} · submitted`} {new Date(item.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' })}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.status === 'reviewed' ? 'bg-emerald-50 text-emerald-700' : 'bg-violet-100 text-violet-800'}`}>{item.status === 'reviewed' ? 'Reviewed' : 'New'}</span></div><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.message}</p>{item.staff_response && <p className="rounded-lg bg-violet-50 px-3 py-2 text-sm text-violet-950"><b>Team response:</b> {item.staff_response}</p>}{canRespond && !isSubmitter && item.status !== 'reviewed' && <div className="flex flex-col gap-2 sm:flex-row"><input maxLength={1000} value={responses[item.id] || ''} onChange={(event) => setResponses({ ...responses, [item.id]: event.target.value })} className={input} placeholder="Optional response to the student"/><button disabled={saving} onClick={() => void review(item)} className={`${button} shrink-0 bg-violet-700 text-white hover:bg-violet-800`}><Check size={15}/>Mark reviewed</button></div>}</article>)}</div> : <p className="px-4 py-10 text-center text-sm text-slate-500">{isSubmitter ? 'You have not sent any suggestions or feedback yet.' : `No ${audience === 'faculty' ? 'faculty' : 'student'} messages have been submitted yet.`}</p>}
    </section>
  </div>;
}
