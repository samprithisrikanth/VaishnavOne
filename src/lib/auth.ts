import { api } from './api';
import type { NotificationPreferences, Role, User } from '@/types';

type AuthUser = {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  department_id?: string | null;
  academic_department_id?: string | null;
  canteen_outlet_id?: string | null;
  register_number?: string | null;
  employee_id?: string | null;
  personal_email?: string | null;
  phone_number?: string | null;
  designation?: string | null;
  notification_preferences?: NotificationPreferences;
  created_at?: string | null;
  is_active?: boolean;
  academic_year?: string | null;
  academic_program?: string | null;
  section?: string | null;
  shift?: 'shift_1' | 'shift_2' | null;
  last_login_at?: string | null;
  login_history?: { logged_in_at?: string; user_agent?: string }[];
  security_activity_history?: { action?: string; created_at?: string }[];
};

function appUserFromAuth(user: AuthUser): User {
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
    lastLoginAt: user.last_login_at ?? undefined,
    loginHistory: user.login_history ?? [],
    securityActivityHistory: user.security_activity_history ?? [],
  };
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
  try {
    const result = await api.auth.getMyProfile();
    return result?.user ? appUserFromAuth(result.user) : null;
  } catch (error: any) {
    if (error?.status === 401) return null;
    throw error;
  }
}
