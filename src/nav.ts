import type { Role } from '@/types';
import {
  LayoutDashboard,
  Bell,
  BarChart3,
  BookOpen,
  Building2,
  QrCode,
  CalendarCheck,
  DoorOpen,
  UsersRound,
  CalendarDays,
  Clock3,
  ClipboardList,
  Megaphone,
  Sun,
  Wrench,
  ScanLine,
  UserCog,
  HeartPulse,
  GraduationCap,
  Library,
  Utensils,
  type LucideIcon,
} from 'lucide-react';

export type PageId =
  | 'today'
  | 'my-profile'
  | 'super-admin'
  | 'user-management'
  | 'campus-admin'
  | 'admin-complaints'
  | 'student'
  | 'student-profile'
  | 'official-information'
  | 'meeting-announcements'
  | 'ai-assistant'
  | 'staff-complaints'
  | 'maintenance'
  | 'security'
  | 'security-visitors'
  | 'visitor-approvals'
  | 'analytics'
  | 'hall-booking'
  | 'classrooms'
  | 'substitutes'
  | 'leaves'
  | 'scholarships'
  | 'mentor-connect'
  | 'gate-pass'
  | 'events'
  | 'latecomers'
  | 'apollo-shine'
  | 'health-care'
  | 'apollo-updates'
  | 'apollo-medicine-stocks'
  | 'academic-hub'
  | 'library'
  | 'library-add-book'
  | 'canteen'
  | 'canteen-cafeteria'
  | 'canteen-foodies-gram';

export interface NavItem {
  id: PageId;
  label: string;
  icon: LucideIcon;
  roles: Role[];
}

export const STUDENT_NAV_GROUPS = [
  { label: 'Today', icon: Sun, items: ['today', 'student-profile'] },
  { label: 'Study', icon: BookOpen, items: ['library', 'scholarships', 'mentor-connect'] },
  { label: 'Campus', icon: Building2, items: ['canteen', 'events', 'apollo-shine'] },
  { label: 'Requests', icon: ClipboardList, items: ['student', 'leaves', 'gate-pass', 'latecomers'] },
  { label: 'Notices', icon: Megaphone, items: ['official-information'] },
] as const satisfies ReadonlyArray<{ label: string; icon: LucideIcon; items: readonly PageId[] }>;

type NavGroup = { label: string; icon: LucideIcon; items: readonly PageId[] };

const SECURITY_NAV_GROUPS: readonly NavGroup[] = [
  { label: 'Security', icon: ScanLine, items: ['security', 'security-visitors'] },
];

export function groupsFor(role: Role): readonly NavGroup[] | undefined {
  if (role === 'student') return STUDENT_NAV_GROUPS;
  if (role === 'security') return SECURITY_NAV_GROUPS;
  const faculty = role === 'staff' || role === 'hod';
  if (!faculty && role !== 'super_admin' && role !== 'campus_admin') return;
  return [
    { label: 'Today', icon: Sun, items: ['today'] },
    { label: 'Study', icon: BookOpen, items: faculty
      ? ['academic-hub', 'scholarships', 'mentor-connect']
      : ['scholarships', 'mentor-connect'] },
    { label: 'Campus', icon: Building2, items: faculty
      ? ['library', 'canteen', 'analytics', 'classrooms', 'events', 'apollo-shine']
      : role === 'super_admin'
        ? ['analytics', 'events', 'hall-booking', 'classrooms', 'canteen', 'apollo-shine', 'library']
        : ['analytics', 'events', 'hall-booking', 'classrooms', 'apollo-shine', 'library', 'latecomers'] },
    { label: 'Requests', icon: ClipboardList, items: faculty
      ? ['staff-complaints', 'hall-booking', 'substitutes', 'leaves', 'gate-pass', 'latecomers']
      : ['admin-complaints', 'leaves'] },
    { label: 'Notices', icon: Megaphone, items: ['official-information'] },
  ];
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'today', label: 'Today', icon: Sun, roles: ['student', 'staff', 'hod', 'campus_admin', 'super_admin'] },
  { id: 'campus-admin', label: 'My Dashboard', icon: LayoutDashboard, roles: ['campus_admin'] },
  // Super Admin
  {
    id: 'super-admin',
    label: 'Dashboard',
    icon: UserCog,
    roles: ['super_admin'],
  },
  {
    id: 'user-management',
    label: 'User Management',
    icon: UserCog,
    roles: ['super_admin'],
  },

  {
    id: 'admin-complaints',
    label: 'Complaint Management',
    icon: Wrench,
    roles: ['campus_admin', 'super_admin'],
  },

  // Student navigation entries are grouped in the sidebar separately.
  {
    id: 'student-profile',
    label: 'Student Hub',
    icon: GraduationCap,
    roles: ['student'],
  },
  // Student: my complaints
  {
    id: 'student',
    label: 'My Complaints',
    icon: LayoutDashboard,
    roles: ['student'],
  },
  {
    id: 'official-information',
    label: 'Official Announcements',
    icon: CalendarCheck,
    roles: ['student', 'staff', 'hod', 'campus_admin', 'super_admin', 'maintenance', 'event_coordinator', 'canteen_staff', 'librarian', 'apollo_caretaker', 'security'],
  },
  {
    id: 'meeting-announcements',
    label: 'Meeting Announcements',
    icon: CalendarDays,
    roles: ['campus_admin', 'super_admin'],
  },
  {
    id: 'academic-hub',
    label: 'Academics',
    icon: GraduationCap,
    roles: ['staff', 'hod'],
  },
  {
    id: 'library',
    label: 'Library',
    icon: Library,
    roles: ['student', 'staff', 'hod', 'librarian', 'super_admin', 'campus_admin'],
  },
  { id: 'canteen', label: 'College Canteen', icon: Utensils, roles: ['student', 'staff', 'hod', 'campus_admin', 'super_admin', 'canteen_staff'] },
  { id: 'canteen-cafeteria', label: 'Cafeteria', icon: Utensils, roles: ['canteen_staff'] },
  { id: 'canteen-foodies-gram', label: 'Foodies Gram', icon: Utensils, roles: ['canteen_staff'] },

  // Staff: raise & view complaints
  {
    id: 'staff-complaints',
    label: 'Complaints',
    icon: Wrench,
    roles: ['staff', 'hod'],
  },

  // Maintenance: resolve assigned complaints
  {
    id: 'maintenance',
    label: 'Assigned Complaints',
    icon: Wrench,
    roles: ['maintenance'],
  },

  // Security: gate pass scanning
  {
    id: 'security',
    label: 'Gate Pass',
    icon: ScanLine,
    roles: ['security'],
  },
  {
    id: 'security-visitors',
    label: 'Visitors',
    icon: UsersRound,
    roles: ['security'],
  },
  {
    id: 'visitor-approvals',
    label: 'Visitor Approvals',
    icon: UsersRound,
    roles: ['staff', 'hod', 'campus_admin', 'super_admin'],
  },

  // Analytics
  {
    id: 'analytics',
    label: 'Campus Pulse',
    icon: BarChart3,
    roles: ['campus_admin', 'super_admin', 'hod', 'staff'],
  },

  // Hall Booking
  {
    id: 'hall-booking',
    label: 'Hall Booking',
    icon: CalendarDays,
    roles: ['campus_admin', 'super_admin', 'hod', 'staff'],
  },

  // Classroom Management
  {
    id: 'classrooms',
    label: 'Classroom Management',
    icon: DoorOpen,
    roles: ['campus_admin', 'super_admin', 'hod', 'staff'],
  },
  { id: 'substitutes', label: 'Staff Substitute Management', icon: UsersRound, roles: ['staff', 'hod'] },
  { id: 'leaves', label: 'Leave Management', icon: CalendarDays, roles: ['student', 'staff', 'hod', 'campus_admin', 'super_admin'] },
  { id: 'scholarships', label: 'Scholarships', icon: GraduationCap, roles: ['student', 'staff', 'hod', 'campus_admin', 'super_admin'] },
  { id: 'mentor-connect', label: 'Mentor Connect', icon: UsersRound, roles: ['super_admin', 'campus_admin', 'hod', 'staff', 'student'] },

  // Gate Pass
  {
    id: 'gate-pass',
    label: 'Gate Pass',
    icon: QrCode,
    roles: ['hod', 'staff', 'student'],
  },

  // Events
  {
    id: 'events',
    label: 'Events',
    icon: CalendarCheck,
    roles: ['campus_admin', 'super_admin', 'hod', 'staff', 'student', 'event_coordinator'],
  },

  // Latecomers
  {
    id: 'latecomers',
    label: 'Latecomer Management',
    icon: Clock3,
    roles: ['campus_admin', 'hod', 'staff', 'security', 'student'],
  },
  {
    id: 'apollo-shine',
    label: 'Apollo Shine Medical',
    icon: HeartPulse,
    roles: ['student', 'staff', 'hod', 'campus_admin', 'super_admin'],
  },
  {
    id: 'health-care',
    label: 'Health Care',
    icon: HeartPulse,
    roles: ['apollo_caretaker'],
  },
  {
    id: 'apollo-updates',
    label: 'Apollo Shine Updates',
    icon: Bell,
    roles: ['apollo_caretaker'],
  },
  {
    id: 'apollo-medicine-stocks',
    label: 'Medicine Stocks',
    icon: HeartPulse,
    roles: ['apollo_caretaker'],
  },
];

export const PAGE_TITLES: Record<PageId, string> = {
  today: 'Today',
  'my-profile':       'My Profile',
  'super-admin':      'Admin tools',
  'user-management':  'User Management',
  'campus-admin':     'Admin tools',
  'admin-complaints': 'Complaint Management',
  student:            'My Complaints',
  'official-information': 'Official Announcements',
  'meeting-announcements': 'Meeting Announcements',
  'student-profile':  'Student Hub',
  'ai-assistant':     'Complaint Assistant',
  'staff-complaints': 'Complaints',
  maintenance:        'Assigned Complaints',
  security:           'Gate Pass Scanner',
  'security-visitors': 'Visitor Management',
  'visitor-approvals': 'Visitor Approvals',
  analytics:          'Campus Pulse Analytics',
  'hall-booking':     'Hall Booking',
  classrooms:         'Classroom Information Management',
  substitutes:        'Staff Substitute Management',
  leaves:             'Leave Management',
  scholarships:       'Scholarship Management',
  'mentor-connect':   'Mentor Connect',
  'gate-pass':        'Gate Pass Management',
  events:             'College Event Management',
  latecomers:         'Recurring Latecomers',
  'apollo-shine':     'Apollo Shine Medical',
  'health-care':      'Health Care',
  'apollo-updates':   'Apollo Shine Updates',
  'apollo-medicine-stocks': 'Medicine Stocks',
  'academic-hub':     'Academic Hub',
  library:            'Library',
  'library-add-book': 'Add a book',
  canteen: 'College Canteen',
  'canteen-cafeteria': 'Cafeteria',
  'canteen-foodies-gram': 'Foodies Gram',
};
