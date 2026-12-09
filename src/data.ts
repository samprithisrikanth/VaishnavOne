
import type {
  ComplaintCategory,
} from '@/types';

export function formatDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

// =====================================================
// ROLE LABELS
// =====================================================

export const ROLE_LABELS: Record<string, string> = {
  // New 8-role system
  super_admin:       'Super Admin',
  campus_admin:      'Campus Administrator',
  hod:               'Head of Department',
  staff:             'Faculty / Staff',
  student:           'Student',
  security:          'Security Personnel',
  maintenance:       'Maintenance Staff',
  event_coordinator: 'Event Coordinator',
};

// =====================================================
// MODULE LABELS
// =====================================================

export const MODULE_LABELS = {
  complaints: 'Complaint Management',
  classrooms: 'Classroom Management',
  'hall-booking': 'Hall Booking',
  latecomers: 'Latecomer Management',
  'gate-pass': 'Gate Pass Management',
  events: 'Event Management',
} as const;

// =====================================================
// COMPLAINT CATEGORIES
// =====================================================

export const CATEGORIES: ComplaintCategory[] = [
  'Classroom',
  'Laboratory',
  'Wi-Fi',
  'Drinking Water',
  'Washroom',
  'Infrastructure',
  'Electricity',
  'Transport',
  'Other',
];

// =====================================================
// CAMPUS LOCATIONS
// =====================================================


export const LOCATIONS = [
  // IT Block
  'IT Block – Ground Floor',
  'IT Block – 1st Floor',
  'IT Block – 2nd Floor',
  'IT Block – 3rd Floor',

  // Autonomous and Smart Blocks
  'Autonomous & Smart Block – Block 1',
  'Autonomous & Smart Block – Block 2',
  'Autonomous & Smart Block – Block 3',

  // Smart Block – Ground Floor
  'Smart Block – Apollo Shine Room',
  'Smart Block – Union Room',
  'Smart Block – VCIED Room',

  // Garden Block
  'Garden Block – Ground Floor (Campus Bites)',
  'Garden Block – 1st Floor',
  'Garden Block – 2nd Floor',
  'Garden Block – 3rd Floor',
  'Garden Block – 4th Floor',

  // General Campus Facilities
  'Main Canteen',
  'Main Auditorium',
  'Mini Auditorium',
  'Indoor Stadium',

  // GB Block
  'GB Block – Ground Floor',
  'GB Block – 1st Floor',
  'GB Block – 2nd Floor',
  'GB Block – 3rd Floor',
  'GB Block – Seminar Hall 1',
  'GB Block – Seminar Hall 2',

  // Evening Block
  'Evening Block – Ground Floor',
  'Evening Block – 1st Floor',

  // Hostel
  'Hostel',
];

