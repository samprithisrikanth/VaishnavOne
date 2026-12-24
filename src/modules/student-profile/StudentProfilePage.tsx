import { useState } from 'react';
import { CalendarDays, ClipboardList, GraduationCap } from 'lucide-react';
import type { User } from '@/types';
import { AcademicPage } from '@/modules/academics/AcademicPage';
import { LeavePage } from '@/modules/leaves/LeavePage';
import { StudentCampusEvents } from './StudentCampusEvents';

type Section = 'academics' | 'leaves' | 'events';
const sections: { id: Section; label: string; icon: typeof GraduationCap }[] = [
  { id: 'academics', label: 'Academics', icon: GraduationCap },
  { id: 'leaves', label: 'Leave Management', icon: ClipboardList },
  { id: 'events', label: 'Campus events', icon: CalendarDays },
];

export function StudentProfilePage({ user }: { user: User }) {
  const [section, setSection] = useState<Section>('academics');
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center gap-4 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-100 via-indigo-50 to-sky-50 p-4 shadow-sm sm:p-5">
      <img src="/student-default-profile.png" alt={`${user.name} profile`} className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white object-cover shadow-sm" />
      <div className="min-w-0 flex-1"><h1 className="text-2xl font-bold text-slate-900">Student Hub</h1><p className="mt-1 text-sm text-slate-600">{user.name}{user.registerNumber ? ` · ${user.registerNumber}` : ''}</p><p className="mt-1 text-xs text-slate-500">{[user.academicProgram, user.department, user.academicYear, user.section && `Section ${user.section}`].filter(Boolean).join(' · ') || user.email}</p></div>
    </header>
    <nav aria-label="Profile sections" className="flex flex-wrap gap-2">
      {sections.map(({ id, label, icon: Icon }, index) => { const colors = [ ['border-violet-300 bg-violet-100 text-violet-950','border-violet-100 bg-white text-violet-800 hover:bg-violet-50'], ['border-emerald-300 bg-emerald-100 text-emerald-950','border-emerald-100 bg-white text-emerald-800 hover:bg-emerald-50'], ['border-sky-300 bg-sky-100 text-sky-950','border-sky-100 bg-white text-sky-800 hover:bg-sky-50'] ][index]; return <button key={id} type="button" onClick={() => setSection(id)} aria-current={section === id ? 'page' : undefined} className={`flex min-w-40 items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-semibold shadow-sm transition ${colors[section === id ? 0 : 1]}`}><Icon size={16}/>{label}</button>; })}
    </nav>
    {section === 'academics' && <AcademicPage user={user} embedded/>}
    {section === 'leaves' && <LeavePage user={user} />}
    {section === 'events' && <StudentCampusEvents/>}
  </div>;
}
