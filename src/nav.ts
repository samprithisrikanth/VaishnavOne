import type { Role } from '@/types';
import {
  LayoutDashboard,
  Bell,
  ShieldCheck,
  BarChart3,
  QrCode,
  CalendarCheck,
  DoorOpen,
  CalendarDays,
  Clock3,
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
  | 'analytics'
  | 'hall-booking'
  | 'classrooms'
  | 'gate-pass'
  | 'events'
  | 'latecomers'
  | 'apollo-shine'
  | 'health-care'
  | 'apollo-updates'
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

export const NAV_ITEMS: NavItem[] = [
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

  // Student navigation entries are ordered in the sidebar separately.
  {
    id: 'student-profile',
    label: 'My Profile',
    icon: UserCog,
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
    roles: ['student', 'hod', 'campus_admin', 'super_admin'],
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
    roles: ['student', 'librarian', 'super_admin', 'campus_admin'],
  },
  { id: 'canteen', label: 'College Canteen', icon: Utensils, roles: ['student', 'campus_admin', 'super_admin', 'canteen_staff'] },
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
    label: 'Gate Pass Scanner',
    icon: ScanLine,
    roles: ['security'],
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
    label: 'Recurring Latecomers',
    icon: Clock3,
    roles: ['campus_admin'],
  },
  {
    id: 'latecomers',
    label: 'Latecomer Management',
    icon: Clock3,
    roles: ['hod'],
  },
  {
    id: 'latecomers',
    label: 'Latecomer Management',
    icon: Clock3,
    roles: ['staff', 'security', 'student'],
  },
  {
    id: 'apollo-shine',
    label: 'Apollo Shine Medical',
    icon: HeartPulse,
    roles: ['student', 'staff', 'campus_admin', 'super_admin'],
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
];

export const PAGE_TITLES: Record<PageId, string> = {
  'super-admin':      'Account Management',
  'user-management':  'User Management',
  'campus-admin':     'Account Management',
  'admin-complaints': 'Complaint Management',
  student:            'My Complaints',
  'official-information': 'Official Announcements',
  'meeting-announcements': 'Meeting Announcements',
  'student-profile':  'My Profile',
  'ai-assistant':     'Complaint Assistant',
  'staff-complaints': 'Complaints',
  maintenance:        'Assigned Complaints',
  security:           'Gate Pass Scanner',
  analytics:          'Campus Pulse Analytics',
  'hall-booking':     'Hall Booking',
  classrooms:         'Classroom Information Management',
  'gate-pass':        'Gate Pass Management',
  events:             'College Event Management',
  latecomers:         'Recurring Latecomers',
  'apollo-shine':     'Apollo Shine Medical',
  'health-care':      'Health Care',
  'apollo-updates':   'Apollo Shine Updates',
  'academic-hub':     'Academic Hub',
  library:            'Library',
  'library-add-book': 'Add a book',
  canteen: 'College Canteen',
  'canteen-cafeteria': 'Cafeteria',
  'canteen-foodies-gram': 'Foodies Gram',
};
