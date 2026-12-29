import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  Building2,
  CalendarDays,
  ClipboardList,
  Clock3,
  GraduationCap,
  KeyRound,
  LogOut,
  Mail,
  Pencil,
  Save,
  ShieldCheck,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationPreferences, Role, User } from '@/types';
import { ROLE_LABELS } from '@/types';
import { Avatar } from '@/components/ui/Badges';
import { api } from '@/lib/api';
import { college } from '@/modules/college/college';

const profileImages: Partial<Record<Role, string>> = {
  student: '/student-default-profile.png', staff: '/staff-default-profile.png', hod: '/hod-default-profile.png',
  canteen_staff: '/canteen-staff-default-profile.png', apollo_caretaker: '/apollo-caretaker-default-profile.png',
  security: '/security-default-profile.png', maintenance: '/maintenance-default-profile.png',
  librarian: '/librarian-default-profile.png', campus_admin: '/campus-admin-default-profile.png',
  super_admin: '/super-admin-default-profile.png', event_coordinator: '/event-coordinator-default-profile.png',
};

type ProfileSection = 'personal' | 'responsibilities' | 'security';
type PreferenceKey = keyof NotificationPreferences;
type ProfileInfo = { label: string; value?: string | null };
type NotificationSetting = { key: PreferenceKey; label: string };

type RoleProfile = {
  sectionTitle: string;
  sectionDescription: string;
  notifications: NotificationSetting[];
  showActiveSession?: boolean;
  showLoginHistory?: boolean;
  showSecurityActivity?: boolean;
};

const roleProfiles: Record<Role, RoleProfile> = {
  student: {
    sectionTitle: 'Academic', sectionDescription: 'Academic information',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'email_enabled', label: 'Email notifications' }],
    showLoginHistory: true,
  },
  event_coordinator: {
    sectionTitle: 'Event Operations', sectionDescription: 'Event responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'email_enabled', label: 'Email notifications' }],
    showLoginHistory: true,
  },
  super_admin: {
    sectionTitle: 'Administration', sectionDescription: 'System responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }],
    showActiveSession: true, showLoginHistory: true, showSecurityActivity: true,
  },
  campus_admin: {
    sectionTitle: 'Administration', sectionDescription: 'Campus responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'email_enabled', label: 'Email notifications' }],
    showActiveSession: true, showLoginHistory: true,
  },
  hod: {
    sectionTitle: 'Department', sectionDescription: 'Department responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'email_enabled', label: 'Email notifications' }],
    showLoginHistory: true,
  },
  staff: {
    sectionTitle: 'Department', sectionDescription: 'Department and staff information',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'email_enabled', label: 'Email notifications' }],
    showLoginHistory: true,
  },
  maintenance: {
    sectionTitle: 'Maintenance', sectionDescription: 'Work responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'work_assignment_enabled', label: 'Work assignment notifications' }],
    showLoginHistory: true,
  },
  apollo_caretaker: {
    sectionTitle: 'Authorization', sectionDescription: 'Caretaker responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'authorization_enabled', label: 'Authorization notifications' }],
    showLoginHistory: true,
  },
  canteen_staff: {
    sectionTitle: 'Canteen', sectionDescription: 'Canteen responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'new_order_enabled', label: 'New order notifications' }],
    showLoginHistory: true,
  },
  librarian: {
    sectionTitle: 'Library', sectionDescription: 'Library responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'book_return_enabled', label: 'Book return notifications' }, { key: 'overdue_enabled', label: 'Overdue notifications' }],
    showLoginHistory: true,
  },
  security: {
    sectionTitle: 'Security Operations', sectionDescription: 'Duty responsibilities',
    notifications: [{ key: 'in_app_enabled', label: 'In-app notifications' }, { key: 'gate_pass_enabled', label: 'Gate pass notifications' }, { key: 'latecomer_enabled', label: 'Latecomer notifications' }],
    showLoginHistory: true,
  },
};

function display(value?: string | null): string {
  return value?.trim() || 'Not recorded';
}

function dateTime(value?: string | null): string {
  if (!value) return 'No login recorded';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'No login recorded' : parsed.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function dateOnly(value?: string | null): string {
  if (!value) return 'Not recorded';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Not recorded' : parsed.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function Field({ label, value, onChange, type = 'text', placeholder, disabled, required }: {
  label: string; value: string; onChange: (value: string) => void; type?: string;
  placeholder?: string; disabled?: boolean; required?: boolean;
}) {
  return <label className="block text-sm font-medium text-slate-700">{label}<input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder || ''} disabled={disabled} required={required} className="mt-1.5 w-full rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 font-normal text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500" /></label>;
}

function roleDetails(user: User, department: string, departmentCode: string, canteen: string): ProfileInfo[] {
  const employeeId = display(user.employeeId);
  const program = display(user.academicProgram);
  const year = display(user.academicYear);
  switch (user.role) {
    case 'student': return [
      { label: 'Department', value: department }, { label: 'Degree / Programme', value: program },
      { label: 'Current Year', value: year }, { label: 'Batch / Academic Year', value: 'Not recorded' },
      { label: 'Section', value: user.section ? `Section ${user.section}` : 'Not recorded' },
      { label: 'Shift', value: user.shift?.replace('_', ' ') },
      { label: 'Assigned Class Incharge', value: 'Not recorded' }, { label: 'Admission Date', value: 'Not recorded' },
    ];
    case 'event_coordinator': return [
      { label: 'Event Categories', value: 'Configured in Event Management' },
      { label: 'Event Approval Authority', value: 'Campus Admin approval workflow' },
      { label: 'Assigned Event Responsibilities', value: 'Create and manage events, registrations, and attendance' },
      { label: 'Event Management Access', value: 'Available' }, { label: 'Reporting Authority', value: 'Not recorded' },
    ];
    case 'super_admin': return [
      { label: 'Administrator Role', value: ROLE_LABELS.super_admin }, { label: 'Institution Assigned', value: college.name },
      { label: 'Administrative Access Level', value: 'Platform-wide administration' }, { label: 'Managed Campus', value: 'All campuses in this system' },
      { label: 'User Management Permissions', value: 'Full access' }, { label: 'System Configuration Access', value: 'Super administrator access' },
      { label: 'Account Created Date', value: dateOnly(user.createdAt) },
    ];
    case 'campus_admin': return [
      { label: 'Campus Name', value: college.location }, { label: 'Institution Name', value: college.name },
      { label: 'Assigned Administrative Role', value: ROLE_LABELS.campus_admin }, { label: 'Managed Departments', value: 'Campus-wide administration' },
      { label: 'Reporting Authority', value: 'Not recorded' }, { label: 'Staff Management Access', value: 'Campus account management' },
      { label: 'Student Management Access', value: 'Campus account management' }, { label: 'Approval Permissions', value: 'Campus-level approvals' },
    ];
    case 'hod': return [
      { label: 'Department Name', value: department }, { label: 'Department Code', value: departmentCode || 'Not recorded' },
      { label: 'Assigned Academic Programmes', value: program }, { label: 'Department Establishment / Assigned Year', value: 'Not recorded' },
      { label: 'Number of Assigned Faculty', value: 'Not recorded' }, { label: 'Reporting Authority', value: 'Not recorded' },
      { label: 'Department Approval Permissions', value: 'Department complaints, classroom requests, gate passes, and event requests' },
    ];
    case 'maintenance': return [
      { label: 'Maintenance Staff ID', value: employeeId }, { label: 'Assigned Maintenance Department', value: department },
      { label: 'Assigned Maintenance Category', value: 'Assigned complaint work' }, { label: 'Assigned Campus / Building', value: 'Not recorded' },
      { label: 'Work Specialization', value: 'Not recorded' }, { label: 'Reporting Supervisor', value: 'Not recorded' },
      { label: 'Maintenance Access Permissions', value: 'View and update complaints assigned to your account' }, { label: 'Assigned Work Areas', value: 'Assigned complaint queue' },
    ];
    case 'apollo_caretaker': return [
      { label: 'Caretaker ID', value: employeeId }, { label: 'Assigned Apollo Shine Facility', value: 'Apollo Shine health services' },
      { label: 'Authorization Verification Access', value: 'Medical request review' }, { label: 'Pamphlet Verification Permissions', value: 'Not recorded' },
      { label: 'Assigned Department / Campus', value: college.location }, { label: 'Reporting Authority', value: 'Not recorded' },
      { label: 'Authorization Activity Access', value: 'Health requests, caretaker updates, and medicine stock' },
    ];
    case 'canteen_staff': return [
      { label: 'Canteen Staff ID', value: employeeId }, { label: 'Assigned Canteen', value: canteen },
      { label: 'Assigned Counter / Section', value: 'Not recorded' }, { label: 'Food Order Management Access', value: 'Assigned outlet orders' },
      { label: 'Menu Management Permissions', value: 'Assigned outlet menu' }, { label: 'Payment Verification Access', value: 'Available in the canteen module' },
      { label: 'Order Management Permissions', value: 'Available for the assigned outlet' }, { label: 'Reporting Authority', value: 'Not recorded' },
    ];
    case 'librarian': return [
      { label: 'Librarian ID', value: employeeId }, { label: 'Assigned Library', value: 'Campus Library' },
      { label: 'Library Section', value: 'Not recorded' }, { label: 'Book Management Permissions', value: 'Library catalogue management' },
      { label: 'Book Issue / Return Access', value: 'Not recorded' }, { label: 'Fine Management Permissions', value: 'Not recorded' },
      { label: 'Book Inventory Access', value: 'Library catalogue access' }, { label: 'Reporting Authority', value: 'Not recorded' },
    ];
    case 'security': return [
      { label: 'Security Staff ID', value: employeeId }, { label: 'Assigned Campus / Gate', value: 'Not recorded' },
      { label: 'Duty Shift', value: user.shift?.replace('_', ' ') || 'Not recorded' }, { label: 'Assigned Security Area', value: 'Not recorded' },
      { label: 'Gate Pass Verification Permissions', value: 'Gate pass verification' }, { label: 'Visitor Entry Management Access', value: 'Not recorded' },
      { label: 'Reporting Supervisor', value: 'Not recorded' }, { label: 'Security Operation Permissions', value: 'Gate pass and latecomer records' },
    ];
    case 'staff': return [
      { label: 'Department', value: department }, { label: 'Assigned Academic Programme', value: program },
      { label: 'Department Responsibilities', value: 'Faculty and staff campus services' }, { label: 'Reporting Authority', value: 'Not recorded' },
    ];
  }
  return [];
}

function InfoGrid({ items }: { items: ProfileInfo[] }) {
  return <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((item) => <div key={item.label} className="min-w-0"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</dt><dd className="mt-1.5 break-words text-sm font-medium text-slate-900">{display(item.value)}</dd></div>)}</dl>;
}

export function MyProfilePage({ user, onUserUpdate, onLogout, initialSection = 'profile', navigationRequest = 0 }: {
  user: User; onUserUpdate: (user: User) => void; onLogout: () => void; initialSection?: 'profile' | 'password'; navigationRequest?: number;
}) {
  const [departmentName, setDepartmentName] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [canteenName, setCanteenName] = useState('');
  const [section, setSection] = useState<ProfileSection>(initialSection === 'password' ? 'security' : 'personal');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(initialSection === 'password');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profile, setProfile] = useState({ full_name: user.name, personal_email: user.personalEmail || '', phone_number: user.phoneNumber || '', designation: user.designation || '' });
  const [preferences, setPreferences] = useState<NotificationPreferences>({ in_app_enabled: true, email_enabled: false, ...user.notificationPreferences });
  const roleProfile = roleProfiles[user.role];

  useEffect(() => {
    let active = true;
    if (user.department || user.academicDepartmentId) {
      void api.auth.getDepartments().then((result: { data?: { id: string; name: string; code?: string }[] }) => {
        if (!active) return;
        const id = user.department || user.academicDepartmentId;
        const match = (result.data || []).find((row) => row.id === id);
        setDepartmentName(match?.name || 'Department details unavailable');
        setDepartmentCode(match?.code || '');
      }).catch(() => { if (active) setDepartmentName('Department details unavailable'); });
    }
    if (user.role === 'canteen_staff' && user.canteenOutletId) {
      void api.canteen.get('/outlets').then((result: { data?: { id: string; name: string; slug?: string }[] }) => {
        if (!active) return;
        const match = (result.data || []).find((row) => row.id === user.canteenOutletId || row.slug === user.canteenOutletId);
        setCanteenName(match?.name || user.canteenOutletId || 'Not assigned');
      }).catch(() => { if (active) setCanteenName(user.canteenOutletId || 'Not assigned'); });
    }
    return () => { active = false; };
  }, [user.department, user.academicDepartmentId, user.role, user.canteenOutletId]);

  useEffect(() => {
    const openPassword = initialSection === 'password';
    setSection(openPassword ? 'security' : 'personal');
    setPasswordOpen(openPassword);
    if (openPassword) {
      requestAnimationFrame(() => document.getElementById('password-security')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }, [initialSection, navigationRequest]);

  const department = departmentName || ((user.department || user.academicDepartmentId) ? 'Department details unavailable' : 'Not assigned');
  const details = roleDetails(user, department, departmentCode, canteenName || user.canteenOutletId || 'Not assigned');
  const identifier = user.role === 'student' ? user.registerNumber : user.employeeId;
  const tabLabels: Record<ProfileSection, { title: string; description: string; icon: LucideIcon }> = {
    personal: { title: 'Personal', description: 'Basic details', icon: UserRound },
    responsibilities: { title: roleProfile.sectionTitle, description: roleProfile.sectionDescription, icon: user.role === 'student' ? GraduationCap : ClipboardList },
    security: { title: 'Security', description: 'Account settings', icon: ShieldCheck },
  };
  const updateProfileField = (key: keyof typeof profile, value: string) => setProfile((current) => ({ ...current, [key]: value }));
  const beginEdit = () => {
    setProfile({ full_name: user.name, personal_email: user.personalEmail || '', phone_number: user.phoneNumber || '', designation: user.designation || '' });
    setEditing(true); setMessage(''); setError('');
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    const { data, error: saveError } = await api.auth.updateMyProfile(profile);
    setSaving(false);
    if (saveError) { setError(saveError.message || 'Unable to save profile.'); return; }
    const saved = data?.user;
    if (saved) {
      const nextUser: User = { ...user, name: saved.full_name, personalEmail: saved.personal_email || undefined, phoneNumber: saved.phone_number || undefined, designation: saved.designation || undefined, createdAt: saved.created_at || user.createdAt, isActive: saved.is_active, securityActivityHistory: saved.security_activity_history || user.securityActivityHistory };
      onUserUpdate(nextUser);
      setProfile({ full_name: nextUser.name, personal_email: nextUser.personalEmail || '', phone_number: nextUser.phoneNumber || '', designation: nextUser.designation || '' });
    }
    setEditing(false); setMessage('Personal details updated.');
  };

  const savePreferences = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    const { data, error: saveError } = await api.auth.updateMyProfile({ notification_preferences: preferences });
    setSaving(false);
    if (saveError) { setError(saveError.message || 'Unable to save notification settings.'); return; }
    const saved = data?.user;
    const nextPreferences = saved?.notification_preferences || preferences;
    setPreferences(nextPreferences);
    onUserUpdate({ ...user, notificationPreferences: nextPreferences, securityActivityHistory: saved?.security_activity_history || user.securityActivityHistory });
    setMessage('Notification settings updated.');
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setMessage('');
    if (newPassword !== confirmPassword) { setError('The new passwords do not match.'); return; }
    setSaving(true);
    const { error: passwordError } = await api.auth.changeMyPassword({ current_password: currentPassword, new_password: newPassword });
    setSaving(false);
    if (passwordError) { setError(passwordError.message || 'Unable to change password.'); return; }
    const changedAt = new Date().toISOString();
    onUserUpdate({ ...user, securityActivityHistory: [{ action: 'Password changed', created_at: changedAt }, ...(user.securityActivityHistory || [])].slice(0, 20) });
    setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setPasswordOpen(false); setMessage('Password changed.');
  };

  const subtitle = user.role === 'student'
    ? [departmentName || department, user.academicProgram].filter(Boolean).join(' · ')
    : user.role === 'event_coordinator' ? 'Event Management · Staff'
    : user.role === 'campus_admin' ? `Campus Administration · ${college.name}`
    : user.role === 'super_admin' ? `Super Administrator · ${college.name}`
    : user.role === 'security' ? 'Campus Security'
    : user.role === 'librarian' ? 'Library Staff · Campus Library'
    : user.role === 'apollo_caretaker' ? `Apollo Shine Caretaker · ${college.name}`
    : user.role === 'canteen_staff' ? `Canteen Staff · ${canteenName || user.canteenOutletId || 'Assigned canteen not recorded'}`
    : user.role === 'maintenance' ? `Maintenance Staff · ${department}`
    : user.role === 'hod' ? `Head of Department · ${department}`
    : [ROLE_LABELS[user.role], departmentName || department].filter(Boolean).join(' · ');
  const sections: ProfileSection[] = ['personal', 'responsibilities', 'security'];

  return <main className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center gap-4 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-white p-5 sm:p-6">
      <Avatar name={user.name} color={user.avatarColor} size="lg" imageUrl={profileImages[user.role]} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-700">Account profile</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-950">{user.name}</h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle || ROLE_LABELS[user.role]}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {identifier && <span className="rounded-full border border-violet-200 bg-white px-2.5 py-1">{user.role === 'student' ? 'Register Number' : 'Employee ID'} · {identifier}</span>}
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${user.isActive === false ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}><span className={`h-1.5 w-1.5 rounded-full ${user.isActive === false ? 'bg-rose-600' : 'bg-emerald-600'}`} />{user.isActive === false ? 'Inactive' : 'Active'}</span>
        </div>
      </div>
      {section === 'personal' && (!editing
        ? <button type="button" onClick={beginEdit} className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"><Pencil size={16}/>Edit profile</button>
        : <button type="button" onClick={() => setEditing(false)} className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-sm font-semibold text-violet-800"><X size={16}/>Cancel edit</button>)}
    </header>

    {(message || error) && <div role={error ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || message}</div>}

    <nav aria-label="Profile sections" className="grid gap-2 sm:grid-cols-3">
      {sections.map((id) => {
        const tab = tabLabels[id]; const Icon = tab.icon; const selected = section === id;
        return <button key={id} type="button" onClick={() => { setSection(id); setEditing(false); setMessage(''); setError(''); }} aria-current={selected ? 'page' : undefined} className={`flex items-center gap-3 rounded-2xl border p-4 text-left shadow-sm transition ${selected ? 'border-violet-300 bg-violet-100 text-violet-950' : 'border-violet-100 bg-white text-violet-800 hover:bg-violet-50'}`}><span className={`grid h-10 w-10 place-items-center rounded-xl ${selected ? 'bg-white' : 'bg-violet-50'}`}><Icon size={19}/></span><span><span className="block text-sm font-semibold">{tab.title}</span><span className="mt-0.5 block text-xs text-slate-500">{tab.description}</span></span></button>;
      })}
    </nav>

    {section === 'personal' && <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center gap-2"><UserRound className="text-violet-700" size={19}/><div><h2 className="font-semibold text-slate-900">Personal Information</h2><p className="text-sm text-slate-500">Basic details for your account</p></div></div>
      {editing ? <form onSubmit={(event) => void saveProfile(event)} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" value={profile.full_name} onChange={(value) => updateProfileField('full_name', value)} required />
        <Field label="College email ID" value={user.email} onChange={() => undefined} type="email" disabled />
        <Field label="Personal email" value={profile.personal_email} onChange={(value) => updateProfileField('personal_email', value)} type="email" placeholder="Optional" />
        <Field label="Contact number" value={profile.phone_number} onChange={(value) => updateProfileField('phone_number', value)} type="tel" placeholder="Optional" />
        {user.role !== 'student' && <Field label="Designation" value={profile.designation} onChange={(value) => updateProfileField('designation', value)} placeholder="Optional" />}
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Save size={16}/>{saving ? 'Saving…' : 'Save personal details'}</button></div>
      </form> : <>
        <InfoGrid items={[
          { label: 'Full Name', value: user.name }, { label: 'Personal Email', value: user.personalEmail },
          { label: 'College Email ID', value: user.email }, { label: 'Contact Number', value: user.phoneNumber },
          { label: user.role === 'student' ? 'Register Number' : 'Employee ID', value: identifier },
          ...(user.role === 'student' ? [] : [{ label: 'Designation', value: user.designation }]),
        ]}/>
        <p className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500"><Mail size={14}/>Your college email, assigned department, account status, and account ID are managed by your campus administrator.</p>
      </>}
    </section>}

    {section === 'responsibilities' && <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center gap-2">{user.role === 'student' ? <GraduationCap className="text-violet-700" size={19}/> : <ClipboardList className="text-violet-700" size={19}/>}<div><h2 className="font-semibold text-slate-900">{roleProfile.sectionTitle} Information</h2><p className="text-sm text-slate-500">{roleProfile.sectionDescription}</p></div></div>
      <InfoGrid items={details}/>
      {user.role === 'student' && <p className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">Academic assignments are shown when they have been added to your account.</p>}
    </section>}

    {section === 'security' && <div className="space-y-5">
      <section id="password-security" className="scroll-mt-5 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><KeyRound className="text-violet-700" size={19}/><div><h2 className="font-semibold text-slate-900">Account Security</h2><p className="text-sm text-slate-500">Change your password and review account activity</p></div></div><button type="button" onClick={() => setPasswordOpen((open) => !open)} className="rounded-xl border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">{passwordOpen ? 'Close' : 'Change password'}</button></div>
        {passwordOpen && <form onSubmit={(event) => void changePassword(event)} className="mt-5 grid gap-4 sm:grid-cols-2"><Field label="Current password" value={currentPassword} onChange={setCurrentPassword} type="password" required/><Field label="New password" value={newPassword} onChange={setNewPassword} type="password" required/><Field label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} type="password" required/><div className="flex items-end"><button disabled={saving} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Updating…' : 'Update password'}</button></div></form>}
      </section>

      <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2"><Bell className="text-violet-700" size={19}/><div><h2 className="font-semibold text-slate-900">Notifications</h2><p className="text-sm text-slate-500">Choose which account notifications you want to receive</p></div></div>
        <form onSubmit={(event) => void savePreferences(event)} className="space-y-3">
          {roleProfile.notifications.map(({ key, label }) => <label key={key} className="flex items-center justify-between gap-4 rounded-xl border border-violet-100 bg-violet-50/40 p-3 text-sm text-slate-700"><span>{label}</span><input type="checkbox" checked={preferences[key] ?? (key === 'in_app_enabled')} onChange={(event) => setPreferences((current) => ({ ...current, [key]: event.target.checked }))} className="h-4 w-4 accent-violet-700" aria-label={label}/></label>)}
          <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Save size={16}/>{saving ? 'Saving…' : 'Save notification settings'}</button>
        </form>
      </section>

      <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2"><Clock3 className="text-violet-700" size={19}/><div><h2 className="font-semibold text-slate-900">Account Activity</h2><p className="text-sm text-slate-500">Recent sign-in details</p></div></div>
        <InfoGrid items={[{ label: 'Last Login', value: dateTime(user.lastLoginAt) }, ...(roleProfile.showActiveSession ? [{ label: 'Active Session', value: 'This browser session is active' }] : [])]}/>
        {roleProfile.showLoginHistory && <div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-3 text-sm font-semibold text-slate-800">Login History</h3>{user.loginHistory?.length ? <ol className="space-y-2">{user.loginHistory.map((entry, index) => <li key={`${entry.logged_in_at || 'login'}-${index}`} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"><Clock3 size={15} className="mt-0.5 shrink-0 text-slate-400"/><span>{dateTime(entry.logged_in_at)}</span></li>)}</ol> : <p className="text-sm text-slate-500">No login history is available yet.</p>}</div>}
        {roleProfile.showSecurityActivity && <div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-3 text-sm font-semibold text-slate-800">Security Activity History</h3>{user.securityActivityHistory?.length ? <ol className="space-y-2">{user.securityActivityHistory.map((entry, index) => <li key={`${entry.created_at || 'activity'}-${index}`} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"><span className="font-medium">{display(entry.action)}</span><span className="mt-1 block text-xs text-slate-500">{dateTime(entry.created_at)}</span></li>)}</ol> : <p className="text-sm text-slate-500">No security activity has been recorded yet.</p>}</div>}
      </section>
    </div>}

    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5"><div className="flex items-center gap-2 text-sm text-slate-600"><CalendarDays size={16}/>Profile details are saved to your account.</div><button type="button" onClick={onLogout} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50"><LogOut size={16}/>Log out</button></section>
  </main>;
}
