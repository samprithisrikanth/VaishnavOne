
export type GatePassStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'completed';

export type GatePassVerificationAction = 'entry' | 'exit' | 'return';

export interface GatePassRequest {
  id: string;
  student_name?: string;
  student_id: string;
  reason: string;
  destination: string;
  departure_at: string;
  expected_return_at: string;
  shift?: 'shift_1' | 'shift_2' | null;
  status: GatePassStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_comment: string | null;
  entry_verified_at: string | null;
  exit_verified_at: string | null;
  return_verified_at?: string | null;
  qr_token_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateGatePassInput {
  reason: string;
  destination: string;
  departureAt: string;
  expectedReturnAt: string;
  shift: 'shift_1' | 'shift_2';
}

export interface GatePassQrPayload {
  requestId: string;
  token: string;
  expiresAt: string;
}

export interface GatePassVerification {
  id: string;
  request_id: string;
  verified_by: string;
  action: GatePassVerificationAction;
  verification_method: 'qr' | 'qr+geofence' | 'manual';
  verification_note: string | null;
  verified_at: string;
}
