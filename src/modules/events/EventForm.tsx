
import { useState, type FormEvent } from 'react';
import { CalendarDays, X, Users, User } from 'lucide-react';

import type {
  EventCategory,
  CreateEventInput,
  CampusHall,
  EventRegistrationType,
} from './event.types';

interface EventFormProps {
  halls: CampusHall[];
  onSubmit: (input: CreateEventInput) => void | Promise<void>;
  onCancel: () => void;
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
  onSubmit,
  onCancel,
}: EventFormProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('Technical');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [venueId, setVenueId] = useState('');
  const [capacity, setCapacity] = useState('');

  const [registrationType, setRegistrationType] =
    useState<EventRegistrationType>('individual');

  const [minTeamSize, setMinTeamSize] = useState('2');
  const [maxTeamSize, setMaxTeamSize] = useState('5');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
      event_date: eventDate,
      start_time: startTime,
      end_time: endTime,
      venue_id: venueId || null,
      capacity: participantCapacity,
      registration_type: registrationType,
      min_team_size: minimumTeamSize,
      max_team_size: maximumTeamSize,
    };

    try {
      setLoading(true);
      await onSubmit(input);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create event.'
      );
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
            onChange={(e) =>
              setCategory(e.target.value as EventCategory)
            }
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
            disabled={loading}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="btn-primary"
            disabled={loading}
          >
            {loading ? 'Submitting...' : 'Submit for HOD Approval'}
          </button>
        </div>
      </form>
    </div>
  );
}
