import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  MapPin,
  Clock,
} from 'lucide-react';
import type { CampusEvent, EventStatus } from './event.types';

interface EventCalendarProps {
  events: CampusEvent[];
  onEventClick: (event: CampusEvent) => void;
}

const STATUS_COLOURS: Record<EventStatus, string> = {
  pending_hod: 'bg-amber-400',
  pending_admin: 'bg-orange-400',
  approved: 'bg-emerald-500',
  rejected: 'bg-red-400',
  cancelled: 'bg-slate-400',
  completed: 'bg-brand-500',
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatTime(time: string) {
  return new Date(`2000-01-01T${time}`).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function EventCalendar({ events, onEventClick }: EventCalendarProps) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);

  // Build calendar grid
  const { cells, eventsByDate } = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startOffset = firstDay.getDay(); // 0 = Sun

    // Build days array including leading/trailing blanks
    const days: (Date | null)[] = [];
    for (let i = 0; i < startOffset; i++) days.push(null);
    for (let d = 1; d <= lastDay.getDate(); d++) {
      days.push(new Date(year, month, d));
    }
    // Pad to full rows
    while (days.length % 7 !== 0) days.push(null);

    // Map events to dates
    const byDate = new Map<string, CampusEvent[]>();
    for (const event of events) {
      byDate.set(event.event_date, [
        ...(byDate.get(event.event_date) ?? []),
        event,
      ]);
    }

    return { cells: days, eventsByDate: byDate };
  }, [year, month, events]);

  function prevMonth() {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
    setSelectedDate(null);
  }

  function nextMonth() {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedDate(null);
  }

  function goToday() {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
    setSelectedDate(today);
  }

  // Local date string yyyy-mm-dd for a Date object
  function toLocalDate(d: Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  const selectedDateStr = selectedDate ? toLocalDate(selectedDate) : null;
  const selectedEvents = selectedDateStr
    ? (eventsByDate.get(selectedDateStr) ?? [])
    : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevMonth}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <h3 className="min-w-[160px] text-center text-base font-semibold text-slate-900">
            {MONTH_NAMES[month]} {year}
          </h3>

          <button
            type="button"
            onClick={nextMonth}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Next month"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={goToday}
          className="btn-secondary text-sm"
        >
          Today
        </button>

        {/* Legend */}
        <div className="ml-auto flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Approved
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            Pending
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-500" />
            Completed
          </span>
        </div>
      </div>

      {/* Grid */}
      <div className="overflow-hidden rounded-xl border border-slate-200">
        {/* Day names row */}
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50">
          {DAY_NAMES.map((d) => (
            <div
              key={d}
              className="py-2 text-center text-xs font-semibold text-slate-500"
            >
              {d}
            </div>
          ))}
        </div>

        {/* Date cells */}
        <div className="grid grid-cols-7">
          {cells.map((date, idx) => {
            if (!date) {
              return (
                <div
                  key={`blank-${idx}`}
                  className="min-h-[80px] border-b border-r border-slate-100 bg-slate-50/50 p-1"
                />
              );
            }

            const dateStr = toLocalDate(date);
            const dayEvents = eventsByDate.get(dateStr) ?? [];
            const isToday = isSameDay(date, today);
            const isSelected = selectedDate
              ? isSameDay(date, selectedDate)
              : false;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() =>
                  setSelectedDate(isSelected ? null : date)
                }
                className={`min-h-[80px] border-b border-r border-slate-100 p-1 text-left transition ${
                  isSelected
                    ? 'bg-brand-50'
                    : 'hover:bg-slate-50'
                }`}
              >
                {/* Date number */}
                <div
                  className={`mb-1 flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium ${
                    isToday
                      ? 'bg-brand-600 text-white'
                      : isSelected
                        ? 'bg-brand-100 text-brand-700'
                        : 'text-slate-700'
                  }`}
                >
                  {date.getDate()}
                </div>

                {/* Event dots */}
                <div className="flex flex-col gap-0.5">
                  {dayEvents.slice(0, 3).map((ev) => (
                    <div
                      key={ev.id}
                      className={`truncate rounded px-1 py-0.5 text-[10px] font-medium text-white ${
                        STATUS_COLOURS[ev.status]
                      }`}
                      title={ev.title}
                    >
                      {ev.title}
                    </div>
                  ))}
                  {dayEvents.length > 3 && (
                    <span className="text-[10px] text-slate-500">
                      +{dayEvents.length - 3} more
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected day event list */}
      {selectedDate && (
        <div className="rounded-xl border border-brand-200 bg-white p-4">
          <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-brand-900">
            <CalendarDays className="h-4 w-4" />
            Events on{' '}
            {selectedDate.toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </h4>

          {selectedEvents.length === 0 ? (
            <p className="text-sm text-slate-500">No events on this day.</p>
          ) : (
            <div className="space-y-3">
              {selectedEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onEventClick(ev)}
                  className="w-full rounded-lg border border-slate-200 p-3 text-left transition hover:border-brand-300 hover:bg-brand-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {ev.title}
                      </p>
                      <p className="mt-0.5 text-xs text-brand-600">
                        {ev.category}
                      </p>
                    </div>
                    <span
                      className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${STATUS_COLOURS[ev.status]}`}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatTime(ev.start_time)} – {formatTime(ev.end_time)}
                    </span>
                    {ev.venue_name && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {ev.venue_name}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
