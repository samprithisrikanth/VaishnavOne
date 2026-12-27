import { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Inbox,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Search,
  UserPlus,
  TrendingUp,
  Building2,
  Bot,
  Brain,
  Activity,
  Clock3,
} from 'lucide-react';

import type { Complaint } from '@/types';
import {
  getAdminAssignmentOptions,
  assignComplaintToStaff,
  type AdminDepartment,
  type AdminStaff,
} from '@/lib/admin';

import { api } from '@/lib/api';

import { PageHeader, StatCard } from '@/components/ui/StatCard';
import { SectionSelector } from '@/components/ui/SectionSelector';
import {
  StatusBadge,
  PriorityBadge,
  CategoryBadge,
  Avatar,
} from '@/components/ui/Badges';
import { BarChart, HorizontalBars } from '@/components/ui/Charts';
import { Modal } from '@/components/ui/Modal';
import { ComplaintDetailModal } from '@/components/ui/ComplaintDetailModal';
import { AnonymousFeedbackPage } from '@/modules/complaints/AnonymousFeedbackPage';

import {
  getAcademicProgrammes,
  getEventManagementAccounts,
  createEventManagementAccount,
  type AcademicProgramme,
  type EventManagementAccount,
} from '@/lib/eventAccounts';

const TEST_COMPLAINT_ID = 'a4d7efd6-d08f-4d55-b6a5-bd1d9ef8999c';

function formatRelative(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';

  const seconds = (date.getTime() - Date.now()) / 1000;
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
    [Number.POSITIVE_INFINITY, 'year'],
  ];
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  let amount = seconds;

  for (const [threshold, unit] of units) {
    if (Math.abs(amount) < threshold) {
      return formatter.format(Math.round(amount), unit);
    }
    amount /= threshold;
  }

  return formatter.format(Math.round(amount), 'year');
}

interface ComplaintAnalysis {
  category: string;
  severity: string;
  urgency: string;
  priority: string;
  summary: string;
  priorityReason: string;
  recommendedDepartment: string;
  confidence: number;
  evidence: string[];
  missingInformation: string[];
}

interface OrchestratorResult {
  success: boolean;
  message?: string;
  run?: {
    id: string;
    status: string;
  };
  complaintId?: string;
  analysis?: ComplaintAnalysis;
  error?: string;
}

export function AdminDashboard({
  complaints,
  onUpdateComplaint,
  view = 'accounts',
}: {
  complaints: Complaint[];
  view?: 'accounts' | 'complaints';
  onUpdateComplaint: (
    id: string,
    patch: Partial<Complaint>,
    action: string,
    remark?: string
  ) => void;
}) {
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [assignTarget, setAssignTarget] = useState<Complaint | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [catFilter, setCatFilter] = useState('All');
  const [dashboardSection, setDashboardSection] = useState<'overview' | 'breakdown' | 'intelligence' | 'complaints' | 'feedback'>('overview');

  const [departments, setDepartments] = useState<AdminDepartment[]>([]);
  const [staff, setStaff] = useState<AdminStaff[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState('');
  // Staff account creation
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffDepartmentId, setStaffDepartmentId] = useState('');
  const [staffCreating, setStaffCreating] = useState(false);
  const [staffCreateError, setStaffCreateError] = useState('');
  const [staffCreateSuccess, setStaffCreateSuccess] = useState('');

    // Event Management account management
  const [academicProgrammes, setAcademicProgrammes] = useState<AcademicProgramme[]>([]);
  const [eventAccounts, setEventAccounts] = useState<EventManagementAccount[]>([]);
  const [eventAccountsLoading, setEventAccountsLoading] = useState(true);
  const [eventAccountCreating, setEventAccountCreating] = useState(false);

  const [eventAccountName, setEventAccountName] = useState('');
  const [eventAccountEmail, setEventAccountEmail] = useState('');
  const [eventAccountPassword, setEventAccountPassword] = useState('');
  const [eventAccountRole, setEventAccountRole] = useState<'hod' | 'event_coordinator'>('event_coordinator');
  const [eventAccountProgrammeId, setEventAccountProgrammeId] = useState('');

  const [eventAccountError, setEventAccountError] = useState('');
  const [eventAccountSuccess, setEventAccountSuccess] = useState('');

  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');

  // Solvix Intelligence Engine state
  const [orchestratorLoading, setOrchestratorLoading] = useState(false);
  const [orchestratorError, setOrchestratorError] = useState('');
  const [orchestratorResult, setOrchestratorResult] =
    useState<OrchestratorResult | null>(null);

  const [intelligenceLoading, setIntelligenceLoading] = useState(false);
  const [intelligenceError, setIntelligenceError] = useState('');
  interface IntelligenceResult {
  success?: boolean;
  run?: {
    id?: string;
    status?: string;
  };
  [key: string]: unknown;
}

interface ResolutionFlag {
  complaintId: string;
  complaintCode: string;
  title: string;
  category: string;
  location: string;
  priority: string;
  status: string;
  assignedTo: string | null;
  alertType: string;
  thresholdHours: number;
  ageHours: number;
}

interface ResolutionAgentResult {
  success?: boolean;
  message?: string;
  run?: { id?: string; status?: string };
  result?: {
    monitoringStatus?: string;
    checkedAt?: string;
    metrics?: {
      complaintsChecked?: number;
      overdueComplaints?: number;
      verifiedOverdue?: number;
      assignedOverdue?: number;
      inProgressOverdue?: number;
      administratorsNotified?: number;
      notificationsCreated?: number;
      notificationsAlreadyPresent?: number;
    };
    flaggedComplaints?: ResolutionFlag[];
    warnings?: string[];
    safeguards?: string[];
  };
  error?: string;
}

const [intelligenceResult, setIntelligenceResult] =
  useState<IntelligenceResult | null>(null);

const [resolutionLoading, setResolutionLoading] = useState(false);
const [resolutionError, setResolutionError] = useState('');
const [resolutionResult, setResolutionResult] =
  useState<ResolutionAgentResult | null>(null);

async function handleResolutionAgent() {
  setResolutionLoading(true);
  setResolutionError('');
  setResolutionResult(null);

  try {
    const { data, error } = await api.functions.invoke(
      'solvix-orchestrator',
      {
        body: {
          task: 'monitor_resolutions',
          trigger: 'manual_admin',
        },
      }
    );

    if (error) {
      let details = error.message;
      try {
        const response = await error.context?.json();
        if (response?.error) details = response.error;
      } catch {
        // Keep the original invocation error.
      }
      throw new Error(details);
    }

    if (!data?.success) {
      throw new Error(data?.error || 'Resolution Agent execution failed');
    }

    setResolutionResult(data as ResolutionAgentResult);
  } catch (error) {
    console.error('Resolution Agent failed:', error);
    setResolutionError(
      error instanceof Error
        ? error.message
        : 'Unable to execute Resolution Agent.'
    );
  } finally {
    setResolutionLoading(false);
  }
}

  // Run the actual Complaint Agent using OpenRouter with Grok fallback.
  async function handleOrchestratorTest() {
    setOrchestratorLoading(true);
    setOrchestratorError('');
    setOrchestratorResult(null);

    try {
      const { data, error } = await api.functions.invoke(
        'solvix-orchestrator',
        {
          body: {
            trigger: 'complaint_agent_test',
            task: 'analyze_complaint',
            complaintId: TEST_COMPLAINT_ID,
          },
        }
      );

      if (error) {
        let details = error.message;

        try {
          const response = await error.context?.json();
          if (response?.error) details = response.error;
        } catch {
          // Retain the original error message.
        }

        throw new Error(details);
      }

      if (!data?.success) {
        throw new Error(data?.error || 'Complaint Agent execution failed');
      }

      console.log('SOLVIX COMPLAINT AGENT RESULT:', data);

      setOrchestratorResult(data as OrchestratorResult);
    } catch (error) {
      console.error('Complaint Agent test failed:', error);

      setOrchestratorError(
        error instanceof Error
          ? error.message
          : 'Unable to execute Complaint Agent.'
      );
    } finally {
      setOrchestratorLoading(false);
    }
  }

  // Run the Intelligence Agent to analyze complaint clusters and patterns.
  async function handleIntelligenceTest() {
    console.log('INTELLIGENCE BUTTON CLICKED');
    setIntelligenceLoading(true);
    setIntelligenceError('');
    setIntelligenceResult(null);

    try {
      const { data, error } = await api.functions.invoke(
        'solvix-orchestrator',
        {
          body: {
            trigger: 'intelligence_agent_test',
            task: 'analyze_intelligence',
          },
        }
      );

      if (error) {
        let details = error.message;

        try {
          const response = await error.context?.json();
          if (response?.error) details = response.error;
        } catch {
          // Retain the original error message.
        }

        throw new Error(details);
      }

      if (!data?.success) {
        throw new Error(data?.error || 'Intelligence Agent execution failed');
      }

      console.log('SOLVIX INTELLIGENCE AGENT RESULT:', data);
      setIntelligenceResult(data);
    } catch (error) {
      console.error('Intelligence Agent test failed:', error);

      setIntelligenceError(
        error instanceof Error
          ? error.message
          : 'Unable to execute Intelligence Agent.'
      );
    } finally {
      setIntelligenceLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadOptions() {
      setOptionsLoading(true);
      setOptionsError('');

      try {
        const result = await getAdminAssignmentOptions();

        if (active) {
          setDepartments(result.departments);
          setStaff(result.staff);
        }
      } catch (error) {
        if (active) {
          setOptionsError(
            error instanceof Error
              ? error.message
              : 'Unable to load departments and staff.'
          );
        }
      } finally {
        if (active) setOptionsLoading(false);
      }
    }

    loadOptions();

    return () => {
      active = false;
    };
  }, []);


  useEffect(() => {
    let active = true;

    async function loadEventManagementData() {
      setEventAccountsLoading(true);
      setEventAccountError('');

      try {
        const [programmes, accounts] = await Promise.all([
          getAcademicProgrammes(),
          getEventManagementAccounts(),
        ]);

        if (active) {
          setAcademicProgrammes(programmes);
          setEventAccounts(accounts);

          if (programmes.length > 0) {
            setEventAccountProgrammeId((current) =>
              current || programmes[0].id
            );
          }
        }
      } catch (error) {
        if (active) {
          setEventAccountError(
            error instanceof Error
              ? error.message
              : 'Unable to load Event Management data.'
          );
        }
      } finally {
        if (active) setEventAccountsLoading(false);
      }
    }

    loadEventManagementData();

    return () => {
      active = false;
    };
  }, []);


  const staffById = useMemo(
    () => new Map(staff.map((member) => [member.id, member])),
    [staff]
  );

  const departmentById = useMemo(
    () => new Map(departments.map((department) => [department.id, department])),
    [departments]
  );

  const stats = useMemo(
    () => ({
      total: complaints.length,
      open: complaints.filter(
        (c) => !['Resolved', 'Rejected'].includes(c.status)
      ).length,
      progress: complaints.filter(
        (c) => c.status === 'In Progress' || c.status === 'Assigned'
      ).length,
      resolved: complaints.filter((c) => c.status === 'Resolved').length,
    }),
    [complaints]
  );

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();

    complaints.forEach((complaint) => {
      map.set(
        complaint.category,
        (map.get(complaint.category) || 0) + 1
      );
    });

    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }, [complaints]);

  const byDepartment = useMemo(() => {
    const map = new Map<string, number>();

    complaints.forEach((complaint) => {
      const assignedStaff = complaint.assignedTo
        ? staffById.get(complaint.assignedTo) ||
          staff.find((member) => member.name === complaint.assignedTo)
        : undefined;

      const departmentName = assignedStaff
        ? departmentById.get(assignedStaff.departmentId)?.name ||
          'Department not found'
        : 'Unassigned';

      map.set(
        departmentName,
        (map.get(departmentName) || 0) + 1
      );
    });

    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }, [complaints, staff, staffById, departmentById]);

  // Monthly complaint trends — last six calendar months
  const monthlyTrend = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - (5 - index),
        1
      );

      return {
        key: `${date.getFullYear()}-${date.getMonth()}`,
        label: date.toLocaleDateString('en-IN', { month: 'short' }),
        value: 0,
      };
    });

    const monthMap = new Map(
      months.map((month) => [month.key, month])
    );

    complaints.forEach((complaint) => {
      const date = new Date(complaint.submittedDate);

      if (Number.isNaN(date.getTime())) return;

      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const month = monthMap.get(key);

      if (month) month.value += 1;
    });

    return months;
  }, [complaints]);

  // Most frequently reported campus locations
  const byLocation = useMemo(() => {
    const map = new Map<string, number>();

    complaints.forEach((complaint) => {
      const location = complaint.location?.trim() || 'Not specified';

      map.set(location, (map.get(location) || 0) + 1);
    });

    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [complaints]);

  // Department workload and resolution performance
  const departmentPerformance = useMemo(() => {
    const map = new Map<
      string,
      { total: number; resolved: number; pending: number }
    >();

    complaints.forEach((complaint) => {
      const assignedStaff = complaint.assignedTo
        ? staffById.get(complaint.assignedTo) ||
          staff.find((member) => member.name === complaint.assignedTo)
        : undefined;

      const departmentName = assignedStaff
        ? departmentById.get(assignedStaff.departmentId)?.name ||
          'Department not found'
        : 'Unassigned';

      const current = map.get(departmentName) || {
        total: 0,
        resolved: 0,
        pending: 0,
      };

      current.total += 1;

      if (complaint.status === 'Resolved') {
        current.resolved += 1;
      } else if (complaint.status !== 'Rejected') {
        current.pending += 1;
      }

      map.set(departmentName, current);
    });

    return Array.from(map.entries())
      .map(([department, metrics]) => ({
        department,
        ...metrics,
        resolutionRate:
          metrics.total > 0
            ? Math.round((metrics.resolved / metrics.total) * 100)
            : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [complaints, staff, staffById, departmentById]);

  const statusTrend = useMemo(() => {
    const statuses = [
      'Pending',
      'Under Review',
      'Verified',
      'Assigned',
      'In Progress',
      'Resolved',
      'Rejected',
    ];

    return statuses.map((status) => ({
      label: status,
      value: complaints.filter((c) => c.status === status).length,
    }));
  }, [complaints]);

  const overdue = useMemo(
    () =>
      complaints.filter(
        (c) =>
          !['Resolved', 'Rejected'].includes(c.status) &&
          (Date.now() - new Date(c.submittedDate).getTime()) /
            86400000 >
            4
      ),
    [complaints]
  );

  const filtered = useMemo(
    () =>
      complaints.filter(
        (c) =>
          (statusFilter === 'All' || c.status === statusFilter) &&
          (catFilter === 'All' || c.category === catFilter) &&
          (query === '' ||
            c.title.toLowerCase().includes(query.toLowerCase()) ||
            c.code.toLowerCase().includes(query.toLowerCase()) ||
            c.submittedBy.toLowerCase().includes(query.toLowerCase()))
      ),
    [complaints, statusFilter, catFilter, query]
  );

  async function handleAssign(member: AdminStaff, departmentId: string) {
    if (!assignTarget) return;

    setAssignmentLoading(true);
    setAssignmentError('');

    try {
      await assignComplaintToStaff(
        assignTarget.id,
        departmentId,
        member.id
      );

      onUpdateComplaint(
        assignTarget.id,
        {
          assignedTo: member.name,
          status: 'Assigned',
        },
        `Assigned to ${member.name}`,
        `Department: ${
          departmentById.get(departmentId)?.name || 'Selected department'
        }`
      );

      setAssignTarget(null);
    } catch (error) {
      setAssignmentError(
        error instanceof Error
          ? error.message
          : 'Unable to assign this complaint.'
      );
    } finally {
      setAssignmentLoading(false);
    }
  }
  
  
async function handleCreateStaff(e: React.FormEvent<HTMLFormElement>) {
  e.preventDefault();

  setStaffCreating(true);
  setStaffCreateError('');
  setStaffCreateSuccess('');

  try {
    const { data, error } = await api.functions.invoke(
      'create-staff',
      {
        body: {
          name: staffName.trim(),
          email: staffEmail.trim().toLowerCase(),
          password: staffPassword,
          departmentId: staffDepartmentId,
        },
      }
    );

    if (error) {
      let details = error.message;

      try {
        const response = await error.context?.json();
        if (response?.error) details = response.error;
      } catch {
        // Keep the original invocation error.
      }

      throw new Error(details);
    }

    if (!data?.success) {
      throw new Error(data?.error || 'Unable to create Staff account.');
    }

    // Refresh the existing department and Staff records.
    const refreshedOptions = await getAdminAssignmentOptions();

    setDepartments(refreshedOptions.departments);
    setStaff(refreshedOptions.staff);

    setStaffCreateSuccess(
      `Staff account created successfully for ${data.staff.name}.`
    );

    setStaffName('');
    setStaffEmail('');
    setStaffPassword('');
    setStaffDepartmentId('');
  } catch (error) {
    console.error('Staff account creation failed:', error);

    setStaffCreateError(
      error instanceof Error
        ? error.message
        : 'Unable to create Staff account.'
    );
  } finally {
    setStaffCreating(false);
  }
}


async function handleCreateEventAccount(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();

  setEventAccountError('');
  setEventAccountSuccess('');

  if (!eventAccountProgrammeId) {
    setEventAccountError('Please select an academic programme.');
    return;
  }

  setEventAccountCreating(true);

  try {
    await createEventManagementAccount({
      name: eventAccountName,
      email: eventAccountEmail,
      password: eventAccountPassword,
      academicDepartmentId: eventAccountProgrammeId,
      role: eventAccountRole,
    });

    const accounts = await getEventManagementAccounts();
    setEventAccounts(accounts);

    const selectedProgramme = academicProgrammes.find(
      (programme) => programme.id === eventAccountProgrammeId
    );

    setEventAccountSuccess(
      `${eventAccountRole === 'hod' ? 'HOD' : 'Event Coordinator'} account created successfully for ${selectedProgramme?.name ?? 'the selected programme'}.`
    );

    setEventAccountName('');
    setEventAccountEmail('');
    setEventAccountPassword('');
  } catch (error) {
    console.error('Event Management account creation failed:', error);

    setEventAccountError(
      error instanceof Error
        ? error.message
        : 'Unable to create Event Management account.'
    );
  } finally {
    setEventAccountCreating(false);
  }
}

  return (
    <div>
      <PageHeader
        title={view === 'accounts' ? 'Account Management' : 'Complaint Management'}
        subtitle={view === 'accounts'
          ? 'Manage staff and event management accounts.'
          : 'Review, assign and track campus complaints.'}
      />

      {view === 'accounts' && <>
{/* Staff Account Management */}
<div className="card p-5 mb-6">
  <div className="flex items-center gap-3 mb-5">
    <div className="h-10 w-10 rounded-xl bg-teal-50 flex items-center justify-center">
      <UserPlus className="h-5 w-5 text-teal-600" />
    </div>

    <div>
      <h3 className="font-semibold text-navy-900">
        Staff Account Management
      </h3>
      <p className="text-xs text-slate-500 mt-1">
        Register department staff members and manage complaint assignments.
      </p>
    </div>
  </div>

  <div className="mb-5 flex flex-wrap gap-3">
    <div className="rounded-lg bg-slate-50 px-4 py-3">
      <p className="text-xs text-slate-500">Registered Staff</p>
      <p className="text-xl font-semibold text-navy-900">
        {staff.length}
      </p>
    </div>

    <div className="rounded-lg bg-slate-50 px-4 py-3">
      <p className="text-xs text-slate-500">Departments</p>
      <p className="text-xl font-semibold text-navy-900">
        {departments.length}
      </p>
    </div>
  </div>

  {staffCreateSuccess && (
    <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
      <div className="flex items-center gap-2 font-semibold">
        <CheckCircle2 className="h-4 w-4" />
        Staff account created
      </div>
      <p className="mt-1">{staffCreateSuccess}</p>
    </div>
  )}

  {staffCreateError && (
    <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
      <div className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4" />
        Account creation failed
      </div>
      <p className="mt-1">{staffCreateError}</p>
    </div>
  )}

  <form onSubmit={handleCreateStaff} className="space-y-4">
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label className="block text-sm font-medium text-navy-900 mb-2">
          Staff Full Name
        </label>
        <input
          type="text"
          className="input w-full"
          placeholder="Enter staff name"
          value={staffName}
          onChange={(e) => setStaffName(e.target.value)}
          maxLength={100}
          required
          disabled={staffCreating}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-navy-900 mb-2">
          Email Address
        </label>
        <input
          type="email"
          className="input w-full"
          placeholder="staff@college.edu"
          value={staffEmail}
          onChange={(e) => setStaffEmail(e.target.value)}
          maxLength={254}
          required
          disabled={staffCreating}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-navy-900 mb-2">
          Temporary Password
        </label>
        <input
          type="password"
          className="input w-full"
          placeholder="Minimum 8 characters"
          value={staffPassword}
          onChange={(e) => setStaffPassword(e.target.value)}
          minLength={8}
          maxLength={72}
          autoComplete="new-password"
          required
          disabled={staffCreating}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-navy-900 mb-2">
          Department
        </label>
        <select
          className="input w-full"
          value={staffDepartmentId}
          onChange={(e) => setStaffDepartmentId(e.target.value)}
          required
          disabled={staffCreating || optionsLoading || departments.length === 0}
        >
          <option value="">Select department</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
      </div>
    </div>

    {departments.length === 0 && !optionsLoading && (
      <p className="text-sm text-amber-700">
        No departments are available. Add a department before creating Staff accounts.
      </p>
    )}

    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
      <p className="text-xs text-slate-500">
        Staff accounts are provisioned by the administrator.
      </p>

      <button
        type="submit"
        disabled={
          staffCreating ||
          optionsLoading ||
          departments.length === 0 ||
          !staffName.trim() ||
          !staffEmail.trim() ||
          !staffPassword ||
          !staffDepartmentId
        }
        className="btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {staffCreating ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <UserPlus className="h-4 w-4" />
        )}
        {staffCreating ? 'Creating Account...' : 'Create Staff Account'}
      </button>
    </div>
  </form>
</div>

      {/* Event Management Account Management */}
      <div className="card p-5 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
          <div>
            <h3 className="font-semibold text-navy-900 flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-teal-600" />
              Event Management Accounts
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Create HOD and Event Coordinator accounts for all 18 academic programmes.
            </p>
          </div>

          <div className="rounded-lg bg-teal-50 px-4 py-2">
            <p className="text-xs text-teal-700">Academic Programmes</p>
            <p className="text-xl font-semibold text-teal-800">
              {academicProgrammes.length}
            </p>
          </div>
        </div>

        {eventAccountError && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              Event Management operation failed
            </div>
            <p className="mt-1">{eventAccountError}</p>
          </div>
        )}

        {eventAccountSuccess && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              Account created
            </div>
            <p className="mt-1">{eventAccountSuccess}</p>
          </div>
        )}

        <form onSubmit={handleCreateEventAccount} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-navy-900 mb-2">
                Full Name
              </label>
              <input
                type="text"
                className="input w-full"
                placeholder="Enter full name"
                value={eventAccountName}
                onChange={(e) => setEventAccountName(e.target.value)}
                maxLength={100}
                required
                disabled={eventAccountCreating}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-navy-900 mb-2">
                Email Address
              </label>
              <input
                type="email"
                className="input w-full"
                placeholder="name@college.edu"
                value={eventAccountEmail}
                onChange={(e) => setEventAccountEmail(e.target.value)}
                maxLength={254}
                required
                disabled={eventAccountCreating}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-navy-900 mb-2">
                Temporary Password
              </label>
              <input
                type="password"
                className="input w-full"
                placeholder="Minimum 8 characters"
                value={eventAccountPassword}
                onChange={(e) => setEventAccountPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
                disabled={eventAccountCreating}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-navy-900 mb-2">
                Account Role
              </label>
              <select
                className="input w-full"
                value={eventAccountRole}
                onChange={(e) =>
                  setEventAccountRole(e.target.value as 'hod' | 'event_coordinator')
                }
                disabled={eventAccountCreating}
              >
                <option value="event_coordinator">Event Coordinator</option>
                <option value="hod">Head of Department (HOD)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-navy-900 mb-2">
                Academic Programme
              </label>
              <select
                className="input w-full"
                value={eventAccountProgrammeId}
                onChange={(e) => setEventAccountProgrammeId(e.target.value)}
                required
                disabled={
                  eventAccountCreating ||
                  eventAccountsLoading ||
                  academicProgrammes.length === 0
                }
              >
                <option value="">Select academic programme</option>
                {academicProgrammes.map((programme) => (
                  <option key={programme.id} value={programme.id}>
                    {programme.name} ({programme.programmeType})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {academicProgrammes.length === 0 && !eventAccountsLoading && (
            <p className="text-sm text-amber-700">
              No active academic programmes are available.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-slate-500">
              Accounts are linked to their selected academic programme.
            </p>

            <button
              type="submit"
              disabled={
                eventAccountCreating ||
                eventAccountsLoading ||
                academicProgrammes.length === 0 ||
                !eventAccountName.trim() ||
                !eventAccountEmail.trim() ||
                !eventAccountPassword ||
                eventAccountPassword.length < 8 ||
                !eventAccountProgrammeId
              }
              className="btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {eventAccountCreating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {eventAccountCreating
                ? 'Creating Account...'
                : 'Create Event Account'}
            </button>
          </div>
        </form>

        <div className="border-t border-slate-200 mt-6 pt-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h4 className="font-semibold text-navy-900">
              Programme-wise Account Coverage
            </h4>
            <span className="text-xs text-slate-500">
              {eventAccounts.length} accounts
            </span>
          </div>

          {eventAccountsLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading programmes and accounts...
            </div>
          ) : academicProgrammes.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              No academic programmes found.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {academicProgrammes.map((programme) => {
                const programmeAccounts = eventAccounts.filter(
                  (account) =>
                    account.academicDepartmentId === programme.id
                );

                const hodCount = programmeAccounts.filter(
                  (account) => account.role === 'hod'
                ).length;

                const eventStaffCount = programmeAccounts.filter(
                  (account) => account.role === 'event_coordinator'
                ).length;

                return (
                  <div
                    key={programme.id}
                    className="rounded-lg border border-slate-200 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h5 className="font-medium text-navy-900">
                          {programme.name}
                        </h5>
                        <p className="text-xs text-slate-500 mt-1">
                          {programme.programmeType}
                        </p>
                      </div>

                      <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">
                        {programmeAccounts.length} accounts
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 mt-3">
                      <span className="rounded-md bg-brand-50 px-2 py-1 text-xs text-brand-700">
                        HOD: {hodCount}
                      </span>
                      <span className="rounded-md bg-teal-50 px-2 py-1 text-xs text-teal-700">
                        Event Coordinator: {eventStaffCount}
                      </span>
                    </div>

                    {programmeAccounts.length > 0 ? (
                      <div className="mt-3 space-y-2">
                        {programmeAccounts.map((account) => (
                          <div
                            key={account.id}
                            className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2"
                          >
                            <span className="text-sm text-slate-700">
                              {account.fullName}
                            </span>
                            <span className="text-xs font-medium text-slate-500">
                              {account.role === 'hod' ? 'HOD' : 'Event Coordinator'}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 mt-3">
                        No accounts assigned yet.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      </>}

      {view === 'complaints' && <>
      <div className="mb-6">
        <SectionSelector value={dashboardSection} onChange={setDashboardSection} options={[
          { id: 'overview', label: 'Complaint overview' },
          { id: 'breakdown', label: 'Category & departments' },
          { id: 'intelligence', label: 'Campus intelligence' },
          { id: 'complaints', label: 'Manage complaints' },
          { id: 'feedback', label: 'Feedback & suggestions' },
        ]} />
      </div>
      {dashboardSection === 'feedback' && <AnonymousFeedbackPage />}
      {dashboardSection === 'complaints' && optionsError && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          Unable to load assignment options: {optionsError}
        </div>
      )}

      {dashboardSection === 'overview' && <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Complaints"
          value={stats.total}
          icon={Inbox}
          color="navy"
        />
        <StatCard
          label="Open"
          value={stats.open}
          icon={Loader2}
          color="amber"
        />
        <StatCard
          label="In Progress"
          value={stats.progress}
          icon={ShieldCheck}
          color="teal"
        />
        <StatCard
          label="Resolved"
          value={stats.resolved}
          icon={CheckCircle2}
          color="emerald"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
        <div className="card p-5 lg:col-span-2">
          <h3 className="font-semibold text-navy-900 mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-teal-600" />
            Complaint Status Overview
          </h3>
          <BarChart data={statusTrend} color="#2d4786" />
        </div>

        <div className="card p-5">
          <h3 className="font-semibold text-navy-900 mb-4 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            Overdue Cases
          </h3>

          {overdue.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              No overdue cases.
            </p>
          ) : (
            <div className="space-y-3">
              {overdue.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-50 text-left"
                >
                  <div className="h-8 w-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <AlertTriangle className="h-4 w-4" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-navy-900 truncate">
                      {c.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      {c.location} · {formatRelative(c.submittedDate)}
                    </p>
                  </div>
                </button>
              ))}

              {overdue.length > 4 && (
                <p className="text-xs text-slate-400 text-center pt-1">
                  + {overdue.length - 4} more
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      </>}
      {dashboardSection === 'breakdown' && <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <div className="card p-5">
          <h3 className="font-semibold text-navy-900 mb-4">
            Complaints by Category
          </h3>

          <HorizontalBars
            data={byCategory.map((d, i) => ({
              ...d,
              color: [
                '#2d4786',
                '#1ba9a0',
                '#39aaf9',
                '#f59e0b',
                '#10b981',
                '#8b5cf6',
              ][i % 6],
            }))}
          />
        </div>

        <div className="card p-5">
          <h3 className="font-semibold text-navy-900 mb-4 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-navy-600" />
            Department-wise Complaints
          </h3>

          <HorizontalBars
            data={byDepartment.map((d, i) => ({
              ...d,
              color: i === 0 ? '#1ba9a0' : '#2d4786',
            }))}
          />
        </div>
      </div>}

      {/* Campus Intelligence Analytics */}
      {dashboardSection === 'intelligence' && <div className="mb-6">
        <div className="mb-4">
          <h3 className="text-lg font-semibold text-navy-900">
            Campus Intelligence
          </h3>
          <p className="text-sm text-slate-500">
            Trends, recurring campus locations and department performance
            based on recorded complaints.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
          <div className="card p-5">
            <h4 className="font-semibold text-navy-900 mb-1">
              Monthly Complaint Trends
            </h4>
            <p className="text-xs text-slate-500 mb-4">
              Complaints submitted over the last six calendar months
            </p>

            <BarChart data={monthlyTrend} color="#1ba9a0" />

            {complaints.length === 0 && (
              <p className="text-xs text-slate-400 text-center mt-3">
                No complaint records available.
              </p>
            )}
          </div>

          <div className="card p-5">
            <h4 className="font-semibold text-navy-900 mb-1">
              Recurring Campus Locations
            </h4>
            <p className="text-xs text-slate-500 mb-4">
              Locations with the highest number of reported complaints
            </p>

            {byLocation.length > 0 ? (
              <HorizontalBars
                data={byLocation.map((item, index) => ({
                  ...item,
                  color: index === 0 ? '#1ba9a0' : '#2d4786',
                }))}
              />
            ) : (
              <p className="text-sm text-slate-400 text-center py-8">
                No location data available.
              </p>
            )}
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-4">
            <h4 className="font-semibold text-navy-900">
              Department Resolution Performance
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Workload, resolved complaints and outstanding cases by department
            </p>
          </div>

          {departmentPerformance.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500 border-b">
                    <th className="py-3 pr-4 font-medium">Department</th>
                    <th className="py-3 pr-4 font-medium text-center">
                      Total
                    </th>
                    <th className="py-3 pr-4 font-medium text-center">
                      Resolved
                    </th>
                    <th className="py-3 pr-4 font-medium text-center">
                      Pending
                    </th>
                    <th className="py-3 font-medium min-w-36">
                      Resolution Rate
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {departmentPerformance.map((item) => (
                    <tr
                      key={item.department}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="py-3 pr-4 font-medium text-navy-900">
                        {item.department}
                      </td>
                      <td className="py-3 pr-4 text-center">
                        {item.total}
                      </td>
                      <td className="py-3 pr-4 text-center text-emerald-700">
                        {item.resolved}
                      </td>
                      <td className="py-3 pr-4 text-center text-amber-700">
                        {item.pending}
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-teal-500"
                              style={{
                                width: `${item.resolutionRate}%`,
                              }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-slate-600 w-10 text-right">
                            {item.resolutionRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-400 text-center py-8">
              No department performance data available.
            </p>
          )}
        </div>
      </div>}

      {dashboardSection === 'complaints' && <div className="card p-4">
        <h3 className="font-semibold text-navy-900 mb-4">
          Complaint Management
        </h3>

        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Search by title, code or student..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="input sm:w-40"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option>All</option>
            <option>Pending</option>
            <option>Under Review</option>
            <option>Verified</option>
            <option>Assigned</option>
            <option>In Progress</option>
            <option>Resolved</option>
            <option>Rejected</option>
          </select>

          <select
            className="input sm:w-40"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option>All</option>
            <option>Classroom</option>
            <option>Laboratory</option>
            <option>Wi-Fi</option>
            <option>Drinking Water</option>
            <option>Washroom</option>
            <option>Infrastructure</option>
            <option>Electricity</option>
            <option>Transport</option>
            <option>Other</option>
          </select>
        </div>

        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200">
                <th className="font-medium pb-3 pr-4">Code</th>
                <th className="font-medium pb-3 pr-4">Title</th>
                <th className="font-medium pb-3 pr-4 hidden md:table-cell">
                  Category
                </th>
                <th className="font-medium pb-3 pr-4 hidden lg:table-cell">
                  Student
                </th>
                <th className="font-medium pb-3 pr-4 hidden sm:table-cell">
                  Assigned
                </th>
                <th className="font-medium pb-3 pr-4">Status</th>
                <th className="font-medium pb-3"></th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-slate-100 hover:bg-slate-50"
                >
                  <td className="py-3 pr-4 font-mono text-xs text-slate-500">
                    {c.code}
                  </td>

                  <td className="py-3 pr-4 max-w-[200px]">
                    <button
                      className="font-medium text-navy-900 hover:underline truncate block max-w-full"
                      onClick={() => setSelected(c)}
                    >
                      {c.title}
                    </button>
                    <div className="mt-0.5">
                      <PriorityBadge priority={c.priority} />
                    </div>
                  </td>

                  <td className="py-3 pr-4 hidden md:table-cell">
                    <CategoryBadge category={c.category} />
                  </td>

                  <td className="py-3 pr-4 hidden lg:table-cell">
                    <div className="flex items-center gap-2">
                      <Avatar
                        name={c.submittedBy}
                        color="bg-slate-300"
                        size="sm"
                      />
                      <span className="text-slate-600 truncate">
                        {c.submittedBy}
                      </span>
                    </div>
                  </td>

                  <td className="py-3 pr-4 hidden sm:table-cell text-slate-600 text-xs">
                    {c.assignedTo
                      ? staffById.get(c.assignedTo)?.name || c.assignedTo
                      : '—'}
                  </td>

                  <td className="py-3 pr-4">
                    <StatusBadge status={c.status} />
                  </td>

                  <td className="py-3 text-right">
                    {!c.assignedTo && c.status === 'Verified' ? (
                      <button
                        className="btn-primary text-xs py-1.5 px-3"
                        onClick={() => {
                          setAssignmentError('');
                          setAssignTarget(c);
                        }}
                      >
                        Assign
                      </button>
                    ) : (
                      <button
                        className="btn-ghost text-xs py-1.5 px-3"
                        onClick={() => setSelected(c)}
                      >
                        View
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {filtered.length === 0 && (
            <div className="py-10 text-center text-slate-400 text-sm">
              No complaints match your filters.
            </div>
          )}
        </div>
      </div>

      }
      <ComplaintDetailModal
        complaint={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
      />

      <AssignModal
        complaint={assignTarget}
        departments={departments}
        staff={staff}
        loading={optionsLoading || assignmentLoading}
        error={assignmentError}
        onClose={() => {
          if (!assignmentLoading) {
            setAssignTarget(null);
            setAssignmentError('');
          }
        }}
        onAssign={handleAssign}
      />
      </>}
    </div>
  );
}

function AnalysisMetric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg bg-slate-50 border border-slate-100 p-3">
      <p className="text-xs text-slate-500 mb-1">{label}</p>
      <p className="font-semibold text-sm text-navy-900 capitalize">
        {value}
      </p>
    </div>
  );
}

function AssignModal({
  complaint,
  departments,
  staff,
  loading,
  error,
  onClose,
  onAssign,
}: {
  complaint: Complaint | null;
  departments: AdminDepartment[];
  staff: AdminStaff[];
  loading: boolean;
  error: string;
  onClose: () => void;
  onAssign: (member: AdminStaff, departmentId: string) => void;
}) {
  const [departmentId, setDepartmentId] = useState('');

  useEffect(() => {
    if (complaint) {
      setDepartmentId(departments[0]?.id || '');
    }
  }, [complaint, departments]);

  const departmentStaff = staff.filter(
    (member) => member.departmentId === departmentId
  );

  if (!complaint) return null;

  return (
    <Modal
      open={!!complaint}
      onClose={onClose}
      title={`Assign — ${complaint.code}`}
      size="md"
    >
      <p className="text-sm text-slate-600 mb-4">
        Select a department and maintenance staff member for this complaint.
      </p>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading assignment details...
        </div>
      ) : departments.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">
          No departments found. Add a department before assigning complaints.
        </p>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-navy-900 mb-2">
              Department
            </label>

            <select
              className="input w-full"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              disabled={loading}
            >
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-900 mb-2">
              Maintenance Staff
            </label>

            {departmentStaff.length === 0 ? (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-700">
                No maintenance staff accounts are registered under this department.
              </p>
            ) : (
              <div className="space-y-2">
                {departmentStaff.map((member) => (
                  <button
                    key={member.id}
                    disabled={loading}
                    onClick={() => onAssign(member, departmentId)}
                    className="w-full flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 hover:border-navy-300 transition disabled:opacity-50"
                  >
                    <Avatar
                      name={member.name}
                      color="bg-slate-200"
                    />

                    <div className="text-left flex-1">
                      <p className="text-sm font-semibold text-navy-900">
                        {member.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {departments.find((d) => d.id === departmentId)?.name}
                      </p>
                    </div>

                    {loading && (
                      <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
