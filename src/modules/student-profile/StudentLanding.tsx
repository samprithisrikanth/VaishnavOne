import { useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, CalendarDays, ClipboardList, GraduationCap, HeartPulse, Library, Megaphone, UsersRound, Utensils } from 'lucide-react';
import type { User } from '@/types';
import type { PageId } from '@/nav';
import { api } from '@/lib/api';
import { Loader } from '@/components/ui/Loader';

type Session = { session_date: string; course: string; records: { status: string }[] };
type ClassSlot = { id: string; course: string; weekday?: string; day_order?: number; semester?: number; period_start?: number; start_time?: string; venue?: string; academic_year?: string };
type Exam = { id: string; title: string; course: string; exam_date: string; venue?: string };
type Assignment = { id: string; title: string; course: string; due_at: string; my_submission?: unknown };
type Notice = { id: string; title: string; published_at?: string; created_at?: string };
type Dashboard = { attendance: Session[]; timetable: ClassSlot[]; exams: Exam[]; assignments: Assignment[]; notices: Notice[]; profile: { academic_year?: string; academic_program?: string; department_name?: string } };

const services: { label: string; page: PageId; icon: typeof Library }[] = [
  { label: 'Library', page: 'library', icon: Library },
  { label: 'Canteen', page: 'canteen', icon: Utensils },
  { label: 'Events', page: 'events', icon: CalendarDays },
  { label: 'Mentor', page: 'mentor-connect', icon: UsersRound },
  { label: 'Scholarships', page: 'scholarships', icon: GraduationCap },
  { label: 'Apollo Shine', page: 'apollo-shine', icon: HeartPulse },
];
const dateKey = (date: Date) => date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const readable = (date?: string) => date && Number.isFinite(Date.parse(date)) ? new Date(date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }) : '';

export function StudentLanding({ user, onNavigate }: { user: User; onNavigate: (page: PageId) => void }) {
  const [data, setData] = useState<Dashboard>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    async function load() {
      try {
        const [attendance, timetable, exams, assignments, profile, notices] = await Promise.all([
          api.academics.get('/attendance'), api.academics.get('/timetable'),
          api.academics.get('/exams'), api.academics.get('/assignments'),
          api.academics.get('/profile'),
          api.from('official_information').select('*').order('created_at', { ascending: false }).limit(5),
        ]);
        if (notices.error) throw notices.error;
        if (active) setData({ attendance: attendance.data, timetable: timetable.data, exams: exams.data, assignments: assignments.data, profile: profile.data, notices: notices.data || [] });
      } catch { if (active) setError(true); }
    }
    void load();
    return () => { active = false; };
  }, [user.id, revision]);
  const now = new Date();
  const today = dateKey(now);
  const weekday = now.toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' });
  const dayNumber = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].indexOf(weekday);
  const records = data?.attendance.flatMap(session => session.records || []) || [];
  const counted = records.filter(record => record.status === 'present' || record.status === 'absent');
  const attendance = counted.length ? Math.round(100 * counted.filter(record => record.status === 'present').length / counted.length) + '%' : '—';
  const pending = data?.assignments.filter(item => !item.my_submission && Date.parse(item.due_at) >= now.getTime()) || [];
  const exams = data?.exams.filter(item => item.exam_date >= today) || [];
  const classes = data?.timetable.filter(item => item.weekday ? item.weekday === weekday : dayNumber > 0 && item.day_order === dayNumber) || [];
  const semester = [...new Set(data?.timetable.map(item => item.semester).filter(Boolean))];
  const academic = () => onNavigate('student-profile');

  return <div className="space-y-6 pb-8">
    <header className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#eee5ff] via-[#e8ddfb] to-[#d9c4f2] px-6 py-8 sm:px-9">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-[48%] bg-[url('/today-campus.svg')] bg-contain bg-right-bottom bg-no-repeat opacity-80 max-sm:opacity-25" />
      <div className="relative">
        <p className="flex items-center gap-2 text-sm font-semibold text-brand-700"><CalendarDays size={16}/>{now.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-brand-950 sm:text-4xl">Welcome, {user.name}!</h1>
        <p className="mt-2 text-sm text-brand-800">Your student dashboard</p>
      </div>
    </header>
    {error && <div role="alert" className="card p-4">Unable to load student data. <button className="text-brand-700 underline" onClick={() => setRevision(v => v + 1)}>Try again</button></div>}
    {!data && !error && <Loader />}
    {data && <>
      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          ['Attendance', attendance, BookOpen], ['Pending assignments', pending.length, ClipboardList],
          ['Upcoming exams', exams.length, GraduationCap],
          ['Current semester', semester.length === 1 ? String(semester[0]) : '—', CalendarDays],
        ].map(([label, value, Icon]) => {
          const Symbol = Icon as typeof Library;
          return <div key={String(label)} className="card p-4"><Symbol size={20} className="text-brand-600"/><p className="mt-3 text-xl font-bold text-brand-950">{String(value)}</p><p className="text-xs text-slate-600">{String(label)}</p></div>;
        })}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-semibold"><CalendarDays size={19} className="text-brand-600"/>Today's timetable</h2>
          {classes.length ? classes.sort((a,b) => (a.period_start || 0) - (b.period_start || 0)).map(item => <div key={item.id} className="mt-3 rounded-xl bg-brand-50 p-3"><p className="font-semibold">{item.course}</p><p className="text-sm text-slate-600">{[item.period_start && 'Period ' + item.period_start, item.start_time, item.venue].filter(Boolean).join(' · ')}</p></div>) : <p className="py-4 text-sm text-slate-500">No classes listed for today’s weekday or day order.</p>}
          <button className="mt-3 text-sm font-semibold text-brand-700" onClick={academic}>Open Student Hub <ArrowUpRight size={14} className="inline"/></button>
        </section>
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-semibold"><ClipboardList size={19} className="text-brand-600"/>Academic activities</h2>
          {[...pending.map(item => ({ id: item.id, title: item.title, detail: 'Assignment · ' + readable(item.due_at) })), ...exams.map(item => ({ id: item.id, title: item.title || item.course, detail: 'Exam · ' + readable(item.exam_date) }))].slice(0,6).map(item => <div key={item.id} className="border-b border-slate-100 py-3"><p className="font-medium">{item.title}</p><p className="text-xs text-slate-500">{item.detail}</p></div>)}
          {!pending.length && !exams.length && <p className="py-4 text-sm text-slate-500">No upcoming exams or pending assignments.</p>}
          <button className="mt-3 text-sm font-semibold text-brand-700" onClick={academic}>View academics</button>
        </section>
      </div>
      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Megaphone size={19} className="text-brand-600"/>Campus announcements</h2>
        {data.notices.length ? data.notices.map(item => <p key={item.id} className="border-b border-slate-100 py-3 text-sm">{item.title} <span className="text-slate-500"> · {readable(item.published_at || item.created_at)}</span></p>) : <p className="py-4 text-sm text-slate-500">No announcements available.</p>}
        <button className="text-sm font-semibold text-brand-700" onClick={() => onNavigate('official-information')}>View announcements</button>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold text-brand-950">Student Services</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{services.map(({ label, page, icon: Icon }) => <button key={page} className="card flex items-center gap-2 p-4 text-left text-sm font-semibold transition hover:-translate-y-0.5 hover:border-brand-300" onClick={() => onNavigate(page)}><Icon size={20} className="text-brand-600"/>{label}</button>)}</div>
      </section>
    </>}
  </div>;
}
