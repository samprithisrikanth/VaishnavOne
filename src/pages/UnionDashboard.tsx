import { Loader } from '@/components/ui/Loader';
import { useEffect, useMemo, useState } from 'react';
import {
  Users,
  CheckCircle2,
  XCircle,
  Layers,
  FileText,
  Search,
  Link2,
  Loader2,
  Sparkles,
  Brain,
} from 'lucide-react';

import type { Complaint } from '@/types';
import { PageHeader, StatCard } from '@/components/ui/StatCard';
import {
  StatusBadge,
  PriorityBadge,
  CategoryBadge,
  Avatar,
} from '@/components/ui/Badges';
import { Modal } from '@/components/ui/Modal';
import { ComplaintDetailModal } from '@/components/ui/ComplaintDetailModal';
import { formatDate } from '@/data';
import { api } from '@/lib/api';

import {
  reviewStudentComplaint,
  reviewComplaintGroup,
  suggestComplaintGroups,
  reviewResolutionVerification,
  type ResolutionVerification,
  type SuggestedComplaintGroup,
} from '@/lib/complaints';

type RepresentationDispatch = {
  id: string;
  approval_id: string;
  recipient_name: string;
  recipient_role: string | null;
  recipient_email: string | null;
  submission_method: string;
  reference_number: string | null;
  submitted_at: string;
};

type AuthorityResponse = {
  id: string;
  dispatch_id: string;
  authority_name: string;
  response_type: string;
  authority_reference: string | null;
  response_date: string;
  response_summary: string;
  action_taken: string | null;
  follow_up_required: boolean;
  next_follow_up_at: string | null;
};

type AuthorityResponseForm = {
  authorityName: string;
  responseType: 'acknowledgement' | 'action_taken' | 'information_requested' | 'rejected' | 'resolved' | 'other';
  authorityReference: string;
  responseSummary: string;
  actionTaken: string;
  followUpRequired: boolean;
  nextFollowUpAt: string;
};

type DispatchForm = {
  recipientName: string;
  recipientRole: string;
  recipientEmail: string;
  submissionMethod: 'in_person' | 'email' | 'portal' | 'other';
  referenceNumber: string;
  submissionNote: string;
};

type RepresentationApproval = {
  id: string;
  group_id: string;
  agent_run_id: string;
  draft_step_id: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by: string | null;
  review_remarks: string | null;
  reviewed_at: string | null;
  created_at: string;
  documentTitle: string;
  subject: string;
  letterBody: string;
  consolidatedTitle: string;
  consolidatedDescription: string;
  category: string;
  location: string;
  affectedComplaintCodes: string[];
  recommendedDepartment: string;
  recommendedNextAction: string;
  resolvedIssueNote: string;
  confidence: number | null;
  metrics: {
    totalComplaints?: number;
    unresolvedComplaints?: number;
    resolvedComplaints?: number;
    locations?: string[];
    categories?: string[];
  };
  evidence: string[];
  limitations: string[];
  reviewerName: string | null;
};

type RepresentationApprovalRow = {
  id: string;
  group_id: string;
  agent_run_id: string;
  draft_step_id: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by: string | null;
  review_remarks: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export function UnionDashboard({
  complaints,
  onUpdateComplaint,
}: {
  complaints: Complaint[];
  onUpdateComplaint: (
    id: string,
    patch: Partial<Complaint>,
    action: string,
    remark?: string
  ) => void;
}) {
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [resolutionVerifications, setResolutionVerifications] =
  useState<ResolutionVerification[]>([]);

const [resolutionLoading, setResolutionLoading] = useState(false);

const [resolutionReviewingId, setResolutionReviewingId] =
  useState<string | null>(null);

const [resolutionRemarks, setResolutionRemarks] =
  useState<Record<string, string>>({});

const [resolutionError, setResolutionError] = useState('');

const [resolutionMessage, setResolutionMessage] = useState('');
  const [query, setQuery] = useState('');
  const [showGroups, setShowGroups] = useState(true);
  const [letterOpen, setLetterOpen] = useState(false);

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rejectingComplaint, setRejectingComplaint] =
     useState<Complaint | null>(null);
  const [rejectionRemark, setRejectionRemark] = useState('');
  const [error, setError] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiMessage, setAiMessage] = useState('');

  const [suggestedGroups, setSuggestedGroups] = useState<
    SuggestedComplaintGroup[]
  >([]);

  const [reviewingGroupId, setReviewingGroupId] = useState<string | null>(
    null
  );

  // Action Agent state
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionResult, setActionResult] =
    useState<Record<string, unknown> | null>(null);

  // Persisted collective representation approvals.
  const [representationApprovals, setRepresentationApprovals] = useState<
    RepresentationApproval[]
  >([]);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalError, setApprovalError] = useState('');
  const [approvalMessage, setApprovalMessage] = useState('');
  const [approvalRemarks, setApprovalRemarks] = useState<Record<string, string>>({});
  const [reviewingApprovalId, setReviewingApprovalId] = useState<string | null>(null);
  const [representationDispatches, setRepresentationDispatches] = useState<Record<string, RepresentationDispatch>>({});
  const [dispatchForms, setDispatchForms] = useState<Record<string, DispatchForm>>({});
  const [dispatchingApprovalId, setDispatchingApprovalId] = useState<string | null>(null);
  const [representativeName, setRepresentativeName] = useState('Authorized Student Union Representative');
  const [authorityResponses, setAuthorityResponses] = useState<Record<string, AuthorityResponse[]>>({});
  const [authorityResponseForms, setAuthorityResponseForms] = useState<Record<string, AuthorityResponseForm>>({});
  const [recordingResponseDispatchId, setRecordingResponseDispatchId] = useState<string | null>(null);

  async function loadResolutionVerifications() {
  try {
    setResolutionLoading(true);
    setResolutionError('');

    const { data, error } = await api
      .from('resolution_verifications')
      .select(`
        id,
        complaint_id,
        submitted_by,
        verified_by,
        decision,
        verification_remark,
        resolution_summary,
        created_at,
        verified_at
      `)
      .eq('decision', 'pending')
      .order('created_at', { ascending: false });

    if (error) throw error;

    setResolutionVerifications(
      (data ?? []) as ResolutionVerification[]
    );
  } catch (error) {
    console.error('Unable to load resolution verifications:', error);

    setResolutionError(
      error instanceof Error
        ? error.message
        : 'Unable to load pending resolutions.'
    );
  } finally {
    setResolutionLoading(false);
  }
}

async function handleResolutionReview(
  verificationId: string,
  decision: 'verified' | 'rejected'
) {
  const remark = (resolutionRemarks[verificationId] ?? '').trim();

  if (decision === 'rejected' && !remark) {
    setResolutionError('A rejection reason is required.');
    return;
  }

  if (remark.length > 2000) {
    setResolutionError('Remarks cannot exceed 2,000 characters.');
    return;
  }

  try {
    setResolutionReviewingId(verificationId);
    setResolutionError('');
    setResolutionMessage('');

    await reviewResolutionVerification(
      verificationId,
      decision,
      remark
    );

    setResolutionRemarks((current) => ({
      ...current,
      [verificationId]: '',
    }));

    setResolutionMessage(
      decision === 'verified'
        ? 'Resolution approved successfully.'
        : 'Resolution rejected. Complaint returned to In Progress.'
    );

    await loadResolutionVerifications();
  } catch (error) {
    console.error('Resolution review failed:', error);

    setResolutionError(
      error instanceof Error
        ? error.message
        : 'Unable to review resolution.'
    );
  } finally {
    setResolutionReviewingId(null);
  }
}

  async function loadRepresentationApprovals() {
    try {
      setApprovalLoading(true);
      setApprovalError('');

      const { data: rows, error: rowsError } = await api
        .from('representation_approvals')
        .select(
          'id, group_id, agent_run_id, draft_step_id, status, reviewed_by, review_remarks, reviewed_at, created_at'
        )
        .order('created_at', { ascending: false });

      if (rowsError) throw rowsError;

      const approvalRows = (rows ?? []) as RepresentationApprovalRow[];
      if (approvalRows.length === 0) {
        setRepresentationApprovals([]);
        setRepresentationDispatches({});
        return;
      }

      const { data: dispatchRows, error: dispatchError } = await api
        .from('representation_dispatches')
        .select('id, approval_id, recipient_name, recipient_role, recipient_email, submission_method, reference_number, submitted_at');
      if (dispatchError) throw dispatchError;
      const dispatchMap: Record<string, RepresentationDispatch> = {};
      ((dispatchRows ?? []) as RepresentationDispatch[]).forEach((dispatch) => {
        dispatchMap[dispatch.approval_id] = dispatch as RepresentationDispatch;
      });
      setRepresentationDispatches(dispatchMap);

      const dispatchIds = ((dispatchRows ?? []) as RepresentationDispatch[]).map((dispatch) => dispatch.id);
      if (dispatchIds.length > 0) {
        const { data: responseRows, error: responseError } = await api
          .from('authority_responses')
          .select('id, dispatch_id, authority_name, response_type, authority_reference, response_date, response_summary, action_taken, follow_up_required, next_follow_up_at')
          .in('dispatch_id', dispatchIds)
          .order('response_date', { ascending: false });
        if (responseError) throw responseError;
        const responseMap: Record<string, AuthorityResponse[]> = {};
        ((responseRows ?? []) as AuthorityResponse[]).forEach((response) => {
          const row = response as AuthorityResponse;
          responseMap[row.dispatch_id] = [...(responseMap[row.dispatch_id] ?? []), row];
        });
        setAuthorityResponses(responseMap);
      } else {
        setAuthorityResponses({});
      }

      const stepIds = approvalRows.map((row) => row.draft_step_id);
      const reviewerIds = [
        ...new Set(
          approvalRows
            .map((row) => row.reviewed_by)
            .filter((id): id is string => Boolean(id))
        ),
      ];

      const [{ data: steps, error: stepsError }, reviewerResult] =
        await Promise.all([
          api
            .from('agent_steps')
            .select('id, output_summary')
            .in('id', stepIds),
          reviewerIds.length > 0
            ? api.from('profiles').select('id, full_name').in('id', reviewerIds)
            : Promise.resolve({ data: [], error: null }),
        ]);

      if (stepsError) throw stepsError;
      // Reviewer names are supplementary; a profile visibility issue must not
      // prevent Union members from seeing and reviewing the representation.
      const stepMap = new Map(
        ((steps ?? []) as Array<{ id: string; output_summary: string | null }>).map(
          (step) => [step.id, step]
        )
      );
      const reviewerMap = new Map(
        ((reviewerResult.data ?? []) as Array<{ id: string; full_name: string | null }>)
          .map((profile) => [profile.id, profile.full_name])
      );

      const mapped: RepresentationApproval[] = approvalRows.map((row: RepresentationApprovalRow) => {
        const rawOutput = stepMap.get(row.draft_step_id)?.output_summary;
        let output: Record<string, unknown> = {};

        if (typeof rawOutput === 'string') {
          try {
            output = JSON.parse(rawOutput) as Record<string, unknown>;
          } catch {
            output = {};
          }
        } else if (rawOutput && typeof rawOutput === 'object') {
          output = rawOutput as Record<string, unknown>;
        }

        const draft = (output.draft ?? {}) as Record<string, unknown>;
        const consolidated = (draft.consolidatedComplaint ?? {}) as Record<string, unknown>;
        const letter = (draft.representationLetter ?? {}) as Record<string, unknown>;
        const metrics = (output.metrics ?? {}) as Record<string, unknown>;

        return {
          ...row,
          status: row.status as RepresentationApproval['status'],
          documentTitle:
            typeof draft.documentTitle === 'string'
              ? draft.documentTitle
              : 'Collective Student Representation',
          subject: typeof letter.subject === 'string' ? letter.subject : 'Representation',
          letterBody: typeof letter.body === 'string' ? letter.body : '',
          consolidatedTitle:
            typeof consolidated.title === 'string' ? consolidated.title : 'Consolidated complaint',
          consolidatedDescription:
            typeof consolidated.description === 'string' ? consolidated.description : '',
          category: typeof consolidated.category === 'string' ? consolidated.category : '',
          location: typeof consolidated.location === 'string' ? consolidated.location : '',
          affectedComplaintCodes: Array.isArray(consolidated.affectedComplaintCodes)
            ? consolidated.affectedComplaintCodes.filter((item): item is string => typeof item === 'string')
            : [],
          recommendedDepartment:
            typeof draft.recommendedDepartment === 'string' ? draft.recommendedDepartment : '',
          recommendedNextAction:
            typeof draft.recommendedNextAction === 'string' ? draft.recommendedNextAction : '',
          resolvedIssueNote:
            typeof draft.resolvedIssueNote === 'string' ? draft.resolvedIssueNote : '',
          confidence: typeof draft.confidence === 'number' ? draft.confidence : null,
          metrics: {
            totalComplaints: typeof metrics.totalComplaints === 'number' ? metrics.totalComplaints : undefined,
            unresolvedComplaints: typeof metrics.unresolvedComplaints === 'number' ? metrics.unresolvedComplaints : undefined,
            resolvedComplaints: typeof metrics.resolvedComplaints === 'number' ? metrics.resolvedComplaints : undefined,
            locations: Array.isArray(metrics.locations)
              ? metrics.locations.filter((item): item is string => typeof item === 'string')
              : undefined,
            categories: Array.isArray(metrics.categories)
              ? metrics.categories.filter((item): item is string => typeof item === 'string')
              : undefined,
          },
          evidence: Array.isArray(draft.evidence)
            ? draft.evidence.filter((item): item is string => typeof item === 'string')
            : [],
          limitations: Array.isArray(draft.limitations)
            ? draft.limitations.filter((item): item is string => typeof item === 'string')
            : [],
          reviewerName: row.reviewed_by
            ? reviewerMap.get(row.reviewed_by) ?? 'Union reviewer'
            : null,
        };
      });

      setRepresentationApprovals(mapped);
    } catch (err) {
      console.error('Unable to load representation approvals:', err);
      setApprovalError(
        err instanceof Error ? err.message : 'Unable to load representation approvals.'
      );
    } finally {
      setApprovalLoading(false);
    }
  }

  useEffect(() => {
    void loadRepresentationApprovals();
    void loadResolutionVerifications();
    void (async () => {
      const { data: authData } = await api.auth.getUser();
      const userId = authData.user?.id;
      if (!userId) return;
      const { data: profile } = await api
        .from('profiles')
        .select('full_name')
        .eq('id', userId)
        .maybeSingle();
      if (profile?.full_name?.trim()) setRepresentativeName(profile.full_name.trim());
    })();
  }, []);

  async function handleRepresentationReview(
    approvalId: string,
    decision: 'approved' | 'rejected'
  ) {
    try {
      setReviewingApprovalId(approvalId);
      setApprovalError('');
      setApprovalMessage('');

      const remarks = (approvalRemarks[approvalId] ?? '').trim();
      if (decision === 'rejected' && !remarks) {
        throw new Error('Please provide a reason before rejecting this representation.');
      }
      if (remarks.length > 2000) {
        throw new Error('Review remarks cannot exceed 2,000 characters.');
      }

      const { data: reviewData, error: reviewError } = await api.rpc('review_representation', {
        p_approval_id: approvalId,
        p_decision: decision,
        p_remarks: remarks || null,
      });

      if (reviewError) throw reviewError;
      if (reviewData && typeof reviewData === 'object' && 'success' in reviewData && reviewData.success === false) {
        throw new Error('The representation review was not accepted.');
      }

      setApprovalRemarks((current) => ({ ...current, [approvalId]: '' }));
      setApprovalMessage(
        decision === 'approved'
          ? 'Representation approved. The letter has not been sent or submitted.'
          : 'Representation rejected. The decision and remarks have been recorded.'
      );
      await loadRepresentationApprovals();
    } catch (err) {
      console.error('Representation review failed:', err);
      setApprovalError(
        err instanceof Error ? err.message : 'Unable to review this representation.'
      );
    } finally {
      setReviewingApprovalId(null);
    }
  }

  function updateDispatchForm(approvalId: string, patch: Partial<DispatchForm>) {
    const defaults: DispatchForm = {
      recipientName: '',
      recipientRole: '',
      recipientEmail: '',
      submissionMethod: 'in_person',
      referenceNumber: '',
      submissionNote: '',
    };

    setDispatchForms((current) => {
      const existing = current[approvalId] ?? defaults;
      return {
        ...current,
        [approvalId]: {
          ...existing,
          ...patch,
        },
      };
    });
  }

  async function handleRecordDispatch(approvalId: string) {
    const form = dispatchForms[approvalId] ?? {
      recipientName: '', recipientRole: '', recipientEmail: '',
      submissionMethod: 'in_person' as const, referenceNumber: '', submissionNote: '',
    };
    try {
      setDispatchingApprovalId(approvalId);
      setApprovalError('');
      setApprovalMessage('');
      if (!form.recipientName.trim()) throw new Error('Enter the recipient name or office.');
      if (form.submissionNote.length > 2000) throw new Error('Submission note cannot exceed 2,000 characters.');

      const { data, error: dispatchRpcError } = await api.rpc('record_representation_dispatch', {
        p_approval_id: approvalId,
        p_recipient_name: form.recipientName.trim(),
        p_recipient_role: form.recipientRole.trim() || null,
        p_recipient_email: form.recipientEmail.trim() || null,
        p_submission_method: form.submissionMethod,
        p_reference_number: form.referenceNumber.trim() || null,
        p_submission_note: form.submissionNote.trim() || null,
      });
      if (dispatchRpcError) throw dispatchRpcError;
      if (!data?.success) throw new Error(data?.message || 'Unable to record the submission.');

      setApprovalMessage('Submission record created. This records the Union representative’s declaration; it does not independently verify delivery or send an email.');
      await loadRepresentationApprovals();
    } catch (err) {
      console.error('Representation dispatch failed:', err);
      setApprovalError(err instanceof Error ? err.message : 'Unable to record representation submission.');
    } finally {
      setDispatchingApprovalId(null);
    }
  }

  function updateAuthorityResponseForm(dispatchId: string, patch: Partial<AuthorityResponseForm>) {
    const defaults: AuthorityResponseForm = {
      authorityName: '',
      responseType: 'acknowledgement',
      authorityReference: '',
      responseSummary: '',
      actionTaken: '',
      followUpRequired: false,
      nextFollowUpAt: '',
    };
    setAuthorityResponseForms((current) => ({
      ...current,
      [dispatchId]: { ...(current[dispatchId] ?? defaults), ...patch },
    }));
  }

  async function handleRecordAuthorityResponse(dispatchId: string) {
    const form = authorityResponseForms[dispatchId] ?? {
      authorityName: '', responseType: 'acknowledgement' as const,
      authorityReference: '', responseSummary: '', actionTaken: '',
      followUpRequired: false, nextFollowUpAt: '',
    };
    try {
      setRecordingResponseDispatchId(dispatchId);
      setApprovalError('');
      setApprovalMessage('');
      if (!form.authorityName.trim()) throw new Error('Enter the authority name.');
      if (!form.responseSummary.trim()) throw new Error('Enter a summary of the authority response.');
      if (form.responseSummary.length > 5000) throw new Error('Response summary cannot exceed 5,000 characters.');
      if (form.actionTaken.length > 5000) throw new Error('Action description cannot exceed 5,000 characters.');
      if (form.followUpRequired && !form.nextFollowUpAt) throw new Error('Choose a follow-up date.');

      const { data, error: responseRpcError } = await api.rpc('record_authority_response', {
        p_dispatch_id: dispatchId,
        p_authority_name: form.authorityName.trim(),
        p_response_type: form.responseType,
        p_response_summary: form.responseSummary.trim(),
        p_authority_reference: form.authorityReference.trim() || null,
        p_action_taken: form.actionTaken.trim() || null,
        p_follow_up_required: form.followUpRequired,
        p_next_follow_up_at: form.followUpRequired ? new Date(`${form.nextFollowUpAt}T12:00:00`).toISOString() : null,
      });
      if (responseRpcError) throw responseRpcError;
      if (!data?.success) throw new Error(data?.message || 'Unable to record authority response.');

      setAuthorityResponseForms((current) => ({ ...current, [dispatchId]: {
        authorityName: '', responseType: 'acknowledgement', authorityReference: '',
        responseSummary: '', actionTaken: '', followUpRequired: false, nextFollowUpAt: '',
      }}));
      setApprovalMessage('Authority response recorded. This records the information entered by the Union; it does not independently verify the authority statement or mark complaints resolved.');
      await loadRepresentationApprovals();
    } catch (err) {
      console.error('Authority response recording failed:', err);
      setApprovalError(err instanceof Error ? err.message : 'Unable to record authority response.');
    } finally {
      setRecordingResponseDispatchId(null);
    }
  }

  function printApprovedLetter(item: RepresentationApproval) {
    // Print through a same-page hidden iframe. This avoids popup blockers and
    // prevents the application tab from being replaced by a blank print page.
    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char] ?? char);

    const form = dispatchForms[item.id];
    const recipientName = form?.recipientName.trim() ?? '';
    if (!recipientName) {
      setApprovalError('Enter the recipient name or office in the dispatch form before generating the official PDF.');
      return;
    }
    const recipientRole = form?.recipientRole.trim();
    const recipientEmail = form?.recipientEmail.trim();
    const cleanSubject = item.subject.replace(/^\s*DRAFT\s*:\s*/i, '').trim();
    // Remove generated draft sign-offs so the official printout has one consistent closing.
    const cleanBody = item.letterBody
      .replace(/^\s*DRAFT\s*:\s*/i, '')
      .replace(/^\s*To the Concerned Campus Authority,?\s*/i, '')
      .replace(/This representation letter is a draft prepared for Student Union review based on/i, 'This representation letter has been prepared by the Student Union based on')
      .replace(/Please note that this document is a draft prepared for Student Union review and endorsement\.?/i, 'This representation has been reviewed and approved by the Student Union.')
      .replace(/\n\s*Sincerely,?[\s\S]*$/i, '')
      .trim();
    const approvalDate = item.reviewed_at ? formatDate(item.reviewed_at) : 'Not available';
    const documentDate = formatDate(new Date().toISOString());
    const documentReference = `SU-REP-${item.group_id.slice(0, 8).toUpperCase()}`;

    const printFrame = document.createElement('iframe');
    printFrame.setAttribute('aria-hidden', 'true');
    printFrame.title = 'Printable approved representation';
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '1px';
    printFrame.style.height = '1px';
    printFrame.style.border = '0';
    printFrame.style.opacity = '0';
    document.body.appendChild(printFrame);

    const printDocument = printFrame.contentDocument;
    const printWindow = printFrame.contentWindow;
    if (!printDocument || !printWindow) {
      printFrame.remove();
      setApprovalError('Unable to prepare the printable letter. Please try again.');
      return;
    }

    printDocument.open();
    printDocument.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(item.documentTitle.replace(/\bDraft\b/gi, '').trim())}</title>
  <style>
    @page { size: A4; margin: 22mm 20mm; }
    * { box-sizing: border-box; }
    body { font-family: Georgia, 'Times New Roman', serif; color: #172033; line-height: 1.65; font-size: 11.5pt; max-width: 760px; margin: 0 auto; }
    .letterhead { text-align: center; border-bottom: 2px solid #263b63; padding-bottom: 16px; margin-bottom: 24px; }
    .office { font-family: Arial, sans-serif; text-transform: uppercase; letter-spacing: 2px; font-size: 9pt; color: #52627a; }
    h1 { font-family: Arial, sans-serif; font-size: 17pt; line-height: 1.3; margin: 8px 0 0; }
    .meta { font-family: Arial, sans-serif; font-size: 9.5pt; margin: 0 0 22px; color: #344054; }
    .meta p { margin: 3px 0; }
    .recipient { margin: 0 0 20px; }
    .subject { font-weight: bold; margin: 20px 0; }
    .body { white-space: pre-wrap; }
    .closing { margin-top: 28px; page-break-inside: avoid; }
    .signature-space { height: 42px; }
    .signatory { font-weight: bold; }
    @media print { body { max-width: none; } }
  </style>
</head>
<body>
  <header class="letterhead">
    <div class="office">Office of the Student Union</div>
    <h1>${escapeHtml(item.documentTitle.replace(/\bDraft\b/gi, '').replace(/\s+-\s+/g, ' — ').trim())}</h1>
  </header>
  <section class="meta">
    <p><strong>Reference:</strong> ${escapeHtml(documentReference)}</p>
    <p><strong>Date:</strong> ${escapeHtml(documentDate)}</p>
    <p><strong>Union approval status:</strong> Approved</p>
    <p><strong>Approval date:</strong> ${escapeHtml(approvalDate)}</p>
  </section>
  <div class="recipient">
    <div>To,</div>
    <strong>${escapeHtml(recipientName)}</strong>
    ${recipientRole ? `<div>${escapeHtml(recipientRole)}</div>` : ''}
    ${recipientEmail ? `<div>${escapeHtml(recipientEmail)}</div>` : ''}
  </div>
  <p class="subject">Subject: ${escapeHtml(cleanSubject)}</p>
  <main class="body">${escapeHtml(cleanBody)}</main>
  <footer class="closing">
    <div>Yours sincerely,</div>
    <div class="signature-space"></div>
    <div class="signatory">For the Student Union</div>
    <div>${escapeHtml(representativeName)}</div>
    <div>Student Union Representative</div>
  </footer>
</body>
</html>`);
    printDocument.close();

    const cleanup = () => {
      // Allow the browser to finish the print lifecycle before removing the frame.
      window.setTimeout(() => printFrame.remove(), 500);
    };
    printWindow.addEventListener('afterprint', cleanup, { once: true });
    try {
      // Invoke print synchronously in the original button click. Deferring this
      // with setTimeout can lose browser user activation and be blocked by Chrome.
      printWindow.focus();
      printWindow.print();
    } catch (printError) {
      console.error('Unable to print approved representation:', printError);
      setApprovalError('The browser could not open the print dialog. Please try again.');
      printFrame.remove();
    }
  }

  // Complaints eligible for Union review.
  const reviewable = useMemo(
    () =>
      complaints.filter(
        (c) =>
          c.status === 'Pending' ||
          c.status === 'Under Review' ||
          c.status === 'Verified'
      ),
    [complaints]
  );

  // Build persisted complaint groups using Supabase data.
  const groups = useMemo(() => {
    const map = new Map<string, Complaint[]>();

    reviewable.forEach((c) => {
      const key = c.similarityGroup || c.id;

      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(c);
    });

    return Array.from(map.entries()).sort(
      (a, b) => b[1].length - a[1].length
    );
  }, [reviewable]);

  // Groups already saved in Supabase.
  const persistedGroups = useMemo(
    () =>
      groups.filter(
        ([, list]) =>
          list.length > 1 &&
          list.some((c) => c.similarityStatus === 'suggested')
      ),
    [groups]
  );

  // Approved groups include resolved and unresolved complaints.
  const approvedGroups = useMemo(() => {
    const map = new Map<string, Complaint[]>();

    complaints.forEach((complaint) => {
      if (!complaint.similarityGroup) return;

      const existing = map.get(complaint.similarityGroup) ?? [];
      existing.push(complaint);
      map.set(complaint.similarityGroup, existing);
    });

    return Array.from(map.entries()).filter(
      ([, list]) =>
        list.length > 1 &&
        list.every((c) => c.similarityStatus === 'approved')
    );
  }, [complaints]);

  const rejectedGroups = useMemo(
    () =>
      groups.filter(
        ([, list]) =>
          list.length > 1 &&
          list.some((c) => c.similarityStatus === 'rejected')
      ),
    [groups]
  );

  const filtered = useMemo(
    () =>
      reviewable.filter(
        (c) =>
          query === '' ||
          c.title.toLowerCase().includes(query.toLowerCase()) ||
          c.category.toLowerCase().includes(query.toLowerCase())
      ),
    [reviewable, query]
  );

  const stats = useMemo(
    () => ({
      total: complaints.filter(
        (c) =>
          c.status === 'Pending' ||
          c.status === 'Under Review'
      ).length,
      verified: complaints.filter(
        (c) => c.status === 'Verified'
      ).length,
      rejected: complaints.filter(
        (c) => c.status === 'Rejected'
      ).length,
      groups: groups.filter((g) => g[1].length > 1).length,
    }),
    [complaints, groups]
  );

  const verifiedList = useMemo(
    () => complaints.filter((c) => c.status === 'Verified'),
    [complaints]
  );

  // The Edge Function may wrap the generated draft in different response keys.
  const actionPayload = actionResult?.result as
  | Record<string, unknown>
  | undefined;

const representationDraft = actionPayload?.draft as
  | Record<string, unknown>
  | undefined;

const consolidated = representationDraft?.consolidatedComplaint as
  | Record<string, unknown>
  | undefined;

const representationLetter = representationDraft?.representationLetter as
  | Record<string, unknown>
  | undefined;

const metrics = actionPayload?.metrics as
  | Record<string, unknown>
  | undefined;

  function draftText(value: unknown, fallback = 'Not provided') {
    return typeof value === 'string' && value.trim() ? value : fallback;
  }

  function draftList(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === 'string');
  }

 async function act(
  complaint: Complaint,
  status: 'Verified' | 'Rejected',
  remark?: string
) {
  try {
    setError('');
    setReviewingId(complaint.id);

    await reviewStudentComplaint(complaint.id, status, remark);

    onUpdateComplaint(
      complaint.id,
      { status, verified: status === 'Verified' },
      status === 'Verified'
        ? 'Verified by Student Union'
        : `Rejected by Student Union: ${remark}`
    );

    if (status === 'Rejected') {
      setRejectingComplaint(null);
      setRejectionRemark('');
    }
  } catch (err) {
    setError(
      err instanceof Error ? err.message : 'Unable to review complaint.'
    );
  } finally {
    setReviewingId(null);
  }
}
  async function handleFindSimilarComplaints() {
    try {
      setAiLoading(true);
      setAiError('');
      setAiMessage('');
      setSuggestedGroups([]);

      const results = await suggestComplaintGroups();

      setSuggestedGroups(results);

      if (results.length === 0) {
        if (persistedGroups.length > 0) {
          setAiMessage(
            `No new groups found. ${persistedGroups.length} existing suggested group(s) are already saved and displayed below.`
          );
        } else if (approvedGroups.length > 0 || rejectedGroups.length > 0) {
          setAiMessage(
            'No new groups found. Previously reviewed complaint groups remain saved in the dashboard.'
          );
        } else {
          setAiMessage(
            'No new similar complaint groups were found. Try again when more complaints have been submitted.'
          );
        }
      } else {
        setAiMessage(
          `${results.length} new complaint group(s) identified and saved for Union review.`
        );
      }
    } catch (err) {
      console.error('AI grouping failed:', err);

      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to identify similar complaints.'
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleGroupReview(
    groupId: string,
    decision: 'approved' | 'rejected'
  ) {
    try {
      setAiError('');
      setReviewingGroupId(groupId);

      const updatedCount = await reviewComplaintGroup(
        groupId,
        decision
      );

      if (updatedCount === 0) {
        throw new Error('No complaints were updated in this group.');
      }

      window.location.reload();
    } catch (err) {
      console.error('Group review failed:', err);

      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to review this group.'
      );
    } finally {
      setReviewingGroupId(null);
    }
  }

  // Action Agent: prepare a representation draft for an approved group.
  async function handlePrepareRepresentation(groupId: string) {
    try {
      setActionLoadingId(groupId);
      setActionError('');
      setActionResult(null);

      const { data, error } = await api.functions.invoke(
        'solvix-orchestrator',
        {
          body: {
            trigger: 'union_prepare_representation',
            task: 'prepare_representation',
            groupId,
          },
        }
      );

      if (error) {
        let details = error.message;

        try {
          const response = await error.context?.json();
          if (response?.error) details = response.error;
        } catch {
          // Keep the original function error.
        }

        throw new Error(details);
      }

      if (!data?.success) {
        throw new Error(
          data?.error || 'Unable to prepare the representation draft.'
        );
      }

      console.log('SOLVIX ACTION AGENT RESULT:', data);
      setActionResult(data as Record<string, unknown>);      await loadRepresentationApprovals();
    } catch (err) {
      console.error('Action Agent failed:', err);

      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to prepare the representation draft.'
      );
    } finally {
      setActionLoadingId(null);
    }
  }

  function getGroupStatus(list: Complaint[]) {
    const status = list.find(
      (c) => c.similarityStatus === 'approved'
    )
      ? 'approved'
      : list.find((c) => c.similarityStatus === 'rejected')
        ? 'rejected'
        : list.find((c) => c.similarityStatus === 'suggested')
          ? 'suggested'
          : 'unreviewed';

    return status;
  }

  function renderPersistedGroup(
    groupId: string,
    list: Complaint[],
    index: number
  ) {
    const status = getGroupStatus(list);

    return (
      <div
  key={groupId}
  className="rounded-xl border border-slate-200 p-4"
>
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h5 className="font-semibold text-sm text-navy-900">
              Complaint Group {index + 1}
            </h5>
            <p className="text-xs text-slate-500">
              {list.length} complaints in this group
            </p>
          </div>

          <span className="badge bg-slate-100 text-slate-700">
            {status}
          </span>
        </div>

        <div className="space-y-2 mb-3">
          {list.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelected(c)}
              className="w-full text-left rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
            >
              <p className="text-xs text-slate-400">{c.code}</p>
              <p className="text-sm font-semibold">{c.title}</p>
              <p className="text-xs text-slate-500">
                {c.category} · {c.location}
              </p>
            </button>
          ))}
        </div>

        {status === 'suggested' && (
          <div className="flex gap-2">
            <button
              className="btn-accent flex-1"
              disabled={reviewingGroupId === groupId}
              onClick={() =>
                void handleGroupReview(groupId, 'approved')
              }
            >
              Approve Group
            </button>

            <button
              className="btn-secondary flex-1"
              disabled={reviewingGroupId === groupId}
              onClick={() =>
                void handleGroupReview(groupId, 'rejected')
              }
            >
              Reject Group
            </button>
          </div>
        )}

        {status === 'approved' && (
          <button
            className="btn-primary w-full"
            disabled={actionLoadingId === groupId}
            onClick={() => void handlePrepareRepresentation(groupId)}
          >
            {actionLoadingId === groupId
              ? 'Preparing Representation...'
              : 'Prepare Representation Draft'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Student Union Dashboard"
        subtitle="Review, verify and consolidate student complaints."
      >
        <button
          className="btn-accent"
          onClick={() => setLetterOpen(true)}
        >
          <FileText className="h-4 w-4" />
          Generate Letter
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="For Review"
          value={stats.total}
          icon={Users}
          color="navy"
        />
        <StatCard
          label="Verified"
          value={stats.verified}
          icon={CheckCircle2}
          color="emerald"
        />
        <StatCard
          label="Rejected"
          value={stats.rejected}
          icon={XCircle}
          color="rose"
        />
        <StatCard
          label="Similar Groups"
          value={stats.groups}
          icon={Layers}
          color="teal"
        />
      </div>

            {/* Pending Resolution Verification */}
      <section className="card p-5 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h3 className="font-semibold text-navy-900">
              Pending Resolution Verification
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              Review staff-submitted resolutions before marking complaints as resolved.
            </p>
          </div>

          <button
            className="btn-secondary"
            onClick={() => void loadResolutionVerifications()}
            disabled={resolutionLoading}
          >
            {resolutionLoading ? 'Refreshing...' : 'Refresh resolutions'}
          </button>
        </div>

        {resolutionError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {resolutionError}
          </div>
        )}

        {resolutionMessage && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {resolutionMessage}
          </div>
        )}

        {resolutionLoading && resolutionVerifications.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            <Loader />
          </p>
        ) : resolutionVerifications.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No complaints are currently waiting for resolution verification.
          </p>
        ) : (
          <div className="space-y-4">
            {resolutionVerifications.map((verification) => {
              const complaint = complaints.find(
                (item) => item.id === verification.complaint_id
              );

              const remark = resolutionRemarks[verification.id] ?? '';
              const isReviewing =
                resolutionReviewingId === verification.id;

              return (
                <article
                  key={verification.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-navy-900">
                        {complaint?.title ?? 'Complaint details unavailable'}
                      </h4>

                      <p className="text-xs text-slate-500 mt-1">
                        {complaint?.code ?? verification.complaint_id}
                        {complaint?.category
                          ? ` · ${complaint.category}`
                          : ''}
                        {complaint?.location
                          ? ` · ${complaint.location}`
                          : ''}
                      </p>
                    </div>

                    <span className="badge bg-amber-50 text-amber-700">
                      Pending Verification
                    </span>
                  </div>

                  <div className="mt-3 rounded-lg bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-slate-500">
                      Staff Resolution Summary
                    </p>

                    <p className="text-sm text-slate-700 mt-2 whitespace-pre-wrap">
                      {verification.resolution_summary ||
                        'No resolution summary provided.'}
                    </p>

                    <p className="text-xs text-slate-400 mt-3">
                      Submitted on {formatDate(verification.created_at)}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2">
                    <label
                      htmlFor={`resolution-remark-${verification.id}`}
                      className="block text-sm font-medium text-slate-700"
                    >
                      Review remarks
                      <span className="text-slate-400 font-normal">
                        {' '}(required when rejecting)
                      </span>
                    </label>

                    <textarea
                      id={`resolution-remark-${verification.id}`}
                      className="input w-full min-h-20"
                      placeholder="Enter a reason if the resolution is not satisfactory..."
                      maxLength={2000}
                      value={remark}
                      onChange={(event) =>
                        setResolutionRemarks((current) => ({
                          ...current,
                          [verification.id]: event.target.value,
                        }))
                      }
                      disabled={Boolean(resolutionReviewingId)}
                    />

                    <p className="text-right text-xs text-slate-400">
                      {remark.length}/2000 characters
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 mt-3">
                    <button
                      className="btn-accent flex-1"
                      disabled={Boolean(resolutionReviewingId)}
                      onClick={() =>
                        void handleResolutionReview(
                          verification.id,
                          'verified'
                        )
                      }
                    >
                      {isReviewing
                        ? 'Saving...'
                        : 'Approve Resolution'}
                    </button>

                    <button
                      className="btn-secondary flex-1"
                      disabled={Boolean(resolutionReviewingId)}
                      onClick={() =>
                        void handleResolutionReview(
                          verification.id,
                          'rejected'
                        )
                      }
                    >
                      Reject Resolution
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Collective Representation Approval Workflow */}
      <section className="card p-5 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h3 className="font-semibold text-navy-900">Representation Approvals</h3>
            <p className="text-sm text-slate-500 mt-1">
              Review Action Agent drafts and record the Student Union's decision.
            </p>
          </div>
          <button
            className="btn-secondary"
            onClick={() => void loadRepresentationApprovals()}
            disabled={approvalLoading}
          >
            {approvalLoading ? 'Refreshing...' : 'Refresh approvals'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-4">
          {(['pending', 'approved', 'rejected'] as const).map((status) => (
            <div key={status} className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500 capitalize">{status}</p>
              <p className="text-xl font-bold text-navy-900">
                {representationApprovals.filter((item) => item.status === status).length}
              </p>
            </div>
          ))}
        </div>

        {approvalError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {approvalError}
          </div>
        )}
        {approvalMessage && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {approvalMessage}
          </div>
        )}

        {approvalLoading && representationApprovals.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center"><Loader /></p>
        ) : representationApprovals.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No representation drafts have been registered yet. Newly generated drafts will appear here.
          </p>
        ) : (
          <div className="space-y-4">
            {representationApprovals.map((item) => (
              <article key={item.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="font-semibold text-navy-900">{item.documentTitle}</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Group: {item.group_id} · Created {formatDate(item.created_at)}
                    </p>
                  </div>
                  <span
                    className={
                      item.status === 'approved'
                        ? 'badge bg-emerald-50 text-emerald-700'
                        : item.status === 'rejected'
                          ? 'badge bg-rose-50 text-rose-700'
                          : 'badge bg-amber-50 text-amber-700'
                    }
                  >
                    {item.status}
                  </span>
                </div>

                <div className="mt-3 rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-500">Subject</p>
                  <p className="text-sm font-semibold text-slate-800 mt-1">{item.subject}</p>
                  <p className="text-sm text-slate-600 mt-2 whitespace-pre-wrap leading-7">
                    {item.letterBody || 'Letter content is unavailable in this draft record.'}
                  </p>
                  <div className="mt-4 border-t border-slate-200 pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Consolidated complaint
                    </p>
                    <p className="text-sm font-semibold text-slate-800 mt-1">
                      {item.consolidatedTitle}
                    </p>
                    {item.consolidatedDescription && (
                      <p className="text-sm text-slate-600 mt-1">{item.consolidatedDescription}</p>
                    )}
                    {(item.category || item.location) && (
                      <p className="text-xs text-slate-500 mt-2">
                        {item.category || 'Uncategorized'}{item.location ? ` · ${item.location}` : ''}
                      </p>
                    )}
                    {item.affectedComplaintCodes.length > 0 && (
                      <p className="text-xs text-slate-500 mt-2">
                        Source complaints: {item.affectedComplaintCodes.join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                {(item.metrics.totalComplaints !== undefined ||
                  item.metrics.unresolvedComplaints !== undefined ||
                  item.metrics.resolvedComplaints !== undefined) && (
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    {[
                      ['Complaints', item.metrics.totalComplaints],
                      ['Unresolved', item.metrics.unresolvedComplaints],
                      ['Resolved', item.metrics.resolvedComplaints],
                    ].filter((entry) => entry[1] !== undefined).map(([label, value]) => (
                      <div key={String(label)} className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">{label}</p>
                        <p className="text-lg font-semibold text-navy-900">{String(value)}</p>
                      </div>
                    ))}
                  </div>
                )}

                {item.resolvedIssueNote && (
                  <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-xs font-semibold text-emerald-800">Previously resolved issue</p>
                    <p className="text-sm text-emerald-900 mt-1">{item.resolvedIssueNote}</p>
                  </div>
                )}

                {(item.recommendedDepartment || item.recommendedNextAction) && (
                  <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3">
                    <p className="text-xs font-semibold text-sky-800">AI recommendations · for human review</p>
                    {item.recommendedDepartment && (
                      <p className="text-sm text-sky-900 mt-1">
                        <strong>Suggested department:</strong> {item.recommendedDepartment}
                      </p>
                    )}
                    {item.recommendedNextAction && (
                      <p className="text-sm text-sky-900 mt-1">
                        <strong>Suggested next action:</strong> {item.recommendedNextAction}
                      </p>
                    )}
                  </div>
                )}

                {item.evidence.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold text-slate-500 mb-1">
                      Supporting evidence ({item.evidence.length})
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-sm text-slate-600">
                      {item.evidence.map((evidence, index) => (
                        <li key={index}>{evidence}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {item.limitations.length > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-semibold text-amber-800 mb-1">Review notes</p>
                    <ul className="list-disc pl-5 text-sm text-amber-800">
                      {item.limitations.map((note, index) => <li key={index}>{note}</li>)}
                    </ul>
                  </div>
                )}

                {item.status === 'pending' ? (
                  <div className="mt-4 space-y-3">
                    <textarea
                      className="input w-full min-h-20"
                      placeholder="Review remarks (required when rejecting)"
                      maxLength={2000}
                      value={approvalRemarks[item.id] ?? ''}
                      onChange={(event) =>
                        setApprovalRemarks((current) => ({
                          ...current,
                          [item.id]: event.target.value,
                        }))
                      }
                    />
                    <p className="text-right text-xs text-slate-400">
                      {(approvalRemarks[item.id] ?? '').length}/2000 characters
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="btn-accent flex-1"
                        disabled={reviewingApprovalId === item.id}
                        onClick={() => void handleRepresentationReview(item.id, 'approved')}
                      >
                        {reviewingApprovalId === item.id ? 'Saving...' : 'Approve Representation'}
                      </button>
                      <button
                        className="btn-secondary flex-1"
                        disabled={reviewingApprovalId === item.id}
                        onClick={() => void handleRepresentationReview(item.id, 'rejected')}
                      >
                        Reject Representation
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <p>
                      Reviewed by {item.reviewerName ?? 'Union reviewer'}
                      {item.reviewed_at ? ` on ${formatDate(item.reviewed_at)}` : ''}
                    </p>
                    {item.review_remarks && (
                      <p className="mt-1">Remarks: {item.review_remarks}</p>
                    )}
                  </div>
                )}

                {item.status === 'approved' && (
                  <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h5 className="font-semibold text-sm text-teal-900">Official Representation Dispatch</h5>
                        <p className="text-xs text-slate-600 mt-1">Prepare the approved letter and record its submission to the campus authority.</p>
                      </div>
                      <button className="btn-secondary text-sm" onClick={() => printApprovedLetter(item)}>
                        <FileText className="h-4 w-4" /> Print / Save as PDF
                      </button>
                    </div>
                    {representationDispatches[item.id] ? (
                      <div className="rounded-lg bg-white border border-emerald-200 p-3 text-sm">
                        <p className="font-semibold text-emerald-800">Submission recorded</p>
                        <p className="mt-1">Recipient: {representationDispatches[item.id].recipient_name}{representationDispatches[item.id].recipient_role ? ` · ${representationDispatches[item.id].recipient_role}` : ''}</p>
                        <p>Method: {representationDispatches[item.id].submission_method.replace('_', ' ')}</p>
                        {representationDispatches[item.id].reference_number && <p>Reference: {representationDispatches[item.id].reference_number}</p>}
                        <p className="text-xs text-slate-500 mt-1">Recorded {formatDate(representationDispatches[item.id].submitted_at)}. This is a submission record, not proof of external delivery.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input className="input" placeholder="Recipient name / office *" value={dispatchForms[item.id]?.recipientName ?? ''} onChange={(e) => updateDispatchForm(item.id, { recipientName: e.target.value })} />
                        <input className="input" placeholder="Recipient designation" value={dispatchForms[item.id]?.recipientRole ?? ''} onChange={(e) => updateDispatchForm(item.id, { recipientRole: e.target.value })} />
                        <input className="input" type="email" placeholder="Recipient email (optional)" value={dispatchForms[item.id]?.recipientEmail ?? ''} onChange={(e) => updateDispatchForm(item.id, { recipientEmail: e.target.value })} />
                        <select className="input" value={dispatchForms[item.id]?.submissionMethod ?? 'in_person'} onChange={(e) => updateDispatchForm(item.id, { submissionMethod: e.target.value as DispatchForm['submissionMethod'] })}>
                          <option value="in_person">Submitted in person</option>
                          <option value="email">Submitted by email</option>
                          <option value="portal">Submitted through portal</option>
                          <option value="other">Other method</option>
                        </select>
                        <input className="input sm:col-span-2" placeholder="Acknowledgement / reference number (optional)" value={dispatchForms[item.id]?.referenceNumber ?? ''} onChange={(e) => updateDispatchForm(item.id, { referenceNumber: e.target.value })} />
                        <textarea className="input sm:col-span-2 min-h-20" maxLength={2000} placeholder="Submission note (optional)" value={dispatchForms[item.id]?.submissionNote ?? ''} onChange={(e) => updateDispatchForm(item.id, { submissionNote: e.target.value })} />
                        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-slate-500">Only record this after the Union has actually submitted the letter. This action does not send it.</p>
                          <button className="btn-primary" disabled={dispatchingApprovalId === item.id} onClick={() => void handleRecordDispatch(item.id)}>
                            {dispatchingApprovalId === item.id ? 'Recording...' : 'Record Official Submission'}
                          </button>
                        </div>
                      </div>
                    )}
                    {representationDispatches[item.id] && (
                      <div className="mt-4 rounded-lg border border-indigo-200 bg-white p-4 space-y-3">
                        <div>
                          <h6 className="font-semibold text-sm text-indigo-900">Authority Response Tracking</h6>
                          <p className="text-xs text-slate-500 mt-1">Record an actual response received from the campus authority. A response entry does not itself verify resolution.</p>
                        </div>
                        {(authorityResponses[representationDispatches[item.id].id] ?? []).length > 0 ? (
                          <div className="space-y-3">
                            {(authorityResponses[representationDispatches[item.id].id] ?? []).map((response) => (
                              <div key={response.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-semibold text-slate-800">{response.authority_name}</p>
                                  <span className="badge bg-indigo-50 text-indigo-700">{response.response_type.replace(/_/g, ' ')}</span>
                                </div>
                                <p className="text-xs text-slate-500 mt-1">{formatDate(response.response_date)}{response.authority_reference ? ` · Ref: ${response.authority_reference}` : ''}</p>
                                <p className="mt-2 whitespace-pre-wrap text-slate-700">{response.response_summary}</p>
                                {response.action_taken && <p className="mt-2 text-slate-600"><strong>Action reported:</strong> {response.action_taken}</p>}
                                {response.follow_up_required && <p className="mt-2 text-xs text-amber-700">Follow-up due: {response.next_follow_up_at ? formatDate(response.next_follow_up_at) : 'Date not set'}</p>}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-slate-500">No authority responses have been recorded.</p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                          <input className="input" placeholder="Authority / department name *" value={authorityResponseForms[representationDispatches[item.id].id]?.authorityName ?? ''} onChange={(e) => updateAuthorityResponseForm(representationDispatches[item.id].id, { authorityName: e.target.value })} />
                          <select className="input" value={authorityResponseForms[representationDispatches[item.id].id]?.responseType ?? 'acknowledgement'} onChange={(e) => updateAuthorityResponseForm(representationDispatches[item.id].id, { responseType: e.target.value as AuthorityResponseForm['responseType'] })}>
                            <option value="acknowledgement">Acknowledgement received</option>
                            <option value="action_taken">Action reported</option>
                            <option value="information_requested">More information requested</option>
                            <option value="rejected">Representation rejected</option>
                            <option value="resolved">Authority reports issue resolved</option>
                            <option value="other">Other response</option>
                          </select>
                          <input className="input sm:col-span-2" placeholder="Authority reference number (optional)" value={authorityResponseForms[representationDispatches[item.id].id]?.authorityReference ?? ''} onChange={(e) => updateAuthorityResponseForm(representationDispatches[item.id].id, { authorityReference: e.target.value })} />
                          <textarea className="input sm:col-span-2 min-h-20" maxLength={5000} placeholder="Response summary *" value={authorityResponseForms[representationDispatches[item.id].id]?.responseSummary ?? ''} onChange={(e) => updateAuthorityResponseForm(representationDispatches[item.id].id, { responseSummary: e.target.value })} />
                          <textarea className="input sm:col-span-2 min-h-20" maxLength={5000} placeholder="Action reported by authority (optional)" value={authorityResponseForms[representationDispatches[item.id].id]?.actionTaken ?? ''} onChange={(e) => updateAuthorityResponseForm(representationDispatches[item.id].id, { actionTaken: e.target.value })} />
                          <label className="sm:col-span-2 flex items-center gap-2 text-sm text-slate-700">
                            <input type="checkbox" checked={authorityResponseForms[representationDispatches[item.id].id]?.followUpRequired ?? false} onChange={(e) => updateAuthorityResponseForm(representationDispatches[item.id].id, { followUpRequired: e.target.checked, nextFollowUpAt: e.target.checked ? (authorityResponseForms[representationDispatches[item.id].id]?.nextFollowUpAt ?? '') : '' })} />
                            Follow-up is required
                          </label>
                          {(authorityResponseForms[representationDispatches[item.id].id]?.followUpRequired ?? false) && (
                            <input className="input sm:col-span-2" type="date" value={authorityResponseForms[representationDispatches[item.id].id]?.nextFollowUpAt ?? ''} onChange={(e) => updateAuthorityResponseForm(representationDispatches[item.id].id, { nextFollowUpAt: e.target.value })} />
                          )}
                          <div className="sm:col-span-2 flex justify-end">
                            <button className="btn-primary" disabled={recordingResponseDispatchId === representationDispatches[item.id].id} onClick={() => void handleRecordAuthorityResponse(representationDispatches[item.id].id)}>
                              {recordingResponseDispatchId === representationDispatches[item.id].id ? 'Recording...' : 'Record Authority Response'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Collective Complaint Intelligence */}
      <div className="card p-5 mb-6 border border-teal-200">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Brain className="h-5 w-5 text-teal-600" />
              <h3 className="font-semibold text-navy-900">
                Collective Complaint Intelligence
              </h3>
            </div>

            <p className="text-sm text-slate-500 max-w-2xl">
              AI identifies complaints describing the same underlying
              campus issue. The Student Union reviews and approves
              suggested groups before consolidation.
            </p>
          </div>

          <button
            className="btn-primary whitespace-nowrap"
            onClick={() => void handleFindSimilarComplaints()}
            disabled={aiLoading}
          >
            {aiLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}

            {aiLoading ? 'Analyzing complaints...' : 'Find Similar with AI'}
          </button>
        </div>

        {aiLoading && (
          <div className="mt-4 rounded-lg bg-teal-50 p-4 text-sm text-teal-800">
            AI is comparing complaint descriptions to identify potentially
            related campus issues. This may take a few moments.
          </div>
        )}

        {aiError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {aiError}
          </div>
        )}

        {aiMessage && (
          <div className="mt-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-800">
            {aiMessage}
          </div>
        )}

        {!aiLoading && !aiError && !aiMessage && (
          <p className="mt-4 text-xs text-slate-400">
            {persistedGroups.length > 0
              ? `${persistedGroups.length} suggested group(s) are saved and awaiting review.`
              : 'Run AI analysis to discover potential complaint clusters.'}
          </p>
        )}

        {persistedGroups.length > 0 && (
          <div className="mt-5 space-y-4">
            <h4 className="font-semibold text-sm text-navy-900">
              Saved AI-suggested groups
            </h4>

            {persistedGroups.map(([groupId, list], index) =>
              renderPersistedGroup(groupId, list, index)
            )}
          </div>
        )}

        {approvedGroups.length > 0 && (
          <div className="mt-5 space-y-4">
            <h4 className="font-semibold text-sm text-navy-900">
              Union-approved groups
            </h4>

            {approvedGroups.map(([groupId, list], index) =>
              renderPersistedGroup(groupId, list, index)
            )}
          </div>
        )}

        {actionError && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <div className="font-semibold">Action Agent failed</div>
            <p className="mt-1">{actionError}</p>
          </div>
        )}

        {actionResult && representationDraft && (
          <div className="solvix-print-area mt-5 rounded-xl border border-teal-200 overflow-hidden">
            <div className="bg-teal-50 p-4 flex items-center justify-between gap-3">
              <div>
                <h4 className="font-semibold text-teal-900 flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Representation Draft Prepared
                </h4>
                <p className="text-xs text-teal-700 mt-1">
                  Review the generated letter and evidence before approving it.
                </p>
              </div>
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            </div>

            <div className="p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Document title</p>
                  <h3 className="text-lg font-semibold text-navy-900">
                    {draftText(
                      representationDraft.documentTitle,
                      'Collective Student Representation'
                    )}
                  </h3>
                </div>
                <span className="badge bg-amber-50 text-amber-700">
                  Pending human approval
                </span>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
  <div className="text-center border-b border-slate-200 pb-4">
    <p className="text-xs uppercase tracking-widest text-slate-500">
      Office of the Student Union
    </p>

    <h2 className="text-xl font-bold text-slate-900 mt-1">
      {draftText(representationDraft.documentTitle)}
    </h2>

    <p className="text-sm text-slate-500 mt-1">
      Date: {formatDate(new Date().toISOString())}
    </p>
  </div>

  <div className="border-b border-slate-200 pb-4">
    <h4 className="text-sm font-semibold text-slate-900 mb-2">
      Consolidated Complaint
    </h4>

    <p className="font-semibold text-slate-800">
      {draftText(consolidated?.title)}
    </p>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 text-sm">
      <p>
        <strong>Category:</strong>{' '}
        {draftText(consolidated?.category)}
      </p>

      <p>
        <strong>Location:</strong>{' '}
        {draftText(consolidated?.location)}
      </p>
    </div>

    <p className="text-sm text-slate-700 leading-6 mt-3">
      {draftText(consolidated?.description)}
    </p>
  </div>

  <div className="border-b border-slate-200 pb-4">
    <h4 className="text-sm font-semibold text-slate-900 mb-2">
      Formal Representation Letter
    </h4>

    <p className="font-semibold text-slate-800 mb-3">
      {draftText(representationLetter?.subject)}
    </p>

    <div className="text-sm text-slate-700 leading-7 whitespace-pre-wrap">
      {draftText(representationLetter?.body)}
    </div>
  </div>

  <div>
    <h4 className="text-sm font-semibold text-slate-900 mb-2">
      Previously Resolved Issue
    </h4>

    <p className="text-sm text-slate-700 leading-6">
      {draftText(representationDraft.resolvedIssueNote)}
    </p>
  </div>
</div>

                            {draftList(representationDraft.evidence).length > 0 && (
                <div>
  <h4 className="text-sm font-semibold text-slate-900 mb-2">
    Supporting Evidence
  </h4>

  <div className="space-y-2">
    {draftList(representationDraft.evidence).map((item, index) => (
      <div
        key={index}
        className="rounded-lg border border-slate-200 bg-slate-50 p-3"
      >
        <p className="text-sm text-slate-700 leading-6">
          {item}
        </p>
      </div>
    ))}
  </div>
</div>
              )}

              {metrics && (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
    {[
      {
        label: 'Total Complaints',
        value: metrics.totalComplaints,
      },
      {
        label: 'Unresolved',
        value: metrics.unresolvedComplaints,
      },
      {
        label: 'Resolved',
        value: metrics.resolvedComplaints,
      },
      {
        label: 'Affected Locations',
        value: Array.isArray(metrics.locations)
          ? metrics.locations.length
          : 0,
      },
    ].map((item) => (
      <div
        key={item.label}
        className="rounded-lg bg-slate-50 p-3"
      >
        <p className="text-xs text-slate-500">{item.label}</p>
        <p className="text-xl font-bold text-navy-900 mt-1">
          {String(item.value ?? 0)}
        </p>
      </div>
    ))}
  </div>
)}

              {draftList(representationDraft.limitations).length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <h4 className="text-sm font-semibold text-amber-900 mb-1">
                    Review notes and limitations
                  </h4>
                  <ul className="list-disc pl-5 text-sm text-amber-800 space-y-1">
                    {draftList(representationDraft.limitations).map(
                      (item, index) => (
                        <li key={index}>{item}</li>
                      )
                    )}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <p className="text-xs text-amber-700">
                  Draft only. No complaint status, assignment or submission has been changed.
                </p>

                <button
                  className="btn-primary flex items-center gap-2"
                  onClick={() => window.print()}
                >
                  <FileText className="h-4 w-4" />
                  Download / Save as PDF
                </button>
              </div>
            </div>
          </div>
        )}

        {rejectedGroups.length > 0 && (
          <div className="mt-5 space-y-4">
            <h4 className="font-semibold text-sm text-navy-900">
              Rejected groups
            </h4>

            {rejectedGroups.map(([groupId, list], index) =>
              renderPersistedGroup(groupId, list, index)
            )}
          </div>
        )}

        {suggestedGroups.length > 0 && (
          <div className="mt-5 rounded-lg border border-teal-100 p-3">
            <h4 className="font-semibold text-sm text-navy-900 mb-2">
              Latest AI analysis
            </h4>

            {suggestedGroups.map((group) => {
              const groupComplaints = complaints.filter((c) =>
                group.complaintIds.includes(c.id)
              );

              return (
                <div
                  key={group.groupId}
                  className="border-t border-slate-100 py-3 first:border-0"
                >
                  <p className="text-xs text-slate-500 mb-2">
                    {group.savedCount} complaints saved · {group.groupId}
                  </p>

                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                    <span className="text-xs font-semibold text-slate-700">
                      AI reasoning
                    </span>
                  </div>

                  <p className="text-sm text-slate-600 mb-2">
                    {group.reason}
                  </p>

                  <div className="text-xs text-slate-500">
                    {groupComplaints.length} of {group.complaintIds.length} complaints
                    currently loaded in this dashboard.
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search complaints to review..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <button
          className={showGroups ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setShowGroups((v) => !v)}
        >
          <Link2 className="h-4 w-4" />
          {showGroups ? 'Grouped view' : 'List view'}
        </button>
      </div>

      {showGroups ? (
        <div className="space-y-5">
          {groups
            .filter(
              ([, list]) =>
                query === '' ||
                list.some(
                  (c) =>
                    c.title.toLowerCase().includes(query.toLowerCase()) ||
                    c.category.toLowerCase().includes(query.toLowerCase())
                )
            )
            .map(([key, list]) => (
              <div key={key} className="card p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-teal-600" />
                    <h3 className="font-semibold text-navy-900 text-sm">
                      {list.length > 1
                        ? 'Similar complaints cluster'
                        : 'Standalone complaint'}
                    </h3>

                    <span className="badge bg-slate-100 text-slate-600">
                      {list.length} complaints
                    </span>
                  </div>

                  {list.length > 1 && (
                    <button
                      className="text-xs font-semibold text-teal-700"
                      onClick={() => setLetterOpen(true)}
                    >
                      Consolidate cluster
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {list.map((c) => (
                    <ComplaintCard
                      key={c.id}
                      complaint={c}
                      reviewing={reviewingId === c.id}
                      onVerify={() => void act(c, 'Verified')}
onReject={() => {
  setRejectingComplaint(c);
  setRejectionRemark('');
  setError('');
}}
                      onView={() => setSelected(c)}
                    />
                  ))}
                </div>
              </div>
            ))}

          {groups.length === 0 && (
            <div className="card py-12 text-center text-slate-400 text-sm">
              No complaints pending review.
            </div>
          )}
        </div>
      ) : (
        <div className="card p-4">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">
              No complaints match your search.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map((c) => (
                <ComplaintCard
                  key={c.id}
                  complaint={c}
                  reviewing={reviewingId === c.id}
                  onVerify={() => void act(c, 'Verified')}
                  onReject={() => {
  setRejectingComplaint(c);
  setRejectionRemark('');
  setError('');
}}
                  onView={() => setSelected(c)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {verifiedList.length > 0 && (
        <div className="card p-5 mt-6">
          <h3 className="font-semibold text-navy-900 mb-3 flex items-center gap-2">
            <Layers className="h-4 w-4 text-teal-600" />
            Verified Complaints Ready for Consolidation
          </h3>

          <div className="flex flex-wrap gap-2">
            {verifiedList.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelected(c)}
                className="badge bg-sky-50 text-sky-700 hover:bg-sky-100 transition cursor-pointer"
              >
                {c.code} · {c.category}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Complaint Rejection Dialog */}
{rejectingComplaint && (
  <div className="fixed inset-0 z-[100] flex items-center justify-center vo-scrim vo-popup p-4">
    <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
      <div className="flex items-center gap-2">
        <XCircle className="h-5 w-5 text-red-600" />
        <h2 className="text-lg font-semibold text-gray-900">
          Reject Complaint
        </h2>
      </div>

      <p className="mt-3 text-sm text-gray-600">
        You are about to reject:
      </p>

      <p className="mt-1 font-semibold text-gray-900">
        {rejectingComplaint.title}
      </p>

      <label className="mt-4 block text-sm font-medium text-gray-700">
        Reason for rejection *
      </label>

      <textarea
        value={rejectionRemark}
        onChange={(e) => setRejectionRemark(e.target.value)}
        placeholder="Explain why this complaint is being rejected..."
        maxLength={2000}
        rows={4}
        className="mt-2 w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
      />

      <p className="mt-1 text-right text-xs text-gray-500">
        {rejectionRemark.length}/2000 characters
      </p>

      {error && (
        <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-600">
          {error}
        </p>
      )}

      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          disabled={reviewingId === rejectingComplaint.id}
          onClick={() => {
            setRejectingComplaint(null);
            setRejectionRemark('');
            setError('');
          }}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="button"
          disabled={
            !rejectionRemark.trim() ||
            rejectionRemark.trim().length > 2000 ||
            reviewingId === rejectingComplaint.id
          }
          onClick={() =>
            void act(
              rejectingComplaint,
              'Rejected',
              rejectionRemark.trim()
            )
          }
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {reviewingId === rejectingComplaint.id
            ? 'Rejecting...'
            : 'Confirm Rejection'}
        </button>
      </div>
    </div>
  </div>
)}

<ComplaintDetailModal
  complaint={selected}
  open={!!selected}
  onClose={() => setSelected(null)}
/>

<RepresentationLetter
  open={letterOpen}
  onClose={() => setLetterOpen(false)}
  verified={verifiedList}
  repName="Student Union Representative"
/>
    </div>
  );
}

function ComplaintCard({
  complaint,
  reviewing,
  onVerify,
  onReject,
  onView,
}: {
  complaint: Complaint;
  reviewing: boolean;
  onVerify: () => void;
  onReject: () => void;
  onView: () => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-4 hover:shadow-card-hover transition flex flex-col gap-3">
      <div>
        <button onClick={onView} className="text-left">
          <p className="text-xs font-mono text-slate-400">
            {complaint.code}
          </p>

          <p className="text-sm font-semibold text-navy-900 leading-snug">
            {complaint.title}
          </p>
        </button>
      </div>

      <p className="text-xs text-slate-500 line-clamp-2">
        {complaint.description}
      </p>

      <div className="flex flex-wrap gap-1.5">
        <CategoryBadge category={complaint.category} />
        <PriorityBadge priority={complaint.priority} />
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Avatar
          name={complaint.submittedBy}
          color="bg-slate-300"
          size="sm"
        />
        <span>{complaint.submittedBy}</span>

        <span className="ml-auto">
          {formatDate(complaint.submittedDate)}
        </span>
      </div>

      <StatusBadge status={complaint.status} />

      <div className="flex gap-2 pt-1">
        <button
          className="btn-accent flex-1 text-xs py-2"
          onClick={onVerify}
          disabled={
            reviewing ||
            complaint.status === 'Verified' ||
            complaint.status === 'Rejected'
          }
        >
          {reviewing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          Verify
        </button>

        <button
          className="btn-secondary flex-1 text-xs py-2"
          onClick={onReject}
          disabled={
            reviewing ||
            complaint.status === 'Verified' ||
            complaint.status === 'Rejected'
          }
        >
          <XCircle className="h-3.5 w-3.5" />
          Reject
        </button>
      </div>
    </div>
  );
}

function RepresentationLetter({
  open,
  onClose,
  verified,
  repName,
}: {
  open: boolean;
  onClose: () => void;
  verified: Complaint[];
  repName: string;
}) {
  const date = formatDate(new Date().toISOString());

  const byCategory = verified.reduce<Record<string, number>>(
    (acc, c) => {
      acc[c.category] = (acc[c.category] || 0) + 1;
      return acc;
    },
    {}
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Formal Representation Letter Preview"
      size="xl"
    >
      <div className="bg-white border border-slate-200 rounded-xl p-8 font-serif text-slate-800 leading-relaxed max-h-[70vh] overflow-y-auto">
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold">College Administration</h2>
          <p className="text-sm text-slate-500">
            Office of the Student Union
          </p>
        </div>

        <div className="flex justify-between text-sm text-slate-500 mb-6">
          <span>Ref: SU/REP-{Date.now().toString().slice(-6)}</span>
          <span>Date: {date}</span>
        </div>

        <p className="mb-4">
          To,
          <br />
          <strong>The Principal</strong>
          <br />
          College Administration
        </p>

        <p className="mb-3 font-semibold">
          Subject: Consolidated representation regarding verified campus issues
        </p>

        <p className="mb-3">Respected Sir/Madam,</p>

        <p className="mb-3">
          On behalf of the student body, the Student Union submits
          {` ${verified.length} `}verified complaints for your consideration:
        </p>

        {verified.length === 0 ? (
          <p className="text-slate-500 italic mb-3">
            No verified complaints are currently available.
          </p>
        ) : (
          <ol className="list-decimal ml-6 space-y-2 mb-4 text-sm">
            {verified.map((c) => (
              <li key={c.id}>
                <strong>{c.title}</strong> — {c.category} · {c.location}
                {' '}(Priority: {c.priority}). {c.description}
              </li>
            ))}
          </ol>
        )}

        {Object.keys(byCategory).length > 0 && (
          <p className="mb-3 text-sm">
            Category breakdown:{' '}
            {Object.entries(byCategory)
              .map(([category, count]) => `${category} (${count})`)
              .join(', ')}.
          </p>
        )}

        <p className="mb-3">
          We request the administration to initiate appropriate action
          and keep the Student Union informed of the resolution progress.
        </p>

        <p className="mb-3">Thank you.</p>

        <p className="mt-6">
          Sincerely,
          <br />
          <strong>{repName}</strong>
          <br />
          Student Union Representative
        </p>
      </div>

      <div className="flex justify-end gap-2 pt-4">
        <button className="btn-secondary" onClick={onClose}>
          Close
        </button>

        <button className="btn-primary" onClick={() => window.print()}>
          <FileText className="h-4 w-4" />
          Print Letter
        </button>
      </div>
    </Modal>
  );
}