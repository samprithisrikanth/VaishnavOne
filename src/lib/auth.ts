
import { api } from './api';
import type { User, Role } from '@/types';

function appUserFromAuth(user: { id: string; email: string; full_name: string; role: Role; department_id?: string | null; academic_department_id?: string | null; canteen_outlet_id?: string | null; register_number?: string | null; academic_year?: string | null; academic_program?: string | null; section?: string | null }): User {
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
    canteenOutletId: user.canteen_outlet_id ?? undefined,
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
      'id, full_name, role, department_id, academic_department_id, register_number, academic_year, academic_program, section'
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
  } satisfies User;
}
