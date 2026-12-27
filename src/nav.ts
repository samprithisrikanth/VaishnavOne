import type { Role } from '@/types';
import {
  LayoutDashboard,
  Bell,
  BarChart3,
  QrCode,
  CalendarCheck,
  DoorOpen,
  UsersRound,
  CalendarDays,
  Clock3,
  Wrench,
  ScanLine,
  UserCog,
  HeartPulse,
  GraduationCap,
  Library,
  Utensils,
  MessageCircle,
  type LucideIcon,
} from 'lucide-react';

export type PageId =
  | 'my-profile'
  | 'super-admin'
  | 'user-management'
  | 'campus-admin'
  | 'admin-complaints'
  | 'anonymous-feedback'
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
  | 'substitutes'
  | 'salaries'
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

export const NAV_ITEMS: NavItem[] = [
  { id: 'my-profile', label: 'My Profile', icon: UserCog, roles: ['super_admin', 'campus_admin', 'hod', 'staff', 'student', 'security', 'maintenance', 'event_coordinator', 'apollo_caretaker', 'librarian', 'canteen_staff'] },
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
  {
    id: 'anonymous-feedback',
    label: 'Anonymous Feedback',
    icon: MessageCircle,
    roles: ['campus_admin', 'super_admin', 'hod'],
  },

  // Student navigation entries are ordered in the sidebar separately.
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
  { id: 'substitutes', label: 'Staff Substitute Management', icon: UsersRound, roles: ['staff', 'hod'] },
  { id: 'salaries', label: 'Salary Details', icon: UsersRound, roles: ['staff', 'campus_admin', 'super_admin'] },
  { id: 'leaves', label: 'Leave Management', icon: CalendarDays, roles: ['staff', 'hod', 'campus_admin', 'super_admin'] },
  { id: 'scholarships', label: 'Scholarships', icon: GraduationCap, roles: ['student', 'staff', 'hod', 'campus_admin', 'super_admin'] },
  { id: 'mentor-connect', label: 'MentorConnect', icon: UsersRound, roles: ['super_admin', 'campus_admin', 'hod', 'staff', 'student'] },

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
  'my-profile':       'My Profile',
  'super-admin':      'Account Management',
  'user-management':  'User Management',
  'campus-admin':     'Account Management',
  'admin-complaints': 'Complaint Management',
  student:            'My Complaints',
  'official-information': 'Official Announcements',
  'meeting-announcements': 'Meeting Announcements',
  'student-profile':  'Student Hub',
  'ai-assistant':     'Complaint Assistant',
  'staff-complaints': 'Complaints',
  maintenance:        'Assigned Complaints',
  security:           'Gate Pass Scanner',
  analytics:          'Campus Pulse Analytics',
  'hall-booking':     'Hall Booking',
  classrooms:         'Classroom Information Management',
  substitutes:        'Staff Substitute Management',
  salaries:           'Salary Details',
  leaves:             'Leave Management',
  scholarships:       'Scholarship Management',
  'mentor-connect':   'MentorConnect',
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
