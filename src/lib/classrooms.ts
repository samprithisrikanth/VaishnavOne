
import { api } from '@/lib/api';
import type {
  AvailabilityStatus,
  Classroom,
  ClassroomInput,
} from '@/modules/classrooms/classroom.types';

export interface ClassroomWorkspace {
  classrooms: Classroom[];
  campusClassrooms?: Classroom[];
  allocations: any[];
  departments: { id: string; name: string; code?: string }[];
  changeRequests: any[];
  maintenanceRequests: any[];
  settings: { id?: string; settings?: { default_period_minutes?: number; conflict_policy?: 'prevent' | 'warn'; campus_admin_permissions?: Record<string, boolean> } };
  campusAdminPermissions: Record<string, boolean>;
  auditLogs: any[];
  analytics: { totalClassrooms: number; activeClassrooms: number; availableClassrooms: number; allocatedClassrooms: number; allocationCount: number; unallocatedClassrooms: number; departmentAllocationCounts: Record<string, number>; roomUsage: Record<string, number> };
}

export async function getClassroomWorkspace(): Promise<ClassroomWorkspace> {
  const response = await api.classrooms.get('/workspace');
  return response.data as ClassroomWorkspace;
}

export async function createClassroomAllocation(input: Record<string, unknown>) {
  const response = await api.classrooms.post('/allocations', input);
  return response.data;
}

export async function updateClassroomAllocation(id: string, status: string) {
  const response = await api.classrooms.patch(`/allocations/${encodeURIComponent(id)}`, { status });
  return response.data;
}

export async function createClassroomChangeRequest(input: Record<string, unknown>) {
  const response = await api.classrooms.post('/change-requests', input);
  return response.data;
}

export async function reviewClassroomChangeRequest(id: string, status: 'approved' | 'rejected', review_comment = '') {
  const response = await api.classrooms.patch(`/change-requests/${encodeURIComponent(id)}`, { status, review_comment });
  return response.data;
}

export async function createClassroomMaintenanceRequest(input: Record<string, unknown>) {
  const response = await api.classrooms.post('/maintenance', input);
  return response.data;
}

export async function updateClassroomMaintenanceRequest(id: string, status: string, resolution_note = '') {
  const response = await api.classrooms.patch(`/maintenance/${encodeURIComponent(id)}`, { status, resolution_note });
  return response.data;
}

export async function saveClassroomSettings(settings: { default_period_minutes: number; conflict_policy: 'prevent' | 'warn'; campus_admin_permissions: Record<string, boolean> }) {
  const response = await api.classrooms.put('/settings', settings);
  return response.data;
}

export async function getClassrooms(): Promise<Classroom[]> {
  return (await getClassroomWorkspace()).classrooms;
}

export async function createClassroom(
  input: ClassroomInput
): Promise<Classroom> {
  const response = await api.classrooms.post('/rooms', input);
  return response.data as Classroom;
}

export async function updateClassroom(
  id: string,
  input: ClassroomInput
): Promise<Classroom> {
  const response = await api.classrooms.patch(`/rooms/${encodeURIComponent(id)}`, input);
  return response.data as Classroom;
}

export async function updateAvailability(
  id: string,
  status: AvailabilityStatus,
  note?: string
): Promise<void> {
  await api.classrooms.patch(`/rooms/${encodeURIComponent(id)}`, { availability_status: status, availability_note: note ?? null });
}

export async function deleteClassroom(id: string): Promise<void> {
  const { error } = await api
    .from('classrooms')
    .delete()
    .eq('id', id);

  if (error) {
    throw new Error(error.message);
  }
}
