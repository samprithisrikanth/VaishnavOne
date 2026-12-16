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
  Building2,
  MessageCircle,
  Lightbulb,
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
}: {
  studentId: string;
  studentName: string;
}) {
  const [activeSubmodule, setActiveSubmodule] = useState<'infrastructure' | 'anonymous-feedback' | 'student-suggestion'>('infrastructure');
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
  const [anonymousCategory, setAnonymousCategory] = useState('Teaching quality');
  const [anonymousTarget, setAnonymousTarget] = useState('');
  const [anonymousMessage, setAnonymousMessage] = useState('');
  const [anonymousSubmitting, setAnonymousSubmitting] = useState(false);
  const [anonymousSubmitted, setAnonymousSubmitted] = useState(false);
  const [suggestionCategory, setSuggestionCategory] = useState('Course improvement');
  const [suggestionTitle, setSuggestionTitle] = useState('');
  const [suggestionText, setSuggestionText] = useState('');
  const [suggestionSubmitting, setSuggestionSubmitting] = useState(false);
  const [suggestionSubmitted, setSuggestionSubmitted] = useState(false);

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
      alreadyReviewed = !verificationData.some(
        (item) => item.id === verificationId && item.decision === 'pending'
      );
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

  async function submitAnonymousFeedback(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!anonymousMessage.trim()) return;
    setAnonymousSubmitting(true);
    try {
      const { error } = await api.from('anonymous_feedback').insert({
        category: anonymousCategory,
        target: anonymousTarget.trim(),
        message: anonymousMessage.trim(),
      });
      if (error) throw new Error(error.message || 'Unable to submit feedback.');
      setAnonymousMessage('');
      setAnonymousTarget('');
      setAnonymousSubmitted(true);
      toast('Your anonymous feedback was submitted.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Unable to submit feedback.', 'error');
    } finally {
      setAnonymousSubmitting(false);
    }
  }

  async function submitStudentSuggestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!suggestionTitle.trim() || !suggestionText.trim()) return;
    setSuggestionSubmitting(true);
    try {
      const { error } = await api.from('student_suggestions').insert({
        title: suggestionTitle.trim(),
        category: suggestionCategory,
        suggestion: suggestionText.trim(),
      });
      if (error) throw new Error(error.message || 'Unable to submit suggestion.');
      setSuggestionTitle('');
      setSuggestionText('');
      setSuggestionSubmitted(true);
      toast('Your suggestion was submitted.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Unable to submit suggestion.', 'error');
    } finally {
      setSuggestionSubmitting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="My Complaints"
        subtitle={`Welcome, ${studentName}. Track the status of issues you have reported.`}
      >
        {activeSubmodule === 'infrastructure' && (
          <button className="btn-primary" onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4" />
            New Complaint
          </button>
        )}
      </PageHeader>

      <div className="mb-6 grid gap-3 sm:grid-cols-3" role="tablist" aria-label="Complaint submodules">
        {([
          { id: 'infrastructure', label: 'Infrastructure', description: 'Report facilities and infrastructure issues.', icon: Building2 },
          { id: 'anonymous-feedback', label: 'Anonymous Feedback', description: 'Share feedback about teaching and behaviour.', icon: MessageCircle },
          { id: 'student-suggestion', label: 'Student Suggestion', description: 'Suggest improvements for your course or department.', icon: Lightbulb },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = activeSubmodule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSubmodule(item.id)}
              className={`rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${active ? 'border-violet-300 bg-violet-50 shadow-sm' : 'border-slate-200 bg-white hover:border-violet-200'}`}
            >
              <span className="flex items-center gap-2 font-semibold text-navy-900">
                <Icon className={`h-4 w-4 ${active ? 'text-violet-700' : 'text-slate-500'}`} />
                {item.label}
              </span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">{item.description}</span>
            </button>
          );
        })}
      </div>

      {activeSubmodule === 'infrastructure' && (
      <>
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

      <div className="flex flex-col">
      {verifications.length > 0 && (
  <div className="card order-2 mt-6 border-violet-200 bg-violet-50/40 p-5">
    <div className="flex items-center justify-between mb-4">
      <div>
        <h2 className="text-lg font-semibold text-navy-900">
          Resolution Verification
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          {verifications.some((item) => item.decision === 'pending')
            ? 'Review the work completed on your complaints.'
            : 'Your resolution response has been submitted.'}
        </p>
      </div>

      {verifications.some((item) => item.decision === 'pending') ? (
        <span className="badge bg-violet-100 text-violet-800">
          {verifications.filter((item) => item.decision === 'pending').length} Awaiting Review
        </span>
      ) : (
        <span className="badge bg-violet-100 text-violet-800">Response Submitted</span>
      )}
    </div>

    <div className="grid items-start gap-4 md:grid-cols-2">
      {verifications.map((verification) => {
        const complaint = complaints.find(
          (item) => item.id === verification.complaint_id
        );
        const isPending = verification.decision === 'pending';

        return (
          <div
            key={verification.id}
            className="flex min-w-0 flex-col gap-3 self-start rounded-xl border border-violet-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-semibold text-navy-900">
                  {complaint?.title ?? 'Complaint resolution'}
                </h3>

                <p className="text-xs text-slate-500 mt-1">
                  {complaint?.code ?? verification.complaint_id}
                </p>
              </div>

              {isPending ? (
                <span className="shrink-0"><StatusBadge status="Pending Verification" /></span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-xs font-medium text-violet-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                  Resolution Response Submitted
                </span>
              )}
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-500 mb-1">
                Staff Resolution Summary
              </p>

              <p className="text-sm text-slate-700 whitespace-pre-wrap">
                {verification.resolution_summary ||
                  'No resolution summary provided.'}
              </p>
            </div>

            {isPending ? (
              <>
                <p className="text-xs text-slate-400">
                  Submitted: {formatRelative(verification.created_at)}
                </p>
                <div>
                  <label className="label">Remarks (required when rejecting)</label>
                  <textarea
                    className="input min-h-[85px] resize-none"
                    placeholder="Share your feedback about the resolution..."
                    value={reviewingId === verification.id ? reviewRemark : ''}
                    onChange={(event) => {
                      setReviewRemark(event.target.value);
                      setReviewError('');
                    }}
                    disabled={reviewingId !== null}
                  />
                </div>
                {reviewError && <p className="text-sm text-red-600">{reviewError}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    className="btn-secondary"
                    onClick={() => handleReviewResolution(verification.id, 'rejected')}
                    disabled={reviewingId !== null}
                  >
                    {reviewingId === verification.id ? 'Processing...' : 'Reject Resolution'}
                  </button>
                  <button
                    className="btn-primary"
                    onClick={() => handleReviewResolution(verification.id, 'verified')}
                    disabled={reviewingId !== null}
                  >
                    {reviewingId === verification.id ? 'Processing...' : 'Approve Resolution'}
                  </button>
                </div>
              </>
            ) : (
              <p className="rounded-lg bg-violet-50 px-3 py-2 text-sm font-medium text-violet-800">
                Resolution response submitted.
              </p>
            )}
          </div>
        );
      })}
    </div>
  </div>
)}

      <div className="card order-1 p-4">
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
            className="input border-violet-200 focus:border-violet-400 focus:ring-violet-100 sm:w-48"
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
          <div className="-mx-4 overflow-hidden rounded-xl border border-violet-100 sm:mx-0">
            <div className="hidden grid-cols-[minmax(190px,1.8fr)_minmax(120px,1fr)_minmax(100px,.8fr)_minmax(150px,1fr)_minmax(110px,.8fr)_minmax(110px,.8fr)_auto] items-center gap-3 border-b border-violet-100 bg-violet-50/70 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 lg:grid">
              <span>Complaint</span><span>Category</span><span>Priority</span><span>Status</span><span>Submitted</span><span>Support</span><span>Details</span>
            </div>
            <div className="divide-y divide-violet-100">
              {filtered.map((c) => (
                <article key={c.id} className="grid grid-cols-1 gap-2 px-4 py-4 transition hover:bg-violet-50/50 sm:px-5 lg:grid-cols-[minmax(190px,1.8fr)_minmax(120px,1fr)_minmax(100px,.8fr)_minmax(150px,1fr)_minmax(110px,.8fr)_minmax(110px,.8fr)_auto] lg:items-center lg:gap-3">
                  <div className="min-w-0"><p className="font-mono text-xs text-slate-500">{c.code}</p><h3 className="mt-1 break-words font-semibold text-violet-950">{c.title}</h3></div>
                  <div><span className="mr-2 text-xs font-medium text-slate-400 lg:hidden">Category:</span><CategoryBadge category={c.category}/></div>
                  <div><span className="mr-2 text-xs font-medium text-slate-400 lg:hidden">Priority:</span><PriorityBadge priority={c.priority}/></div>
                  <div><span className="mr-2 text-xs font-medium text-slate-400 lg:hidden">Status:</span><StatusBadge status={c.status}/></div>
                  <span className="text-sm text-slate-500"><span className="mr-1 text-xs font-medium text-slate-400 lg:hidden">Submitted:</span>{formatRelative(c.submittedDate)}</span>
                  <span className="inline-flex items-center gap-1.5 text-sm text-slate-500"><ThumbsUp className="h-3.5 w-3.5 text-violet-500"/>{c.upvotes}</span>
                  <button type="button" onClick={() => setSelected(c)} className="w-fit whitespace-nowrap text-left text-sm font-semibold text-violet-700 hover:text-violet-900 hover:underline">View details <span aria-hidden="true">→</span></button>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
      </div>
      </>
      )}

      {activeSubmodule === 'anonymous-feedback' && (
        <section className="card border-violet-200 p-5">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-navy-900">Anonymous Feedback</h2>
            <p className="mt-1 text-sm text-slate-500">Share constructive feedback about teaching, staff behaviour, or your learning experience.</p>
            <p className="mt-3 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800">Your name, email, and student account ID are not attached to this feedback.</p>
          </div>
          {anonymousSubmitted && (
            <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700" role="status">
              Anonymous feedback submitted successfully.
            </div>
          )}
          <form className="space-y-4" onSubmit={(event) => void submitAnonymousFeedback(event)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Feedback topic
                <select className="input mt-1" value={anonymousCategory} onChange={(event) => setAnonymousCategory(event.target.value)}>
                  <option>Teaching quality</option>
                  <option>Staff behaviour</option>
                  <option>Course improvement</option>
                  <option>Department improvement</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Course, subject, or staff (optional)
                <input className="input mt-1" value={anonymousTarget} onChange={(event) => setAnonymousTarget(event.target.value)} maxLength={120} placeholder="Add context if helpful" />
              </label>
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Your feedback
              <textarea className="input mt-1 min-h-32 resize-y" required value={anonymousMessage} onChange={(event) => { setAnonymousMessage(event.target.value); setAnonymousSubmitted(false); }} maxLength={5000} placeholder="Describe your feedback or concern..." />
            </label>
            <div className="flex justify-end">
              <button className="btn-primary" type="submit" disabled={anonymousSubmitting}>
                {anonymousSubmitting ? 'Submitting...' : 'Submit Anonymous Feedback'}
              </button>
            </div>
          </form>
        </section>
      )}

      {activeSubmodule === 'student-suggestion' && (
        <section className="card border-violet-200 p-5">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-navy-900">Student Suggestion</h2>
            <p className="mt-1 text-sm text-slate-500">Suggest improvements to your course, teaching methods, or department.</p>
          </div>
          {suggestionSubmitted && (
            <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700" role="status">
              Your suggestion has been submitted successfully.
            </div>
          )}
          <form className="space-y-4" onSubmit={(event) => void submitStudentSuggestion(event)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Suggestion area
                <select className="input mt-1" value={suggestionCategory} onChange={(event) => setSuggestionCategory(event.target.value)}>
                  <option>Course improvement</option>
                  <option>Teaching methods</option>
                  <option>Department improvement</option>
                  <option>Student support</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Title
                <input className="input mt-1" required value={suggestionTitle} onChange={(event) => { setSuggestionTitle(event.target.value); setSuggestionSubmitted(false); }} maxLength={150} placeholder="Summarize your suggestion" />
              </label>
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Suggestion details
              <textarea className="input mt-1 min-h-32 resize-y" required value={suggestionText} onChange={(event) => { setSuggestionText(event.target.value); setSuggestionSubmitted(false); }} maxLength={5000} placeholder="What would you like to improve, and how?" />
            </label>
            <div className="flex justify-end">
              <button className="btn-primary" type="submit" disabled={suggestionSubmitting}>
                {suggestionSubmitting ? 'Submitting...' : 'Submit Suggestion'}
              </button>
            </div>
          </form>
        </section>
      )}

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
                VaishnavOne AI Complaint Intelligence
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
