import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock3, Loader2, MapPin, RefreshCw, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import { getCampusEvents } from '@/lib/events';
import type { CampusEvent } from '@/modules/events/event.types';

type HallBooking = { id: string; hall_id: string; event_name: string; chief_guest?: string; purpose: string; booking_date: string; start_time: string; end_time: string; status: string };
type CampusItem = { id: string; title: string; chiefGuest?: string; date: string; start: string; end: string; venue: string; description: string };
type Hall = { id: string; name: string; location?: string };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const dateLabel = (date: string) => new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' });
const timeLabel = (time: string) => new Date(`1970-01-01T${time}:00`).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });

export function StudentCampusEvents() {
  const [items, setItems] = useState<CampusItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [events, bookingResult] = await Promise.all([
        getCampusEvents(),
        api.from('hall_bookings').select('id, hall_id, event_name, chief_guest, purpose, booking_date, start_time, end_time, status').eq('status', 'approved').order('booking_date'),
      ]);
      if (bookingResult.error) throw bookingResult.error;
      const bookings = (bookingResult.data || []) as HallBooking[];
      const hallIds = [...new Set(bookings.map((booking) => booking.hall_id).filter(Boolean))];
      let hallNames: Record<string, string> = {};
      if (hallIds.length) {
        const hallResult = await api.from('campus_halls').select('id, name, location').in('id', hallIds);
        if (hallResult.error) throw hallResult.error;
        hallNames = Object.fromEntries(((hallResult.data || []) as Hall[]).map((hall) => [hall.id, hall.location ? `${hall.name} · ${hall.location}` : hall.name]));
      }
      const cutoff = today();
      const eventItems: CampusItem[] = (events as CampusEvent[]).filter((event) => event.status === 'approved' && event.event_date >= cutoff).map((event) => ({
        id: `event-${event.id}`, title: event.title, chiefGuest: (event as CampusEvent & { chief_guest?: string }).chief_guest,
        date: event.event_date, start: event.start_time, end: event.end_time, venue: event.venue_name || 'Venue to be announced', description: event.description || 'Event details will be announced soon.',
      }));
      const bookingItems: CampusItem[] = bookings.filter((booking) => booking.booking_date >= cutoff).map((booking) => ({
        id: `booking-${booking.id}`, title: booking.event_name, chiefGuest: booking.chief_guest,
        date: booking.booking_date, start: booking.start_time, end: booking.end_time,
        venue: hallNames[booking.hall_id] || 'Campus venue', description: booking.purpose || 'Additional event details have not been provided.',
      }));
      setItems([...eventItems, ...bookingItems].sort((left, right) => `${left.date} ${left.start}`.localeCompare(`${right.date} ${right.start}`)));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load campus events.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 bg-violet-50/70 px-4 py-3 sm:px-5"><div><h2 className="font-semibold text-violet-950">Campus events</h2><p className="mt-1 text-sm text-slate-600">Upcoming events and activities taking place across campus halls.</p></div><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50"><RefreshCw size={15}/>Refresh</button></div>
    {loading ? <div className="flex justify-center py-12"><Loader2 className="animate-spin text-violet-700"/></div> : error ? <p role="alert" className="m-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p> : items.length === 0 ? <p className="px-4 py-12 text-center text-sm text-slate-500">No upcoming campus events have been announced.</p> : <div className="divide-y divide-violet-100">{items.map((item) => <article key={item.id} className="grid gap-3 p-4 transition hover:bg-violet-50/60 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-5 sm:px-5"><div className="min-w-0"><h3 className="break-words font-semibold text-violet-950">{item.title}</h3><div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600"><span className="inline-flex items-center gap-1.5"><CalendarDays size={15} className="text-violet-600"/>{dateLabel(item.date)}</span><span className="inline-flex items-center gap-1.5"><Clock3 size={15} className="text-violet-600"/>{timeLabel(item.start)}–{timeLabel(item.end)}</span><span className="inline-flex items-center gap-1.5"><MapPin size={15} className="text-violet-600"/>{item.venue}</span>{item.chiefGuest && <span className="inline-flex items-center gap-1.5"><UserRound size={15} className="text-violet-600"/>Chief guest: {item.chiefGuest}</span>}</div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.description}</p></div></article>)}</div>}
  </section>;
}
