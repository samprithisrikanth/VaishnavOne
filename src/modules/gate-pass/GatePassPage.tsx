import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import * as QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import {
  CheckCircle2,
  XCircle,
  Clock,
  QrCode,
  RefreshCw,
  MapPin,
  Calendar,
  ShieldCheck,
  ScanLine,
  Loader2,
  AlertCircle,
} from 'lucide-react';

import type { Role } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/lib/toast';

import {
  createGatePass,
  getMyGatePasses,
  getGatePassRequests,
  reviewGatePass,
  issueGatePassQr,
  verifyGatePass,
} from '@/lib/gatePass';

import type {
  GatePassRequest,
  GatePassQrPayload,
  GatePassVerificationAction,
} from './gate-pass.types';

interface Props {
  userId: string;
  userName?: string;
  userShift?: 'shift_1' | 'shift_2';
  role: Role;
}

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50';

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-800',
    approved: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
    cancelled: 'bg-slate-100 text-slate-700',
    completed: 'bg-brand-100 text-brand-800',
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
        styles[status] ?? 'bg-slate-100 text-slate-700'
      }`}
    >
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function QRDisplay({
  qr,
  onClose,
}: {
  qr: GatePassQrPayload;
  onClose: () => void;
}) {
  const [image, setImage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    QRCode.toDataURL(
      JSON.stringify({
        type: 'gate_pass',
        requestId: qr.requestId,
        token: qr.token,
      }),
      {
        width: 300,
        margin: 2,
        errorCorrectionLevel: 'H',
      }
    )
      .then((url) => {
        if (active) setImage(url);
      })
      .catch(() => {
        if (active) setError('Unable to generate QR code.');
      });

    return () => {
      active = false;
    };
  }, [qr]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Your Gate Pass QR
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg px-3 py-1 text-slate-500 hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        <div className="flex flex-col items-center">
          {image ? (
            <img
              src={image}
              alt="Gate pass QR code"
              className="h-64 w-64 rounded-lg border p-2"
            />
          ) : error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : (
            <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
          )}

          <p className="mt-4 text-center text-sm text-slate-600">
            Show this QR code to the gate staff for verification.
          </p>

          <p className="mt-2 text-center text-xs text-slate-500">
            Valid until {formatDate(qr.expiresAt)}
          </p>

          <button
            onClick={() => {
              if (!image) return;

              const link = document.createElement('a');
              link.href = image;
              link.download = `gate-pass-${qr.requestId}.png`;
              link.click();
            }}
            disabled={!image}
            className={`${buttonClass} mt-5 w-full bg-brand-600 text-white hover:bg-brand-700`}
          >
            Download QR
          </button>
        </div>
      </div>
    </div>
  );
}

export 
function GatePassScanner({
  onScan,
}: {
  onScan: (requestId: string, token: string) => Promise<void>;
}) {
  const generatedId = useId();
  const elementId = `gate-pass-scanner-${generatedId.replace(/:/g, '')}`;

  const [scannerError, setScannerError] = useState('');
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [processing, setProcessing] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);
  const onScanRef = useRef(onScan);

  // Always use the latest verification callback.
  onScanRef.current = onScan;

  const stopCamera = useCallback(async () => {
    const scanner = scannerRef.current;

    if (!scanner) {
      setRunning(false);
      return;
    }

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }

      scanner.clear();
    } catch {
      // Ignore cleanup errors when the camera is already stopped.
    } finally {
      scannerRef.current = null;
      setRunning(false);
    }
  }, []);

  const startCamera = async () => {
    if (scannerRef.current || starting) return;

    setScannerError('');
    setStarting(true);

    const scanner = new Html5Qrcode(elementId);
    scannerRef.current = scanner;

    try {
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1,
        },
        (decodedText) => {
          if (processingRef.current) return;

          processingRef.current = true;
          setProcessing(true);
          setScannerError('');

          void (async () => {
            try {
              const payload = JSON.parse(decodedText);

              if (!payload.requestId || !payload.token) {
                throw new Error('Invalid gate pass QR format.');
              }

              await onScanRef.current(
                payload.requestId,
                payload.token
              );

              // Stop camera only after successful verification.
              await stopCamera();
            } catch (error) {
              setScannerError(
                error instanceof Error
                  ? error.message
                  : 'Unable to process QR code.'
              );
            } finally {
              processingRef.current = false;
              setProcessing(false);
            }
          })();
        },
        () => undefined
      );

      setRunning(true);
    } catch (error) {
      scannerRef.current = null;

      try {
        if (scanner.isScanning) {
          await scanner.stop();
        }
        scanner.clear();
      } catch {
        // Ignore camera cleanup errors.
      }

      setScannerError(
        error instanceof Error
          ? error.message
          : 'Camera access failed. Check camera permissions.'
      );
    } finally {
      setStarting(false);
    }
  };

  // Release the camera when leaving the page.
  useEffect(() => {
    return () => {
      const scanner = scannerRef.current;
      scannerRef.current = null;

      if (!scanner) return;

      if (scanner.isScanning) {
        void scanner.stop().then(() => {
          scanner.clear();
        }).catch(() => undefined);
      } else {
        try {
          scanner.clear();
        } catch {
          // Ignore cleanup errors.
        }
      }
    };
  }, []);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center gap-2">
        <ScanLine className="h-5 w-5 text-brand-600" />
        <h3 className="font-semibold text-slate-900">
          Gate Pass Scanner
        </h3>
      </div>

      <div
        id={elementId}
        className="min-h-64 overflow-hidden rounded-lg bg-slate-50"
      />

      <div className="mt-4 flex flex-wrap gap-3">
        {!running ? (
          <button
            type="button"
            onClick={startCamera}
            disabled={starting || processing}
            className={`${buttonClass} bg-brand-600 text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {starting ? 'Starting Camera...' : 'Start Camera'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void stopCamera()}
            disabled={processing}
            className={`${buttonClass} bg-red-600 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Stop Camera
          </button>
        )}
      </div>

      {running && (
        <p className="mt-3 text-sm text-green-700">
          Camera is active. Position the QR code inside the scanning area.
        </p>
      )}

      {!running && !starting && (
        <p className="mt-3 text-sm text-slate-500">
          Camera is off. Click Start Camera when you are ready to scan.
        </p>
      )}

      {processing && (
        <p className="mt-2 flex items-center gap-2 text-sm text-brand-600">
          <Loader2 className="h-4 w-4 animate-spin" />
          Verifying gate pass...
        </p>
      )}

      {scannerError && (
        <p className="mt-3 flex items-start gap-2 text-sm text-red-600">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {scannerError}
        </p>
      )}

      <p className="mt-3 text-xs text-slate-500">
        Camera access requires HTTPS or localhost. Allow camera permission
        when prompted.
      </p>
    </div>
  );
}

export function GatePassPage({
  userId,
  userShift,
  role,
}: Props) {
  const isStudent = role === 'student';
  const isStaffReadOnly = role === 'staff';
  const canReview = role === 'campus_admin' || role === 'super_admin' || role === 'hod';
  const canVerify = role === 'security' || role === 'campus_admin' || role === 'super_admin';
  const isUnion = false; // union role removed — kept as false to avoid breaking existing code

  const [requests, setRequests] = useState<GatePassRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [reason, setReason] = useState('');
  const [destination, setDestination] = useState('');
  const [departureAt, setDepartureAt] = useState('');
  const [expectedReturnAt, setExpectedReturnAt] = useState('');
  const [shift, setShift] = useState<'shift_1' | 'shift_2' | ''>(userShift || '');

  useEffect(() => {
    if (userShift && !shift) setShift(userShift);
  }, [userShift, shift]);

  const [activeQr, setActiveQr] =
    useState<GatePassQrPayload | null>(null);

  const [selectedAction, setSelectedAction] =
    useState<GatePassVerificationAction>('exit');

  const [reviewingId, setReviewingId] = useState('');
  const [reviewDialog, setReviewDialog] = useState<{id:string;decision:'approved'|'rejected'}|null>(null);
  const [reviewComment, setReviewComment] = useState('');

  const refreshRequests = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const data = isStudent
        ? await getMyGatePasses(userId)
        : await getGatePassRequests();

      setRequests(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load gate pass requests.'
      );
    } finally {
      setLoading(false);
    }
  }, [isStudent, userId]);

  useEffect(() => {
    void refreshRequests();
  }, [refreshRequests]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      await createGatePass(
        {
          reason,
          destination,
          departureAt,
          expectedReturnAt,
          shift: shift as 'shift_1' | 'shift_2',
        }
      );

      setReason('');
      setDestination('');
      setDepartureAt('');
      setExpectedReturnAt('');
      setShift(userShift || '');

      setSuccess('Gate pass request submitted successfully.');
      toast('Gate pass request submitted successfully.','success');
      await refreshRequests();
    } catch (err) {
      const message=err instanceof Error?err.message:'Unable to submit request.';
      setError(message); toast(message,'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = (
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    setReviewComment('');
    setError('');
    setReviewDialog({ id: requestId, decision });
  };

  const confirmReview = async () => {
    if (!reviewDialog) return;
    if (reviewDialog.decision === 'rejected' && !reviewComment.trim()) {
      setError('A rejection reason is required.');
      return;
    }
    setReviewingId(reviewDialog.id); setError(''); setSuccess('');
    try {
      await reviewGatePass(reviewDialog.id, reviewDialog.decision, reviewComment);
      const message = reviewDialog.decision === 'approved' ? 'Gate pass approved. The student can now generate their QR code.' : 'Gate pass rejected.';
      setSuccess(message); toast(message,'success'); setReviewDialog(null); await refreshRequests();
    } catch(err) {
      const message=err instanceof Error?err.message:'Unable to review request.';
      setError(message); toast(message,'error');
    } finally { setReviewingId(''); }
  };

  const handleIssueQr = async (requestId: string) => {
    setError('');

    try {
      const qr = await issueGatePassQr(requestId);
      setActiveQr(qr);
      await refreshRequests();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to issue QR code.'
      );
    }
  };

  const handleScan = useCallback(
    async (requestId: string, token: string) => {
      setError('');
      setSuccess('');

      let location: { latitude: number; longitude: number } | undefined;
      if (navigator.geolocation) {
        try {
          const position = await new Promise<GeolocationPosition>((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 })
          );
          location = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        } catch {
          // The backend enforces GPS only when campus geofence coordinates are configured.
        }
      }
      const result = await verifyGatePass(requestId, token, selectedAction, location);

      setSuccess(result.message ?? 'Verification successful.');
      await refreshRequests();
    },
    [selectedAction, refreshRequests]
  );

  const pendingCount = requests.filter(
    (request) => request.status === 'pending'
  ).length;

  const approvedCount = requests.filter(
    (request) => request.status === 'approved'
  ).length;

  const completedCount = requests.filter(
    (request) => request.status === 'completed'
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-7 w-7 text-brand-700" />
            <h1 className="text-2xl font-bold text-slate-900">
              {isStaffReadOnly ? 'Department Gate Pass History' : 'Gate Pass Management'}
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {isStaffReadOnly ? 'View gate pass requests submitted by students in your department.' : 'Manage campus exit requests and QR-based verification.'}
          </p>
        </div>

        <button
          onClick={() => void refreshRequests()}
          disabled={loading}
          className={`${buttonClass} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
          />
          Refresh
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      {/* Summary */}
      {!isStaffReadOnly && <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          label="Pending Requests"
          value={pendingCount}
          icon={<Clock className="h-5 w-5" />}
          color="amber"
        />
        <SummaryCard
          label="Approved Passes"
          value={approvedCount}
          icon={<CheckCircle2 className="h-5 w-5" />}
          color="green"
        />
        <SummaryCard
          label="Completed Passes"
          value={completedCount}
          icon={<ShieldCheck className="h-5 w-5" />}
          color="brand"
        />
      </div>}

      {/* Student request form */}
      {isStudent && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">
            Request a Gate Pass
          </h2>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">College shift</label>
              <select required value={shift} onChange={(event) => setShift(event.target.value as 'shift_1' | 'shift_2' | '')} className={inputClass}>
                <option value="">Select your shift</option>
                <option value="shift_1">Shift 1 – Morning Batch (08:20 AM–01:00 PM)</option>
                <option value="shift_2">Shift 2 – Evening Batch (01:20 PM–05:30 PM)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Reason for leaving
              </label>
              <textarea
                required
                minLength={3}
                maxLength={500}
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Explain why you need to leave campus..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Destination
              </label>
              <input
                required
                maxLength={200}
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                placeholder="Enter your destination"
                className={inputClass}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Departure date and time
                </label>
                <input
                  type="datetime-local"
                  required
                  min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                    .toISOString()
                    .slice(0, 16)}
                  value={departureAt}
                  onChange={(event) => setDepartureAt(event.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Expected return date and time
                </label>
                <input
                  type="datetime-local"
                  required
                  min={departureAt || undefined}
                  value={expectedReturnAt}
                  onChange={(event) => setExpectedReturnAt(event.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`${buttonClass} bg-brand-600 text-white hover:bg-brand-700`}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Calendar className="h-4 w-4" />
              )}
              Submit Request
            </button>
          </form>
        </section>
      )}

      {/* Staff/Admin QR scanner */}
      {canVerify && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">
            QR Verification
          </h2>

          <div className="mb-4 flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedAction('exit')}
              className={`${buttonClass} ${
                selectedAction === 'exit'
                  ? 'bg-brand-600 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              Verify Campus Exit
            </button>

            <button
              onClick={() => setSelectedAction('return')}
              className={`${buttonClass} ${
                selectedAction === 'return'
                  ? 'bg-brand-600 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              Verify Campus Return
            </button>
          </div>

          <GatePassScanner onScan={handleScan} />
        </section>
      )}

      {/* Requests */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">
            {isStudent ? 'My Gate Pass Requests' : isStaffReadOnly ? 'Department requests' : 'Gate Pass Requests'}
          </h2>

          {isUnion && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Read-only access
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-10">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
            <span className="ml-2 text-sm text-slate-500">
              Loading requests...
            </span>
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <QrCode className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <h3 className="font-semibold text-slate-700">
              No gate pass requests found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {isStudent
                ? 'Submit a request using the form above.'
                : 'New requests will appear here.'}
            </p>
          </div>
        ) : isStaffReadOnly ? (
          <div className="overflow-x-auto rounded-xl border border-violet-200 bg-white shadow-sm">
            <table className="w-full min-w-[680px] table-fixed border-collapse text-left">
              <thead><tr className="bg-violet-50 text-xs font-semibold uppercase tracking-wide text-violet-900"><th className="w-[20%] border-b border-violet-100 px-4 py-3">Student</th><th className="w-[26%] border-b border-violet-100 px-4 py-3">Reason for leaving</th><th className="w-[16%] border-b border-violet-100 px-4 py-3">Status</th><th className="w-[23%] border-b border-violet-100 px-4 py-3">Time</th><th className="w-[15%] border-b border-violet-100 px-4 py-3">Venue</th></tr></thead>
              <tbody className="divide-y divide-violet-100">{requests.map((request) => <tr key={request.id} className="transition hover:bg-violet-50/50"><td className="px-4 py-3 text-sm font-medium text-slate-900">{request.student_name || 'Student'}</td><td className="px-4 py-3 text-sm text-slate-700">{request.reason}</td><td className="px-4 py-3"><StatusBadge status={request.status}/></td><td className="px-4 py-3 text-sm text-slate-600">{formatDate(request.departure_at)}<span className="block text-xs text-slate-400">Return by {formatDate(request.expected_return_at)}</span></td><td className="px-4 py-3 text-sm text-slate-700">{request.destination}</td></tr>)}</tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-4">
            {requests.map((request) => (
              <RequestCard
                key={request.id}
                request={request}
                isStudent={isStudent}
                canReview={canReview}
                isUnion={isUnion}
                reviewing={reviewingId === request.id}
                onReview={handleReview}
                onIssueQr={handleIssueQr}
              />
            ))}
          </div>
        )}
      </section>

      {activeQr && (
        <QRDisplay
          qr={activeQr}
          onClose={() => setActiveQr(null)}
        />
      )}
      <Modal open={!!reviewDialog} title={reviewDialog?.decision === 'rejected' ? 'Reject gate pass request' : 'Approve gate pass request'} onClose={() => setReviewDialog(null)} size="md">
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{reviewDialog?.decision === 'rejected' ? 'Enter the reason for rejection. This will be visible to the student.' : 'Add an optional approval comment for the student.'}</p>
          <textarea className="input min-h-24" value={reviewComment} onChange={e=>setReviewComment(e.target.value)} placeholder={reviewDialog?.decision === 'rejected' ? 'Reason for rejection (required)' : 'Optional comment'} />
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={()=>setReviewDialog(null)}>Cancel</button>
            <button className="btn-primary" disabled={!!reviewingId || (reviewDialog?.decision==='rejected'&&!reviewComment.trim())} onClick={()=>void confirmReview()}>{reviewingId?'Saving...':reviewDialog?.decision==='rejected'?'Confirm rejection':'Confirm approval'}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  color: 'amber' | 'green' | 'brand';
}) {
  const colors = {
    amber: 'bg-amber-50 text-amber-700',
    green: 'bg-green-50 text-green-700',
    brand: 'bg-brand-50 text-brand-700',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <span className={`rounded-lg p-2 ${colors[color]}`}>
          {icon}
        </span>
      </div>
      <p className="mt-3 text-3xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

function RequestCard({
  request,
  isStudent,
  canReview,
  isUnion,
  reviewing,
  onReview,
  onIssueQr,
}: {
  request: GatePassRequest;
  isStudent: boolean;
  canReview: boolean;
  isUnion: boolean;
  reviewing: boolean;
  onReview: (
    id: string,
    decision: 'approved' | 'rejected'
  ) => void;
  onIssueQr: (id: string) => void;
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-slate-900">
              {request.destination}
            </h3>
            <StatusBadge status={request.status} />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Request ID: {request.id}
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div className="flex items-start gap-2 text-slate-600">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div>
            <p className="text-xs text-slate-400">Reason</p>
            <p>{request.reason}</p>
          </div>
        </div>

        <div className="flex items-start gap-2 text-slate-600">
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div>
            <p className="text-xs text-slate-400">Departure</p>
            <p>{formatDate(request.departure_at)}</p>
          </div>
        </div>

        <div className="flex items-start gap-2 text-slate-600">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div>
            <p className="text-xs text-slate-400">Expected Return</p>
            <p>{formatDate(request.expected_return_at)}</p>
          </div>
        </div>

        <div className="flex items-start gap-2 text-slate-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div>
            <p className="text-xs text-slate-400">Entry / Exit</p>
            <p>
              {request.exit_verified_at ? 'Campus exit verified' : 'Campus exit pending'}
              {' / '}
              {request.return_verified_at ? 'Campus return verified' : 'Campus return pending'}
            </p>
          </div>
        </div>
      </div>

      {request.review_comment && (
        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          <strong>Review comment:</strong> {request.review_comment}
        </div>
      )}

      {canReview && request.status === 'pending' && (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button
            disabled={reviewing}
            onClick={() => onReview(request.id, 'approved')}
            className={`${buttonClass} bg-green-600 text-white hover:bg-green-700`}
          >
            <CheckCircle2 className="h-4 w-4" />
            Approve
          </button>

          <button
            disabled={reviewing}
            onClick={() => onReview(request.id, 'rejected')}
            className={`${buttonClass} bg-red-600 text-white hover:bg-red-700`}
          >
            <XCircle className="h-4 w-4" />
            Reject
          </button>
        </div>
      )}

      {isStudent && request.status === 'approved' && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <button
            onClick={() => onIssueQr(request.id)}
            className={`${buttonClass} bg-brand-600 text-white hover:bg-brand-700`}
          >
            <QrCode className="h-4 w-4" />
            Generate / Reissue QR
          </button>
          <p className="mt-2 text-xs text-slate-500">
            Generating a new QR invalidates the previous QR code.
          </p>
        </div>
      )}

      {isUnion && (
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-400">
          View-only record. No actions are available for Union users.
        </p>
      )}

      {request.status === 'completed' && (
        <p className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-sm font-medium text-green-700">
          <CheckCircle2 className="h-4 w-4" />
          Gate pass completed successfully.
        </p>
      )}
    </article>
  );
}

