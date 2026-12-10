import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Clock,
  CheckCircle2,
  Eye,
  Plus,
  Search,
  Bot,
  ThumbsUp,
  Sparkles,
  Loader2,
} from 'lucide-react';

import type { Complaint, ComplaintCategory } from '@/types';
import { CATEGORIES, LOCATIONS } from '@/data';

import {
  getStudentComplaints,
  createStudentComplaint,
  uploadComplaintEvidence,
  analyzeComplaint,
  type ComplaintAIAnalysis,
  getStudentResolutionVerifications,
  reviewResolutionVerification,
  type ResolutionVerification,
} from '@/lib/complaints';


import { api } from '@/lib/api';
import { toast } from '@/lib/toast';

import { PageHeader, StatCard } from '@/components/ui/StatCard';
import {
  StatusBadge,
  PriorityBadge,
  CategoryBadge,
} from '@/components/ui/Badges';

import { Modal } from '@/components/ui/Modal';
import { ComplaintDetailModal } from '@/components/ui/ComplaintDetailModal';

const EMPTY_FORM = {
  title: '',
  description: '',
  category: 'Classroom' as ComplaintCategory,
  location: LOCATIONS[0],
};

function formatRelative(value: string | Date) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return 'Unknown date';

  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1],
  ];
  const [unit, duration] = units.find(([, duration]) => Math.abs(seconds) >= duration) ?? units[units.length - 1];

  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
    Math.round(seconds / duration),
    unit
  );
}

export function StudentDashboard({
  studentId,
  studentName,
  onGoAssistant,
}: {
  studentId: string;
  studentName: string;
  onGoAssistant: () => void;
}) {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [verifications, setVerifications] = useState<ResolutionVerification[]>([]);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewRemark, setReviewRemark] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof api.channel> | null = null;

    async function loadComplaints() {
  try {
    setLoadError('');

    const [complaintData, verificationData] = await Promise.all([
      getStudentComplaints(studentId),
      getStudentResolutionVerifications(studentId),
    ]);

    if (active) {
      setComplaints(complaintData);
      setVerifications(verificationData);
    }
  } catch (error) {
    console.error('Unable to load student dashboard data:', error);

    if (active) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'Unable to load your dashboard data.'
      );
    }
  } finally {
    if (active) setLoading(false);
  }
}

    async function initialize() {
      setLoading(true);
      await loadComplaints();

      if (!active) return;

      channel = api
        .channel(`student-complaints-${studentId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'complaints',
          },
          () => {
            void loadComplaints();
          }
        )
        .subscribe((status: string) => {
          if (status === 'CHANNEL_ERROR') {
            console.error('Supabase Realtime subscription failed.');
          }
        });
    }

    void initialize();

    return () => {
      active = false;

      if (channel) {
        void api.removeChannel(channel);
      }
    };
  }, [studentId]);

  const counts = useMemo(
    () => ({
      total: complaints.length,
      pending: complaints.filter((c) => c.status === 'Pending').length,
      review: complaints.filter((c) => c.status === 'Under Review').length,
      resolved: complaints.filter((c) => c.status === 'Resolved').length,
    }),
    [complaints]
  );

  const filtered = useMemo(
    () =>
      complaints.filter(
        (c) =>
          (statusFilter === 'All' || c.status === statusFilter) &&
          (
            query === '' ||
            c.title.toLowerCase().includes(query.toLowerCase()) ||
            c.code.toLowerCase().includes(query.toLowerCase())
          )
      ),
    [complaints, statusFilter, query]
  );

  async function handleReviewResolution(
  verificationId: string,
  decision: 'verified' | 'rejected'
) {
  const remark = reviewRemark.trim();

  if (decision === 'rejected' && !remark) {
    setReviewError('Please explain why the resolution is being rejected.');
    return;
  }

  try {
    setReviewingId(verificationId);
    setReviewError('');

    await reviewResolutionVerification(
      verificationId,
      decision,
      remark
    );

    // Refresh complaints and pending verification records.
    const [complaintData, verificationData] = await Promise.all([
      getStudentComplaints(studentId),
      getStudentResolutionVerifications(studentId),
    ]);

    setComplaints(complaintData);
    setVerifications(verificationData);
    setReviewRemark('');

    toast(decision === 'verified' ? 'Resolution approved successfully.' : 'Resolution rejected. The complaint has returned to In Progress.', 'success');
  } catch (error) {
    console.error('Resolution review failed:', error);

    // A stale card can remain after another request has already completed the
    // review (or the server committed it before returning an error). Reload the
    // authoritative complaint and pending-review state before showing the error.
    let alreadyReviewed = false;
    try {
      const [complaintData, verificationData] = await Promise.all([
        getStudentComplaints(studentId),
        getStudentResolutionVerifications(studentId),
      ]);
      setComplaints(complaintData);
      setVerifications(verificationData);
      alreadyReviewed = !verificationData.some((item) => item.id === verificationId);
    } catch (refreshError) {
      console.error('Unable to refresh complaint review state:', refreshError);
    }

    if (alreadyReviewed) {
      setReviewRemark('');
      setReviewError('');
      toast('This resolution was already reviewed. The latest complaint status is shown.', 'success');
      return;
    }

    setReviewError(
      error instanceof Error
        ? error.message
        : 'Unable to review this resolution.'
    );
  } finally {
    setReviewingId(null);
  }
}

  async function handleAddComplaint(input: {
    title: string;
    description: string;
    category: ComplaintCategory;
    location: string;
    aiAnalysis?: ComplaintAIAnalysis | null;
    evidenceImages?: File[];
  }) {
    console.log('AI ANALYSIS BEING SUBMITTED:', input.aiAnalysis);

    try {
      // 1. Create the complaint and save the AI analysis.
      const newComplaint = await createStudentComplaint(studentId, input);

      setComplaints((previous) => [
        newComplaint,
        ...previous.filter((c) => c.id !== newComplaint.id),
      ]);

      // 2. Upload evidence if provided.
      if (input.evidenceImages?.length) {
        try {
          await uploadComplaintEvidence(
            studentId,
            newComplaint.id,
            input.evidenceImages
          );
        } catch (error) {
          console.error('Evidence upload failed:', error);
          toast(`Complaint ${newComplaint.code} was created, but image upload failed.`, 'error');
          return;
        }
      }

      // 3. The AI analysis was completed before submission.
      console.log('COMPLAINT SAVED:', newComplaint.code);
      toast(`Complaint ${newComplaint.code} submitted successfully. AI analysis saved successfully.`, 'success');
    } catch (error) {
      console.error('Complaint submission failed:', error);
      throw error;
    }
  }

  return (
    <div>
      <PageHeader
        title="My Complaints"
        subtitle={`Welcome, ${studentName}. Track the status of issues you have reported.`}
      >
        <button className="btn-accent" onClick={onGoAssistant}>
          <Bot className="h-4 w-4" />
          AI Assistant
        </button>

        <button
          className="btn-primary"
          onClick={() => setShowForm(true)}
        >
          <Plus className="h-4 w-4" />
          New Complaint
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Complaints"
          value={counts.total}
          icon={ClipboardList}
          color="navy"
        />

        <StatCard
          label="Pending"
          value={counts.pending}
          icon={Clock}
          color="amber"
        />

        <StatCard
          label="Under Review"
          value={counts.review}
          icon={Eye}
          color="sky"
        />

        <StatCard
          label="Resolved"
          value={counts.resolved}
          icon={CheckCircle2}
          color="emerald"
        />
      </div>

      {verifications.length > 0 && (
  <div className="card p-5 mb-6">
    <div className="flex items-center justify-between mb-4">
      <div>
        <h2 className="text-lg font-semibold text-navy-900">
          Resolution Verification
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Review the work completed on your complaints.
        </p>
      </div>

      <span className="badge bg-amber-100 text-amber-800">
        {verifications.length} Awaiting Review
      </span>
    </div>

    <div className="space-y-4">
      {verifications.map((verification) => {
        const complaint = complaints.find(
          (item) => item.id === verification.complaint_id
        );

        return (
          <div
            key={verification.id}
            className="rounded-xl border border-amber-200 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-navy-900">
                  {complaint?.title ?? 'Complaint resolution'}
                </h3>

                <p className="text-xs text-slate-500 mt-1">
                  {complaint?.code ?? verification.complaint_id}
                </p>
              </div>

              <StatusBadge status="Pending Verification" />
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-500 mb-1">
                Staff Resolution Summary
              </p>

              <p className="text-sm text-slate-700 whitespace-pre-wrap">
                {verification.resolution_summary ||
                  'No resolution summary provided.'}
              </p>
            </div>

            <p className="text-xs text-slate-400">
              Submitted: {formatRelative(verification.created_at)}
            </p>

            <div>
              <label className="label">
                Remarks (required when rejecting)
              </label>

              <textarea
                className="input min-h-[85px] resize-none"
                placeholder="Share your feedback about the resolution..."
                value={
                  reviewingId === verification.id
                    ? reviewRemark
                    : ''
                }
                onChange={(event) => {
                  setReviewRemark(event.target.value);
                  setReviewError('');
                }}
                disabled={reviewingId !== null}
              />
            </div>

            {reviewError && (
              <p className="text-sm text-red-600">
                {reviewError}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                className="btn-secondary"
                onClick={() =>
                  handleReviewResolution(verification.id, 'rejected')
                }
                disabled={reviewingId !== null}
              >
                {reviewingId === verification.id
                  ? 'Processing...'
                  : 'Reject Resolution'}
              </button>

              <button
                className="btn-primary"
                onClick={() =>
                  handleReviewResolution(verification.id, 'verified')
                }
                disabled={reviewingId !== null}
              >
                {reviewingId === verification.id
                  ? 'Processing...'
                  : 'Approve Resolution'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  </div>
)}

      <div className="card p-4">
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />

            <input
              className="input pl-9"
              placeholder="Search by title or complaint code..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="input sm:w-48"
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
          </select>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-500 text-sm">
            Loading your complaints...
          </div>
        ) : loadError ? (
          <div className="py-8 text-center text-red-600 text-sm">
            {loadError}
            <button
              className="block mx-auto mt-3 underline"
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">
            You haven't submitted any complaints yet.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="font-medium pb-3 pr-4">Code</th>
                  <th className="font-medium pb-3 pr-4">Title</th>
                  <th className="font-medium pb-3 pr-4 hidden md:table-cell">
                    Category
                  </th>
                  <th className="font-medium pb-3 pr-4 hidden sm:table-cell">
                    Priority
                  </th>
                  <th className="font-medium pb-3 pr-4">Status</th>
                  <th className="font-medium pb-3 pr-4 hidden lg:table-cell">
                    Submitted
                  </th>
                  <th className="font-medium pb-3"></th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer"
                    onClick={() => setSelected(c)}
                  >
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">
                      {c.code}
                    </td>

                    <td className="py-3 pr-4 font-medium text-navy-900 max-w-[220px] truncate">
                      {c.title}
                    </td>

                    <td className="py-3 pr-4 hidden md:table-cell">
                      <CategoryBadge category={c.category} />
                    </td>

                    <td className="py-3 pr-4 hidden sm:table-cell">
                      <PriorityBadge priority={c.priority} />
                    </td>

                    <td className="py-3 pr-4">
                      <StatusBadge status={c.status} />
                    </td>

                    <td className="py-3 pr-4 hidden lg:table-cell text-slate-500">
                      {formatRelative(c.submittedDate)}
                    </td>

                    <td className="py-3 text-right">
                      <div className="flex items-center gap-1 text-slate-400 justify-end">
                        <ThumbsUp className="h-3.5 w-3.5" />
                        {c.upvotes}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ComplaintFormModal
        open={showForm}
        onClose={() => setShowForm(false)}
        onSubmit={handleAddComplaint}
      />

      <ComplaintDetailModal
        complaint={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}

function ComplaintFormModal({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: {
    title: string;
    description: string;
    category: ComplaintCategory;
    location: string;
    aiAnalysis?: ComplaintAIAnalysis | null;
    evidenceImages?: File[];
  }) => Promise<void>;
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [aiAnalysis, setAiAnalysis] =
    useState<ComplaintAIAnalysis | null>(null);

  const [evidenceImages, setEvidenceImages] = useState<File[]>([]);
const [imageError, setImageError] = useState('');

const MAX_IMAGES = 3;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

function handleEvidenceSelection(
  event: React.ChangeEvent<HTMLInputElement>
) {
  const selectedFiles = Array.from(event.target.files ?? []);

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
  ];

  if (selectedFiles.length > MAX_IMAGES) {
    setImageError('You can upload a maximum of 3 images.');
    event.target.value = '';
    return;
  }

  const invalidFile = selectedFiles.find(
    (file) =>
      !allowedTypes.includes(file.type) ||
      file.size > MAX_IMAGE_SIZE
  );

  if (invalidFile) {
    setImageError(
      'Only JPEG, PNG and WebP images up to 5 MB each are allowed.'
    );
    event.target.value = '';
    return;
  }

  setEvidenceImages(selectedFiles);
  setImageError('');
}

  async function runAIAnalysis() {
    if (!form.title.trim() || !form.description.trim()) {
      setError('Enter a title and description before AI analysis.');
      return;
    }

    try {
      setAnalyzing(true);
      setError('');
      setAiAnalysis(null);

      const result = await analyzeComplaint({
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        location: form.location,
      });

      setAiAnalysis(result);
    } catch (err) {
      console.error('AI analysis failed:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'AI analysis failed. Please try again.'
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function submit() {
    if (!form.title.trim() || !form.description.trim()) return;

    try {
      setSubmitting(true);
      setError('');

      await onSubmit({
  title: form.title.trim(),
  description: form.description.trim(),
  category: form.category,
  location: form.location,
  aiAnalysis,
  evidenceImages,
});

      setForm(EMPTY_FORM);
      setAiAnalysis(null);
      onClose();
    } catch (err) {
      console.error('Complaint submission failed:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit complaint. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function closeModal() {
    if (submitting || analyzing) return;

    setForm(EMPTY_FORM);
    setAiAnalysis(null);
    setError('');
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={closeModal}
      title="Submit a New Complaint"
      size="lg"
    >
      <div className="space-y-4">
        <div>
          <label className="label">Complaint Title</label>
          <input
            className="input"
            placeholder="e.g. Projector not working in Room A-201"
            value={form.title}
            onChange={(e) => {
              setForm({ ...form, title: e.target.value });
              setAiAnalysis(null);
            }}
          />
        </div>

        <div>
          <label className="label">Description</label>
          <textarea
            className="input min-h-[110px] resize-none"
            placeholder="Describe the issue in detail..."
            value={form.description}
            onChange={(e) => {
              setForm({ ...form, description: e.target.value });
              setAiAnalysis(null);
            }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Category</label>
            <select
              className="input"
              value={form.category}
              onChange={(e) => {
                setForm({
                  ...form,
                  category: e.target.value as ComplaintCategory,
                });
                setAiAnalysis(null);
              }}
            >
              {CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">Campus Location</label>
            <select
              className="input"
              value={form.location}
              onChange={(e) => {
                setForm({ ...form, location: e.target.value });
                setAiAnalysis(null);
              }}
            >
              {LOCATIONS.map((location) => (
                <option key={location}>{location}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 space-y-3">
        <div className="space-y-2">
  <label className="label">Attach Evidence (Optional)</label>

  <div className="rounded-xl border-2 border-dashed border-slate-300 p-4">
    <input
      type="file"
      accept="image/jpeg,image/png,image/webp"
      multiple
      className="block w-full text-sm text-slate-600
        file:mr-3 file:rounded-lg file:border-0
        file:bg-brand-50 file:px-4 file:py-2
        file:text-sm file:font-medium file:text-brand-700
        hover:file:bg-brand-100"
      onChange={handleEvidenceSelection}
      disabled={submitting || analyzing}
    />

    <p className="mt-2 text-xs text-slate-500">
      Upload up to 3 images (JPEG, PNG or WebP; maximum 5 MB each).
    </p>
  </div>

  {imageError && (
    <p className="text-sm text-red-600">{imageError}</p>
  )}

  {evidenceImages.length > 0 && (
    <div className="space-y-2">
      {evidenceImages.map((file, index) => (
        <div
          key={`${file.name}-${index}`}
          className="flex items-center justify-between rounded-lg bg-slate-50 border p-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-700 truncate">
              {file.name}
            </p>
            <p className="text-xs text-slate-500">
              {(file.size / (1024 * 1024)).toFixed(2)} MB
            </p>
          </div>

          <button
            type="button"
            className="text-sm text-red-600 hover:text-red-700"
            onClick={() => {
              setEvidenceImages((previous) =>
                previous.filter((_, i) => i !== index)
              );
              setImageError('');
            }}
            disabled={submitting}
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  )}
</div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-brand-600" />
            <div>
              <h3 className="font-semibold text-slate-800 text-sm">
                Vaishnav One AI Complaint Intelligence
              </h3>
              <p className="text-xs text-slate-500">
                Analyze your complaint using AI assistance.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn-accent w-full justify-center"
            onClick={runAIAnalysis}
            disabled={
              analyzing ||
              submitting ||
              !form.title.trim() ||
              !form.description.trim()
            }
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing complaint...
              </>
            ) : (
              <>
                <Bot className="h-4 w-4" />
                Analyze with AI
              </>
            )}
          </button>

          {aiAnalysis && (
            <div className="rounded-lg bg-white border border-brand-100 p-4 space-y-3">
              <div className="flex items-center gap-2 text-brand-700 font-semibold text-sm">
                <CheckCircle2 className="h-4 w-4" />
                AI analysis completed
              </div>

              <div>
                <p className="text-xs text-slate-500 mb-1">
                  Recommended category
                </p>
                <p className="font-medium text-sm text-slate-800">
                  {aiAnalysis.category}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500 mb-1">
                  Complaint summary
                </p>
                <p className="text-sm text-slate-700">
                  {aiAnalysis.summary}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500 mb-1">
                  Recommended priority
                </p>
                <div className="font-semibold text-sm text-slate-800">
                  {aiAnalysis.priority}
                </div>
              </div>

              <div>
                <p className="text-xs text-slate-500 mb-1">
                  Priority reasoning
                </p>
                <p className="text-sm text-slate-700">
                  {aiAnalysis.priorityReason}
                </p>
              </div>

              <p className="text-xs text-emerald-700 border-t border-slate-100 pt-2">
                AI analysis will be saved with your complaint when you submit it.
              </p>
            </div>
          )}
        </div>

        {error && (
          <p className="text-sm text-red-600">{error}</p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            className="btn-secondary"
            onClick={closeModal}
            disabled={submitting || analyzing}
          >
            Cancel
          </button>

          <button
            className="btn-primary"
            onClick={submit}
            disabled={
              submitting ||
              analyzing ||
              !form.title.trim() ||
              !form.description.trim()
            }
          >
            {submitting ? 'Submitting...' : 'Submit Complaint'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
