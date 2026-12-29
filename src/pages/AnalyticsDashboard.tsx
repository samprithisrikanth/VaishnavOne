import { Loader } from '@/components/ui/Loader';

import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  MapPin,
  RefreshCw,
  TrendingUp,
  CheckCircle2,
  Clock,
  FileText,
  Building2,
} from 'lucide-react';

import type { Complaint, Role } from '@/types';
import { api } from '@/lib/api';
import { getUnionComplaints } from '@/lib/complaints';
import { PageHeader, StatCard } from '@/components/ui/StatCard';
import {
  DonutChart,
  BarChart,
  LineChart,
  HorizontalBars,
} from '@/components/ui/Charts';

const CAT_COLORS: Record<string, string> = {
  Classroom: '#2d4786',
  Laboratory: '#1ba9a0',
  'Wi-Fi': '#39aaf9',
  'Drinking Water': '#10b981',
  Washroom: '#f59e0b',
  Infrastructure: '#8b5cf6',
  Electricity: '#ef4444',
  Transport: '#ec4899',
  Other: '#64748b',
};

interface Department {
  id: string;
  name: string;
}

function statusColor(status: string): string {
  return {
    Pending: '#94a3b8',
    'Under Review': '#f59e0b',
    Verified: '#39aaf9',
    Rejected: '#ef4444',
    Assigned: '#6366f1',
    'In Progress': '#1ba9a0',
    Resolved: '#10b981',
  }[status] || '#64748b';
}

function getDate(value?: string): Date | null {
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDays(days: number): string {
  return `${days.toFixed(1)} days`;
}

export function AnalyticsDashboard({
  complaints,
  role,
  departmentId,
}: {
  complaints: Complaint[];
  role: Role;
  departmentId?: string | null;
}) {
  const [liveComplaints, setLiveComplaints] = useState<Complaint[]>(complaints);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentLoading, setDepartmentLoading] = useState(true);

  // Keep dashboard data synchronized with the parent component.
  useEffect(() => {
    setLiveComplaints(complaints);
  }, [complaints]);

  // Load the role-scoped data immediately, then keep it synchronized with
  // complaint changes. The API applies the same permissions for both reads.
  useEffect(() => {
    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    const loadComplaints = async () => {
      try {
        const updated = await getUnionComplaints();

        if (active) {
          setLiveComplaints(updated);
        }
      } catch (error) {
        console.error('Campus Pulse refresh failed:', error);
      }
    };

    const refreshComplaints = () => {
      if (refreshTimer) {
        clearTimeout(refreshTimer);
      }

      refreshTimer = setTimeout(() => void loadComplaints(), 300);
    };

    void loadComplaints();

    const channel = api
      .channel('campus-pulse-live')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'complaints',
        },
        refreshComplaints
      )
      .subscribe((status: string) => {
        if (status === 'CHANNEL_ERROR') {
          console.error('Campus Pulse Realtime subscription failed.');
        }

        if (status === 'SUBSCRIBED') {
          console.log('Campus Pulse Realtime connected.');
        }
      });

    return () => {
      active = false;

      if (refreshTimer) {
        clearTimeout(refreshTimer);
      }

      api.removeChannel(channel);
    };
  }, [role]);

  // Load department information.
  useEffect(() => {
    let active = true;

    async function loadDepartments() {
      const { data, error } = await api
        .from('departments')
        .select('id, name')
        .order('name');

      if (!active) return;

      if (error) {
        console.error('Failed to load departments:', error.message);
      } else {
        setDepartments(data || []);
      }

      setDepartmentLoading(false);
    }

    loadDepartments();

    return () => {
      active = false;
    };
  }, []);

  const total = liveComplaints.length;

  const resolvedComplaints = useMemo(
    () => liveComplaints.filter((c) => c.status === 'Resolved'),
    [liveComplaints]
  );

  const resolutionRate = total
    ? Math.round((resolvedComplaints.length / total) * 100)
    : 0;

  const averageResolutionDays = useMemo(() => {
    const durations = resolvedComplaints
      .map((complaint) => {
        const submitted = getDate(complaint.submittedDate);
        const resolved = getDate(complaint.resolvedAt);

        if (!submitted || !resolved || resolved < submitted) return null;

        return (
          (resolved.getTime() - submitted.getTime()) /
          (1000 * 60 * 60 * 24)
        );
      })
      .filter((value): value is number => value !== null);

    if (!durations.length) return null;

    return durations.reduce((sum, value) => sum + value, 0) /
      durations.length;
  }, [resolvedComplaints]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();

    liveComplaints.forEach((complaint) => {
      map.set(
        complaint.category,
        (map.get(complaint.category) || 0) + 1
      );
    });

    return Array.from(map.entries())
      .map(([label, value]) => ({
        label,
        value,
        color: CAT_COLORS[label] || '#64748b',
      }))
      .sort((a, b) => b.value - a.value);
  }, [liveComplaints]);

  const byLocation = useMemo(() => {
    const map = new Map<string, number>();

    liveComplaints.forEach((complaint) => {
      const location = complaint.location?.trim() || 'Unspecified';

      map.set(location, (map.get(location) || 0) + 1);
    });

    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [liveComplaints]);

  const monthlyTrend = useMemo(() => {
    const now = new Date();

    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - (5 - index),
        1
      );

      const value = liveComplaints.filter((complaint) => {
        const submitted = getDate(complaint.submittedDate);

        return (
          submitted &&
          submitted.getFullYear() === date.getFullYear() &&
          submitted.getMonth() === date.getMonth()
        );
      }).length;

      return {
        label: date.toLocaleDateString('en-US', {
          month: 'short',
        }),
        value,
      };
    });
  }, [liveComplaints]);

  const recurring = useMemo(() => {
    const map = new Map<string, Complaint[]>();

    liveComplaints.forEach((complaint) => {
      if (!complaint.similarityGroup) return;

      const group = map.get(complaint.similarityGroup) || [];
      group.push(complaint);
      map.set(complaint.similarityGroup, group);
    });

    return Array.from(map.entries())
      .filter(([, items]) => items.length > 1)
      .sort((a, b) => b[1].length - a[1].length);
  }, [liveComplaints]);

  const statusCounts = useMemo(() => {
    const map = new Map<string, number>();

    liveComplaints.forEach((complaint) => {
      map.set(
        complaint.status,
        (map.get(complaint.status) || 0) + 1
      );
    });

    return Array.from(map.entries()).map(([label, value]) => ({
      label,
      value,
      color: statusColor(label),
    }));
  }, [liveComplaints]);

  const departmentPerformance = useMemo(() => {
    const visibleDepartments = ['hod', 'staff'].includes(role)
      ? departments.filter((department) => department.id === departmentId)
      : departments;

    return visibleDepartments
      .map((department) => {
        const assigned = liveComplaints.filter(
          (complaint) => complaint.departmentId === department.id
        );

        const resolved = assigned.filter(
          (complaint) => complaint.status === 'Resolved'
        );

        return {
          name: department.name,
          total: assigned.length,
          resolved: resolved.length,
          pending: assigned.length - resolved.length,
          rate: assigned.length
            ? Math.round((resolved.length / assigned.length) * 100)
            : 0,
        };
      })
      .filter((department) => department.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [departments, departmentId, liveComplaints, role]);

  const lastSevenDays = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);

    return liveComplaints.filter((complaint) => {
      const submitted = getDate(complaint.submittedDate);
      return submitted && submitted >= cutoff && submitted <= new Date();
    });
  }, [liveComplaints]);

  const topCategory = byCategory[0];
  const topLocation = byLocation[0];

  const recentResolved = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);

    return resolvedComplaints.filter((complaint) => {
      const resolved = getDate(complaint.resolvedAt);
      return resolved && resolved >= cutoff && resolved <= new Date();
    }).length;
  }, [resolvedComplaints]);

  return (
    <div>
      <PageHeader
        title="Campus Pulse Analytics"
        subtitle={role === 'hod'
          ? 'Department insights into complaints and resolution performance.'
          : role === 'staff'
            ? 'Insights into complaints assigned to you and their resolution performance.'
            : 'Institution-wide insights into complaints, recurring issues and resolution performance.'}
      />

      {/* Main metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Complaints"
          value={total}
          icon={BarChart3}
          color="navy"
        />

        <StatCard
          label="Resolution Rate"
          value={`${resolutionRate}%`}
          icon={CheckCircle2}
          color="emerald"
        />

        <StatCard
          label="Avg. Resolution"
          value={
            averageResolutionDays === null
              ? 'N/A'
              : formatDays(averageResolutionDays)
          }
          icon={Clock}
          color="teal"
        />

        <StatCard
          label="Recurring Issues"
          value={recurring.length}
          icon={RefreshCw}
          color="amber"
        />
      </div>

      {/* Status and monthly trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
        <div className="card p-5">
          <h3 className="font-semibold text-navy-900 mb-4">
            Status Distribution
          </h3>

          <DonutChart data={statusCounts} />
        </div>

        <div className="card p-5 lg:col-span-2">
          <h3 className="font-semibold text-navy-900 mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-slate-400" />
            Monthly Complaint Trend
          </h3>

          <LineChart data={monthlyTrend} />
        </div>
      </div>

      {/* Category and location */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <div className="card p-5">
          <h3 className="font-semibold text-navy-900 mb-4">
            Complaints by Category
          </h3>

          <HorizontalBars data={byCategory} />
        </div>

        <div className="card p-5">
          <h3 className="font-semibold text-navy-900 mb-4 flex items-center gap-2">
            <MapPin className="h-4 w-4 text-slate-400" />
            Top Affected Locations
          </h3>

          <BarChart
            data={byLocation}
            color="#1ba9a0"
            height={240}
          />
        </div>
      </div>

      {/* Department performance */}
      <div className="card p-5 mb-6">
        <h3 className="font-semibold text-navy-900 mb-4 flex items-center gap-2">
          <Building2 className="h-4 w-4 text-slate-400" />
          Department Performance
        </h3>

        {departmentLoading ? (
          <p className="text-sm text-slate-400 py-5 text-center">
            <Loader />
          </p>
        ) : departmentPerformance.length === 0 ? (
          <p className="text-sm text-slate-400 py-5 text-center">
            No department assignments available yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-3 pr-4 font-medium">Department</th>
                  <th className="py-3 px-3 font-medium">Assigned</th>
                  <th className="py-3 px-3 font-medium">Resolved</th>
                  <th className="py-3 px-3 font-medium">Open</th>
                  <th className="py-3 pl-3 font-medium">Resolution</th>
                </tr>
              </thead>

              <tbody>
                {departmentPerformance.map((department) => (
                  <tr
                    key={department.name}
                    className="border-b border-slate-100 last:border-0"
                  >
                    <td className="py-3 pr-4 font-medium text-navy-900">
                      {department.name}
                    </td>
                    <td className="py-3 px-3">{department.total}</td>
                    <td className="py-3 px-3 text-emerald-600">
                      {department.resolved}
                    </td>
                    <td className="py-3 px-3">
                      {department.pending}
                    </td>
                    <td className="py-3 pl-3 font-medium">
                      {department.rate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recurring issues and campus observations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        <div className="card p-5">
          <h3 className="font-semibold text-navy-900 mb-4 flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-slate-400" />
            Recurring Campus Problems
          </h3>

          {recurring.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No recurring complaint groups available.
            </p>
          ) : (
            <div className="space-y-3">
              {recurring.map(([group, items]) => {
                const sample = items[0];

                return (
                  <div
                    key={group}
                    className="flex items-center gap-3 p-3 rounded-md border border-slate-200"
                  >
                    <div className="h-8 w-8 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center font-semibold text-sm">
                      {items.length}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-navy-900">
                        {sample.category}
                      </p>
                      <p className="text-xs text-slate-500 line-clamp-1">
                        {sample.similarityReason ||
                          sample.title ||
                          'Related campus complaints'}
                      </p>
                    </div>

                    <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
                      {items.length} reports
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="font-semibold text-navy-900 mb-4 flex items-center gap-2">
            <FileText className="h-4 w-4 text-slate-400" />
            Campus Observations
          </h3>

          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <p className="font-semibold text-navy-900">
                Recent activity
              </p>
              <p>
                {lastSevenDays.length} complaints were submitted in the
                last seven days. {recentResolved} complaints were resolved
                during the same period.
              </p>
            </div>

            <div>
              <p className="font-semibold text-navy-900">
                Most reported category
              </p>
              <p>
                {topCategory
                  ? `${topCategory.label} accounts for ${topCategory.value} complaints.`
                  : 'No category data is available yet.'}
              </p>
            </div>

            <div>
              <p className="font-semibold text-navy-900">
                Most affected location
              </p>
              <p>
                {topLocation
                  ? `${topLocation.label} has ${topLocation.value} reported complaints.`
                  : 'No location data is available yet.'}
              </p>
            </div>

            <div>
              <p className="font-semibold text-navy-900">
                Resolution performance
              </p>
              <p>
                {resolvedComplaints.length} of {total} complaints have
                been resolved.
                {averageResolutionDays !== null
                  ? ` The average resolution time is ${formatDays(averageResolutionDays)}.`
                  : ' Average resolution time will be available after complaints are resolved.'}
              </p>
            </div>
          </div>

          <div className="mt-4 text-xs text-slate-400">
            Observations are calculated from recorded complaint data.
            They are not AI-generated recommendations.
          </div>
        </div>
      </div>
    </div>
  );
}
