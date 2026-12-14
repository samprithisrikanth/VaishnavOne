import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Copy, Download, Image, Loader2, Share2, Sparkles } from 'lucide-react';
import { aiApi, type SmartEventContent } from '@/lib/ai';
import { toast } from '@/lib/toast';
import { createEventPoster, downloadEventPoster, type EventPosterContent } from './eventPoster';
import type { CampusHall } from './event.types';

export function SmartEventCreator({ halls, onBack }: { halls: CampusHall[]; onBack: () => void }) {
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [venueId, setVenueId] = useState('');
  const [participants, setParticipants] = useState('');
  const [content, setContent] = useState<SmartEventContent | null>(null);
  const [posterUrl, setPosterUrl] = useState('');
  const [generating, setGenerating] = useState(false);
  const [posterLoading, setPosterLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedHall = useMemo(() => halls.find((hall) => hall.id === venueId), [halls, venueId]);
  const posterContent: EventPosterContent | null = content ? {
    title: content.eventName,
    description: content.description,
    objectives: content.objectives,
    eventDate: content.eventDate,
    startTime: content.startTime,
    endTime: content.endTime,
    venue: content.venue,
    capacity: content.participants,
    category: content.category,
  } : null;

  useEffect(() => () => { if (posterUrl) URL.revokeObjectURL(posterUrl); }, [posterUrl]);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedHall) {
      setError('Select a venue from the campus hall list.');
      return;
    }
    setGenerating(true);
    setError('');
    setContent(null);
    setPosterUrl('');
    try {
      const result = await aiApi.generateSmartEventContent({
        eventName: eventName.trim(),
        eventDate,
        startTime,
        endTime,
        venueId: selectedHall.id,
        participants: Number(participants),
      });
      setContent(result);
      toast('Event description and objectives generated.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate event content.');
    } finally {
      setGenerating(false);
    }
  }

  function completeEventText(value: SmartEventContent) {
    return [
      value.eventName,
      value.tagline,
      '',
      value.description,
      '',
      'Event objectives',
      ...value.objectives.map((objective) => `• ${objective}`),
      '',
      `Date: ${value.eventDate}`,
      `Time: ${value.startTime} – ${value.endTime}`,
      `Venue: ${value.venue}`,
      `Participants: ${value.participants}`,
    ].filter((line) => line !== undefined).join('\n');
  }

  async function copyText() {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(completeEventText(content));
      toast('Complete event copy copied to clipboard.', 'success');
    } catch {
      setError('Could not access the clipboard. Check browser permissions.');
    }
  }

  async function generatePoster() {
    if (!posterContent) return;
    setPosterLoading(true);
    setError('');
    try {
      const blob = await createEventPoster(posterContent);
      setPosterUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return URL.createObjectURL(blob);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate the event poster.');
    } finally {
      setPosterLoading(false);
    }
  }

  async function sharePoster() {
    if (!posterContent) return;
    try {
      const blob = await createEventPoster(posterContent);
      const file = new File([blob], `${content?.eventName.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'campus-event'}-poster.png`, { type: 'image/png' });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: content?.eventName, text: content?.description, files: [file] });
      } else {
        await downloadEventPoster(posterContent);
        toast('Poster downloaded. You can share it on social media.', 'success');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Unable to share the event poster.');
    }
  }

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="btn-secondary"><ArrowLeft className="h-4 w-4" />Back to Event Modules</button>
      <div className="border-l-4 border-violet-500 pl-4">
        <h2 className="text-2xl font-bold text-navy-900">AI Smart Event Creator</h2>
        <p className="mt-1 text-slate-500">Enter event logistics and let AI write shareable event copy and objectives.</p>
      </div>

      <form onSubmit={(event) => void generate(event)} className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Event name
            <input required maxLength={180} value={eventName} onChange={(e) => setEventName(e.target.value)} className="input mt-1" placeholder="e.g. Inter-college innovation showcase" />
          </label>
          <label className="text-sm font-medium text-slate-700">Date
            <input required type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="input mt-1" />
          </label>
          <label className="text-sm font-medium text-slate-700">Venue
            <select required value={venueId} onChange={(e) => setVenueId(e.target.value)} className="input mt-1">
              <option value="">Select venue</option>
              {halls.map((hall) => <option key={hall.id} value={hall.id}>{hall.name}{hall.location ? ` · ${hall.location}` : ''}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Start time
            <input required type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="input mt-1" />
          </label>
          <label className="text-sm font-medium text-slate-700">End time
            <input required type="time" min={startTime || undefined} value={endTime} onChange={(e) => setEndTime(e.target.value)} className="input mt-1" />
          </label>
          <label className="text-sm font-medium text-slate-700 sm:col-span-2">Expected participants
            <input required type="number" min={1} max={selectedHall?.capacity || undefined} value={participants} onChange={(e) => setParticipants(e.target.value)} className="input mt-1" placeholder={selectedHall ? `Up to ${selectedHall.capacity}` : 'Enter participant count'} />
          </label>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={generating || !halls.length} className="btn-primary mt-5 disabled:opacity-60">
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {generating ? 'Writing event content…' : 'Generate description and objectives'}
        </button>
        {!halls.length && <p className="mt-2 text-sm text-amber-700">No active campus venues are available. Ask an administrator to add or activate a hall, then reopen this creator.</p>}
      </form>

      {content && (
        <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">{content.category}</span>
              <h3 className="mt-3 text-xl font-bold text-navy-900">{content.eventName}</h3>
              {content.tagline && <p className="mt-1 text-sm font-medium text-violet-700">{content.tagline}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void copyText()} className="btn-secondary"><Copy className="h-4 w-4" />Copy as text</button>
              <button type="button" onClick={() => void generatePoster()} disabled={posterLoading} className="btn-primary"><Image className="h-4 w-4" />{posterLoading ? 'Generating…' : 'Generate poster'}</button>
            </div>
          </div>
          <p className="mt-5 whitespace-pre-wrap leading-7 text-slate-700">{content.description}</p>
          <h4 className="mt-5 font-semibold text-navy-900">Event objectives</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700">
            {content.objectives.map((objective, index) => <li key={`${index}-${objective}`}>{objective}</li>)}
          </ul>
          <div className="mt-5 grid gap-2 rounded-xl bg-violet-50 p-4 text-sm text-slate-700 sm:grid-cols-2">
            <span><strong>Date:</strong> {content.eventDate}</span>
            <span><strong>Time:</strong> {content.startTime}–{content.endTime}</span>
            <span><strong>Venue:</strong> {content.venue}</span>
            <span><strong>Participants:</strong> {content.participants}</span>
          </div>
          {posterUrl && (
            <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
              <img src={posterUrl} alt={`${content.eventName} event poster`} className="mx-auto max-h-[680px] w-full max-w-[540px] rounded-xl border border-violet-100 object-contain" />
              <div className="flex flex-wrap gap-2 sm:flex-col">
                <a href={posterUrl} download={`${content.eventName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-poster-1080x1350.png`} className="btn-secondary"><Download className="h-4 w-4" />Download PNG</a>
                <button type="button" onClick={() => void sharePoster()} className="btn-primary"><Share2 className="h-4 w-4" />Share poster</button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
