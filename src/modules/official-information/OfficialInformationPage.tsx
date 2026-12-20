import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CalendarDays, Clock3, Loader2, Megaphone, Send } from 'lucide-react';
import type { User } from '@/types';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/ui/StatCard';
import { toast } from '@/lib/toast';

type OfficialInformation = {
  id: string;
  title: string;
  message: string;
  audience: 'all' | 'department' | 'department_staff';
  department_id?: string | null;
  author_name?: string;
  author_role?: string;
  created_by?: string;
  published_at: string;
};
type MedicalAnnouncement = {
  id: string; title: string; description: string; category: string; event_date: string;
  event_time: string; venue: string; audience: 'all' | 'department'; department_ids: string[];
  status: 'active' | 'cancelled'; approval_status?: 'pending' | 'approved' | 'rejected';
  submitted_by_name?: string; reviewer_name?: string; review_remarks?: string; reviewed_at?: string;
};

type Department = { id: string; name: string; code?: string };
type FacultyMeeting = {
  id: string; title: string; message: string; venue: string; event_date: string; event_time: string;
  audience?: string; meeting_type?: string; created_by_name?: string; department_name?: string;
};

export function OfficialInformationPage({ user }: { user: User }) {
  const canCirculate = ['hod', 'campus_admin', 'super_admin'].includes(user.role);
  const isAdmin = ['campus_admin', 'super_admin'].includes(user.role);
  const canReadOfficial = ['student', 'staff', 'hod', 'campus_admin', 'super_admin', 'maintenance', 'event_coordinator', 'canteen_staff', 'librarian', 'apollo_caretaker', 'security'].includes(user.role);
  const canReceiveFacultyMeeting = ['staff', 'hod', 'maintenance', 'event_coordinator', 'canteen_staff', 'librarian', 'apollo_caretaker', 'security'].includes(user.role);
  const [items, setItems] = useState<OfficialInformation[]>([]);
  const [medicalItems, setMedicalItems] = useState<MedicalAnnouncement[]>([]);
  const [facultyMeetings, setFacultyMeetings] = useState<FacultyMeeting[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [reviewingId, setReviewingId] = useState('');
  const [hodSection, setHodSection] = useState<'college' | 'mine'>('college');
  const [hodAudience, setHodAudience] = useState<'department_staff' | 'department'>('department');
  const [readerFilter, setReaderFilter] = useState<'all' | 'college' | 'hod'>('all');
  const [showFacultyMeetings, setShowFacultyMeetings] = useState(false);

  const loadInformation = useCallback(async () => {
    setLoading(true);
    const [{ data, error }, { data: departmentData }] = await Promise.all([
      canReadOfficial ? api.from('official_information').select('*').order('published_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      isAdmin ? api.from('departments').select('*').order('name') : Promise.resolve({ data: [] }),
    ]);
    if (error) toast(error.message || 'Unable to load official information.', 'error');
    else setItems((data || []) as OfficialInformation[]);
    setDepartments((departmentData || []) as Department[]);
    if (canReceiveFacultyMeeting) {
      try {
        const meetings = await api.meetings.get('');
        setFacultyMeetings((meetings.data || []) as FacultyMeeting[]);
      } catch (cause) {
        setFacultyMeetings([]);
        toast(cause instanceof Error ? cause.message : 'Unable to load faculty meeting announcements.', 'error');
      }
    } else setFacultyMeetings([]);
    if (isAdmin || user.role === 'student') {
      try {
        const medical = await api.medical.get('/announcements');
        setMedicalItems((medical.data || []) as MedicalAnnouncement[]);
      } catch (cause) {
        toast(cause instanceof Error ? cause.message : 'Unable to load healthcare updates.', 'error');
      }
    } else setMedicalItems([]);
    setLoading(false);
  }, [canReadOfficial, canReceiveFacultyMeeting, isAdmin, user.role]);

  useEffect(() => { void loadInformation(); }, [loadInformation]);

  const departmentName = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);
  const nonTeachingRole = ['maintenance', 'event_coordinator', 'canteen_staff', 'librarian', 'apollo_caretaker', 'security'].includes(user.role);
  const readerItems = items.filter((item) => nonTeachingRole ? item.author_role !== 'hod' : readerFilter === 'all' || (readerFilter === 'hod' ? item.author_role === 'hod' : item.author_role !== 'hod'));
  const hodDepartmentId = user.academicDepartmentId || user.department || '';
  const publishedByHod = items.filter((item) => item.created_by === user.id || (!item.created_by && item.author_role === 'hod' && item.department_id === hodDepartmentId));
  const collegeItems = items.filter((item) => item.author_role !== 'hod');
  const visibleItems = user.role === 'hod' ? (hodSection === 'mine' ? publishedByHod : collegeItems) : readerItems;
  const publishedDate = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }); };
  const publishedTime = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }); };

  async function circulate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    const { error } = await api.from('official_information').insert({
      title: title.trim(),
      message: message.trim(),
      audience: user.role === 'hod' ? hodAudience : 'all',
      department_id: user.role === 'hod' ? (user.academicDepartmentId || user.department) : null,
    });
    setSending(false);
    if (error) {
      toast(error.message || 'Unable to circulate information.', 'error');
      return;
    }
    setTitle('');
    setMessage('');
    toast(user.role === 'hod' ? 'Department announcement published to your students and staff.' : 'College announcement published to everyone.', 'success');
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

      {user.role === 'hod' && <div className="mb-4 flex flex-wrap gap-2 border-b border-violet-200 pb-4"><button type="button" onClick={() => { setShowFacultyMeetings(false); setHodSection('college'); }} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${!showFacultyMeetings && hodSection === 'college' ? 'bg-violet-700 text-white' : 'bg-violet-50 text-violet-800 hover:bg-violet-100'}`}>College announcements</button><button type="button" onClick={() => { setShowFacultyMeetings(false); setHodSection('mine'); }} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${!showFacultyMeetings && hodSection === 'mine' ? 'bg-violet-700 text-white' : 'bg-violet-50 text-violet-800 hover:bg-violet-100'}`}>My announcements</button><button type="button" onClick={() => setShowFacultyMeetings(true)} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${showFacultyMeetings ? 'bg-violet-700 text-white' : 'bg-violet-50 text-violet-800 hover:bg-violet-100'}`}>Faculty meeting announcements</button></div>}
      {canReceiveFacultyMeeting && user.role !== 'hod' && <div className="mb-4 flex flex-wrap gap-2 border-b border-violet-200 pb-4">{canReadOfficial && <button type="button" onClick={() => setShowFacultyMeetings(false)} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${!showFacultyMeetings ? 'bg-violet-700 text-white' : 'bg-violet-50 text-violet-800 hover:bg-violet-100'}`}>Official announcements</button>}<button type="button" onClick={() => setShowFacultyMeetings(true)} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${showFacultyMeetings ? 'bg-violet-700 text-white' : 'bg-violet-50 text-violet-800 hover:bg-violet-100'}`}>Faculty meeting announcements</button></div>}

      {!showFacultyMeetings && canCirculate && (user.role !== 'hod' || hodSection === 'mine') && (
        <form onSubmit={circulate} className="mb-6 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center gap-2 text-navy-900">
            <Megaphone className="h-5 w-5 text-violet-700" />
            <h2 className="text-lg font-semibold">{user.role === 'hod' ? 'Create my department announcement' : 'Create college announcement'}</h2>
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
            {isAdmin && <label className="text-sm font-medium text-slate-700">Audience<select value="all" disabled className="input mt-1"><option value="all">Everyone in the application</option></select></label>}
            {user.role === 'hod' && <label className="text-sm font-medium text-slate-700">Audience<select value={hodAudience} onChange={(event) => setHodAudience(event.target.value as 'department_staff' | 'department')} className="input mt-1"><option value="department_staff">Staff in my department</option><option value="department">Overall department (students and staff)</option></select></label>}
          </div>
          <button disabled={sending} className="btn-primary mt-4 disabled:opacity-60" type="submit">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {sending ? 'Circulating…' : user.role === 'hod' ? (hodAudience === 'department_staff' ? 'Circulate to department staff' : 'Circulate to department') : 'Circulate to everyone'}
          </button>
        </form>
      )}

      {user.role === 'campus_admin' && medicalItems.some((item) => item.approval_status === 'pending') && <section className="mb-6 overflow-hidden rounded-2xl border border-violet-200 bg-violet-50/50 shadow-sm"><div className="border-b border-violet-100 bg-violet-100/70 px-4 py-3"><h2 className="font-semibold text-violet-950">Apollo Shine updates awaiting approval</h2><p className="mt-1 text-xs text-slate-600">Approved updates are published in the student Official Information module.</p></div><div className="divide-y divide-violet-100">{medicalItems.filter((item) => item.approval_status === 'pending').map((item) => <article key={item.id} className="bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-semibold text-slate-900">{item.title}</h3><p className="mt-1 text-xs font-medium text-violet-700">{item.category} · Submitted by {item.submitted_by_name || 'Apollo Shine Caretaker'}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.description}</p><p className="mt-2 text-xs text-slate-500">{new Date(`${item.event_date}T${item.event_time}:00+05:30`).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} · {item.venue} · {item.audience === 'all' ? 'All students' : 'Selected departments'}</p></div><span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Pending review</span></div><div className="mt-4 flex justify-end gap-2"><button type="button" disabled={!!reviewingId} onClick={() => void reviewMedicalUpdate(item, 'reject')} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Reject</button><button type="button" disabled={!!reviewingId} onClick={() => void reviewMedicalUpdate(item, 'approve')} className="rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50">{reviewingId === item.id ? 'Saving…' : 'Approve and publish'}</button></div></article>)}</div></section>}

      {showFacultyMeetings && <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-2"><CalendarDays className="h-5 w-5 text-violet-700" /><div><h2 className="text-lg font-semibold text-navy-900">Faculty meeting announcements</h2><p className="mt-1 text-sm text-slate-500">Meetings addressed to you as a faculty member or HOD.</p></div></div>
        {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-violet-700" /></div> : facultyMeetings.length === 0 ? <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">There are no faculty meeting announcements for your account.</p> : <div className="space-y-3">{facultyMeetings.map((meeting) => <article key={meeting.id} className="rounded-xl border border-violet-100 bg-violet-50/40 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-800">{meeting.audience || 'Faculty meeting'}</span><h3 className="mt-2 text-lg font-semibold text-navy-900">{meeting.title}</h3></div>{meeting.department_name && <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-600">{meeting.department_name}</span>}</div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{meeting.message}</p><div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-violet-100 pt-3 text-xs text-slate-600"><span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-violet-600" />{publishedDate(`${meeting.event_date}T${meeting.event_time}:00+05:30`)}</span><span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5 text-violet-600" />{meeting.event_time}</span><span>{meeting.venue}</span><span>Published by {meeting.created_by_name || 'Campus Admin'}</span></div></article>)}</div>}
      </section>}

      {!showFacultyMeetings && canReadOfficial && (user.role !== 'hod' || hodSection === 'college' || hodSection === 'mine') && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Bell className="h-5 w-5 text-violet-700" /><div><h2 className="text-lg font-semibold text-navy-900">{user.role === 'hod' ? (hodSection === 'college' ? 'College announcements' : 'My published announcements') : 'Official announcements'}</h2><p className="mt-1 text-sm text-slate-500">{user.role === 'hod' ? (hodSection === 'college' ? 'Announcements circulated by Campus Admin and Super Admin.' : 'Announcements you have circulated to department staff or the overall department.') : 'College-wide and department announcements for your account.'}</p></div></div>
          {['student', 'staff'].includes(user.role) && <div className="flex flex-wrap gap-2">{([{ id: 'all', label: 'All announcements' }, { id: 'college', label: 'College announcements' }, { id: 'hod', label: 'HOD announcements' }] as const).map((option) => <button key={option.id} type="button" onClick={() => setReaderFilter(option.id)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${readerFilter === option.id ? 'bg-violet-700 text-white' : 'bg-violet-50 text-violet-800 hover:bg-violet-100'}`}>{option.label}</button>)}</div>}
        </div>
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-violet-700" /></div>
        ) : visibleItems.length === 0 && !medicalItems.some((item) => (item.approval_status === 'approved' || !item.approval_status) && item.status === 'active') ? (
          <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">There is no official information to show right now.</p>
        ) : (
          <div className="space-y-3">
            {visibleItems.map((item) => (
              <article key={item.id} className="rounded-xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${item.author_role === 'hod' ? 'bg-sky-50 text-sky-800' : 'bg-violet-50 text-violet-800'}`}>{item.author_role === 'hod' ? 'HOD announcement' : 'College announcement'}</span><h3 className="mt-2 text-lg font-semibold text-navy-900">{item.title}</h3></div>
                  {item.audience !== 'all' && <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">{item.audience === 'department_staff' ? 'Department staff' : departmentName.get(item.department_id || '') || 'Your department'}</span>}
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.message}</p>
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-violet-600" />{publishedDate(item.published_at)}</span>
                  <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5 text-violet-600" />{publishedTime(item.published_at)}</span>
                  {item.author_name && <span>Published by {item.author_name}</span>}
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
      </section>}
    </div>
  );
}
