
import { api } from './api';

export interface AcademicProgramme {
  id: string;
  name: string;
  programmeType: string;
  isActive: boolean;
}

export interface EventManagementAccount {
  id: string;
  fullName: string;
  email: string;
  role: 'hod' | 'event_coordinator';
  academicDepartmentId: string;
}

export interface CreateEventAccountInput {
  name: string;
  email: string;
  password: string;
  academicDepartmentId: string;
  role: 'hod' | 'event_coordinator';
}

export async function getAcademicProgrammes(): Promise<AcademicProgramme[]> {
  const { data, error } = await api
    .from('academic_departments')
    .select('id, name, programme_type, is_active')
    .eq('is_active', true)
    .order('name');

  if (error) {
    throw new Error(error.message || 'Unable to load academic programmes.');
  }

  return (data ?? []).map((item: { id: string; name: string; programme_type: string; is_active: boolean }) => ({
    id: item.id,
    name: item.name,
    programmeType: item.programme_type,
    isActive: item.is_active,
  }));
}

export async function getEventManagementAccounts(): Promise<EventManagementAccount[]> {
  const { data, error } = await api
    .from('profiles')
    .select('id, full_name, role, academic_department_id')
    .in('role', ['hod', 'event_coordinator'])
    .not('academic_department_id', 'is', null)
    .order('full_name');

  if (error) {
    throw new Error(error.message || 'Unable to load Event Management accounts.');
  }

  const accounts = data ?? [];

  // Resolve account emails from Supabase Auth is intentionally not attempted
  // from the browser. The profile list contains the safe display fields.
  return accounts.map((item: { id: string; full_name: string; role: string; academic_department_id: string | null }) => ({
    id: item.id,
    fullName: item.full_name,
    email: '',
    role: item.role as 'hod' | 'event_coordinator',
    academicDepartmentId: item.academic_department_id!,
  }));
}

export async function createEventManagementAccount(
  input: CreateEventAccountInput
): Promise<void> {
  const { data, error } = await api.functions.invoke('create-event-account', {
    body: {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      password: input.password,
      academicDepartmentId: input.academicDepartmentId,
      role: input.role,
    },
  });

  if (error) {
    let message = error.message;

    try {
      const response = await error.context?.json();
      if (response?.error) message = response.error;
    } catch {
      // Keep the original invocation error if the response is not JSON.
    }

    throw new Error(message || 'Unable to create Event Management account.');
  }

  if (!data?.success) {
    throw new Error(data?.error || 'Unable to create Event Management account.');
  }
}
