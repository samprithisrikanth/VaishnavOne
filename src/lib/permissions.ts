import type { Role } from '@/types';

export type ModuleKey =
  | 'complaints'
  | 'classrooms'
  | 'hall-booking'
  | 'latecomers'
  | 'gate-pass'
  | 'apollo-shine'
  | 'events'
  | 'user-management';

export type ModuleAction =
  | 'view'
  | 'create'
  | 'update'
  | 'approve'
  | 'manage';

const PERMISSIONS: Record<
  ModuleKey,
  Partial<Record<Role, ModuleAction[]>>
> = {
  'user-management': {
    super_admin: ['view', 'create', 'update', 'approve', 'manage'],
  },

  complaints: {
    super_admin:       ['view', 'create', 'update', 'approve', 'manage'],
    campus_admin:      ['view', 'create', 'update', 'approve', 'manage'],
    hod:               ['view', 'update', 'approve'],
    staff:             ['view', 'create', 'update'],
    student:           ['view', 'create'],
    maintenance:       ['view', 'update'],
  },

  classrooms: {
    super_admin:       ['view', 'create', 'update', 'manage'],
    campus_admin:      ['view', 'create', 'update', 'manage'],
    hod:               ['view', 'update'],
    staff:             ['view', 'create', 'update'],
    student:           ['view'],
    event_coordinator: ['view'],
  },

  'hall-booking': {
    super_admin:       ['view', 'create', 'approve', 'manage'],
    campus_admin:      ['view', 'create', 'approve', 'manage'],
    hod:               ['view', 'create'],
    staff:             ['view', 'create'],
    event_coordinator: ['view', 'create'],
    student:           ['view'],
  },

  'apollo-shine': {
    student: ['view', 'create'],
    staff: ['view', 'approve'],
    apollo_caretaker: ['view', 'approve', 'manage'],
  },

  latecomers: {
    super_admin:       ['view', 'create', 'update', 'manage'],
    campus_admin:      ['view', 'create', 'update', 'manage'],
    hod:               ['view', 'create', 'update'],
    staff:             ['view', 'create', 'update'],
    student:           ['view'],
    security:          ['view', 'create'],
  },

  'gate-pass': {
    super_admin:       ['view', 'approve', 'manage'],
    campus_admin:      ['view', 'approve', 'manage'],
    hod:               ['view', 'approve'],
    staff:             ['view', 'approve'],
    student:           ['view', 'create'],
    security:          ['view', 'manage'],
  },

  events: {
    super_admin:       ['view', 'create', 'update', 'approve', 'manage'],
    campus_admin:      ['view', 'create', 'update', 'approve', 'manage'],
    hod:               ['view', 'create', 'approve'],
    staff:             ['view', 'create', 'update'],
    student:           ['view', 'create'],
    event_coordinator: ['view', 'create', 'update', 'manage'],
  },
};

export function canAccessModule(
  role: Role,
  module: ModuleKey,
  action: ModuleAction = 'view'
): boolean {
  const actions = PERMISSIONS[module][role] ?? [];
  return actions.includes('manage') || actions.includes(action);
}
