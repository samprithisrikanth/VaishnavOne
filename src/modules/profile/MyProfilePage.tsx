import { useEffect, useState, type FormEvent } from 'react';
import { Bell, CalendarDays, KeyRound, LogOut, Mail, Pencil, Save, UserRound, X } from 'lucide-react';
import type { Role, User } from '@/types';
import { ROLE_LABELS } from '@/types';
import { Avatar } from '@/components/ui/Badges';
import { api } from '@/lib/api';

const profileImages: Partial<Record<Role, string>> = {
  student: '/student-default-profile.png',
  staff: '/staff-default-profile.png',
  hod: '/hod-default-profile.png',
  canteen_staff: '/canteen-staff-default-profile.png',
  apollo_caretaker: '/apollo-caretaker-default-profile.png',
  security: '/security-default-profile.png',
  maintenance: '/maintenance-default-profile.png',
  librarian: '/librarian-default-profile.png',
  campus_admin: '/campus-admin-default-profile.png',
  super_admin: '/super-admin-default-profile.png',
  event_coordinator: '/event-coordinator-default-profile.png',
};

type EditableProfile = {
  full_name: string;
  personal_email: string;
  phone_number: string;
  designation: string;
  notification_preferences: { in_app_enabled: boolean };
};

function display(value?: string | null): string {
  return value?.trim() || '—';
}

function Field({ label, value, onChange, type = 'text', placeholder, disabled, required }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  return <label className="block text-sm font-medium text-slate-700">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder || ''} disabled={disabled} required={required} className="mt-1.5 w-full rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 font-normal text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500" /></label>;
}

export function MyProfilePage({ user, onUserUpdate, onLogout, initialSection = 'profile' }: {
  user: User;
  onUserUpdate: (user: User) => void;
  onLogout: () => void;
  initialSection?: 'profile' | 'password';
}) {
  const [departmentName, setDepartmentName] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profile, setProfile] = useState<EditableProfile>({
    full_name: user.name,
    personal_email: user.personalEmail || '',
    phone_number: user.phoneNumber || '',
    designation: user.designation || '',
    notification_preferences: { in_app_enabled: user.notificationPreferences?.in_app_enabled !== false },
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await api.from('departments').select('id, name');
      if (!active || result.error) return;
      const departmentId = user.department || user.academicDepartmentId;
      const rows = (result.data || []) as { id: string; name: string }[];
      const match = rows.find((department) => department.id === departmentId);
      setDepartmentName(match?.name || '');
    })();
    return () => { active = false; };
  }, [user.department, user.academicDepartmentId]);

  useEffect(() => {
    const openPassword = initialSection === 'password';
    setPasswordOpen(openPassword);
    if (openPassword) requestAnimationFrame(() => document.getElementById('password-security')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, [initialSection]);

  const updateField = (key: keyof EditableProfile, value: string) => setProfile((current) => ({ ...current, [key]: value }));
  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true); setError(''); setMessage('');
    const { data, error: saveError } = await api.auth.updateMyProfile(profile);
    setSaving(false);
    if (saveError) { setError(saveError.message || 'Unable to save profile.'); return; }
    const saved = data?.user;
    if (saved) {
      const nextUser: User = {
        ...user,
        name: saved.full_name,
        personalEmail: saved.personal_email || undefined,
        phoneNumber: saved.phone_number || undefined,
        designation: saved.designation || undefined,
        notificationPreferences: saved.notification_preferences,
        createdAt: saved.created_at || user.createdAt,
        isActive: saved.is_active,
      };
      onUserUpdate(nextUser);
      setProfile({ full_name: nextUser.name, personal_email: nextUser.personalEmail || '', phone_number: nextUser.phoneNumber || '', designation: nextUser.designation || '', notification_preferences: { in_app_enabled: nextUser.notificationPreferences?.in_app_enabled !== false } });
    }
    setEditing(false); setMessage('Profile updated.');
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setMessage('');
    if (newPassword !== confirmPassword) { setError('The new passwords do not match.'); return; }
    setSaving(true);
    const { error: passwordError } = await api.auth.changeMyPassword({ current_password: currentPassword, new_password: newPassword });
    setSaving(false);
    if (passwordError) { setError(passwordError.message || 'Unable to change password.'); return; }
    setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setPasswordOpen(false); setMessage('Password changed.');
  };

  const department = departmentName || (user.department || user.academicDepartmentId ? 'Department details unavailable' : '');
  const studyOrDesignation = user.role === 'student' ? user.academicYear : profile.designation;
  const identifier = user.role === 'student' ? user.registerNumber : user.employeeId;
  const created = user.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';

  return <main className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center gap-4 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-white p-5 sm:p-6">
      <Avatar name={user.name} color={user.avatarColor} size="lg" imageUrl={profileImages[user.role]} />
      <div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-700">Account profile</p><h1 className="mt-1 text-2xl font-bold text-slate-950">My Profile</h1><p className="mt-1 text-sm text-slate-600">{user.name} <span className="mx-1 text-slate-300">·</span>{ROLE_LABELS[user.role]}</p></div>
      {!editing ? <button type="button" onClick={() => { setProfile({ full_name: user.name, personal_email: user.personalEmail || '', phone_number: user.phoneNumber || '', designation: user.designation || '', notification_preferences: { in_app_enabled: user.notificationPreferences?.in_app_enabled !== false } }); setEditing(true); setMessage(''); setError(''); }} className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"><Pencil size={16}/>Edit profile</button> : <button type="button" onClick={() => setEditing(false)} className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-sm font-semibold text-violet-800"><X size={16}/>Cancel edit</button>}
    </header>

    {(message || error) && <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || message}</div>}

    <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center gap-2"><UserRound className="text-violet-700" size={19}/><div><h2 className="font-semibold text-slate-900">Account information</h2><p className="text-sm text-slate-500">Personal and account details</p></div></div>
      {editing ? <form onSubmit={(event) => void saveProfile(event)} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" value={profile.full_name} onChange={(value) => updateField('full_name', value)} required />
        <Field label="College email ID" value={user.email} onChange={() => undefined} type="email" disabled />
        <Field label="Personal email" value={profile.personal_email} onChange={(value) => updateField('personal_email', value)} type="email" placeholder="Optional" />
        <Field label="Contact number" value={profile.phone_number} onChange={(value) => updateField('phone_number', value)} type="tel" placeholder="Optional" />
        {user.role !== 'student' && <Field label="Designation" value={profile.designation} onChange={(value) => updateField('designation', value)} placeholder="Leave blank if not specified" />}
        <label className="flex items-center gap-3 rounded-xl border border-violet-100 bg-violet-50/50 p-3 text-sm text-slate-700 sm:col-span-2"><input type="checkbox" checked={profile.notification_preferences.in_app_enabled} onChange={(event) => setProfile((current) => ({ ...current, notification_preferences: { in_app_enabled: event.target.checked } }))} className="h-4 w-4 accent-violet-700"/><span><span className="flex items-center gap-2 font-semibold"><Bell size={15} className="text-violet-700"/>In-app notifications</span><span className="mt-0.5 block text-xs text-slate-500">Show campus notifications in your account</span></span></label>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Save size={16}/>{saving ? 'Saving…' : 'Save profile'}</button></div>
      </form> : <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        <Info label="Full name" value={user.name}/><Info label="College email ID" value={user.email}/><Info label="Personal email" value={display(user.personalEmail)}/><Info label="Employee ID / Student register number" value={display(identifier)}/><Info label="Department" value={display(department)}/><Info label={user.role === 'student' ? 'Year of study' : 'Designation'} value={display(studyOrDesignation)}/><Info label="Contact number" value={display(user.phoneNumber)}/><Info label="Account created" value={display(created)}/><Info label="Account status" value={user.isActive === false ? 'Inactive' : 'Active'} status={user.isActive !== false}/><Info label="In-app notifications" value={user.notificationPreferences?.in_app_enabled === false ? 'Off' : 'On'}/>
      </div>}
      {!editing && <p className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500"><Mail size={14}/>Your college email, department, account status, and student/employee identifier are managed by the administrator.</p>}
    </section>

    <section id="password-security" className="scroll-mt-5 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><KeyRound className="text-violet-700" size={19}/><div><h2 className="font-semibold text-slate-900">Password and security</h2><p className="text-sm text-slate-500">Change your account password securely</p></div></div><button type="button" onClick={() => setPasswordOpen((open) => !open)} className="rounded-xl border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">{passwordOpen ? 'Close' : 'Change password'}</button></div>
      {passwordOpen && <form onSubmit={(event) => void changePassword(event)} className="mt-5 grid gap-4 sm:grid-cols-2"><Field label="Current password" value={currentPassword} onChange={setCurrentPassword} type="password" required/><Field label="New password" value={newPassword} onChange={setNewPassword} type="password" required/><Field label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} type="password" required/><div className="flex items-end"><button disabled={saving} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Updating…' : 'Update password'}</button></div></form>}
    </section>

    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5"><div className="flex items-center gap-2 text-sm text-slate-600"><CalendarDays size={16}/>Profile details are saved to your account.</div><button type="button" onClick={onLogout} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50"><LogOut size={16}/>Log out</button></section>
  </main>;
}

function Info({ label, value, status }: { label: string; value: string; status?: boolean }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className={`mt-1.5 flex items-center gap-2 text-sm font-medium ${status === undefined ? 'text-slate-900' : status ? 'text-emerald-700' : 'text-rose-700'}`}>{status !== undefined && <span className={`h-2 w-2 rounded-full ${status ? 'bg-emerald-500' : 'bg-rose-500'}`} />}{value}</p></div>;
}
