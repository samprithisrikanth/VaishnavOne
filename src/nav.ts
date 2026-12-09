import type { Role } from '@/types';
import {
  LayoutDashboard,
  Sparkles,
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
  type LucideIcon,
} from 'lucide-react';

export type PageId =
  | 'super-admin'
  | 'campus-admin'
  | 'student'
  | 'ai-assistant'
  | 'staff-complaints'
  | 'maintenance'
  | 'security'
  | 'analytics'
  | 'hall-booking'
  | 'classrooms'
  | 'gate-pass'
  | 'events'
  | 'latecomers';

export interface NavItem {
  id: PageId;
  label: string;
  icon: LucideIcon;
  roles: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  // Super Admin
  {
    id: 'super-admin',
    label: 'User Management',
    icon: UserCog,
    roles: ['super_admin'],
  },

  // Campus Admin overview
  {
    id: 'campus-admin',
    label: 'Campus Overview',
    icon: ShieldCheck,
    roles: ['campus_admin'],
  },

  // Student: my complaints
  {
    id: 'student',
    label: 'My Complaints',
    icon: LayoutDashboard,
    roles: ['student'],
  },

  // Shared AI assistant (complaints)
  {
    id: 'ai-assistant',
    label: 'AI Campus Assistant',
    icon: Sparkles,
    roles: ['super_admin', 'campus_admin', 'hod', 'staff', 'student', 'security', 'maintenance', 'event_coordinator'],
  },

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
    roles: ['campus_admin', 'super_admin', 'hod', 'staff', 'event_coordinator', 'student'],
  },

  // Classroom Management
  {
    id: 'classrooms',
    label: 'Classroom Management',
    icon: DoorOpen,
    roles: ['campus_admin', 'super_admin', 'hod', 'staff', 'event_coordinator', 'student'],
  },

  // Gate Pass
  {
    id: 'gate-pass',
    label: 'Gate Pass',
    icon: QrCode,
    roles: ['campus_admin', 'super_admin', 'hod', 'staff', 'student'],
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
    roles: ['campus_admin', 'super_admin', 'hod', 'staff', 'security', 'student'],
  },
];

export const PAGE_TITLES: Record<PageId, string> = {
  'super-admin':      'User Management',
  'campus-admin':     'Campus Overview',
  student:            'My Complaints',
  'ai-assistant':     'Complaint Assistant',
  'staff-complaints': 'Complaints',
  maintenance:        'Assigned Complaints',
  security:           'Gate Pass Scanner',
  analytics:          'Campus Pulse Analytics',
  'hall-booking':     'Hall Booking',
  classrooms:         'Classroom Information Management',
  'gate-pass':        'Gate Pass Management',
  events:             'College Event Management',
  latecomers:         'Latecomer Management',
};
