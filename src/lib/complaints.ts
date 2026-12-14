
import { api } from './api';
import type {
  Complaint,
  ComplaintCategory,
  ComplaintStatus,
  Priority,
  SimilarityStatus,
} from '@/types';

type ComplaintRow = {
  id: string;
  code: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  location: string;
  priority: Priority;
  status: ComplaintStatus;
  submitted_by: string;
  created_at: string;
  upvotes: number;
  has_image?: boolean;
  ai_summary?: string | null;
  ai_priority_reason?: string | null;
  ai_priority?: Priority | null;

  // Assignment and resolution fields
  assigned_to?: string | null;
  department_id?: string | null;
  resolved_at?: string | null;
  resolution_summary?: string | null;

  // AI collective intelligence fields
  similarity_group?: string | null;
  similarity_status?: SimilarityStatus | null;
  similarity_reason?: string | null;

  complaint_history?: {
    id: string;
    created_at: string;
    action: string;
    remark: string | null;
    actor_id: string | null;
  }[];
};

function mapComplaint(row: ComplaintRow): Complaint {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    category: row.category,
    location: row.location,
    priority: row.priority,
    status: row.status,
    submittedBy: row.submitted_by,
    submittedDate: row.created_at,

    // Assignment information
    assignedTo: row.assigned_to ?? undefined,
    departmentId: row.department_id ?? undefined,

    // Resolution information
    resolvedAt: row.resolved_at ?? undefined,
    resolutionSummary: row.resolution_summary ?? undefined,

    // AI complaint classification
    aiSummary: row.ai_summary ?? undefined,
    aiPriorityReason: row.ai_priority_reason ?? undefined,
    aiPriority: row.ai_priority ?? undefined,

    // AI collective complaint intelligence
    similarityGroup: row.similarity_group ?? undefined,
    similarityStatus: row.similarity_status ?? 'unreviewed',
    similarityReason: row.similarity_reason ?? undefined,

    hasImage: row.has_image === true,
    upvotes: row.upvotes ?? 0,

    history: (row.complaint_history ?? []).map((entry) => ({
      id: entry.id,
      date: entry.created_at,
      actor: entry.actor_id ?? 'System',
      action: entry.action,
      remark: entry.remark ?? undefined,
    })),
  };
}

const COMPLAINT_SELECT = `
  id,
  code,
  title,
  description,
  category,
  location,
  priority,
  status,
  submitted_by,
  created_at,
  upvotes,
  has_image,
  assigned_to,
  department_id,
  resolved_at,
  resolution_summary,
  similarity_group,
  similarity_status,
  similarity_reason,
  ai_summary,
  ai_priority_reason,
  complaint_history (
    id,
    created_at,
    action,
    remark,
    actor_id
  )
`;

// ==========================================
// STUDENT COMPLAINTS
// ==========================================

export async function getStudentComplaints(
  studentId: string
): Promise<Complaint[]> {
  const { data, error } = await api
    .from('complaints')
    .select(COMPLAINT_SELECT)
    .eq('submitted_by', studentId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: ComplaintRow) =>
    mapComplaint(row as unknown as ComplaintRow)
  );
}

// ==========================================
// CREATE STUDENT COMPLAINT
// ==========================================

export async function createStudentComplaint(
  studentId: string,
  input: {
    title: string;
    description: string;
    category: ComplaintCategory;
    location: string;
    aiAnalysis?: ComplaintAIAnalysis | null;
  }
): Promise<Complaint> {
  const { data, error } = await api.rpc(
    'submit_student_complaint',
    {
      p_title: input.title.trim(),
      p_description: input.description.trim(),
      p_category: input.category,
      p_location: input.location,
      p_ai_category: input.aiAnalysis?.category ?? null,
      p_ai_summary: input.aiAnalysis?.summary ?? null,
      p_ai_priority: input.aiAnalysis?.priority ?? null,
      p_ai_priority_reason:
        input.aiAnalysis?.priorityReason ?? null,
    }
  );

  if (error) {
    throw new Error(error.message || 'Failed to submit complaint.');
  }

  const row = Array.isArray(data) ? data[0] : data;

  if (!row) {
    throw new Error('Complaint submission returned no data.');
  }

  return mapComplaint(row as unknown as ComplaintRow);
}

// ==========================================
// COMPLAINT EVIDENCE UPLOAD
// ==========================================

export async function uploadComplaintEvidence(
  studentId: string,
  complaintId: string,
  files: File[]
): Promise<void> {
  if (files.length === 0) return;

  const bucket = 'complaint-evidence';

  for (const file of files) {
    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

    const storagePath =
      `${studentId}/${complaintId}/${crypto.randomUUID()}-${safeFileName}`;

    const { error: uploadError } = await api.storage
      .from(bucket)
      .upload(storagePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      throw new Error(
        `Complaint was created, but evidence upload failed: ${uploadError.message}`
      );
    }

    const { error: metadataError } = await api
      .from('complaint_attachments')
      .insert({
        complaint_id: complaintId,
        uploaded_by: studentId,
        file_name: file.name,
        storage_path: storagePath,
        mime_type: file.type,
        size_bytes: file.size,
      });

    if (metadataError) {
      throw new Error(
        `Image uploaded, but attachment metadata could not be saved: ${metadataError.message}`
      );
    }
  }
}

// ==========================================
// AI COMPLAINT ANALYSIS — OpenRouter primary, Grok fallback
// ==========================================

export interface ComplaintAIAnalysis {
  category: ComplaintCategory;
  summary: string;
  priority: Priority;

  // AI complaint classification
  aiSummary?: string;
  aiPriorityReason?: string;

  priorityReason: string;
}

export async function analyzeComplaint(input: {
  title: string;
  description: string;
  category: ComplaintCategory;
  location: string;
}): Promise<ComplaintAIAnalysis> {
  const { data, error } = await api.functions.invoke(
    'classify-complaint',
    {
      body: input,
    }
  );

  if (error) {
    throw new Error(error.message || 'AI analysis failed.');
  }

  if (!data?.success || !data?.analysis) {
    throw new Error(data?.error || 'Invalid AI response.');
  }

  return data.analysis as ComplaintAIAnalysis;
}

// ==========================================
// UNION AND ADMIN COMPLAINTS
// ==========================================

export async function getUnionComplaints(): Promise<Complaint[]> {
  const { data, error } = await api
    .from('complaints')
    .select(COMPLAINT_SELECT)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: ComplaintRow) =>
    mapComplaint(row as unknown as ComplaintRow)
  );
}

// ==========================================
// UNION COMPLAINT VERIFICATION
// ==========================================

export async function reviewStudentComplaint(
  complaintId: string,
  decision: 'Verified' | 'Rejected',
  remark?: string
): Promise<void> {
  const { error } = await api.rpc(
    'review_student_complaint',
    {
      p_complaint_id: complaintId,
      p_decision: decision,
      p_remark: remark ?? null,
    }
  );

  if (error) {
    throw new Error(error.message || 'Unable to review complaint.');
  }
}

// ==========================================
// AI COLLECTIVE COMPLAINT GROUPING
// ==========================================

export interface SuggestedComplaintGroup {
  groupId: string;
  complaintIds: string[];
  reason: string;
  savedCount: number;
}

export async function suggestComplaintGroups(): Promise<
  SuggestedComplaintGroup[]
> {
  const { data, error } = await api.functions.invoke(
    'suggest-complaint-groups',
    {
      body: {},
    }
  );

  if (error) {
    throw new Error(error.message || 'AI grouping failed.');
  }

  if (!data?.success) {
    throw new Error(
      data?.error || 'Unable to suggest complaint groups.'
    );
  }

  return data.suggestedGroups ?? [];
}

// ==========================================
// UNION GROUP APPROVAL / REJECTION
// ==========================================

export async function reviewComplaintGroup(
  groupId: string,
  decision: 'approved' | 'rejected'
): Promise<number> {
  const { data, error } = await api.rpc(
    'review_complaint_group',
    {
      p_group_id: groupId,
      p_decision: decision,
    }
  );

  if (error) {
    throw new Error(error.message || 'Unable to review complaint group.');
  }

  return Number(data ?? 0);
}

// ==========================================
// RESOLUTION VERIFICATION
// ==========================================

export interface ResolutionVerification {
  id: string;
  complaint_id: string;
  submitted_by: string;
  verified_by: string | null;
  decision: 'pending' | 'verified' | 'rejected';
  verification_remark: string | null;
  resolution_summary: string | null;
  created_at: string;
  verified_at: string | null;
}

export async function getStudentResolutionVerifications(
  studentId: string
): Promise<ResolutionVerification[]> {
  // Keep the latest resolution response visible after a student has reviewed
  // it, while excluding stale pending rows for complaints that moved on.
  const { data: complaints, error: complaintsError } = await api
    .from('complaints')
    .select('id, status')
    .eq('submitted_by', studentId);

  if (complaintsError) throw complaintsError;

  const complaintStatuses = new Map<string, string>(
    (complaints ?? []).map((complaint: { id: string; status: string }) => [complaint.id, complaint.status] as const)
  );
  const complaintIds = Array.from(complaintStatuses.keys());

  if (complaintIds.length === 0) {
    return [];
  }

  // Fetch pending and completed review records for those complaints.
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
    .in('complaint_id', complaintIds)
    .order('created_at', { ascending: false });

  if (error) throw error;

  // A complaint should have one active review card even if legacy data contains
  // multiple pending verification rows for it. Keep its newest row.
  const newestByComplaint = new Map<string, ResolutionVerification>();
  for (const verification of (data ?? []) as ResolutionVerification[]) {
    const complaintStatus = complaintStatuses.get(verification.complaint_id);
    const stillAwaitingReview = complaintStatus === 'Pending Verification' && verification.decision === 'pending';
    const responseSubmitted = ['Resolved', 'In Progress'].includes(complaintStatus ?? '') && verification.decision !== 'pending';
    if (!stillAwaitingReview && !responseSubmitted) continue;
    if (!newestByComplaint.has(verification.complaint_id)) {
      newestByComplaint.set(verification.complaint_id, verification);
    }
  }

  return Array.from(newestByComplaint.values());
}

export async function reviewResolutionVerification(
  verificationId: string,
  decision: 'verified' | 'rejected',
  remark: string
): Promise<void> {
  const { error } = await api.rpc(
    'review_resolution_verification',
    {
      p_verification_id: verificationId,
      p_decision: decision,
      p_remark: remark.trim() || null,
    }
  );

  if (error) {
    throw new Error(
      error.message || 'Unable to review resolution.'
    );
  }
}
