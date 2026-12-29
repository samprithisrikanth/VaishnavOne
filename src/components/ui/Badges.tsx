import type { ComplaintStatus, ComplaintCategory, Priority, Role } from '@/types';
import { ROLE_LABELS } from '@/types';

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  const map: Record<ComplaintStatus, { container: string; dot: string }> = {
    Pending:              { container: 'bg-slate-100 text-slate-600',   dot: 'bg-slate-400' },
    'Under Review':       { container: 'bg-amber-50 text-amber-700',    dot: 'bg-amber-400' },
    Verified:             { container: 'bg-sky-50 text-sky-700',        dot: 'bg-sky-400' },
    Rejected:             { container: 'bg-rose-50 text-rose-700',      dot: 'bg-rose-400' },
    Assigned:             { container: 'bg-brand-50 text-brand-700',    dot: 'bg-brand-400' },
    'In Progress':        { container: 'bg-teal-50 text-teal-700',      dot: 'bg-teal-400' },
    'Pending Verification': { container: 'bg-violet-50 text-violet-700', dot: 'bg-violet-400' },
    Resolved:             { container: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-400' },
  };
  const { container, dot } = map[status] ?? map.Pending;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${container}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dot}`} />
      {status || 'Unknown'}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const map: Record<Priority, { container: string; dot: string; pulse?: boolean }> = {
    Low:    { container: 'bg-slate-100 text-slate-600',   dot: 'bg-slate-400' },
    Medium: { container: 'bg-sky-50 text-sky-700',        dot: 'bg-sky-400' },
    High:   { container: 'bg-orange-50 text-orange-700',  dot: 'bg-orange-400' },
    Urgent: { container: 'bg-rose-50 text-rose-700',      dot: 'bg-rose-500', pulse: true },
  };
  const { container, dot, pulse } = map[priority] ?? map.Low;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${container}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dot} ${pulse ? 'animate-pulse' : ''}`} />
      {priority || 'Unspecified'}
    </span>
  );
}

export function CategoryBadge({ category }: { category: ComplaintCategory }) {
  return (
    <span className="bg-slate-100 text-slate-600 rounded-md px-2 py-0.5 text-xs font-medium">
      {category}
    </span>
  );
}

export function Avatar({
  name,
  color,
  size = 'md',
  imageUrl,
}: {
  name: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  imageUrl?: string;
}) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const sizes = {
    sm: 'h-7 w-7 text-[10px]',
    md: 'h-8 w-8 text-xs',
    lg: 'h-12 w-12 text-sm',
  };
  return (
    <div className={`${sizes[size]} relative overflow-hidden rounded-full ${color} text-white font-semibold flex items-center justify-center shrink-0 ring-2 ring-white`}>
      {initials}
      {imageUrl && <img src={imageUrl} alt={`${name} profile`} className="absolute inset-0 h-full w-full rounded-full object-cover" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}
    </div>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  const ROLE_COLOURS: Record<Role, string> = {
    super_admin:       'bg-red-100 text-red-700',
    campus_admin:      'bg-brand-100 text-brand-700',
    hod:               'bg-purple-100 text-purple-700',
    staff:             'bg-blue-100 text-blue-700',
    student:           'bg-emerald-100 text-emerald-700',
    security:          'bg-orange-100 text-orange-700',
    maintenance:       'bg-amber-100 text-amber-700',
    event_coordinator: 'bg-teal-100 text-teal-700',
    apollo_caretaker:  'bg-rose-100 text-rose-700',
    librarian:         'bg-violet-100 text-violet-700',
    canteen_staff:     'bg-pink-100 text-pink-700',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${ROLE_COLOURS[role]}`}>
      {ROLE_LABELS[role]}
    </span>
  );
}
