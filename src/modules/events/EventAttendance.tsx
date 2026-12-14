
import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import QRCode from 'qrcode';
import { api } from '@/lib/api';
import { Camera, CheckCircle2, Clock, Loader2, QrCode, XCircle } from 'lucide-react';

interface StudentAttendanceQRProps {
  registrationId: string;
}

interface ScannerProps {
  eventId: string;
  eventTitle: string;
  onClose: () => void;
}

export function StudentAttendanceQR({
  registrationId,
}: StudentAttendanceQRProps) {
  const [image, setImage] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function generateQR() {
    setLoading(true);
    setError('');
    setImage('');

    try {
      const { data, error: functionError } =
        await api.functions.invoke('event-attendance', {
          body: {
            action: 'issue',
            registrationId,
          },
        });

      if (functionError) throw functionError;
      if (!data?.success || !data?.qr?.token) {
        throw new Error(data?.error ?? 'Unable to generate QR code.');
      }

      const payload = JSON.stringify({
        token: data.qr.token,
      });

      const qrImage = await QRCode.toDataURL(payload, {
        width: 280,
        margin: 2,
        errorCorrectionLevel: 'M',
      });

      setImage(qrImage);
      setExpiresAt(data.qr.expiresAt);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate QR code.'
      );
    } finally {
      setLoading(false);
    }
  }

  const expired = expiresAt
    ? new Date(expiresAt).getTime() <= Date.now()
    : false;

  return (
    <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 p-4">
      <div className="flex items-center gap-2 font-semibold text-brand-900">
        <QrCode className="h-5 w-5" />
        Event Attendance QR
      </div>

      <p className="mt-1 text-sm text-brand-800">
        Generate a temporary QR code and show it to the event staff.
      </p>

      {image && !expired && (
        <div className="mt-4 flex flex-col items-center rounded-lg bg-white p-4">
          <img
            src={image}
            alt="Event attendance QR code"
            className="h-64 w-64 max-w-full"
          />
          <div className="mt-2 flex items-center gap-2 text-xs text-amber-700">
            <Clock className="h-4 w-4" />
            Expires at {new Date(expiresAt).toLocaleTimeString('en-IN')}
          </div>
        </div>
      )}

      {expired && (
        <p className="mt-3 text-sm text-amber-700">
          This QR code has expired. Generate a new one.
        </p>
      )}

      {error && (
        <p className="mt-3 text-sm text-red-600">{error}</p>
      )}

      <button
        type="button"
        onClick={() => void generateQR()}
        disabled={loading}
        className="btn-primary mt-4"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <QrCode className="h-4 w-4" />
        )}
        {image ? 'Generate New QR' : 'Show Attendance QR'}
      </button>
    </div>
  );
}

export function EventAttendanceScanner({ eventId, eventTitle, onClose }: ScannerProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);

  const [starting, setStarting] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    let mounted = true;
    const scannerId = 'event-attendance-qr-reader';

    async function startScanner() {
      try {
        const scanner = new Html5Qrcode(scannerId);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1,
          },
          async (decodedText) => {
            if (processingRef.current) return;
            processingRef.current = true;

            try {
              const payload = JSON.parse(decodedText);

              if (
                typeof payload.token !== 'string' ||
                !/^[a-f0-9]{64}$/i.test(payload.token)
              ) {
                throw new Error('Invalid attendance QR code.');
              }

              await scanner.stop();
              if (!mounted) return;

              setScanned(true);
              setError('');
              setMessage('Verifying attendance...');

              const { data, error: functionError } =
                await api.functions.invoke('event-attendance', {
                  body: {
                    action: 'verify',
                    token: payload.token,
                    eventId,
                  },
                });

              if (functionError) throw functionError;

              if (!data?.success) {
                throw new Error(data?.error ?? 'Attendance verification failed.');
              }

              setMessage(
                `Attendance recorded successfully for ${data.attendance.eventTitle}.`
              );
            } catch (err) {
              if (!mounted) return;

              setError(
                err instanceof Error
                  ? err.message
                  : 'Unable to verify attendance.'
              );
              setScanned(true);
            }
          },
          () => {
            // Ignore normal camera frame decode failures.
          }
        );

        if (mounted) setStarting(false);
      } catch (err) {
        if (mounted) {
          setStarting(false);
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to start camera. Check camera permissions.'
          );
        }
      }
    }

    void startScanner();

    return () => {
      mounted = false;
      const scanner = scannerRef.current;

      if (scanner?.isScanning) {
        void scanner.stop().catch(() => undefined);
      }
    };
  }, []);

  async function restartScanner() {
    setError('');
    setMessage('');
    setScanned(false);
    processingRef.current = false;

    const scanner = scannerRef.current;
    if (!scanner) return;

    try {
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1,
        },
        async (decodedText) => {
          if (processingRef.current) return;
          processingRef.current = true;

          try {
            const payload = JSON.parse(decodedText);
            if (
              typeof payload.token !== 'string' ||
              !/^[a-f0-9]{64}$/i.test(payload.token)
            ) {
              throw new Error('Invalid attendance QR code.');
            }

            await scanner.stop();

            const { data, error: functionError } =
              await api.functions.invoke('event-attendance', {
                body: { action: 'verify', token: payload.token, eventId },
              });

            if (functionError) throw functionError;
            if (!data?.success) {
              throw new Error(data?.error ?? 'Attendance verification failed.');
            }

            setScanned(true);
            setMessage(
              `Attendance recorded successfully for ${data.attendance.eventTitle}.`
            );
          } catch (err) {
            setScanned(true);
            setError(
              err instanceof Error ? err.message : 'Unable to verify attendance.'
            );
          }
        },
        () => undefined
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to restart camera.'
      );
    }
  }

  async function closeScanner() {
    const scanner = scannerRef.current;

    if (scanner?.isScanning) {
      await scanner.stop().catch(() => undefined);
    }

    onClose();
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Attendance Scanner
          </h3>
          <p className="text-sm text-slate-500">
            Scan QR codes for {eventTitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void closeScanner()}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          aria-label="Close scanner"
        >
          <XCircle className="h-5 w-5" />
        </button>
      </div>

      <div
        id="event-attendance-qr-reader"
        className="mx-auto mt-4 aspect-square w-full max-w-[420px] overflow-hidden rounded-lg bg-slate-950"
      />

      {starting && (
        <p className="mt-3 flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Starting camera...
        </p>
      )}

      {message && (
        <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          {message}
        </p>
      )}

      {error && (
        <p className="mt-3 flex items-center gap-2 text-sm text-red-600">
          <XCircle className="h-5 w-5 shrink-0" />
          {error}
        </p>
      )}

      {scanned && (
        <button
          type="button"
          onClick={() => void restartScanner()}
          className="btn-primary mt-4"
        >
          <Camera className="h-4 w-4" />
          Scan Next Student
        </button>
      )}
    </div>
  );
}
