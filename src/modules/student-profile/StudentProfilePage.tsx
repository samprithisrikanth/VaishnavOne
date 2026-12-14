import { useState } from 'react';
import { CalendarDays, GraduationCap, UserRound } from 'lucide-react';
import type { User } from '@/types';
import { AcademicPage } from '@/modules/academics/AcademicPage';
import { StudentCampusEvents } from './StudentCampusEvents';

type Section = 'academics' | 'events';
const sections: { id: Section; label: string; icon: typeof GraduationCap }[] = [
  { id: 'academics', label: 'Academics', icon: GraduationCap },
  { id: 'events', label: 'Campus events', icon: CalendarDays },
];

export function StudentProfilePage({ user }: { user: User }) {
  const [section, setSection] = useState<Section>('academics');
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center gap-4 rounded-2xl border border-violet-200 bg-violet-50/70 p-4 sm:p-5">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-violet-700 text-lg font-bold text-white"><UserRound size={24}/></div>
      <div className="min-w-0 flex-1"><h1 className="text-2xl font-bold text-slate-900">My Profile</h1><p className="mt-1 text-sm text-slate-600">{user.name}{user.registerNumber ? ` · ${user.registerNumber}` : ''}</p><p className="mt-1 text-xs text-slate-500">{[user.academicProgram, user.department, user.academicYear, user.section && `Section ${user.section}`].filter(Boolean).join(' · ') || user.email}</p></div>
    </header>
    <nav aria-label="Profile sections" className="flex flex-wrap gap-2">
      {sections.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => setSection(id)} aria-current={section === id ? 'page' : undefined} className={`flex min-w-40 items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-semibold transition ${section === id ? 'border-violet-300 bg-violet-100 text-violet-950' : 'border-violet-100 bg-white text-slate-600 hover:bg-violet-50'}`}><Icon size={16}/>{label}</button>)}
    </nav>
    {section === 'academics' && <AcademicPage user={user} embedded/>}
    {section === 'events' && <StudentCampusEvents/>}
  </div>;
}
