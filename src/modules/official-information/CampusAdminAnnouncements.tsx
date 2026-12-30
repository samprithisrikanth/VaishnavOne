import { lazy, Suspense, useState } from 'react';
import { CalendarDays, Megaphone } from 'lucide-react';
import { Loader } from '@/components/ui/Loader';
import { OfficialInformationPage } from './OfficialInformationPage';
import type { User } from '@/types';

const MeetingAnnouncementsPage = lazy(() => import('@/modules/meeting-announcements/MeetingAnnouncementsPage')
  .then(module => ({ default: module.MeetingAnnouncementsPage })));

const sections = [
  { id: 'official', label: 'Official announcements', icon: Megaphone },
  { id: 'meetings', label: 'Meeting announcements', icon: CalendarDays },
] as const;

export function CampusAdminAnnouncements({ user, initialSection = 'official' }: {
  user: User;
  initialSection?: 'official' | 'meetings';
}) {
  const [section, setSection] = useState(initialSection);
  if (user.role !== 'campus_admin') return null;

  return <div className="space-y-5">
    <nav aria-label="Announcement sections" className="inline-flex max-w-full flex-wrap gap-1.5 rounded-xl border border-brand-100 bg-white p-1.5 shadow-sm">
      {sections.map(({ id, label, icon: Icon }) => (
        <button type="button" key={id} aria-pressed={section === id} onClick={() => setSection(id)}
          className={`flex min-h-10 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${section === id
            ? 'bg-brand-100 text-brand-950'
            : 'text-slate-600 hover:bg-brand-50 hover:text-brand-800'}`}>
          <Icon size={16} aria-hidden="true" />{label}
        </button>
      ))}
    </nav>
    {section === 'official' ? <OfficialInformationPage user={user} /> : (
      <Suspense fallback={<Loader />}><MeetingAnnouncementsPage user={user} /></Suspense>
    )}
  </div>;
}
