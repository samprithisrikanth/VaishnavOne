
import { api } from './api';

import type {
  CreateGatePassInput,
  GatePassRequest,
  GatePassQrPayload,
  GatePassVerification,
  GatePassVerificationAction,
} from '@/modules/gate-pass/gate-pass.types';

// Safe columns only. Never expose qr_token_hash to the frontend.
const SAFE_REQUEST_COLUMNS = [
  'id',
  'student_id',
  'reason',
  'destination',
  'departure_at',
  'expected_return_at',
  'shift',
  'status',
  'reviewed_by',
  'reviewed_at',
  'review_comment',
  'entry_verified_at',
  'exit_verified_at',
  'return_verified_at',
  'qr_token_expires_at',
  'created_at',
  'updated_at',
].join(',');

// Create a new gate pass request (Student).
export async function createGatePass(
  input: CreateGatePassInput
): Promise<GatePassRequest> {
  const reason = input.reason.trim();
  const destination = input.destination.trim();
  const departure = new Date(input.departureAt);
  const expectedReturn = new Date(input.expectedReturnAt);
  if (!reason || !destination || !['shift_1', 'shift_2'].includes(input.shift)) throw new Error('Reason, destination and college shift are required.');
  if (Number.isNaN(departure.getTime()) || Number.isNaN(expectedReturn.getTime()) || departure <= new Date() || expectedReturn <= departure) {
    throw new Error('Departure must be in the future and expected return must be after departure.');
  }
  const { data, error } = await api.rpc('create_gate_pass_request', {
    p_reason: reason,
    p_destination: destination,
    p_departure_at: input.departureAt,
    p_expected_return_at: input.expectedReturnAt,
    p_shift: input.shift,
  });
  if (error) throw new Error(error.message || 'Unable to create gate pass.');
  return data as GatePassRequest;
}

// Get requests belonging to the logged-in student.
export async function getMyGatePasses(
  studentId: string
): Promise<GatePassRequest[]> {
  const { data, error } = await api
    .from('gate_pass_requests')
    .select(SAFE_REQUEST_COLUMNS)
    .eq('student_id', studentId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data ?? []) as unknown as GatePassRequest[];
}

// Get all requests visible to the current Staff/Admin/Union user.
// Supabase RLS determines which records are accessible.
export async function getGatePassRequests(): Promise<GatePassRequest[]> {
  const { data, error } = await api
    .from('gate_pass_requests')
    .select(SAFE_REQUEST_COLUMNS)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data ?? []) as unknown as GatePassRequest[];
}

// Get verification history for a gate pass.
export async function getGatePassVerifications(
  requestId: string
): Promise<GatePassVerification[]> {
  const { data, error } = await api
    .from('gate_pass_verifications')
    .select(
      'id,request_id,verified_by,action,verification_method,verification_note,verified_at'
    )
    .eq('request_id', requestId)
    .order('verified_at', { ascending: true });

  if (error) throw error;

  return (data ?? []) as GatePassVerification[];
}

// Staff/Admin approval or rejection.
// QR returned here is for the approver only; student QR is issued separately.
export async function reviewGatePass(
  requestId: string,
  decision: 'approved' | 'rejected',
  reviewComment = ''
): Promise<{
  request: GatePassRequest;
  qr: GatePassQrPayload | null;
}> {
  const { data, error } = await api.functions.invoke(
    'review-gate-pass',
    {
      body: {
        requestId,
        decision,
        reviewComment: reviewComment.trim(),
      },
    }
  );

  if (error) throw error;

  if (!data?.success) {
    throw new Error(data?.error ?? 'Unable to review gate pass.');
  }

  return {
    request: data.request as GatePassRequest,
    qr: (data.qr as GatePassQrPayload | null) ?? null,
  };
}

// Student requests or reissues their QR code after approval.
// Raw token is returned only to the authenticated owner.
export async function issueGatePassQr(
  requestId: string
): Promise<GatePassQrPayload> {
  const { data, error } = await api.functions.invoke(
    'issue-gate-pass-qr',
    {
      body: { requestId },
    }
  );

  if (error) throw error;

  if (!data?.success || !data?.qr) {
    throw new Error(data?.error ?? 'Unable to issue QR code.');
  }

  return data.qr as GatePassQrPayload;
}

// Verify entry or exit using the QR token.
// Only the deployed verify-gate-pass Edge Function performs this operation.
export async function verifyGatePass(
  requestId: string,
  token: string,
  action: GatePassVerificationAction,
  location?: { latitude: number; longitude: number }
) {
  if (!requestId || !token) {
    throw new Error('A valid gate pass QR code is required.');
  }

  const { data, error } = await api.functions.invoke(
    'verify-gate-pass',
    {
      body: {
        requestId,
        token,
        action,
        ...(location || {}),
      },
    }
  );

  if (error) throw error;

  if (!data?.success) {
    throw new Error(data?.error ?? 'Gate pass verification failed.');
  }

  return data;
}
