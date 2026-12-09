
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { CalendarDays, Clock, MapPin, Users, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { Role } from '@/types';
import { api } from '@/lib/api';
import { canAccessModule } from '@/lib/permissions';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/lib/toast';

interface Hall {
  id: string;
  name: string;
  location: string;
  capacity: number;
  facilities: string[];
  is_active: boolean;
}

interface Booking {
  id: string;
  hall_id: string;
  requested_by: string;
  event_name: string;
  purpose: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  participants: number;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewed_at: string | null;
  review_comment: string | null;
}

interface Props {
  userId: string;
  role: Role;
}

function getToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function formatTime(value: string) {
  return value.slice(0, 5);
}

export function HallBookingPage({ userId, role }: Props) {
  const [halls, setHalls] = useState<Hall[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Review dialog state
  const [reviewDialog, setReviewDialog] = useState<{
    bookingId: string;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const [hallId, setHallId] = useState('');
  const [eventName, setEventName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [participants, setParticipants] = useState('');
  const [availability, setAvailability] = useState<Record<string, {available:boolean;pendingConflict:boolean}>>({});
  const [checkingAvailability, setCheckingAvailability] = useState(false);

  const isAdmin = role === 'campus_admin' || role === 'super_admin';

  const canRequestBooking = canAccessModule(
    role,
    'hall-booking',
    'create'
  );

  const canViewOwnBookings = canRequestBooking;

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const { data: hallData, error: hallError } = await api
        .from('campus_halls')
        .select('id, name, location, capacity, facilities, is_active')
        .eq('is_active', true)
        .order('name');

      if (hallError) throw hallError;

      setHalls((hallData ?? []) as Hall[]);

      if (isAdmin || canViewOwnBookings) {
        const { data: bookingData, error: bookingError } =
          await api
            .from('hall_bookings')
            .select(
              'id, hall_id, requested_by, event_name, purpose, booking_date, start_time, end_time, participants, status, reviewed_at, review_comment'
            )
            .order('created_at', { ascending: false });

        if (bookingError) throw bookingError;

        setBookings((bookingData ?? []) as Booking[]);
      } else {
        setBookings([]);
      }
    } catch (err) {
      console.error('Hall Booking load error:', err);
      toast(err instanceof Error ? err.message : 'Unable to load Hall Booking data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, canViewOwnBookings]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function checkAvailability() {
    if (!bookingDate || !startTime || !endTime || endTime <= startTime) { toast('Choose a date and valid time range first.', 'error'); return; }
    setCheckingAvailability(true);
    try {
      const token = localStorage.getItem('vaishnav_access_token');
      const url = new URL(`${(import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '')}/campus/availability/halls`);
      url.searchParams.set('date', bookingDate); url.searchParams.set('start', startTime); url.searchParams.set('end', endTime);
      const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Unable to check availability.');
      setAvailability(Object.fromEntries((body.data || []).map((h:any) => [h.id, {available:h.available,pendingConflict:h.pendingConflict}])));
    } catch (e) { toast(e instanceof Error ? e.message : 'Availability check failed.', 'error'); }
    finally { setCheckingAvailability(false); }
  }

  async function submitBooking(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!canAccessModule(role, 'hall-booking', 'create')) {
      toast('You do not have permission to request a booking.', 'error');
      return;
    }

    if (!hallId || !eventName.trim() || !purpose.trim()) {
      toast('Please complete all required fields.', 'error');
      return;
    }

    if (!bookingDate || bookingDate < getToday()) {
      toast('Please select a valid future booking date.', 'error');
      return;
    }

    if (!startTime || !endTime || endTime <= startTime) {
      toast('End time must be later than start time.', 'error');
      return;
    }

    const participantCount = Number(participants);

    if (
      !Number.isInteger(participantCount) ||
      participantCount <= 0
    ) {
      toast('Please enter a valid participant count.', 'error');
      return;
    }

    const selectedHall = halls.find((hall) => hall.id === hallId);

    if (!selectedHall) {
      toast('Please select a valid hall.', 'error');
      return;
    }

    if (participantCount > selectedHall.capacity) {
      toast(`This hall can accommodate up to ${selectedHall.capacity} people.`, 'error');
      return;
    }

    setSubmitting(true);

    try {
      const { error: insertError } = await api
        .from('hall_bookings')
        .insert({
          hall_id: hallId,
          requested_by: userId,
          event_name: eventName.trim(),
          purpose: purpose.trim(),
          booking_date: bookingDate,
          start_time: startTime,
          end_time: endTime,
          participants: participantCount,
          status: 'pending',
        });

      if (insertError) throw insertError;

      toast('Booking request submitted successfully.', 'success');

      setHallId('');
      setEventName('');
      setPurpose('');
      setBookingDate('');
      setStartTime('');
      setEndTime('');
      setParticipants('');

      await loadData();
    } catch (err) {
      console.error('Hall Booking submission error:', err);
      toast(err instanceof Error ? err.message : 'Unable to submit the booking request.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function reviewBooking(bookingId: string, decision: 'approved' | 'rejected') {
    if (!canAccessModule(role, 'hall-booking', 'approve')) {
      toast('You are not authorized to review bookings.', 'error');
      return;
    }
    setReviewComment('');
    setReviewDialog({ bookingId, decision });
  }

  async function confirmBookingReview() {
    if (!reviewDialog) return;
    if (reviewDialog.decision === 'rejected' && !reviewComment.trim()) {
      toast('A rejection reason is required.', 'error');
      return;
    }
    setReviewing(true);
    try {
      const { error: reviewError } = await api.functions.invoke('review-hall-booking', {
        body: {
          bookingId: reviewDialog.bookingId,
          decision: reviewDialog.decision,
          reviewComment: reviewComment.trim(),
        },
      });
      if (reviewError) throw reviewError;
      toast(`Booking ${reviewDialog.decision} successfully.`, 'success');
      setReviewDialog(null);
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to review this booking.', 'error');
    } finally {
      setReviewing(false);
    }
  }

  function hallName(id: string) {
    return halls.find((hall) => hall.id === id)?.name ?? 'Unknown hall';
  }

  const pendingCount = bookings.filter(
    (booking) => booking.status === 'pending'
  ).length;

  const approvedCount = bookings.filter(
    (booking) => booking.status === 'approved'
  ).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-3 py-24 text-slate-500">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
        Loading Hall Booking...
      </div>
    );
  }

  const STATUS_STYLES: Record<string, string> = {
    pending:   'bg-amber-50 text-amber-700 border border-amber-200',
    approved:  'bg-emerald-50 text-emerald-700 border border-emerald-200',
    rejected:  'bg-red-50 text-red-700 border border-red-200',
    cancelled: 'bg-slate-100 text-slate-600 border border-slate-200',
  };

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="border-l-4 border-brand-500 pl-4">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Hall Booking</h1>
        <p className="mt-1 text-sm text-slate-500">Browse campus halls and manage booking requests.</p>
      </div>

      {/* Stat cards */}
      {isAdmin && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all duration-200">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Total Requests</p>
              <CalendarDays className="h-5 w-5 text-brand-500" />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900 leading-none">{bookings.length}</p>
            <p className="mt-1 text-xs text-slate-400">All time</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all duration-200">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Pending</p>
              <Clock className="h-5 w-5 text-amber-500" />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900 leading-none">{pendingCount}</p>
            <p className="mt-1 text-xs text-slate-400">Awaiting review</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all duration-200">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Approved</p>
              <Users className="h-5 w-5 text-emerald-500" />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900 leading-none">{approvedCount}</p>
            <p className="mt-1 text-xs text-slate-400">Confirmed bookings</p>
          </div>
        </div>
      )}

      {/* Available halls */}
      <section className="card p-5">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Available Halls</h2>

        {halls.length === 0 ? (
          <p className="py-8 text-center text-slate-500 text-sm">No active halls are configured.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {halls.map((hall) => (
              <article
                key={hall.id}
                className={`rounded-xl border p-4 transition-all duration-200 ${
                  hallId === hall.id
                    ? 'border-brand-400 bg-brand-50 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-brand-200 hover:shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{hall.name}</h3>
                  {hallId === hall.id && (
                    <span className="shrink-0 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                      Selected
                    </span>
                  )}
                </div>

                <div className="mt-2 space-y-1">
                  <p className="flex items-center gap-1.5 text-sm text-slate-500">
                    <MapPin className="h-3.5 w-3.5" /> {hall.location}
                  </p>
                  <p className="flex items-center gap-1.5 text-sm text-slate-500">
                    <Users className="h-3.5 w-3.5" /> Capacity: <span className="font-medium text-slate-700">{hall.capacity}</span>
                  </p>
                </div>

                {hall.facilities && hall.facilities.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {hall.facilities.map((f: string) => (
                      <span key={f} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{f}</span>
                    ))}
                  </div>
                )}

                {canRequestBooking && (
                  <button
                    type="button"
                    onClick={() => {
                      setHallId(hall.id);
                      document.getElementById('hall-booking-form')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className={`mt-4 w-full rounded-lg px-4 py-2 text-sm font-medium transition ${
                      hallId === hall.id
                        ? 'bg-brand-600 text-white'
                        : 'border border-brand-200 text-brand-700 hover:bg-brand-50'
                    }`}
                  >
                    {hallId === hall.id ? '✓ Selected' : 'Select this hall'}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Booking form */}
      {canRequestBooking && (
        <section id="hall-booking-form" className="card p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">New Booking Request</h2>
          <p className="text-sm text-slate-500 mb-5">Fill in the details to request a hall booking.</p>

          <form onSubmit={submitBooking} className="grid gap-4 sm:grid-cols-2">
            <Field label="Hall *">
              <select
                required
                value={hallId}
                onChange={(e) => setHallId(e.target.value)}
                className="input"
              >
                <option value="">Select a hall</option>
                {halls.map((hall) => (
                  <option key={hall.id} value={hall.id}>
                    {hall.name} — Capacity {hall.capacity}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Event Name *">
              <input
                required
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                className="input"
                placeholder="e.g. Technical Workshop"
                maxLength={150}
              />
            </Field>

            <Field label="Booking Date *">
              <input
                required
                type="date"
                min={getToday()}
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                className="input"
              />
            </Field>

            <Field label="Expected Participants *">
              <input
                required
                type="number"
                min="1"
                max={halls.find((hall) => hall.id === hallId)?.capacity}
                value={participants}
                onChange={(e) => setParticipants(e.target.value)}
                className="input"
                placeholder="Enter number"
              />
            </Field>

            <Field label="Start Time *">
              <input
                required
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="input"
              />
            </Field>

            <Field label="End Time *">
              <input
                required
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="input"
              />
            </Field>
            <div className="md:col-span-2">
              <button type="button" onClick={() => void checkAvailability()} disabled={checkingAvailability} className="rounded-lg border border-brand-200 px-3 py-2 text-xs font-medium text-brand-700 disabled:opacity-50">{checkingAvailability ? 'Checking availability…' : 'Check hall availability'}</button>
              {Object.keys(availability).length > 0 && <div className="mt-2 grid gap-1 sm:grid-cols-2">{halls.map(h => <p key={h.id} className="text-xs">{h.name}: <span className={availability[h.id]?.available ? 'text-emerald-700' : 'text-rose-700'}>{availability[h.id]?.available ? (availability[h.id]?.pendingConflict ? 'No approved booking (pending request exists)' : 'Available') : 'Booked'}</span></p>)}</div>}
            </div>

            <div className="sm:col-span-2">
              <Field label="Purpose *">
                <textarea
                  required
                  rows={3}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="input resize-none"
                  placeholder="Describe the purpose of this booking"
                  maxLength={1000}
                />
              </Field>
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary px-8"
              >
                {submitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Submitting...
                  </>
                ) : (
                  'Submit Booking Request'
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Booking history */}
      {(canViewOwnBookings || isAdmin) && (
        <section className="card p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            {isAdmin ? 'All Booking Requests' : 'My Booking Requests'}
          </h2>

          {bookings.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <CalendarDays className="mb-3 h-10 w-10 text-slate-300" />
              <p className="text-slate-500 text-sm">No booking requests found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {bookings.map((booking) => (
                <article
                  key={booking.id}
                  className="rounded-xl border border-slate-200 p-4 hover:border-brand-200 transition-colors"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-900">{booking.event_name}</h3>
                      <p className="mt-0.5 text-sm text-slate-500">{hallName(booking.hall_id)}</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                      STATUS_STYLES[booking.status] ?? 'bg-slate-100 text-slate-600'
                    }`}>
                      {booking.status}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-4 text-sm text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4" />
                      {new Date(`${booking.booking_date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-4 w-4" />
                      {formatTime(booking.start_time)} – {formatTime(booking.end_time)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Users className="h-4 w-4" />
                      {booking.participants} participants
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-slate-600">{booking.purpose}</p>

                  {booking.review_comment && (
                    <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                      <span className="font-medium">Review note:</span> {booking.review_comment}
                    </div>
                  )}

                  {isAdmin && booking.status === 'pending' && (
                    <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => reviewBooking(booking.id, 'approved')}
                        className="btn-primary text-sm"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewBooking(booking.id, 'rejected')}
                        className="btn-secondary text-sm text-red-600 hover:border-red-300"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Booking Review Dialog ──────────────────────────────────────────── */}
      <Modal
        open={!!reviewDialog}
        title={reviewDialog?.decision === 'approved' ? 'Approve Booking' : 'Reject Booking'}
        onClose={() => setReviewDialog(null)}
        size="md"
      >
        <div className="space-y-4">
          {reviewDialog?.decision === 'approved' ? (
            <div className="flex items-start gap-3 rounded-xl bg-emerald-50 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <p className="text-sm text-emerald-700">
                You are about to approve this hall booking request.
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl bg-red-50 p-4">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <p className="text-sm text-red-700">
                You are about to reject this hall booking request. The requester will be notified.
              </p>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {reviewDialog?.decision === 'rejected' ? 'Reason for rejection *' : 'Comment (optional)'}
            </label>
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder={
                reviewDialog?.decision === 'rejected'
                  ? 'Enter the reason for rejection...'
                  : 'Add an optional note...'
              }
              className="input w-full resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-secondary" onClick={() => setReviewDialog(null)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={reviewing || (reviewDialog?.decision === 'rejected' && !reviewComment.trim())}
              className={
                reviewDialog?.decision === 'approved'
                  ? 'btn-primary disabled:opacity-50 disabled:cursor-not-allowed'
                  : 'inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition'
              }
              onClick={() => void confirmBookingReview()}
            >
              {reviewing ? 'Saving...' : reviewDialog?.decision === 'approved' ? 'Confirm Approval' : 'Confirm Rejection'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}
