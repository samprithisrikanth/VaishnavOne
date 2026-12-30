import { Loader } from '@/components/ui/Loader';
import { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Edit2,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/ui/StatCard';
import { SectionSelector } from '@/components/ui/SectionSelector';
import type { Role } from '@/types';
import { ROLE_LABELS } from '@/types';

interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  department_name?: string;
  department_id?: string;
  register_number?: string;
  academic_year?: string;
  academic_program?: string;
  section?: string;
  created_at: string;
  is_active: boolean;
}

const ALL_ROLES: Role[] = [
  'super_admin',
  'campus_admin',
  'hod',
  'staff',
  'student',
  'security',
  'maintenance',
  'event_coordinator',
  'apollo_caretaker',
  'librarian',
  'canteen_staff',
];

const ROLE_COLOURS: Record<Role, string> = {
  super_admin:       'bg-red-100 text-red-700',
  campus_admin:      'bg-brand-100 text-brand-700',
  hod:               'bg-purple-100 text-purple-700',
  staff:             'bg-blue-100 text-blue-700',
  student:           'bg-emerald-100 text-emerald-700',
  security:          'bg-orange-100 text-orange-700',
  maintenance:       'bg-amber-100 text-amber-700',
  event_coordinator: 'bg-teal-100 text-teal-700',
  apollo_caretaker:  'bg-rose-100 text-rose-700',
  librarian:         'bg-violet-100 text-violet-700',
  canteen_staff:     'bg-pink-100 text-pink-700',
};

export function SuperAdminDashboard() {
  const [section, setSection] = useState<'summary' | 'departments'>('summary');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<{id:string;name:string;code?:string}[]>([]);
  const [departmentName, setDepartmentName] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [departmentSaving, setDepartmentSaving] = useState(false);
  const [newDepartmentId, setNewDepartmentId] = useState('');
  const [editDepartmentId, setEditDepartmentId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<Role | 'all'>('all');

  // Edit modal
  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [editRole, setEditRole] = useState<Role>('student');
  const [editActive, setEditActive] = useState(true);
  const [editRegisterNumber, setEditRegisterNumber] = useState('');
  const [editAcademicYear, setEditAcademicYear] = useState('');
  const [editAcademicProgram, setEditAcademicProgram] = useState('');
  const [editSection, setEditSection] = useState('');
  const [saving, setSaving] = useState(false);

  // Create user modal
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [studentDetails, setStudentDetails] = useState({ register_number: '', academic_year: '', academic_program: '', section: '' });
  const [editPassword, setEditPassword] = useState('');
  const [newRole, setNewRole] = useState<Role>('staff');
  const [newPassword, setNewPassword] = useState('');
  const [newCanteenOutlet, setNewCanteenOutlet] = useState('main-canteen');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await api
        .from('profiles')
        .select('id, full_name, email, role, department_id, register_number, academic_year, academic_program, section, created_at, is_active')
        .order('created_at', { ascending: false });

      if (err) throw err;

      // Fetch emails from auth — only service role can; here we show placeholder
      const deptResult = await api.from('departments').select('id,name,code').order('name');
      if (deptResult.error) throw deptResult.error;
      setDepartments((deptResult.data ?? []) as {id:string;name:string;code?:string}[]);

      setProfiles(
        (data ?? []).map((p: Record<string, unknown>) => ({
          id: p.id as string,
          full_name: (p.full_name as string) ?? 'Unknown',
          email: (p.email as string) ?? '',
          role: (p.role as Role) ?? 'student',
          department_name: departments.find((d) => d.id === p.department_id)?.name ?? (p.department_id as string) ?? undefined,
          department_id: (p.department_id as string) ?? undefined,
          register_number: (p.register_number as string) ?? '',
          academic_year: (p.academic_year as string) ?? '',
          academic_program: (p.academic_program as string) ?? '',
          section: (p.section as string) ?? '',
          created_at: p.created_at as string,
          is_active: p.is_active !== false,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveRole() {
    if (!editTarget) return;
    if (['hod','staff','student','maintenance','event_coordinator'].includes(editRole) && !editDepartmentId) { setError('Select a department for this role.'); return; }
    setSaving(true);
    setError('');
    try {
      const { error: err } = await api.auth.updateUser(editTarget.id, { role: editRole, is_active: editActive, department_id: editDepartmentId || null, academic_department_id: editDepartmentId || null, register_number: editRegisterNumber.trim() || null, academic_year: editAcademicYear.trim() || null, academic_program: editAcademicProgram.trim() || null, section: editSection.trim() || null, ...(editPassword ? { password: editPassword } : {}) });
      if (err) throw err;
      setSuccess(`${editTarget.full_name}'s account updated.`);
      setEditTarget(null);
      setEditDepartmentId('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateUser() {
    if (!newName.trim() || !newEmail.trim() || !newPassword.trim()) {
      setError('All fields are required.');
      return;
    }
    if (['hod','staff','student','maintenance','event_coordinator'].includes(newRole) && !newDepartmentId) { setError('Select a department for this role.'); return; }
    setCreating(true);
    setError('');
    try {
      // Provision the account through the authenticated Node.js API.
      // For client-side, we call the create-staff function which uses service role.
      const createPayload = {
        full_name: newName.trim(), email: newEmail.trim().toLowerCase(), password: newPassword,
        ...(newRole === 'student' ? studentDetails : {}),
        role: newRole, department_id: newDepartmentId || null,
        academic_department_id: newDepartmentId || null,
        ...(newRole === 'canteen_staff' ? { canteen_outlet_id: newCanteenOutlet } : {}),
      };
      const { error: fnErr } = await api.auth.createUser(createPayload);
      if (fnErr) throw fnErr;
      setSuccess(`Account created for ${newName}.`);
      setShowCreate(false);
      setStudentDetails({ register_number: '', academic_year: '', academic_program: '', section: '' });
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('staff');
      setNewDepartmentId('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create user.');
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateDepartment() {
    if (!departmentName.trim() || !departmentCode.trim()) { setError('Enter both department name and code.'); return; }
    setDepartmentSaving(true); setError('');
    try {
      const { error: deptError } = await api.from('departments').insert({ name: departmentName.trim(), code: departmentCode.trim().toUpperCase(), is_active: true });
      if (deptError) throw deptError;
      setDepartmentName(''); setDepartmentCode('');
      setSuccess('Department created successfully. You can now assign users to it.');
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to create department.'); }
    finally { setDepartmentSaving(false); }
  }

  const filtered = profiles.filter((p) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      p.full_name.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q);
    const matchRole = filterRole === 'all' || p.role === filterRole;
    return matchSearch && matchRole;
  });

  const countByRole = ALL_ROLES.reduce<Record<string, number>>((acc, r) => {
    acc[r] = profiles.filter((p) => p.role === r).length;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        subtitle="Manage all campus user accounts and role assignments."
      />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <SectionSelector value={section} onChange={setSection} options={[
        { id: 'summary', label: 'Users and account summary' },
        { id: 'departments', label: 'Department setup' },
      ]} />
      {/* Stats */}
      {section === 'summary' && <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-violet-900">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Total Users</p>
            <Users className="h-4 w-4 text-brand-600" />
          </div>
          <h3 className="mt-2 text-2xl font-bold">{profiles.length}</h3>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sky-900">
          <p className="text-sm text-slate-500">Students</p>
          <h3 className="mt-2 text-2xl font-bold">{countByRole['student'] ?? 0}</h3>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <p className="text-sm text-slate-500">Staff</p>
          <h3 className="mt-2 text-2xl font-bold">{countByRole['staff'] ?? 0}</h3>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          <p className="text-sm text-slate-500">Active</p>
          <h3 className="mt-2 text-2xl font-bold">
            {profiles.filter((p) => p.is_active).length}
          </h3>
        </div>
      </div>
      </>}

      {section === 'departments' && <div className="card border border-sky-200 bg-sky-50/40 p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div><h2 className="font-semibold text-slate-900">Department Setup</h2><p className="text-xs text-slate-500">Create departments before provisioning HOD, Staff, Maintenance or Student accounts.</p></div>
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">{departments.length} departments</span>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_180px_auto]">
          <input className="input" value={departmentName} onChange={(e)=>setDepartmentName(e.target.value)} placeholder="Department name" />
          <input className="input" value={departmentCode} onChange={(e)=>setDepartmentCode(e.target.value)} placeholder="Code (e.g. CSE)" />
          <button className="btn-primary" onClick={()=>void handleCreateDepartment()} disabled={departmentSaving}>{departmentSaving?'Creating...':'Add Department'}</button>
        </div>
        {departments.length>0 && <div className="mt-3 flex flex-wrap gap-2">{departments.map(d=><span key={d.id} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600">{d.name}{d.code?` · ${d.code}`:''}</span>)}</div>}
      </div>}

      {section === 'summary' && <div className="card border border-violet-200 p-5">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-slate-900">All Users</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="btn-secondary"
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Create User
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email..."
              className="input pl-9"
            />
          </div>
          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value as Role | 'all')}
            className="input sm:w-56"
          >
            <option value="all">All roles</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
            <Loader />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
        <div><label className="label" htmlFor="admin-new-password">New password (optional)</label><input id="admin-new-password" type="password" autoComplete="new-password" minLength={8} value={editPassword} onChange={e => setEditPassword(e.target.value)} className="input" placeholder="Leave empty to keep the current password" /><p className="mt-2 text-xs text-slate-500">Changing the password signs this user out of existing sessions.</p></div>
              <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                          {p.full_name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">
                            {p.full_name}
                          </p>
                          <p className="text-xs text-slate-500">{p.email}</p>{p.department_id && <p className="text-[11px] text-slate-400">{departments.find((d)=>d.id===p.department_id)?.name || p.department_id}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ROLE_COLOURS[p.role]}`}
                      >
                        {ROLE_LABELS[p.role]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {p.is_active ? (
                        <span className="flex items-center gap-1 text-xs text-emerald-600">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Active
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs text-red-500">
                          <XCircle className="h-3.5 w-3.5" />
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(p.created_at).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditPassword('');
                          setEditTarget(p);
                          setEditRole(p.role);
                          setEditActive(p.is_active);
                          setEditDepartmentId(p.department_id || '');
                          setEditRegisterNumber(p.register_number || '');
                          setEditAcademicYear(p.academic_year || '');
                          setEditAcademicProgram(p.academic_program || '');
                          setEditSection(p.section || '');
                          setError('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <Edit2 className="h-3 w-3" />
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">
          Showing {filtered.length} of {profiles.length} users.
        </p>
      </div>

      }
      {/* Edit Role Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center vo-scrim vo-popup p-4"
          onClick={() => setEditTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900">
              Edit User
            </h3>
            <p className="mt-1 text-sm text-slate-500">{editTarget.full_name}</p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="label">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as Role)}
                  className="input"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Department</label>
                <select value={editDepartmentId} onChange={(e)=>setEditDepartmentId(e.target.value)} className="input">
                  <option value="">No department</option>
                  {departments.map((d)=><option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>

              {editRole === 'student' && <div className="grid gap-3 sm:grid-cols-2">
                <div><label className="label">Register number</label><input value={editRegisterNumber} onChange={(e) => setEditRegisterNumber(e.target.value)} className="input" placeholder="e.g. STU-2025-001" /></div>
                <div><label className="label">Year</label><input value={editAcademicYear} onChange={(e) => setEditAcademicYear(e.target.value)} className="input" placeholder="e.g. IInd Year" /></div>
                <div className="sm:col-span-2"><label className="label">Course / programme name</label><input value={editAcademicProgram} onChange={(e) => setEditAcademicProgram(e.target.value)} className="input" placeholder="e.g. BSc Computer Science with Cognitive Systems" /></div>
                <div><label className="label">Section</label><input value={editSection} onChange={(e) => setEditSection(e.target.value)} className="input" placeholder="Leave blank if there are no sections" /></div>
              </div>}

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="is-active"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                />
                <label htmlFor="is-active" className="text-sm text-slate-700">
                  Account is active
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveRole()}
                disabled={saving}
                className="btn-primary"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center vo-scrim vo-popup p-4"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-slate-900">
              Create New User
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Provision a campus account. Department-based roles require a department assignment.
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="label">Full Name *</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter full name"
                  className="input"
                />
              </div>
              <div>
                <label className="label">Email Address *</label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@college.edu"
                  className="input"
                />
              </div>
              <div>
                <label className="label">Role *</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as Role)}
                  className="input"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              {['hod','staff','student','maintenance','event_coordinator'].includes(newRole) && (
                <div>
                  <label className="label">Department *</label>
                  <select value={newDepartmentId} onChange={(e)=>setNewDepartmentId(e.target.value)} className="input" required>
                    <option value="">Select department</option>
                    {departments.map((d)=><option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              )}
              {newRole === 'student' && <div className="grid gap-3 sm:grid-cols-2">
                {(['register_number','academic_year','academic_program','section'] as const).map(key => <label key={key} className="label">{({register_number:'Register number',academic_year:'Academic year',academic_program:'Programme',section:'Section'})[key]}
                  <input className="input mt-1" value={studentDetails[key]} onChange={e => setStudentDetails({...studentDetails,[key]:e.target.value})} />
                </label>)}
              </div>}
              {newRole === 'canteen_staff' && (
                <div>
                  <label className="label">Assigned Outlet *</label>
                  <select value={newCanteenOutlet} onChange={(e) => setNewCanteenOutlet(e.target.value)} className="input" required>
                    <option value="main-canteen">Main Canteen · Media Block</option>
                    <option value="cafeteria">Cafeteria · Garden Block</option>
                    <option value="foodies-gram">Foodies Gram · Backside of College</option>
                  </select>
                </div>
              )}
              <div>
                <label className="label">Temporary Password *</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  minLength={8}
                  className="input"
                />
              </div>
            </div>

            {error && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCreateUser()}
                disabled={creating}
                className="btn-primary"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Create Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
