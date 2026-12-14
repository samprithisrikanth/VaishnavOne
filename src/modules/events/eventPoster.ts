export type EventPosterContent = {
  title: string;
  description: string;
  objectives: string[];
  eventDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  capacity: number;
  category: string;
};

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, lineHeight: number, maxLines: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let line = '';
  let count = 0;
  for (let i = 0; i < words.length; i += 1) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (line && ctx.measureText(next).width > width) {
      ctx.fillText(line, x, y + count * lineHeight);
      count += 1;
      line = words[i];
      if (count >= maxLines - 1) {
        let remaining = [line, ...words.slice(i + 1)].join(' ');
        while (remaining && ctx.measureText(`${remaining}…`).width > width) remaining = remaining.slice(0, -1);
        ctx.fillText(`${remaining.trimEnd()}…`, x, y + count * lineHeight);
        return;
      }
    } else line = next;
  }
  if (line && count < maxLines) ctx.fillText(line, x, y + count * lineHeight);
}

export function createEventPoster(content: EventPosterContent): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Unable to create the event poster.'));

  ctx.fillStyle = '#faf7ff';
  ctx.fillRect(0, 0, 1080, 1350);
  const gradient = ctx.createLinearGradient(50, 50, 1030, 1300);
  gradient.addColorStop(0, '#3b0764');
  gradient.addColorStop(1, '#8b5cf6');
  ctx.beginPath();
  ctx.roundRect(48, 48, 984, 1254, 42);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.arc(930, 180, 190, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#e9d5ff';
  ctx.font = '600 28px Arial, sans-serif';
  ctx.fillText('VAISHNAV ONE  •  CAMPUS EVENT', 100, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 76px Arial, sans-serif';
  wrapText(ctx, content.title, 100, 230, 860, 88, 3);

  ctx.fillStyle = '#f3e8ff';
  ctx.font = '600 30px Arial, sans-serif';
  ctx.fillText(content.category.toUpperCase(), 100, 510);
  ctx.fillStyle = '#ffffff';
  ctx.font = '32px Arial, sans-serif';
  wrapText(ctx, content.description, 100, 570, 850, 46, 5);

  const date = new Date(`${content.eventDate}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 34px Arial, sans-serif';
  ctx.fillText(date, 100, 850);
  ctx.font = '32px Arial, sans-serif';
  ctx.fillText(`${content.startTime} – ${content.endTime}`, 100, 905);
  wrapText(ctx, content.venue, 100, 970, 850, 40, 2);
  ctx.fillStyle = '#e9d5ff';
  ctx.font = '28px Arial, sans-serif';
  ctx.fillText(`For up to ${content.capacity} participants`, 100, 1055);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 28px Arial, sans-serif';
  ctx.fillText('EVENT OBJECTIVES', 100, 1130);
  ctx.fillStyle = '#f3e8ff';
  ctx.font = '24px Arial, sans-serif';
  const objectiveText = content.objectives.slice(0, 3).map((objective) => `• ${objective}`).join('   ');
  wrapText(ctx, objectiveText || 'Join us for this campus event.', 100, 1175, 850, 34, 3);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Unable to export the event poster.')), 'image/png'));
}

export async function downloadEventPoster(content: EventPosterContent) {
  const blob = await createEventPoster(content);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${content.title.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'campus-event'}-poster-1080x1350.png`;
  link.click();
  URL.revokeObjectURL(url);
  return blob;
}
