import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScanLine,
  CheckCircle2,
  XCircle,
  Camera,
  Loader2,
  Clock,
  LogIn,
  LogOut,
  UsersRound,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { api } from '@/lib/api';
import { PageHeader, StatCard } from '@/components/ui/StatCard';
import { VisitorManagement } from '@/modules/security/VisitorManagement';

interface ScanRecord {
  id: string;
  student_name: string;
  purpose: string;
  action?: 'exit' | 'return';
  scanned_at: string;
  result: 'success' | 'error';
  message: string;
}

interface GatePassHistoryRecord {
  id: string;
  student_name: string;
  roll_number: string;
  department: string;
  shift: string | null;
  departure_at: string;
  expected_return_at: string;
  exit_verified_at: string | null;
  return_verified_at: string | null;
  status: string;
}

export function SecurityDashboard() {
  const campusTimezone = import.meta.env.VITE_CAMPUS_TIMEZONE || 'Asia/Kolkata';
  const filterClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [scanned, setScanned] = useState(false);
  const [recentScans, setRecentScans] = useState<ScanRecord[]>([]);
  const [todayCount, setTodayCount] = useState(0);
  const [verificationAction, setVerificationAction] = useState<'exit' | 'return'>('exit');
  const [gatePassHistory, setGatePassHistory] = useState<GatePassHistoryRecord[]>([]);
  const [historyDate, setHistoryDate] = useState('');
  const [historyStudent, setHistoryStudent] = useState('');
  const [historyStatus, setHistoryStatus] = useState('all');
  const [activeModule, setActiveModule] = useState<'gate-pass' | 'visitors'>('visitors');

  const loadGatePassHistory = useCallback(async () => {
    const result = await api.functions.invoke('gate-pass-history') as { data?: { success?: boolean; records?: GatePassHistoryRecord[] }; error?: { message?: string } | null };
    if (result.error) throw new Error(result.error.message || 'Unable to load gate pass history.');
    if (result.data?.success) setGatePassHistory(result.data.records || []);
  }, []);

  useEffect(() => {
    let active = true;
    void loadGatePassHistory().catch((historyError: unknown) => {
      if (active) setError(historyError instanceof Error ? historyError.message : 'Unable to load gate pass history.');
    });
    return () => { active = false; };
  }, [loadGatePassHistory]);

  const filteredHistory = gatePassHistory.filter((record) => {
    const search = historyStudent.trim().toLowerCase();
    const matchesStudent = !search || `${record.student_name} ${record.roll_number}`.toLowerCase().includes(search);
    const localDate = record.departure_at ? new Date(record.departure_at).toLocaleDateString('en-CA', { timeZone: campusTimezone }) : '';
    return matchesStudent && (!historyDate || localDate === historyDate) && (historyStatus === 'all' || record.status === historyStatus);
  });

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);

  function addScanRecord(record: Omit<ScanRecord, 'id'>) {
    setRecentScans((prev) =>
      [{ ...record, action: record.action ?? verificationAction, id: Date.now().toString() }, ...prev].slice(0, 20)
    );
    if (record.result === 'success') {
      setTodayCount((n) => n + 1);
    }
  }

  async function startScanner() {
    setStarting(true);
    setError('');
    setMessage('');
    setScanned(false);
    processingRef.current = false;

    const scannerId = 'security-qr-reader';
    try {
      const scanner = new Html5Qrcode(scannerId);
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 260 }, aspectRatio: 1 },
        async (decodedText) => {
          if (processingRef.current) return;
          processingRef.current = true;

          await scanner.stop().catch(() => undefined);
          setScanning(false);
          setMessage('Verifying gate pass...');

          try {
            let payload: { type?: string; requestId?: string; token?: string };
            try {
              payload = JSON.parse(decodedText) as typeof payload;
            } catch {
              throw new Error('Invalid QR code format.');
            }

            if (payload.type !== 'gate_pass' || !payload.requestId || !payload.token) {
              throw new Error('This is not a valid gate pass QR code.');
            }

            const { data, error: fnErr } = await api.functions.invoke(
              'verify-gate-pass',
              { body: { token: payload.token, action: verificationAction } }
            );

            if (fnErr) throw fnErr;
            if (!data?.success) {
              throw new Error(data?.error ?? 'Gate pass verification failed.');
            }

            const msg = `Gate pass verified for ${data.studentName ?? 'student'}. Purpose: ${data.purpose ?? '—'}.`;
            setMessage(msg);
            setScanned(true);
            addScanRecord({
              student_name: data.studentName ?? 'Unknown',
              action: verificationAction,
              purpose: data.purpose ?? '—',
              scanned_at: new Date().toISOString(),
              result: 'success',
              message: msg,
            });
            void loadGatePassHistory().catch(() => undefined);
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'Verification failed.';
            setError(msg);
            setScanned(true);
            addScanRecord({
              student_name: '—',
              purpose: '—',
              scanned_at: new Date().toISOString(),
              result: 'error',
              message: msg,
            });
            void loadGatePassHistory().catch(() => undefined);
          }
        },
        () => undefined
      );

      setScanning(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to start camera. Check camera permissions.'
      );
    } finally {
      setStarting(false);
    }
  }

  async function stopScanner() {
    const scanner = scannerRef.current;
    if (scanner?.isScanning) {
      await scanner.stop().catch(() => undefined);
    }
    setScanning(false);
    setScanned(false);
    setMessage('');
    setError('');
    processingRef.current = false;
  }

  async function restartScanner() {
    setScanned(false);
    setMessage('');
    setError('');
    processingRef.current = false;

    const scanner = scannerRef.current;
    if (!scanner) return;

    try {
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 260 }, aspectRatio: 1 },
        async (decodedText) => {
          if (processingRef.current) return;
          processingRef.current = true;

          await scanner.stop().catch(() => undefined);
          setScanning(false);
          setMessage('Verifying gate pass...');

          try {
            let payload: { type?: string; requestId?: string; token?: string };
            try {
              payload = JSON.parse(decodedText) as typeof payload;
            } catch {
              throw new Error('Invalid QR code format.');
            }

            if (payload.type !== 'gate_pass' || !payload.requestId || !payload.token) {
              throw new Error('This is not a valid gate pass QR code.');
            }

            const { data, error: fnErr } = await api.functions.invoke(
              'verify-gate-pass',
              { body: { token: payload.token, action: verificationAction } }
            );

            if (fnErr) throw fnErr;
            if (!data?.success) {
              throw new Error(data?.error ?? 'Gate pass verification failed.');
            }

            const msg = `Gate pass verified for ${data.studentName ?? 'student'}. Purpose: ${data.purpose ?? '—'}.`;
            setMessage(msg);
            setScanned(true);
            addScanRecord({
              student_name: data.studentName ?? 'Unknown',
              purpose: data.purpose ?? '—',
              scanned_at: new Date().toISOString(),
              result: 'success',
              message: msg,
            });
            void loadGatePassHistory().catch(() => undefined);
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'Verification failed.';
            setError(msg);
            setScanned(true);
            addScanRecord({
              student_name: '—',
              purpose: '—',
              scanned_at: new Date().toISOString(),
              result: 'error',
              message: msg,
            });
          }
        },
        () => undefined
      );

      setScanning(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to restart camera.'
      );
    }
  }

  // Clean up scanner on unmount
  useEffect(() => {
    return () => {
      const scanner = scannerRef.current;
      if (scanner?.isScanning) {
        void scanner.stop().catch(() => undefined);
      }
    };
  }, []);

  return (
    <div className="space-y-6">
      <nav aria-label="Security modules" className="flex flex-wrap gap-2 rounded-2xl border border-violet-100 bg-white p-2">
        <button type="button" onClick={() => setActiveModule('gate-pass')} aria-pressed={activeModule === 'gate-pass'} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeModule === 'gate-pass' ? 'bg-violet-700 text-white' : 'text-violet-800 hover:bg-violet-50'}`}><span className="inline-flex items-center gap-2"><ScanLine size={16}/>Gate Pass</span></button>
        <button type="button" onClick={() => { if (scanning) void stopScanner(); setActiveModule('visitors'); }} aria-pressed={activeModule === 'visitors'} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${activeModule === 'visitors' ? 'bg-violet-700 text-white' : 'text-violet-800 hover:bg-violet-50'}`}><span className="inline-flex items-center gap-2"><UsersRound size={16}/>Visitors</span></button>
      </nav>
      {activeModule === 'visitors' ? <VisitorManagement /> : <>
      <PageHeader
        title="Gate Pass Scanner"
        subtitle="Scan student QR codes to verify gate pass approval at entry/exit points."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Scans Today"
          value={todayCount}
          icon={ScanLine}
          iconColor="text-brand-600"
          subtitle="Successful verifications"
        />
        <StatCard
          label="Scanner Status"
          value={scanning ? 'Active' : 'Idle'}
          icon={Camera}
          iconColor={scanning ? 'text-emerald-600' : 'text-slate-400'}
          subtitle={scanning ? 'Camera running' : 'Press Start to begin'}
        />
        <StatCard
          label="Recent Errors"
          value={recentScans.filter((s) => s.result === 'error').length}
          icon={XCircle}
          iconColor="text-red-500"
          subtitle="In this session"
        />
      </div>

      <section className="card space-y-4 p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Gatepass History</h2>
          <p className="mt-1 text-sm text-slate-500">Historical gatepass approvals and verified campus movements. View only.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <input type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)} aria-label="Filter gatepass history by date" className={filterClass} />
          <input type="search" value={historyStudent} onChange={(event) => setHistoryStudent(event.target.value)} placeholder="Search student or roll number" aria-label="Filter gatepass history by student" className={filterClass} />
          <select value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value)} aria-label="Filter gatepass history by status" className={filterClass}>
            <option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option>
          </select>
        </div>
        {filteredHistory.length ? <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-[1120px] w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">Student</th><th className="px-3 py-3">Department / Shift</th><th className="px-3 py-3">Gatepass date</th><th className="px-3 py-3">Approved exit</th><th className="px-3 py-3">Approved return</th><th className="px-3 py-3">Exit scanned</th><th className="px-3 py-3">Return scanned</th><th className="px-3 py-3">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{filteredHistory.map((record) => <tr key={record.id} className="align-top"><td className="px-3 py-3"><span className="font-medium text-slate-900">{record.student_name}</span><span className="mt-1 block text-xs text-slate-500">{record.roll_number || 'Roll number unavailable'}</span></td><td className="px-3 py-3">{record.department}<span className="mt-1 block text-xs text-slate-500">{record.shift === 'shift_1' ? 'Shift 1 · Morning' : record.shift === 'shift_2' ? 'Shift 2 · Evening' : 'Shift not recorded'}</span></td><td className="px-3 py-3">{new Date(record.departure_at).toLocaleDateString('en-IN', { timeZone: campusTimezone })}</td><td className="px-3 py-3">{new Date(record.departure_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: campusTimezone })}</td><td className="px-3 py-3">{new Date(record.expected_return_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short', timeZone: campusTimezone })}</td><td className="px-3 py-3">{record.exit_verified_at ? new Date(record.exit_verified_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short', timeZone: campusTimezone }) : 'Not scanned'}</td><td className="px-3 py-3">{record.return_verified_at ? new Date(record.return_verified_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short', timeZone: campusTimezone }) : 'Not scanned'}</td><td className="px-3 py-3 capitalize">{record.status}</td></tr>)}</tbody>
          </table>
        </div> : <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No gatepass history matches these filters.</p>}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Scanner */}
        <div className="card p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">QR Scanner</h2>
              <p className="mt-1 text-xs text-slate-500">Choose the movement to record before scanning.</p>
            </div>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Gate pass movement">
              <button
                type="button"
                onClick={() => setVerificationAction('exit')}
                disabled={scanning || starting}
                aria-pressed={verificationAction === 'exit'}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${verificationAction === 'exit' ? 'border-brand-300 bg-brand-50 text-brand-800 ring-1 ring-brand-200' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
              >
                <LogOut className="h-4 w-4" />
                Campus exit
              </button>
              <button
                type="button"
                onClick={() => setVerificationAction('return')}
                disabled={scanning || starting}
                aria-pressed={verificationAction === 'return'}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${verificationAction === 'return' ? 'border-brand-300 bg-brand-50 text-brand-800 ring-1 ring-brand-200' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
              >
                <LogIn className="h-4 w-4" />
                Return to campus
              </button>
            </div>
          </div>

          <div
            id="security-qr-reader"
            className="w-full overflow-hidden rounded-xl bg-slate-100"
          />

          {!scanning && !starting && (
            <div className="mt-4 flex flex-col items-center gap-3 py-4 text-center">
              <ScanLine className="h-10 w-10 text-slate-300" />
              <p className="text-sm text-slate-500">
                Press "Start Scanner" to activate the camera.
              </p>
            </div>
          )}

          {starting && (
            <div className="mt-3 flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Starting camera...
            </div>
          )}

          {message && !error && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              {message}
            </div>
          )}

          {error && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <XCircle className="h-5 w-5 shrink-0" />
              {error}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {!scanning ? (
              <button
                type="button"
                onClick={() => void startScanner()}
                disabled={starting}
                className="btn-primary"
              >
                {starting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                Start Scanner
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void stopScanner()}
                className="btn-secondary"
              >
                <XCircle className="h-4 w-4" />
                Stop Scanner
              </button>
            )}

            {scanned && (
              <button
                type="button"
                onClick={() => void restartScanner()}
                className="btn-primary"
              >
                <Camera className="h-4 w-4" />
                Scan Next
              </button>
            )}
          </div>
        </div>

        {/* Recent scans log */}
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Scans
            </h2>
            {recentScans.length > 0 && (
              <button
                type="button"
                onClick={() => setRecentScans([])}
                className="text-xs text-slate-400 hover:text-slate-600"
              >
                Clear
              </button>
            )}
          </div>

          {recentScans.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <Clock className="mb-2 h-9 w-9 text-slate-300" />
              <p className="text-sm text-slate-500">No scans yet this session.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {recentScans.map((s) => (
                <div
                  key={s.id}
                  className={`flex items-start gap-3 rounded-lg p-3 ${
                    s.result === 'success'
                      ? 'bg-emerald-50'
                      : 'bg-red-50'
                  }`}
                >
                  {s.result === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {s.student_name}
                    </p>
                    <p className="text-xs font-semibold text-brand-700">
                      {s.action === 'exit' ? 'Campus exit' : 'Return to campus'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {s.purpose} ·{' '}
                      {new Date(s.scanned_at).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    {s.result === 'error' && (
                      <p className="text-xs text-red-600">{s.message}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </>}
    </div>
  );
}
