
import { api } from './api';
import type { User, Role } from '@/types';

export async function signUp(
  name: string,
  email: string,
  password: string,
  departmentId?: string
) {
  const { data, error } = await api.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        full_name: name,
        department_id: departmentId,
      },
    },
  });

  if (error) throw error;

  return data;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await api.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) throw error;

  return data;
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
      'id, full_name, role, department_id, academic_department_id'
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
  } satisfies User;
}
