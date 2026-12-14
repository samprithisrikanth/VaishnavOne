import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CalendarDays, Loader2, Megaphone, Send } from 'lucide-react';
import type { User } from '@/types';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/ui/StatCard';
import { toast } from '@/lib/toast';

type OfficialInformation = {
  id: string;
  title: string;
  message: string;
  audience: 'all' | 'department';
  department_id?: string | null;
  author_name?: string;
  author_role?: string;
  published_at: string;
};
type MedicalAnnouncement = {
  id: string; title: string; description: string; category: string; event_date: string;
  event_time: string; venue: string; audience: 'all' | 'department'; department_ids: string[];
  status: 'active' | 'cancelled'; approval_status?: 'pending' | 'approved' | 'rejected';
  submitted_by_name?: string; reviewer_name?: string; review_remarks?: string; reviewed_at?: string;
};

type Department = { id: string; name: string; code?: string };

export function OfficialInformationPage({ user }: { user: User }) {
  const canCirculate = ['hod', 'campus_admin', 'super_admin'].includes(user.role);
  const isAdmin = ['campus_admin', 'super_admin'].includes(user.role);
  const [items, setItems] = useState<OfficialInformation[]>([]);
  const [medicalItems, setMedicalItems] = useState<MedicalAnnouncement[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'all' | 'department'>('all');
  const [departmentId, setDepartmentId] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [reviewingId, setReviewingId] = useState('');

  const loadInformation = useCallback(async () => {
    setLoading(true);
    const [{ data, error }, { data: departmentData }] = await Promise.all([
      api.from('official_information').select('*').order('published_at', { ascending: false }),
      isAdmin ? api.from('departments').select('*').order('name') : Promise.resolve({ data: [] }),
    ]);
    if (error) toast(error.message || 'Unable to load official information.', 'error');
    else setItems((data || []) as OfficialInformation[]);
    setDepartments((departmentData || []) as Department[]);
    if (isAdmin || user.role === 'student') {
      try {
        const medical = await api.medical.get('/announcements');
        setMedicalItems((medical.data || []) as MedicalAnnouncement[]);
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : 'Unable to load healthcare updates.', 'error');
      }
    } else setMedicalItems([]);
    setLoading(false);
  }, [isAdmin, user.role]);

  useEffect(() => { void loadInformation(); }, [loadInformation]);

  const departmentName = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);

  async function circulate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    const { error } = await api.from('official_information').insert({
      title: title.trim(),
      message: message.trim(),
      audience: user.role === 'hod' ? 'department' : audience,
      department_id: user.role === 'hod' ? (user.academicDepartmentId || user.department) : (audience === 'department' ? departmentId : null),
    });
    setSending(false);
    if (error) {
      toast(error.message || 'Unable to circulate information.', 'error');
      return;
    }
    setTitle('');
    setMessage('');
    toast('Official information circulated to students.', 'success');
    await loadInformation();
  }

  async function reviewMedicalUpdate(item: MedicalAnnouncement, decision: 'approve' | 'reject') {
    setReviewingId(item.id);
    try {
      const remarks = decision === 'reject' ? window.prompt('Optional rejection note for the Apollo Shine caretaker:') || '' : '';
      await api.medical.post(`/announcements/${encodeURIComponent(item.id)}/review`, { decision, remarks });
      toast(decision === 'approve' ? 'Healthcare update approved and made visible to students.' : 'Healthcare update rejected.', 'success');
      await loadInformation();
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : 'Unable to review healthcare update.', 'error');
    } finally { setReviewingId(''); }
  }

  return (
    <div>
      <PageHeader title="Official Information" subtitle="Read campus notices, department updates, and approved Apollo Shine healthcare information." />

      {canCirculate && (
        <form onSubmit={circulate} className="mb-6 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-2 text-navy-900">
            <Megaphone className="h-5 w-5 text-violet-700" />
            <h2 className="text-lg font-semibold">Circulate information</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Title
              <input required maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} className="input mt-1" placeholder="e.g. Semester examination schedule" />
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Information
              <textarea required maxLength={10000} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className="input mt-1 h-auto resize-y" placeholder="Write the official update for students..." />
            </label>
            {isAdmin && (
              <>
                <label className="text-sm font-medium text-slate-700">
                  Audience
                  <select value={audience} onChange={(e) => setAudience(e.target.value as 'all' | 'department')} className="input mt-1">
                    <option value="all">All students</option>
                    <option value="department">One department</option>
                  </select>
                </label>
                {audience === 'department' && (
                  <label className="text-sm font-medium text-slate-700">
                    Department
                    <select required value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="input mt-1">
                      <option value="">Select department</option>
                      {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                    </select>
                  </label>
                )}
              </>
            )}
            {user.role === 'hod' && <p className="text-sm text-violet-700 sm:col-span-2">This notice will be circulated to students in your department.</p>}
          </div>
          <button disabled={sending} className="btn-primary mt-4 disabled:opacity-60" type="submit">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {sending ? 'Circulating…' : 'Circulate to students'}
          </button>
        </form>
      )}

      {user.role === 'campus_admin' && medicalItems.some((item) => item.approval_status === 'pending') && <section className="mb-6 overflow-hidden rounded-2xl border border-violet-200 bg-violet-50/50 shadow-sm"><div className="border-b border-violet-100 bg-violet-100/70 px-4 py-3"><h2 className="font-semibold text-violet-950">Apollo Shine updates awaiting approval</h2><p className="mt-1 text-xs text-slate-600">Approved updates are published in the student Official Information module.</p></div><div className="divide-y divide-violet-100">{medicalItems.filter((item) => item.approval_status === 'pending').map((item) => <article key={item.id} className="bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-semibold text-slate-900">{item.title}</h3><p className="mt-1 text-xs font-medium text-violet-700">{item.category} · Submitted by {item.submitted_by_name || 'Apollo Shine Caretaker'}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.description}</p><p className="mt-2 text-xs text-slate-500">{new Date(`${item.event_date}T${item.event_time}:00+05:30`).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} · {item.venue} · {item.audience === 'all' ? 'All students' : 'Selected departments'}</p></div><span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Pending review</span></div><div className="mt-4 flex justify-end gap-2"><button type="button" disabled={!!reviewingId} onClick={() => void reviewMedicalUpdate(item, 'reject')} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Reject</button><button type="button" disabled={!!reviewingId} onClick={() => void reviewMedicalUpdate(item, 'approve')} className="rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50">{reviewingId === item.id ? 'Saving…' : 'Approve and publish'}</button></div></article>)}</div></section>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Bell className="h-5 w-5 text-violet-700" />
          <h2 className="text-lg font-semibold text-navy-900">Information circulated</h2>
        </div>
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-violet-700" /></div>
        ) : items.length === 0 && !medicalItems.some((item) => (item.approval_status === 'approved' || !item.approval_status) && item.status === 'active') ? (
          <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">There is no official information to show right now.</p>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <article key={item.id} className="rounded-xl border border-violet-100 bg-violet-50/60 p-4 transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-semibold text-navy-900">{item.title}</h3>
                  {item.audience === 'department' && <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-violet-700">{departmentName.get(item.department_id || '') || (user.role === 'student' ? 'Your department' : 'Department')}</span>}
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.message}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{new Date(item.published_at).toLocaleString()}</span>
                  {item.author_name && <span>Circulated by {item.author_name}</span>}
                </div>
              </article>
            ))}
            {medicalItems.filter((item) => (item.approval_status === 'approved' || !item.approval_status) && item.status === 'active').map((item) => (
              <article key={`medical-${item.id}`} className="rounded-xl border border-violet-100 bg-violet-50/60 p-4 transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold text-navy-900">{item.title}</h3><p className="mt-1 text-xs font-medium text-violet-700">Apollo Shine · {item.category}</p></div><span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-violet-700">Healthcare update</span></div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.description}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500"><span>{new Date(`${item.event_date}T${item.event_time}:00+05:30`).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</span><span>{item.venue}</span><span>{item.audience === 'all' ? 'All students' : 'Your department'}</span></div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
