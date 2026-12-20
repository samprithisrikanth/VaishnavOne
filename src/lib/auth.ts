
import { api } from './api';
import type { User, Role } from '@/types';

function appUserFromAuth(user: { id: string; email: string; full_name: string; role: Role; department_id?: string | null; academic_department_id?: string | null; canteen_outlet_id?: string | null; register_number?: string | null; employee_id?: string | null; personal_email?: string | null; phone_number?: string | null; designation?: string | null; notification_preferences?: { in_app_enabled?: boolean }; created_at?: string | null; is_active?: boolean; academic_year?: string | null; academic_program?: string | null; section?: string | null; shift?: 'shift_1' | 'shift_2' | null }): User {
  return {
    id: user.id,
    name: user.full_name,
    email: user.email,
    role: user.role,
    avatarColor: 'bg-brand-600',
    department: user.department_id ?? undefined,
    academicDepartmentId: user.academic_department_id ?? undefined,
    registerNumber: user.register_number ?? undefined,
    academicYear: user.academic_year ?? undefined,
    academicProgram: user.academic_program ?? undefined,
    section: user.section ?? undefined,
    shift: user.shift ?? undefined,
    canteenOutletId: user.canteen_outlet_id ?? undefined,
    employeeId: user.employee_id ?? undefined,
    personalEmail: user.personal_email ?? undefined,
    phoneNumber: user.phone_number ?? undefined,
    designation: user.designation ?? undefined,
    notificationPreferences: user.notification_preferences,
    createdAt: user.created_at ?? undefined,
    isActive: user.is_active,
  };
}

export async function signUp(
  name: string,
  email: string,
  password: string,
  departmentId?: string,
  profile?: { registerNumber?: string; academicYear?: string; academicProgram?: string; section?: string }
) {
  const { data, error } = await api.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        full_name: name,
        department_id: departmentId,
        register_number: profile?.registerNumber,
        academic_year: profile?.academicYear,
        academic_program: profile?.academicProgram,
        section: profile?.section,
      },
    },
  });

  if (error) throw error;

  return { ...data, user: appUserFromAuth(data.user) };
}

export async function signIn(email: string, password: string) {
  const { data, error } = await api.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) throw error;

  return { ...data, user: appUserFromAuth(data.user) };
}

export async function signOut() {
  const { error } = await api.auth.signOut();

  if (error) throw error;
}

export async function getCurrentProfile(): Promise<User | null> {
  // getUser() contacts the Supabase Auth server directly and validates the
  // session stored in localStorage. This works correctly with both the legacy
  // implicit flow (eyJ… JWT keys) and the new PKCE flow (sb_publishable_ keys).
  // Calling getSession() first is unnecessary and breaks PKCE flows on page
  // refresh because the session may not yet be restored from storage.
  const {
    data: { user },
    error: authError,
  } = await api.auth.getUser();

  if (authError) {
    // "Auth session missing" just means the user is not signed in — not an error.
    if (authError.message?.toLowerCase().includes('session')) return null;
    throw authError;
  }

  if (!user) return null;

  // Retrieve both operational and academic department information.
  const { data: profile, error } = await api
    .from('profiles')
    .select(
      'id, full_name, role, department_id, academic_department_id, register_number, employee_id, personal_email, phone_number, designation, notification_preferences, created_at, is_active, academic_year, academic_program, section, shift'
    )
    .eq('id', user.id)
    .single();

  if (error) {
    // If the profile row doesn't exist yet (e.g. trigger hasn't fired),
    // treat the user as unauthenticated rather than crashing.
    if (error.code === 'PGRST116') return null;
    throw error;
  }

  return {
    id: profile.id,
    name: profile.full_name,
    email: user.email ?? '',
    role: profile.role as Role,
    avatarColor: 'bg-brand-600',
    department: profile.department_id ?? undefined,
    academicDepartmentId:
      profile.academic_department_id ?? undefined,
    registerNumber: profile.register_number ?? undefined,
    academicYear: profile.academic_year ?? undefined,
    academicProgram: profile.academic_program ?? undefined,
    section: profile.section ?? undefined,
    shift: profile.shift ?? undefined,
    employeeId: profile.employee_id ?? undefined,
    personalEmail: profile.personal_email ?? undefined,
    phoneNumber: profile.phone_number ?? undefined,
    designation: profile.designation ?? undefined,
    notificationPreferences: profile.notification_preferences,
    createdAt: profile.created_at ?? undefined,
    isActive: profile.is_active,
  } satisfies User;
}
