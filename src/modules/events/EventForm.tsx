
import { useState, type FormEvent } from 'react';
import { CalendarDays, X, Users, User, Sparkles, Loader2, Copy, Download, Share2 } from 'lucide-react';

import type {
  EventCategory,
  CreateEventInput,
  CampusHall,
  EventRegistrationType,
  EventDepartment,
} from './event.types';
import { aiApi } from '@/lib/ai';
import { createEventPoster, downloadEventPoster } from './eventPoster';
import { toast } from '@/lib/toast';

interface EventFormProps {
  halls: CampusHall[];
  departments: EventDepartment[];
  creatorDepartmentId?: string;
  onSubmit: (input: CreateEventInput) => void | Promise<void>;
  onCancel: () => void;
  canUseAi?: boolean;
}

const CATEGORIES: EventCategory[] = [
  'Technical',
  'Cultural',
  'Sports',
  'Workshop',
  'Seminar',
  'Other',
];

export function EventForm({
  halls,
  departments,
  creatorDepartmentId,
  onSubmit,
  onCancel,
  canUseAi = false,
}: EventFormProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('Technical');
  const [description, setDescription] = useState('');
  const [chiefGuest, setChiefGuest] = useState('');
  const [resourceRequirements, setResourceRequirements] = useState('');
  const [objectives, setObjectives] = useState<string[]>([]);
  const [eventDate, setEventDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [venueId, setVenueId] = useState('');
  const [capacity, setCapacity] = useState('');
  const [departmentId, setDepartmentId] = useState(creatorDepartmentId || '');
  const [departmentScope, setDepartmentScope] = useState<'department' | 'all'>('department');

  const [registrationType, setRegistrationType] =
    useState<EventRegistrationType>('individual');

  const [minTeamSize, setMinTeamSize] = useState('2');
  const [maxTeamSize, setMaxTeamSize] = useState('5');

  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');

  async function generateAiDraft() {
    if (!title.trim() || !eventDate || !startTime || !endTime || !venueId || !capacity) {
      setError('Enter the event name, date, start and end times, venue, and participant limit before generating the description.');
      return;
    }
    setAiLoading(true);
    setError('');
    try {
      const draft = await aiApi.draftEvent({
        topic: title.trim(),
        category,
        eventDate,
        startTime,
        endTime,
        capacity: Number(capacity),
        venueId,
      });
      setDescription(draft.description);
      setObjectives(draft.objectives ?? []);
      toast('AI event description and objectives are ready. Review and edit them before submitting.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate event suggestions.');
    } finally {
      setAiLoading(false);
    }
  }

  function eventCopyText() {
    const venue = halls.find((hall) => hall.id === venueId);
    return [
      title.trim(),
      '',
      description.trim(),
      '',
      'Objectives:',
      ...objectives.map((objective) => `• ${objective}`),
      '',
      `Date: ${eventDate}`,
      `Time: ${startTime} – ${endTime}`,
      `Venue: ${venue?.name || 'Venue to be confirmed'}`,
      `Participants: ${capacity}`,
    ].join('\n');
  }

  async function copyEventDetails() {
    try {
      await navigator.clipboard.writeText(eventCopyText());
      toast('Event description and details copied.', 'success');
    } catch {
      setError('Unable to copy event details. Check clipboard permissions.');
    }
  }

  async function shareEventPoster() {
    try {
      const venue = halls.find((hall) => hall.id === venueId);
      const poster = { title, description, objectives, eventDate, startTime, endTime, venue: venue?.name || 'Campus venue', capacity: Number(capacity), category };
      const blob = await createEventPoster(poster);
      const file = new File([blob], `${title.trim().replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-poster.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) await navigator.share({ title, text: description, files: [file] });
      else await downloadEventPoster(poster);
      toast(navigator.canShare?.({ files: [file] }) ? 'Poster shared.' : 'Poster downloaded. You can share it on social media.', 'success');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Unable to generate or share the poster.');
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');

    if (!title.trim() || !description.trim()) {
      setError('Please complete all required fields.');
      return;
    }

    if (!eventDate || !startTime || !endTime) {
      setError('Please select the event date and time.');
      return;
    }

    if (eventDate < new Date().toLocaleDateString('en-CA')) {
      setError('Event date cannot be in the past.');
      return;
    }

    if (endTime <= startTime) {
      setError('End time must be later than start time.');
      return;
    }

    const participantCapacity = Number(capacity);

    if (
      !capacity ||
      !Number.isInteger(participantCapacity) ||
      participantCapacity <= 0
    ) {
      setError('Please enter a valid capacity greater than zero.');
      return;
    }

    const selectedHall = halls.find((hall) => hall.id === venueId);

    if (venueId && !selectedHall) {
      setError('Please select a valid campus venue.');
      return;
    }

    if (selectedHall && participantCapacity > selectedHall.capacity) {
      setError(
        `Selected venue capacity is ${selectedHall.capacity}. Please reduce the participant limit.`
      );
      return;
    }

    let minimumTeamSize: number | null = null;
    let maximumTeamSize: number | null = null;

    if (registrationType === 'team') {
      minimumTeamSize = Number(minTeamSize);
      maximumTeamSize = Number(maxTeamSize);

      if (
        !Number.isInteger(minimumTeamSize) ||
        !Number.isInteger(maximumTeamSize) ||
        minimumTeamSize < 2 ||
        maximumTeamSize < minimumTeamSize
      ) {
        setError(
          'Enter valid team sizes. Minimum must be at least 2 and maximum cannot be smaller than minimum.'
        );
        return;
      }

      if (maximumTeamSize > participantCapacity) {
        setError(
          'Maximum team size cannot exceed the event participant capacity.'
        );
        return;
      }
    }

    const input: CreateEventInput = {
      title: title.trim(),
      category,
      description: description.trim(),
      chief_guest: chiefGuest.trim(),
      resource_requirements: resourceRequirements.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 20),
      objectives,
      event_date: eventDate,
      start_time: startTime,
      end_time: endTime,
      venue_id: venueId || null,
      department_id: departmentScope === 'department' ? departmentId : null,
      department_scope: departmentScope,
      capacity: participantCapacity,
      registration_type: registrationType,
      min_team_size: minimumTeamSize,
      max_team_size: maximumTeamSize,
    };

    try {
      setLoading(true);
      await onSubmit(input);
    } catch (err) {
      const message = err instanceof Error ? err.message : String((err as { message?: unknown; error?: unknown })?.error || (err as { message?: unknown })?.message || '');
      setError(!message || message.toLowerCase().includes('unable to create event') || message.toLowerCase().includes('hall has a booking or event conflict')
        ? 'This hall is already booked or has another event during that time. Choose a different hall or time slot, then try again.'
        : message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-brand-600" />
            <h2 className="text-lg font-semibold text-navy-900">
              Create New Event
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Enter the details of your college event.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg p-2 hover:bg-slate-100"
          aria-label="Close event form"
          disabled={loading}
        >
          <X className="h-5 w-5 text-slate-500" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <section className="rounded-xl border border-violet-200 bg-violet-50/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-semibold text-violet-950">
                <Sparkles className="h-4 w-4 text-violet-700" />
                AI Smart Event Builder
              </h3>
              <p className="mt-1 text-xs leading-5 text-violet-800">
                Enter the event details below, then let AI write a tailored description and objectives. Everything remains editable.
              </p>
            </div>
            {canUseAi && <button type="button" onClick={() => void generateAiDraft()} disabled={aiLoading || loading} className="btn-primary shrink-0">
              {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {aiLoading ? 'Writing...' : 'Generate Description & Objectives'}
            </button>}
          </div>
          <div className="mt-4 max-w-xl">
            <label className="label">Notify department *</label>
            <select className="input" value={departmentScope === 'all' ? 'all' : departmentId} onChange={(event) => {
              const value = event.target.value;
              if (value === 'all') { setDepartmentScope('all'); setDepartmentId(''); }
              else { setDepartmentScope('department'); setDepartmentId(value); }
            }} required>
              {departmentScope === 'department' && !departmentId && <option value="">Select a department</option>}
              <option value="all">All departments</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
          </div>
        </section>

        <div>
          <label className="label">Event Title *</label>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter event name"
            required
            maxLength={150}
          />
        </div>

        <div>
          <label className="label">Event Category *</label>
          <select
            className="input"
            value={category}
            onChange={(e) => setCategory(e.target.value as EventCategory)}
          >
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Description *</label>
          <textarea
            className="input min-h-[110px] resize-y"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the event..."
            required
            maxLength={3000}
          />
        </div>

        <div>
          <label className="label">Event Objectives (optional)</label>
          <textarea
            className="input min-h-[90px] resize-y"
            value={objectives.join('\n')}
            onChange={(event) => setObjectives(event.target.value.split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 8))}
            placeholder="List one objective per line"
            maxLength={1200}
          />
        </div>

        {(description.trim() || objectives.length > 0) && (
          <div className="flex flex-wrap gap-2 rounded-xl border border-violet-100 bg-violet-50/50 p-3">
            <button type="button" onClick={() => void copyEventDetails()} className="btn-secondary"><Copy className="h-4 w-4" />Copy event details</button>
            <button type="button" onClick={async () => { try { await downloadEventPoster({ title, description, objectives, eventDate, startTime, endTime, venue: halls.find((hall) => hall.id === venueId)?.name || 'Campus venue', capacity: Number(capacity) || 0, category }); toast('1080 × 1350 event poster downloaded.', 'success'); } catch (err) { setError(err instanceof Error ? err.message : 'Unable to generate the poster.'); } }} className="btn-secondary"><Download className="h-4 w-4" />Download poster</button>
            <button type="button" onClick={() => void shareEventPoster()} className="btn-secondary"><Share2 className="h-4 w-4" />Share poster</button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="label">Event Date *</label>
            <input
              type="date"
              className="input"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              min={new Date().toLocaleDateString('en-CA')}
              required
            />
          </div>

          <div>
            <label className="label">Start Time *</label>
            <input
              type="time"
              className="input"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="label">End Time *</label>
            <input
              type="time"
              className="input"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label className="label">Campus Venue *</label>
          <select
            className="input"
            value={venueId}
            onChange={(e) => setVenueId(e.target.value)}
            required
          >
            <option value="">Select a campus venue</option>
            {halls.map((hall) => (
              <option key={hall.id} value={hall.id}>
                {hall.name} — {hall.location} (Capacity: {hall.capacity})
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-400">
            Only active campus halls are displayed.
          </p>
        </div>

        <div>
          <label className="label">Chief Guest <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" value={chiefGuest} onChange={(event) => setChiefGuest(event.target.value)} maxLength={180} placeholder="Guest name, if confirmed" />
        </div>

        <div>
          <label className="label">Maximum Participants *</label>
          <input
            type="number"
            className="input"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            placeholder="Enter maximum participants"
            min={1}
            step={1}
            required
          />
        </div>

        <div>
          <label className="label">Venue and resource requirements <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" value={resourceRequirements} onChange={(event) => setResourceRequirements(event.target.value)} placeholder="Projector, microphones, stage setup" maxLength={500} />
          <p className="mt-1 text-xs text-slate-400">Separate requested resources with commas. Campus Admin reviews these with the venue.</p>
        </div>

        {/* Registration Configuration */}
        <div className="rounded-xl border border-slate-200 p-4 space-y-4">
          <div>
            <h3 className="font-semibold text-navy-900">
              Registration Configuration
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Choose how students can register for this event.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <button
              type="button"
              onClick={() => setRegistrationType('individual')}
              disabled={loading}
              className={`flex items-start gap-3 rounded-lg border p-4 text-left transition ${
                registrationType === 'individual'
                  ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <User className="mt-0.5 h-5 w-5 text-brand-600" />
              <div>
                <p className="font-medium text-slate-800">
                  Individual Registration
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Students register separately.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setRegistrationType('team')}
              disabled={loading}
              className={`flex items-start gap-3 rounded-lg border p-4 text-left transition ${
                registrationType === 'team'
                  ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <Users className="mt-0.5 h-5 w-5 text-brand-600" />
              <div>
                <p className="font-medium text-slate-800">
                  Team Registration
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Students register as a team.
                </p>
              </div>
            </button>
          </div>

          {registrationType === 'team' && (
            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
              <div>
                <label className="label">Minimum Team Size *</label>
                <input
                  type="number"
                  className="input"
                  value={minTeamSize}
                  onChange={(e) => setMinTeamSize(e.target.value)}
                  min={2}
                  step={1}
                  required
                />
                <p className="mt-1 text-xs text-slate-400">
                  At least 2 members per team.
                </p>
              </div>

              <div>
                <label className="label">Maximum Team Size *</label>
                <input
                  type="number"
                  className="input"
                  value={maxTeamSize}
                  onChange={(e) => setMaxTeamSize(e.target.value)}
                  min={2}
                  step={1}
                  required
                />
                <p className="mt-1 text-xs text-slate-400">
                  Cannot exceed event capacity.
                </p>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="btn-secondary"
            disabled={loading || aiLoading}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="btn-primary"
            disabled={loading || aiLoading}
          >
            {loading ? 'Submitting...' : 'Submit for Campus Admin Approval'}
          </button>
        </div>
      </form>
    </div>
  );
}
