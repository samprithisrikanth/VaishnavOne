import { useState } from 'react';
import type { User } from '@/types';
import { SectionSelector } from '@/components/ui/SectionSelector';
import { OfficialInformationPage } from '@/modules/official-information/OfficialInformationPage';
import { CampusAdminAnnouncements } from '@/modules/official-information/CampusAdminAnnouncements';
import { MeetingAnnouncementsPage } from '@/modules/meeting-announcements/MeetingAnnouncementsPage';
import { SuperAdminDashboard } from './SuperAdminDashboard';

export function AdminHome({ user }: { user: User }) {
  const [section, setSection] = useState<'announcements' | 'meetings' | 'users'>('announcements');
  const superAdmin = user.role === 'super_admin';
  if (user.role === 'campus_admin') return <CampusAdminAnnouncements user={user} />;
  return <div className="space-y-6">
    <header className="border-l-4 border-violet-500 pl-4"><h1 className="text-2xl font-bold text-slate-900">{superAdmin ? 'Dashboard' : 'My Dashboard'}</h1></header>
    <SectionSelector value={section} onChange={setSection} options={[
      { id: 'announcements', label: 'Official announcements' },
      { id: 'meetings', label: 'Meeting announcements' },
      ...(superAdmin ? [{ id: 'users', label: 'User management' } as const] : []),
    ]} />
    {section === 'users' && superAdmin
      ? <SuperAdminDashboard />
      : section === 'meetings'
        ? <MeetingAnnouncementsPage user={user} />
        : <OfficialInformationPage user={user} />}
  </div>;
}
