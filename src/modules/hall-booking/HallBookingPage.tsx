
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { CalendarDays, Clock, MapPin, Users, AlertCircle, CheckCircle2, Pencil } from 'lucide-react';
import type { Role } from '@/types';
import { api } from '@/lib/api';
import { canAccessModule } from '@/lib/permissions';
import { Modal } from '@/components/ui/Modal';
import { SectionSelector, type SectionOption } from '@/components/ui/SectionSelector';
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
  requester_name?: string;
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
  const [requesterNames, setRequesterNames] = useState<Record<string, string>>({});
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
  const [chiefGuest, setChiefGuest] = useState('');
  const [purpose, setPurpose] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [participants, setParticipants] = useState('');
  const [availability, setAvailability] = useState<Record<string, {available:boolean;pendingConflict:boolean}>>({});
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [showAddHall, setShowAddHall] = useState(false);
  const [newHallName, setNewHallName] = useState('');
  const [newHallLocation, setNewHallLocation] = useState('');
  const [newHallCapacity, setNewHallCapacity] = useState('');
  const [newHallFacilities, setNewHallFacilities] = useState('');
  const [savingHall, setSavingHall] = useState(false);
  const [editingHall, setEditingHall] = useState<Hall | null>(null);
  const [hallRules,setHallRules]=useState({max_advance_days:180,max_duration_hours:8,min_notice_hours:24});
  const [hallAudit,setHallAudit]=useState<any[]>([]);
  const [savingRules,setSavingRules]=useState(false);
  const [calendarMode,setCalendarMode]=useState(false);
  const [adminSection, setAdminSection] = useState<'directory' | 'reserve' | 'availability' | 'bookings' | 'rules' | 'activity'>('bookings');

  const isAdmin = role === 'campus_admin' || role === 'super_admin';

  const canRequestBooking = canAccessModule(
    role,
    'hall-booking',
    'create'
  );

  const canViewBookings = canAccessModule(role, 'hall-booking', 'view');

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      let hallsQuery = api
        .from('campus_halls')
        .select('id, name, location, capacity, facilities, is_active')
        .order('name');
      if(!isAdmin) hallsQuery=hallsQuery.eq('is_active', true);
      const { data: hallData, error: hallError } = await hallsQuery;

      if (hallError) throw hallError;
      setHalls((hallData ?? []) as Hall[]);

      let loadedBookings: Booking[] = [];
      if (canViewBookings) {
        const { data: bookingData, error: bookingError } =
          await api
            .from('hall_bookings')
            .select(
              'id, hall_id, requested_by, event_name, purpose, booking_date, start_time, end_time, participants, status, reviewed_at, review_comment'
            )
            .order('created_at', { ascending: false });

        if (bookingError) throw bookingError;

        loadedBookings = (bookingData ?? []) as Booking[];
        if (isAdmin && loadedBookings.length > 0) {
          const requesterIds = [...new Set(loadedBookings.map((booking) => booking.requested_by).filter(Boolean))];
          const { data: requesterData, error: requesterError } = await api
            .from('profiles')
            .select('id, full_name')
            .in('id', requesterIds);
          if (requesterError) throw requesterError;
          setRequesterNames(Object.fromEntries(
            (requesterData ?? []).map((profile: { id: string; full_name: string }) => [profile.id, profile.full_name])
          ));
        } else {
          setRequesterNames({});
        }
        setBookings(loadedBookings);
      } else {
        setBookings([]);
      }

      if (role === 'student') {
        const bookedHallIds = [...new Set(loadedBookings.map((booking) => booking.hall_id))];
        if (!bookedHallIds.length) {
          setHalls([]);
        } else {
          const { data: hallData, error: hallError } = await api
            .from('campus_halls')
            .select('id, name, location, capacity, facilities, is_active')
            .in('id', bookedHallIds)
            .eq('is_active', true)
            .order('name');
          if (hallError) throw hallError;
          setHalls((hallData ?? []) as Hall[]);
        }
      }
      if(role==='super_admin'){
        const [rulesResult,auditResult]=await Promise.all([
          api.functions.invoke('hall-booking-settings',{body:{action:'get'}}),
          api.from('hall_audit_logs').select('id, action, actor_name, actor_role, summary, reason, created_at').order('created_at',{ascending:false}).limit(100),
        ]);
        if(!rulesResult.error&&rulesResult.data)setHallRules({max_advance_days:rulesResult.data.max_advance_days??180,max_duration_hours:rulesResult.data.max_duration_hours??8,min_notice_hours:rulesResult.data.min_notice_hours??24});
        if(!auditResult.error)setHallAudit(auditResult.data||[]);
      }
    } catch (err) {
      console.error('Hall Booking load error:', err);
      toast(err instanceof Error ? err.message : 'Unable to load Hall Booking data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [canViewBookings, isAdmin, role]);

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

  function openAddHall() {
    setEditingHall(null);
    setNewHallName('');
    setNewHallLocation('');
    setNewHallCapacity('');
    setNewHallFacilities('');
    setShowAddHall(true);
  }

  function openEditHall(hall: Hall) {
    setEditingHall(hall);
    setNewHallName(hall.name);
    setNewHallLocation(hall.location);
    setNewHallCapacity(String(hall.capacity));
    setNewHallFacilities((hall.facilities ?? []).join(', '));
    setShowAddHall(true);
  }

  async function saveHall(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    setSavingHall(true);
    try {
      const hallDetails = {
        name: newHallName.trim(),
        location: newHallLocation.trim(),
        capacity: Number(newHallCapacity),
        facilities: newHallFacilities.split(',').map((item) => item.trim()).filter(Boolean),
      };
      const result = editingHall
        ? await api.from('campus_halls').update(hallDetails).eq('id', editingHall.id)
        : await api.from('campus_halls').insert({ ...hallDetails, is_active: true });
      const { error } = result;
      if (error) throw error;
      toast(editingHall ? 'Hall details updated.' : 'Hall added to the available halls list.', 'success');
      setShowAddHall(false);
      setEditingHall(null);
      setNewHallName('');
      setNewHallLocation('');
      setNewHallCapacity('');
      setNewHallFacilities('');
      await loadData();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Unable to add this hall.', 'error');
    } finally {
      setSavingHall(false);
    }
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
          chief_guest: chiefGuest.trim(),
          purpose: purpose.trim(),
          booking_date: bookingDate,
          start_time: startTime,
          end_time: endTime,
          participants: participantCount,
          status: isAdmin ? 'approved' : 'pending',
        });

      if (insertError) throw insertError;

      toast(
        isAdmin
          ? 'Hall booking confirmed successfully.'
          : 'Booking request submitted successfully.',
        'success'
      );

      setHallId('');
      setEventName('');
      setChiefGuest('');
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

  async function cancelBooking(bookingId:string){
    const reason=window.prompt('Enter a reason for cancelling this hall booking:');
    if(!reason?.trim())return;
    try{const {error}=await api.functions.invoke('manage-hall-booking',{body:{bookingId,action:'cancel',reason:reason.trim()}});if(error)throw error;toast('Booking cancelled with reason recorded.','success');await loadData();}
    catch(error){toast(error instanceof Error?error.message:'Unable to cancel booking.','error');}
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
      const message=err instanceof Error?err.message:'Unable to review this booking.';
      if(role==='super_admin'&&reviewDialog.decision==='approved'&&message.toLowerCase().includes('overlapping')){
        const reason=window.prompt('An overlapping reservation was detected. Enter the authorized exception reason to override this conflict:');
        if(reason?.trim()){
          try{const {error}=await api.functions.invoke('review-hall-booking',{body:{bookingId:reviewDialog.bookingId,decision:'approved',reviewComment:reason.trim(),overrideConflict:true}});if(error)throw error;toast('Conflict override recorded and booking approved.','success');setReviewDialog(null);await loadData();return;}catch(overrideError){toast(overrideError instanceof Error?overrideError.message:'Unable to apply conflict override.','error');return;}
        }
      }
      toast(message, 'error');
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
  const cancelledCount=bookings.filter((booking)=>booking.status==='cancelled').length;
  const utilizationCount=bookings.filter((booking)=>booking.status==='approved').length;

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
        <p className="mt-1 text-sm text-slate-500">
          {role === 'student'
            ? 'See what is happening in campus halls.'
            : isAdmin
              ? 'Manage campus halls and review booking requests.'
              : 'Submit hall booking requests and track their status.'}
        </p>
      </div>

      {/* Stat cards */}
      {isAdmin && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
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
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm"><p className="text-sm text-slate-500">Cancelled</p><p className="mt-3 text-3xl font-bold text-slate-900">{cancelledCount}</p><p className="mt-1 text-xs text-slate-400">With recorded reasons</p></div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm"><p className="text-sm text-slate-500">Approved utilization</p><p className="mt-3 text-3xl font-bold text-slate-900">{utilizationCount}</p><p className="mt-1 text-xs text-slate-400">Active hall reservations</p></div>
        </div>
      )}

      {isAdmin && <SectionSelector value={adminSection} onChange={setAdminSection} options={[
        { id: 'bookings', label: 'Hall bookings' }, { id: 'directory', label: 'Hall directory' },
        ...(canRequestBooking ? [{ id: 'reserve', label: 'Reserve a hall' } as const] : []),
        { id: 'availability', label: 'Availability' },
        ...(role === 'super_admin' ? [{ id: 'rules', label: 'Booking rules' } as const, { id: 'activity', label: 'Booking activity' } as const] : []),
      ] as SectionOption<typeof adminSection>[]} />}
      {/* Hall directory and hall management are restricted to administrators. */}
      {isAdmin && adminSection === 'directory' && <section className="card border-violet-200 bg-violet-50/60 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">{role==='super_admin'?'Platform Hall Directory':'Campus Hall Directory'}</h2>
          {isAdmin && (
            <button type="button" onClick={openAddHall} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-800">
              + Add Hall
            </button>
          )}
        </div>

        {halls.length === 0 ? (
          <p className="py-6 text-center text-slate-500 text-sm">No active halls are configured.</p>
        ) : (
          <ul className="divide-y divide-violet-100 overflow-hidden rounded-xl border border-violet-100 bg-white">
            {halls.map((hall) => (
              <li key={hall.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-violet-50">
                <div className="min-w-0">
                  <span className="block font-medium text-violet-950">{hall.name}{hall.is_active===false?' · Inactive':''}</span>
                  <span className="mt-0.5 block text-sm text-slate-500">{hall.location} · Capacity {hall.capacity}</span>
                </div>
                {isAdmin ? (
                  <div className="flex gap-2"><button type="button" onClick={() => openEditHall(hall)} className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-sm font-medium text-violet-800 transition hover:bg-violet-100"><Pencil className="h-3.5 w-3.5" /> Edit</button><button type="button" onClick={async()=>{const next=hall.is_active===false;const {error}=await api.from('campus_halls').update({is_active:next}).eq('id',hall.id);if(error){toast(error.message,'error');return;}toast(next?'Hall activated.':'Hall deactivated.','success');await loadData();}} className="rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-sm font-medium text-violet-800">{hall.is_active===false?'Reactivate':'Deactivate'}</button></div>
                ) : canRequestBooking ? (
                  <button type="button" onClick={() => { setHallId(hall.id); document.getElementById('hall-booking-form')?.scrollIntoView({ behavior: 'smooth' }); }} className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${hallId === hall.id ? 'bg-violet-700 text-white' : 'border border-violet-200 bg-white text-violet-800 hover:bg-violet-100'}`}>
                    {hallId === hall.id ? 'Selected' : 'Select hall'}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>}

      {/* Booking form */}
      {canRequestBooking && (!isAdmin || adminSection === 'reserve') && (
        <section id="hall-booking-form" className="card p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            {isAdmin ? 'Reserve a Hall' : 'New Booking Request'}
          </h2>
          <p className="text-sm text-slate-500 mb-5">
            {isAdmin
              ? 'Choose a hall and enter the event details to confirm your reservation.'
              : 'Fill in the details to request a hall booking.'}
          </p>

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
                    {hall.name}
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

            <Field label="Chief Guest (optional)">
              <input
                value={chiefGuest}
                onChange={(e) => setChiefGuest(e.target.value)}
                className="input"
                placeholder="Guest name, if confirmed"
                maxLength={180}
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
              {Object.keys(availability).length > 0 && <div className="mt-2 grid gap-1 sm:grid-cols-2">{halls.map(h => <p key={h.id} className="text-xs">{h.name}: <span className={availability[h.id]?.available ? 'text-emerald-700' : 'text-rose-700'}>{availability[h.id]?.available ? (availability[h.id]?.pendingConflict ? 'Available (pending request)' : 'Available') : 'Booked'}</span></p>)}</div>}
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
                    {isAdmin ? 'Confirming reservation…' : 'Submitting...'}
                  </>
                ) : (
                  isAdmin ? 'Confirm Hall Reservation' : 'Submit Booking Request'
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {isAdmin && adminSection === 'availability' && <section className="card space-y-4 p-5"><div><h2 className="font-semibold text-violet-950">Hall availability check</h2><p className="mt-1 text-sm text-slate-500">Check approved bookings, pending requests, and event conflicts before reviewing a request.</p></div><div className="grid gap-3 sm:grid-cols-4"><label className="text-sm">Date<input type="date" value={bookingDate} onChange={e=>setBookingDate(e.target.value)} className="input mt-1"/></label><label className="text-sm">Start<input type="time" value={startTime} onChange={e=>setStartTime(e.target.value)} className="input mt-1"/></label><label className="text-sm">End<input type="time" value={endTime} onChange={e=>setEndTime(e.target.value)} className="input mt-1"/></label><button type="button" onClick={()=>void checkAvailability()} disabled={checkingAvailability} className="self-end rounded-lg border border-violet-200 px-4 py-2.5 text-sm font-semibold text-violet-800 disabled:opacity-50">{checkingAvailability?'Checking…':'Check availability'}</button></div>{Object.keys(availability).length>0&&<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{halls.filter(h=>h.is_active!==false).map(h=><p key={h.id} className="rounded-lg border border-violet-100 bg-violet-50/50 p-3 text-sm"><span className="font-medium">{h.name}</span><span className={`ml-2 ${availability[h.id]?.available?'text-emerald-700':'text-rose-700'}`}>{availability[h.id]?.available?'Available':'Conflict'}</span>{availability[h.id]?.pendingConflict&&<span className="ml-1 text-xs text-amber-700">(pending request)</span>}</p>)}</div>}</section>}

      {/* Booking history */}
      {canViewBookings && (!isAdmin || adminSection === 'bookings') && (
        <section className="card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-base font-semibold text-slate-900">
            {role === 'student'
              ? 'Booked Halls'
              : isAdmin
                ? 'Hall Bookings'
                : 'My Booking Requests'}
          </h2>{isAdmin&&<button type="button" onClick={()=>setCalendarMode(value=>!value)} className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-medium text-violet-800">{calendarMode?'List view':'Calendar view'}</button>}</div>

          {isAdmin&&calendarMode ? <BookingCalendar bookings={bookings} hallName={hallName}/> : bookings.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <CalendarDays className="mb-3 h-10 w-10 text-slate-300" />
              <p className="text-slate-500 text-sm">
                {role === 'student'
                  ? 'No hall bookings to show right now.'
                  : 'No booking requests found.'}
              </p>
            </div>
          ) : (
            <div className={role === 'student' ? 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-3'}>
              {bookings.map((booking) => (
                <article
                  key={booking.id}
                  className={role === 'student'
                    ? 'rounded-xl border border-violet-200 bg-violet-50/70 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 hover:shadow-md'
                    : isAdmin
                      ? 'rounded-xl border border-violet-200 bg-violet-50/40 p-4 shadow-sm transition hover:border-violet-300 hover:bg-violet-50'
                      : 'rounded-xl border border-slate-200 p-4 hover:border-brand-200 transition-colors'}
                >
                  {role === 'student' ? (
                    <div className="flex h-full flex-col">
                      <h3 className="text-sm font-semibold text-violet-900">{hallName(booking.hall_id)}</h3>
                      <p className="mt-1 text-base font-medium text-slate-900">{booking.event_name}</p>
                      <p className="mt-2 line-clamp-2 text-sm leading-5 text-slate-600">{booking.purpose}</p>
                      <div className="mt-auto pt-4">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-xs font-medium text-violet-700">
                          <Clock className="h-3.5 w-3.5" />
                          {formatTime(booking.start_time)} – {formatTime(booking.end_time)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <>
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

                  {isAdmin && (
                    <p className="mt-3 text-sm text-slate-600">
                      <span className="font-medium text-slate-700">Submitted by</span>{' '}
                      {requesterNames[booking.requested_by] || 'Campus user'}
                    </p>
                  )}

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
                  {isAdmin && ['pending','approved'].includes(booking.status) && <div className="mt-3 flex justify-end"><button type="button" onClick={()=>void cancelBooking(booking.id)} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50">Cancel booking with reason</button></div>}
                    </>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {role==='super_admin' && (adminSection === 'rules' || adminSection === 'activity') && <section className="space-y-5">
        {adminSection === 'rules' && <>
        <div className="card space-y-3 p-5"><div><h2 className="font-semibold text-violet-950">Booking rules</h2><p className="mt-1 text-sm text-slate-500">Super Admin settings applied to new requests platform-wide.</p></div>{([['max_advance_days','Maximum advance days'],['max_duration_hours','Maximum booking duration (hours)'],['min_notice_hours','Minimum notice (hours)']] as const).map(([key,label])=><label key={key} className="flex items-center justify-between gap-3 text-sm"><span>{label}</span><input type="number" min="0" max="365" value={hallRules[key]} onChange={e=>setHallRules({...hallRules,[key]:Number(e.target.value)})} className="w-28 rounded-lg border border-violet-200 p-2"/></label>)}<button disabled={savingRules} onClick={async()=>{setSavingRules(true);try{const {error}=await api.functions.invoke('hall-booking-settings',{body:{action:'save',...hallRules}});if(error)throw error;toast('Hall booking rules saved.','success');await loadData();}catch(error){toast(error instanceof Error?error.message:'Unable to save rules.','error');}finally{setSavingRules(false);}}} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white">{savingRules?'Saving…':'Save booking rules'}</button></div>
        </>}
        {adminSection === 'activity' && <div className="card space-y-3 p-5"><div><h2 className="font-semibold text-violet-950">Hall booking audit log</h2><p className="mt-1 text-sm text-slate-500">Reviews, cancellations, exceptional overrides, and rule changes.</p></div>{hallAudit.length?hallAudit.map(row=><article key={row.id} className="rounded-lg border border-violet-100 bg-violet-50/40 p-3"><p className="font-medium">{row.summary}</p><p className="mt-1 text-xs text-slate-500">{row.actor_name} · {row.actor_role} · {new Date(row.created_at).toLocaleString()}</p>{row.reason&&<p className="mt-1 text-sm text-slate-600">Reason: {row.reason}</p>}</article>):<p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No booking activity recorded yet.</p>}</div>}
      </section>}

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

      <Modal
        open={showAddHall}
        title={editingHall ? 'Edit Hall' : 'Add a Hall'}
        onClose={() => { if (!savingHall) { setShowAddHall(false); setEditingHall(null); } }}
        size="md"
      >
        <form onSubmit={saveHall} className="space-y-4">
          <Field label="Hall name *">
            <input required maxLength={120} value={newHallName} onChange={(event) => setNewHallName(event.target.value)} className="input" placeholder="e.g. Main Auditorium" />
          </Field>
          <Field label="Location *">
            <input required maxLength={120} value={newHallLocation} onChange={(event) => setNewHallLocation(event.target.value)} className="input" placeholder="Building and floor" />
          </Field>
          <Field label="Capacity *">
            <input required type="number" min="1" value={newHallCapacity} onChange={(event) => setNewHallCapacity(event.target.value)} className="input" placeholder="Maximum participants" />
          </Field>
          <Field label="Facilities (comma separated)">
            <input value={newHallFacilities} onChange={(event) => setNewHallFacilities(event.target.value)} className="input" placeholder="Projector, Wi-Fi, Audio system" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowAddHall(false)} disabled={savingHall}>Cancel</button>
            <button type="submit" className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50" disabled={savingHall}>
              {savingHall ? 'Saving…' : editingHall ? 'Save Changes' : 'Add Hall'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function BookingCalendar({bookings,hallName}:{bookings:Booking[];hallName:(id:string)=>string}){
  const [month,setMonth]=useState(()=>new Date());
  const first=new Date(month.getFullYear(),month.getMonth(),1),offset=first.getDay(),daysInMonth=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const cells=Array.from({length:Math.ceil((offset+daysInMonth)/7)*7},(_,index)=>{const day=index-offset+1;return day>0&&day<=daysInMonth?day:null;});
  const byDate=new Map<string,Booking[]>();for(const booking of bookings){const [year,monthNum,day]=booking.booking_date.split('-').map(Number);if(year===month.getFullYear()&&monthNum===month.getMonth()+1)byDate.set(booking.booking_date,[...(byDate.get(booking.booking_date)||[]),booking]);}
  return <section className="overflow-hidden rounded-xl border border-violet-100"><header className="flex items-center justify-between bg-violet-50 p-3"><button onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))} className="rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-sm text-violet-800">Previous</button><h3 className="font-semibold text-violet-950">{month.toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</h3><button onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))} className="rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-sm text-violet-800">Next</button></header><div className="grid grid-cols-7 bg-white">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day=><div key={day} className="border-b border-violet-100 bg-slate-50 p-2 text-center text-xs font-semibold text-slate-500">{day}</div>)}{cells.map((day,index)=>{const key=day?`${month.getFullYear()}-${String(month.getMonth()+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`:'';const entries=byDate.get(key)||[];return <div key={`${key}-${index}`} className="min-h-24 border-b border-r border-violet-50 p-1.5 sm:min-h-28"><span className="text-xs font-medium text-slate-600">{day||''}</span><div className="mt-1 space-y-1">{entries.slice(0,2).map(booking=><div key={booking.id} title={`${booking.event_name} · ${hallName(booking.hall_id)}`} className={`truncate rounded px-1.5 py-1 text-[10px] font-medium ${booking.status==='approved'?'bg-emerald-50 text-emerald-800':booking.status==='pending'?'bg-amber-50 text-amber-800':booking.status==='cancelled'?'bg-slate-100 text-slate-600':'bg-rose-50 text-rose-800'}`}>{formatTime(booking.start_time)} · {booking.event_name}</div>)}{entries.length>2&&<p className="text-[10px] text-slate-500">+{entries.length-2} more</p>}</div></div>})}</div></section>;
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
