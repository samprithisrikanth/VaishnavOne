
import { useEffect, useMemo, useState } from 'react';
import {
  Wrench,
  Clock,
  Loader2,
  CheckCircle2,
  Search,
  MessageSquare,
  RefreshCw,
  UserPlus,
  Users,
} from 'lucide-react';

import type { Complaint, ComplaintStatus, Role } from '@/types';
import { getStaffComplaints, updateStaffComplaint } from '@/lib/staff';

import { PageHeader, StatCard } from '@/components/ui/StatCard';
import { StatusBadge, PriorityBadge, CategoryBadge } from '@/components/ui/Badges';
import { Modal } from '@/components/ui/Modal';
import { ComplaintDetailModal } from '@/components/ui/ComplaintDetailModal';
import { getAdminAssignmentOptions, assignComplaintToStaff, type AdminStaff } from '@/lib/admin';
import { toast } from '@/lib/toast';
import { SectionSelector } from '@/components/ui/SectionSelector';
import { AnonymousFeedbackPage } from '@/modules/complaints/AnonymousFeedbackPage';

const NEXT_STATUS: Partial<Record<ComplaintStatus, ComplaintStatus>> = {
  Assigned: 'In Progress',
  'In Progress': 'Pending Verification',
};

export function StaffDashboard({
  staffId,
  staffName,
  role,
}: {
  staffId: string;
  staffName: string;
  role: Extract<Role, 'hod' | 'staff'>;
}) {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [updateTarget, setUpdateTarget] = useState<Complaint | null>(null);
  const [query, setQuery] = useState('');
  const [hodSection, setHodSection] = useState<'complaints' | 'feedback'>('complaints');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [assignmentTarget, setAssignmentTarget] = useState<Complaint | null>(null);
  const [staffOptions, setStaffOptions] = useState<AdminStaff[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const isHod = role === 'hod';

  async function loadComplaints() {
    setLoading(true);
    setError('');

    try {
      const data = await getStaffComplaints(staffId, role);
      setComplaints(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load assigned complaints.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
  let active = true;

  async function load() {
    setLoading(true);
    setError('');

    try {
      const data = await getStaffComplaints(staffId, role);

      if (active) {
        setComplaints(data);
      }
    } catch (err) {
      if (active) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load assigned complaints.'
        );
      }
    } finally {
      if (active) {
        setLoading(false);
      }
    }
  }

  void load();

  return () => {
    active = false;
  };
}, [staffId, role]);


  useEffect(() => {
    if (!isHod) return;
    let active = true;
    void getAdminAssignmentOptions()
      .then((options) => { if (active) setStaffOptions(options.staff); })
      .catch((err) => { if (active) { const message = err instanceof Error ? err.message : 'Unable to load department staff.'; setError(message); toast(message, 'error'); } });
    return () => { active = false; };
  }, [isHod]);

  async function handleAssignComplaint() {
    if (!assignmentTarget || !selectedStaffId) return;
    const staff = staffOptions.find((item) => item.id === selectedStaffId);
    if (!staff) return;
    const departmentId = assignmentTarget.departmentId || staff.departmentId;
    setAssignmentLoading(true);
    setError(''); setSuccess('');
    try {
      await assignComplaintToStaff(assignmentTarget.id, departmentId, staff.id);
      const message = `${assignmentTarget.code} assigned to ${staff.name}.`;
      setSuccess(message); toast(message, 'success');
      setAssignmentTarget(null); setSelectedStaffId('');
      await loadComplaints();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to assign complaint.';
      setError(message); toast(message, 'error');
    } finally { setAssignmentLoading(false); }
  }

  const stats = useMemo(
    () => ({
      total: complaints.length,
      assigned: isHod ? complaints.filter((c) => !c.assignedTo && !['Resolved','Rejected'].includes(c.status)).length : complaints.filter((c) => c.status === 'Assigned').length,
      progress: complaints.filter((c) => c.status === 'In Progress').length,
      resolved: complaints.filter((c) => c.status === 'Resolved').length,
    }),
    [complaints, isHod]
  );

  const filtered = useMemo(
    () =>
      complaints.filter(
        (c) =>
          query === '' ||
          c.title.toLowerCase().includes(query.toLowerCase()) ||
          c.code.toLowerCase().includes(query.toLowerCase())
      ),
    [complaints, query]
  );

  async function handleUpdate(
    id: string,
    status: ComplaintStatus,
    remark: string
  ) {
    if (
  status !== 'In Progress' &&
  status !== 'Pending Verification'
) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await updateStaffComplaint(id, status, remark);

      setUpdateTarget(null);
      setSuccess(
  status === 'Pending Verification'
    ? 'Resolution submitted successfully. Awaiting verification.'
    : `Complaint successfully updated to ${status}.`
);

      await loadComplaints();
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

  return (
    <div>
      <PageHeader
        title={isHod ? "HOD Complaint Review" : "Staff Dashboard"}
        subtitle={isHod ? `Department complaints and staff assignment for ${staffName}` : `Assigned complaints for ${staffName}`}
      />

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {success && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {isHod && <div className="mb-6">
        <SectionSelector value={hodSection} onChange={setHodSection} options={[
          { id: 'complaints', label: 'Department complaints' },
          { id: 'feedback', label: 'Feedback & suggestions' },
        ]} />
      </div>}

      {isHod && hodSection === 'feedback' && <AnonymousFeedbackPage />}
      {(!isHod || hodSection === 'complaints') && <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label={isHod ? "Department Complaints" : "Assigned to Me"}
          value={stats.total}
          icon={Wrench}
          color="navy"
        />
        <StatCard
          label={isHod ? "Awaiting Assignment" : "Awaiting Start"}
          value={stats.assigned}
          icon={Clock}
          color="amber"
        />
        <StatCard
          label="In Progress"
          value={stats.progress}
          icon={Loader2}
          color="teal"
        />
        <StatCard
          label="Resolved"
          value={stats.resolved}
          icon={CheckCircle2}
          color="emerald"
        />
      </div>

      <div className="card p-4">
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              className="input pl-9"
              placeholder={isHod ? "Search department complaints..." : "Search assigned complaints..."}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <button
            className="btn-secondary text-xs"
            onClick={() => void loadComplaints()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            {isHod ? "Loading department complaints..." : "Loading assigned complaints..."}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            {isHod ? "No department complaints found." : "No assigned complaints found."}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-slate-200 p-4 hover:shadow-card-hover transition"
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => setSelected(c)}
                        className="text-sm font-semibold text-navy-900 hover:underline"
                      >
                        {c.title}
                      </button>

                      <span className="text-xs font-mono text-slate-400">
                        {c.code}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                      {c.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5 mt-2">
                      <CategoryBadge category={c.category} />
                      <PriorityBadge priority={c.priority} />
                      <StatusBadge status={c.status} />
                      <span className="badge bg-slate-100 text-slate-500">
                        {c.location}
                      </span>
                    </div>
                  </div>

                  <div className="flex sm:flex-col gap-2 sm:items-end shrink-0">
                    {isHod ? (
                      !['Resolved','Rejected'].includes(c.status) && (
                        <button className="btn-primary text-xs py-2" onClick={() => { setAssignmentTarget(c); setSelectedStaffId(c.assignedTo || ''); }}>
                          <UserPlus className="h-3.5 w-3.5" />
                          {c.assignedTo ? 'Reassign Staff' : 'Assign to Staff'}
                        </button>
                      )
                    ) : NEXT_STATUS[c.status] ? (
                      <button className="btn-primary text-xs py-2" onClick={() => setUpdateTarget(c)}>
                        <MessageSquare className="h-3.5 w-3.5" />
                        Update to {NEXT_STATUS[c.status]}
                      </button>
                    ) : null}
                    <button className="btn-secondary text-xs py-2" onClick={() => setSelected(c)}>View Details</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>


      {isHod && (
        <Modal open={!!assignmentTarget} onClose={() => { if (!assignmentLoading) { setAssignmentTarget(null); setSelectedStaffId(''); } }} title={`Assign ${assignmentTarget?.code || 'complaint'} to staff`} size="md">
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-slate-800">{assignmentTarget?.title}</p>
              <p className="mt-1 text-xs text-slate-500">{assignmentTarget?.departmentId ? `Department: ${assignmentTarget.departmentId}` : 'Department assignment is missing.'}</p>
            </div>
            <div>
              <label className="label">Department staff *</label>
              <select className="input" value={selectedStaffId} onChange={(e) => setSelectedStaffId(e.target.value)} disabled={assignmentLoading}>
                <option value="">Select a staff member</option>
                {staffOptions.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}
              </select>
              {staffOptions.length === 0 && <p className="mt-2 text-xs text-amber-700">No staff accounts are assigned to your department. Ask the Super Admin to create or assign department staff first.</p>}
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setAssignmentTarget(null)} disabled={assignmentLoading}>Cancel</button>
              <button className="btn-primary" onClick={() => void handleAssignComplaint()} disabled={!selectedStaffId || assignmentLoading}>{assignmentLoading ? 'Assigning...' : 'Confirm Assignment'}</button>
            </div>
          </div>
        </Modal>
      )}

      <ComplaintDetailModal
        complaint={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
      />

      <StatusUpdateModal
        key={updateTarget?.id ?? 'closed'}
        complaint={updateTarget}
        saving={saving}
        onClose={() => {
          if (!saving) setUpdateTarget(null);
        }}
        onUpdate={handleUpdate}
      />
      </>}
    </div>
  );
}

function StatusUpdateModal({
  complaint,
  saving,
  onClose,
  onUpdate,
}: {
  complaint: Complaint | null;
  saving: boolean;
  onClose: () => void;
  onUpdate: (
    id: string,
    status: ComplaintStatus,
    remark: string
  ) => void;
}) {
  const [remark, setRemark] = useState('');

  if (!complaint) return null;

  const next = NEXT_STATUS[complaint.status];

  if (!next) return null;

  return (
    <Modal
      open={!!complaint}
      onClose={onClose}
      title={`Update — ${complaint.code}`}
      size="md"
    >
      <div className="space-y-4">
        <div>
          <p className="text-sm text-slate-500">Current status</p>
          <div className="mt-1">
            <StatusBadge status={complaint.status} />
          </div>
        </div>

                <div>
          <p className="text-sm text-slate-500">New status</p>
          <div className="mt-1">
            <StatusBadge status={next} />
          </div>
        </div>

        {next === 'Pending Verification' && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-sm font-medium text-amber-900">
              Verification Required
            </p>
            <p className="mt-1 text-xs text-amber-800">
              Your resolution will be submitted to the original student
              or Student Union for verification. The complaint will only
              be marked as resolved after approval.
            </p>
          </div>
        )}

        <div>
          <label className="label">
            {next === 'Pending Verification'
              ? 'Resolution Summary'
              : 'Investigation Remarks'}
          </label>

          <textarea
            className="input min-h-[110px] resize-none"
            placeholder={
              next === 'Pending Verification'
                ? 'Describe the work completed, actions taken, and outcome for the student...'
                : 'Describe the investigation or progress made...'
            }
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            disabled={saving}
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            className="btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            className="btn-primary"
            onClick={() => onUpdate(complaint.id, next, remark)}
            disabled={!remark.trim() || saving}
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : next === 'Pending Verification' ? (
              'Submit for Verification'
            ) : (
              'Confirm Update'
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
