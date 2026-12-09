import { useEffect, useRef, useState } from 'react';
import { Award, Download, Loader2 } from 'lucide-react';
import type { CampusEvent } from './event.types';

interface EventCertificateProps {
  event: CampusEvent;
  studentName: string;
  registrationId: string;
}

function formatCertDate(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function EventCertificate({
  event,
  studentName,
  registrationId,
}: EventCertificateProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Certificate dimensions: A4 landscape in px at 96dpi
    const W = 1123;
    const H = 794;
    canvas.width = W;
    canvas.height = H;

    // ── Background gradient ───────────────────────────────────────────────
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f5f0fb');
    bg.addColorStop(1, '#ede4f8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // ── Outer border ─────────────────────────────────────────────────────
    ctx.strokeStyle = '#7650A8';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // ── Inner border (decorative) ─────────────────────────────────────────
    ctx.strokeStyle = '#DCA6E4';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    // ── Corner ornaments ──────────────────────────────────────────────────
    const drawCornerDot = (x: number, y: number) => {
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#7650A8';
      ctx.fill();
    };
    drawCornerDot(44, 44);
    drawCornerDot(W - 44, 44);
    drawCornerDot(44, H - 44);
    drawCornerDot(W - 44, H - 44);

    // ── College name ──────────────────────────────────────────────────────
    ctx.fillStyle = '#5e3d8a';
    ctx.font = 'bold 20px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SDNB Vaishnav College for Women', W / 2, 100);

    ctx.fillStyle = '#8450c4';
    ctx.font = '14px Inter, sans-serif';
    ctx.fillText('Vaishnav One — Campus Event Management', W / 2, 125);

    // ── Decorative line ───────────────────────────────────────────────────
    const lineGrad = ctx.createLinearGradient(80, 0, W - 80, 0);
    lineGrad.addColorStop(0, 'transparent');
    lineGrad.addColorStop(0.3, '#7650A8');
    lineGrad.addColorStop(0.7, '#7650A8');
    lineGrad.addColorStop(1, 'transparent');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(80, 140);
    ctx.lineTo(W - 80, 140);
    ctx.stroke();

    // ── "Certificate of Participation" heading ────────────────────────────
    ctx.fillStyle = '#281640';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Certificate of Participation', W / 2, 215);

    // ── "This is to certify that" ─────────────────────────────────────────
    ctx.fillStyle = '#4a3070';
    ctx.font = '20px Inter, sans-serif';
    ctx.fillText('This is to certify that', W / 2, 275);

    // ── Student name ──────────────────────────────────────────────────────
    ctx.fillStyle = '#281640';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText(studentName, W / 2, 340);

    // ── Underline student name ────────────────────────────────────────────
    const nameWidth = ctx.measureText(studentName).width;
    ctx.strokeStyle = '#7650A8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - nameWidth / 2, 350);
    ctx.lineTo(W / 2 + nameWidth / 2, 350);
    ctx.stroke();

    // ── Participation text ────────────────────────────────────────────────
    ctx.fillStyle = '#4a3070';
    ctx.font = '20px Inter, sans-serif';
    ctx.fillText('has successfully participated in', W / 2, 390);

    // ── Event title ───────────────────────────────────────────────────────
    ctx.fillStyle = '#281640';
    ctx.font = 'bold 28px Georgia, serif';
    // Wrap long titles
    const maxTitleWidth = W - 200;
    const titleWords = event.title.split(' ');
    let line = '';
    let titleY = 435;
    for (const word of titleWords) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxTitleWidth && line) {
        ctx.fillText(line, W / 2, titleY);
        line = word;
        titleY += 36;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, W / 2, titleY);

    // ── Category badge ────────────────────────────────────────────────────
    ctx.fillStyle = '#8450c4';
    ctx.font = '15px Inter, sans-serif';
    ctx.fillText(`[${event.category}]`, W / 2, titleY + 32);

    // ── Date and venue ────────────────────────────────────────────────────
    ctx.fillStyle = '#5e3d8a';
    ctx.font = '17px Inter, sans-serif';
    const venueStr = event.venue_name
      ? ` at ${event.venue_name}`
      : '';
    ctx.fillText(
      `Held on ${formatCertDate(event.event_date)}${venueStr}`,
      W / 2,
      titleY + 65
    );

    // ── Decorative line ───────────────────────────────────────────────────
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(80, H - 130);
    ctx.lineTo(W - 80, H - 130);
    ctx.stroke();

    // ── Signature section ─────────────────────────────────────────────────
    const sigY = H - 90;
    // Left sig
    ctx.fillStyle = '#281640';
    ctx.font = 'bold 15px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Event Coordinator', 220, sigY);
    ctx.strokeStyle = '#bc9fe6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(120, sigY - 20);
    ctx.lineTo(320, sigY - 20);
    ctx.stroke();

    // Right sig
    ctx.fillText('Principal', W - 220, sigY);
    ctx.beginPath();
    ctx.moveTo(W - 320, sigY - 20);
    ctx.lineTo(W - 120, sigY - 20);
    ctx.stroke();

    // ── Certificate ID ────────────────────────────────────────────────────
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8450c4';
    ctx.font = '11px Inter, sans-serif';
    ctx.fillText(
      `Certificate ID: CERT-${registrationId.slice(0, 8).toUpperCase()}`,
      W / 2,
      H - 50
    );

    setRendered(true);
  }, [event, studentName, registrationId]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setDownloading(true);

    try {
      const link = document.createElement('a');
      link.download = `Certificate_${event.title.replace(/[^a-z0-9]/gi, '_')}_${studentName.replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png', 1.0);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-brand-700">
        <Award className="h-4 w-4" />
        <span className="font-medium">Your participation certificate is ready.</span>
      </div>

      {/* Preview (scaled down) */}
      <div className="overflow-x-auto rounded-xl border border-brand-200 bg-slate-50 p-2">
        <canvas
          ref={canvasRef}
          className="block"
          style={{
            maxWidth: '100%',
            height: 'auto',
            borderRadius: '8px',
          }}
          aria-label="Event participation certificate preview"
        />
        {!rendered && (
          <div className="flex items-center justify-center gap-2 py-6 text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Generating certificate...
          </div>
        )}
      </div>

      {rendered && (
        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="btn-primary"
        >
          {downloading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          Download Certificate (PNG)
        </button>
      )}
    </div>
  );
}
