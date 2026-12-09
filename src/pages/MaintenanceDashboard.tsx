import { useEffect, useMemo, useState } from 'react';
import {
  Wrench,
  Clock,
  Loader2,
  CheckCircle2,
  Search,
  RefreshCw,
  MessageSquare,
} from 'lucide-react';
import { PageHeader, StatCard } from '@/components/ui/StatCard';
import { StatusBadge, PriorityBadge, CategoryBadge } from '@/components/ui/Badges';
import { Modal } from '@/components/ui/Modal';
import { getStaffComplaints, updateStaffComplaint } from '@/lib/staff';
import type { Complaint, ComplaintStatus } from '@/types';

const NEXT_STATUS: Partial<Record<ComplaintStatus, ComplaintStatus>> = {
  Assigned: 'In Progress',
  'In Progress': 'Pending Verification',
};

interface Props {
  userId: string;
  userName: string;
}

export function MaintenanceDashboard({ userId, userName }: Props) {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [updateTarget, setUpdateTarget] = useState<Complaint | null>(null);
  const [remark, setRemark] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await getStaffComplaints(userId);
      setComplaints(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaints.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [userId]);


async function handleUpdate() {
  if (!updateTarget) return;

  const nextStatus = NEXT_STATUS[updateTarget.status];

  if (
    nextStatus !== 'In Progress' &&
    nextStatus !== 'Pending Verification'
  ) {
    return;
  }

  setSaving(true);
  setError('');

  try {
    await updateStaffComplaint(
      updateTarget.id,
      nextStatus,
      remark.trim()
    );

    setSuccess('Complaint status updated.');
    setUpdateTarget(null);
    setRemark('');
    await load();
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : 'Unable to update complaint.'
    );
  } finally {
    setSaving(false);
  }
}
  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    if (!q) return complaints;
    return complaints.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q)
    );
  }, [complaints, query]);

  const inProgress = complaints.filter((c) => c.status === 'In Progress').length;
  const assigned = complaints.filter((c) => c.status === 'Assigned').length;
  const resolved = complaints.filter((c) => c.status === 'Resolved').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assigned Complaints"
        subtitle={`Maintenance tasks assigned to ${userName}.`}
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Assigned"
          value={assigned}
          icon={Clock}
          iconColor="text-amber-600"
          subtitle="Waiting to start"
        />
        <StatCard
          label="In Progress"
          value={inProgress}
          icon={Wrench}
          iconColor="text-brand-600"
          subtitle="Currently working on"
        />
        <StatCard
          label="Resolved"
          value={resolved}
          icon={CheckCircle2}
          iconColor="text-emerald-600"
          subtitle="Completed tasks"
        />
      </div>

      <div className="card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold text-slate-900">My Tasks</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="btn-secondary"
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
          </div>
        </div>

        <div className="relative mt-4">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, category or location..."
            className="input pl-9"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading complaints...
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <Wrench className="mb-3 h-10 w-10 text-slate-300" />
            <p className="text-slate-600">No complaints assigned to you.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filtered.map((c) => {
              const nextStatus = NEXT_STATUS[c.status];
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 p-4 hover:border-brand-200"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{c.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{c.code}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge status={c.status} />
                      <PriorityBadge priority={c.priority} />
                    </div>
                  </div>

                  <p className="mt-2 text-sm text-slate-600 line-clamp-2">
                    {c.description}
                  </p>

                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                    <CategoryBadge category={c.category} />
                    <span>📍 {c.location}</span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected(c)}
                      className="btn-secondary text-xs"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      View Details
                    </button>
                    {nextStatus && (
                      <button
                        type="button"
                        onClick={() => {
                          setUpdateTarget(c);
                          setRemark('');
                        }}
                        className="btn-primary text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark as {nextStatus}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail view modal */}
      {selected && (
        <Modal
          isOpen
          onClose={() => setSelected(null)}
          title={selected.title}
        >
          <div className="space-y-3 text-sm text-slate-700">
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={selected.status} />
              <PriorityBadge priority={selected.priority} />
              <CategoryBadge category={selected.category} />
            </div>
            <p>{selected.description}</p>
            <p className="text-xs text-slate-500">📍 {selected.location}</p>
            {selected.history.length > 0 && (
              <div>
                <p className="font-semibold text-slate-700">History</p>
                <div className="mt-2 space-y-2">
                  {selected.history.map((h) => (
                    <div key={h.id} className="rounded-lg bg-slate-50 p-2 text-xs">
                      <span className="font-medium">{h.action}</span>
                      {h.remark && <span className="ml-1 text-slate-500">— {h.remark}</span>}
                      <span className="ml-2 text-slate-400">
                        {new Date(h.date).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Update status modal */}
      {updateTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setUpdateTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-semibold text-slate-900">Update Status</h3>
            <p className="mt-1 text-sm text-slate-500">
              Mark "{updateTarget.title}" as{' '}
              <strong>{NEXT_STATUS[updateTarget.status]}</strong>
            </p>
            <div className="mt-4">
              <label className="label">Remarks (optional)</label>
              <textarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="Add a progress note..."
                className="input min-h-[80px] resize-y"
                maxLength={500}
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUpdateTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleUpdate()}
                disabled={saving}
                className="btn-primary"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Confirm Update
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
