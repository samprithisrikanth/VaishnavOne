import { Loader } from '@/components/ui/Loader';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Clock3, LogIn, LogOut, RefreshCw, Search, ShieldCheck, UserCheck, UsersRound } from 'lucide-react';
import type { Role, User } from '@/types';
import { PageHeader, StatCard } from '@/components/ui/StatCard';
import { api } from '@/lib/api';

type VisitorStatus = 'pending_approval' | 'approved' | 'rejected' | 'inside' | 'checked_out';
type VisitorRow = {
  id: string;
  visitor_full_name: string;
  mobile_number: string;
  email_address?: string | null;
  category: string;
  reason: string;
  person_to_meet_id: string;
  person_to_meet_name: string;
  person_to_meet_role: Role;
  visit_date: string;
  number_of_visitors: number;
  purpose: string;
  vehicle_registration_number?: string | null;
  status: VisitorStatus;
  decision_remarks?: string | null;
  registered_by_name?: string;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  created_at?: string;
};
type Recipient = { id: string; full_name: string; role: Role; department_id?: string | null };
type VisitorStats = { today_visitors: number; currently_inside: number; checked_out: number; pending_approval: number };

const timezone = import.meta.env.VITE_CAMPUS_TIMEZONE || 'Asia/Kolkata';
const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100';
const emptyStats: VisitorStats = { today_visitors: 0, currently_inside: 0, checked_out: 0, pending_approval: 0 };

function campusDate(date = new Date()) {
  return date.toLocaleDateString('en-CA', { timeZone: timezone });
}

function rangeFor(filter: 'today' | 'week' | 'custom', from: string, to: string) {
  const today = campusDate();
  if (filter === 'today') return { from: today, to: today };
  if (filter === 'custom') return { from, to };
  const [year, month, day] = today.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, day));
  const weekday = start.getUTCDay();
  start.setUTCDate(start.getUTCDate() - ((weekday + 6) % 7));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}

function dateTime(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
}

function statusLabel(status: VisitorStatus) {
  return ({ pending_approval: 'Pending approval', approved: 'Approved', rejected: 'Rejected', inside: 'Currently inside', checked_out: 'Checked out' })[status];
}

function StatusBadge({ status }: { status: VisitorStatus }) {
  const colors = status === 'approved' ? 'bg-sky-50 text-sky-800' : status === 'inside' ? 'bg-emerald-50 text-emerald-800' : status === 'checked_out' ? 'bg-slate-100 text-slate-700' : status === 'rejected' ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${colors}`}>{statusLabel(status)}</span>;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function VisitorManagement() {
  const today = campusDate();
  const [section, setSection] = useState<'register' | 'log'>('register');
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [recipientsLoaded, setRecipientsLoaded] = useState(false);
  const [rows, setRows] = useState<VisitorRow[]>([]);
  const [stats, setStats] = useState<VisitorStats>(emptyStats);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<'today' | 'week' | 'custom'>('today');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ visitor_full_name: '', mobile_number: '', email_address: '', category: 'Meeting', reason: '', person_to_meet_id: '', visit_date: today, number_of_visitors: '1', purpose: '', vehicle_registration_number: '' });

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const range = rangeFor(filter, fromDate, toDate);
    try {
      const [logResponse, statsResponse] = await Promise.all([
        api.visitors.get(`/visitors?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&limit=2000`),
        api.visitors.get(`/visitors/stats?today=${encodeURIComponent(today)}`),
      ]);
      setRows(logResponse.data || []);
      setStats(statsResponse.data || emptyStats);
    } catch (loadError) { setError(errorMessage(loadError, 'Unable to load visitor records.')); }
    finally { setLoading(false); }
  }, [filter, fromDate, toDate, today]);

  useEffect(() => {
    let active = true;
    void api.visitors.get('/visitors/recipients').then((response: { data: Recipient[] }) => {
      if (active) { setRecipients(response.data || []); setRecipientsLoaded(true); }
    }).catch((loadError: unknown) => {
      if (active) { setRecipientsLoaded(true); setError(errorMessage(loadError, 'Unable to load staff contacts.')); }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filteredRows = rows.filter((row) => `${row.visitor_full_name} ${row.mobile_number}`.toLowerCase().includes(search.trim().toLowerCase()));
  const updateForm = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function registerVisitor(event: FormEvent) {
    event.preventDefault(); setError(''); setMessage(''); setBusyId('registration');
    try {
      const response = await api.visitors.post('/visitors', { ...form, number_of_visitors: Number(form.number_of_visitors) });
      setMessage(`Visitor registered. Approval request sent for ${response.data?.person_to_meet_name || 'the selected staff member'}.`);
      setForm((current) => ({ ...current, visitor_full_name: '', mobile_number: '', email_address: '', reason: '', number_of_visitors: '1', purpose: '', vehicle_registration_number: '' }));
      setFilter('custom'); setFromDate(form.visit_date); setToDate(form.visit_date);
      setSection('log');
    } catch (registerError) { setError(errorMessage(registerError, 'Unable to register this visitor.')); }
    finally { setBusyId(''); }
  }

  async function moveVisitor(row: VisitorRow, action: 'check-in' | 'check-out') {
    setError(''); setMessage(''); setBusyId(row.id);
    try {
      await api.visitors.patch(`/visitors/${encodeURIComponent(row.id)}/${action}`, {});
      setMessage(action === 'check-in' ? `${row.visitor_full_name} checked in.` : `${row.visitor_full_name} checked out.`);
      await load();
    } catch (actionError) { setError(errorMessage(actionError, `Unable to ${action} this visitor.`)); }
    finally { setBusyId(''); }
  }

  return <div className="space-y-5">
    <PageHeader title="Visitor Management" subtitle="Register visitors, send approval requests, and record campus entry and exit." />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Today’s visitors" value={stats.today_visitors} icon={UsersRound} iconColor="text-violet-700" subtitle="Visit registrations for today" />
      <StatCard label="Currently inside" value={stats.currently_inside} icon={UserCheck} iconColor="text-emerald-700" subtitle="Visitors checked in" />
      <StatCard label="Checked out" value={stats.checked_out} icon={LogOut} iconColor="text-slate-600" subtitle="Completed visits" />
      <StatCard label="Pending approval" value={stats.pending_approval} icon={Clock3} iconColor="text-amber-700" subtitle="Waiting for staff review" />
    </div>

    {(error || message) && <p role={error ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || message}</p>}

    <div className="flex flex-wrap gap-2 rounded-2xl border border-violet-100 bg-white p-2">
      <button type="button" onClick={() => { setSection('register'); setError(''); setMessage(''); }} aria-pressed={section === 'register'} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${section === 'register' ? 'bg-violet-700 text-white' : 'text-violet-800 hover:bg-violet-50'}`}>New visitor registration</button>
      <button type="button" onClick={() => { setSection('log'); setError(''); setMessage(''); }} aria-pressed={section === 'log'} className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${section === 'log' ? 'bg-violet-700 text-white' : 'text-violet-800 hover:bg-violet-50'}`}>Visitor log</button>
    </div>

    {section === 'register' ? <section className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5"><h2 className="text-lg font-semibold text-slate-900">New visitor registration</h2><p className="mt-1 text-sm text-slate-500">The selected contact, their HOD, and campus administrators receive an approval notification.</p></div>
      <form onSubmit={(event) => void registerVisitor(event)} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">Visitor full name<input required maxLength={120} value={form.visitor_full_name} onChange={(event) => updateForm('visitor_full_name', event.target.value)} placeholder="Enter full name" className={`${inputClass} mt-1.5`} /></label>
        <label className="text-sm font-medium text-slate-700">Mobile number<input required type="tel" maxLength={24} value={form.mobile_number} onChange={(event) => updateForm('mobile_number', event.target.value)} placeholder="Enter mobile number" className={`${inputClass} mt-1.5`} /></label>
        <label className="text-sm font-medium text-slate-700">Email address <span className="font-normal text-slate-400">(optional)</span><input type="email" maxLength={254} value={form.email_address} onChange={(event) => updateForm('email_address', event.target.value)} placeholder="name@example.com" className={`${inputClass} mt-1.5`} /></label>
        <label className="text-sm font-medium text-slate-700">Visit category<select required value={form.category} onChange={(event) => updateForm('category', event.target.value)} className={`${inputClass} mt-1.5`}><option>Meeting</option><option>Parent / Guardian</option><option>Vendor</option><option>Delivery</option><option>Interview</option><option>Other</option></select></label>
        <label className="text-sm font-medium text-slate-700">Person to meet<select required value={form.person_to_meet_id} onChange={(event) => updateForm('person_to_meet_id', event.target.value)} className={`${inputClass} mt-1.5`}><option value="">Select staff member, HOD, or administrator</option>{recipients.map((recipient) => <option key={recipient.id} value={recipient.id}>{recipient.full_name} · {recipient.role.replaceAll('_', ' ')}</option>)}</select></label>
        <label className="text-sm font-medium text-slate-700">Visit date<input required type="date" value={form.visit_date} onChange={(event) => updateForm('visit_date', event.target.value)} className={`${inputClass} mt-1.5`} /></label>
        <label className="text-sm font-medium text-slate-700">Number of visitors<input required type="number" min={1} max={100} value={form.number_of_visitors} onChange={(event) => updateForm('number_of_visitors', event.target.value)} className={`${inputClass} mt-1.5`} /></label>
        <label className="text-sm font-medium text-slate-700">Vehicle registration number <span className="font-normal text-slate-400">(optional)</span><input maxLength={30} value={form.vehicle_registration_number} onChange={(event) => updateForm('vehicle_registration_number', event.target.value.toUpperCase())} placeholder="e.g. TN 00 AB 1234" className={`${inputClass} mt-1.5`} /></label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">Reason for visit<textarea required maxLength={1000} rows={2} value={form.reason} onChange={(event) => updateForm('reason', event.target.value)} placeholder="Why is the visitor coming to campus?" className={`${inputClass} mt-1.5`} /></label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">Purpose of visit<textarea required maxLength={1000} rows={3} value={form.purpose} onChange={(event) => updateForm('purpose', event.target.value)} placeholder="Add the visit purpose for the approver" className={`${inputClass} mt-1.5`} /></label>
        <div className="sm:col-span-2"><button disabled={busyId === 'registration' || recipients.length === 0} className="rounded-xl bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">{busyId === 'registration' ? 'Registering…' : recipients.length ? 'Register visitor and request approval' : recipientsLoaded ? 'No staff contacts available' : <Loader />}</button>{recipientsLoaded && !recipients.length && <p className="mt-2 text-xs text-rose-700">Ask an administrator to activate a staff or administrator account before registering a visitor.</p>}</div>
      </form>
    </section> : <section className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold text-slate-900">Visitor log</h2><p className="mt-1 text-sm text-slate-500">Search visitor registrations and record campus entry or exit.</p></div><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800 disabled:opacity-60"><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/>Refresh</button></div>
      <div className="mb-4 grid gap-3 md:grid-cols-[180px_1fr]">
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">Date range<select value={filter} onChange={(event) => setFilter(event.target.value as 'today' | 'week' | 'custom')} className={`${inputClass} mt-1.5 normal-case tracking-normal`}><option value="today">Today</option><option value="week">This Week</option><option value="custom">Custom date</option></select></label>
        <label className="text-xs font-semibold uppercase tracking-wide text-slate-500"><span className="inline-flex items-center gap-1.5"><Search size={14}/>Search visitor name or mobile</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Type a visitor name or mobile number" className={`${inputClass} mt-1.5 normal-case tracking-normal`} /></label>
      </div>
      {filter === 'custom' && <div className="mb-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium text-slate-700">From date<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className={`${inputClass} mt-1.5`} /></label><label className="text-sm font-medium text-slate-700">To date<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className={`${inputClass} mt-1.5`} /></label></div>}
      {loading ? <p role="status" className="py-8 text-center text-sm text-slate-500"><Loader /></p> : filteredRows.length ? <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="min-w-[1080px] w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">Visitor</th><th className="px-3 py-3">Person to meet</th><th className="px-3 py-3">Visit date / Category</th><th className="px-3 py-3">Entry time</th><th className="px-3 py-3">Exit time</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredRows.map((row) => <tr key={row.id} className="align-top"><td className="px-3 py-3"><p className="font-semibold text-slate-900">{row.visitor_full_name}</p><p className="mt-1 text-xs text-slate-500">{row.mobile_number}</p><p className="mt-1 text-xs text-slate-500">{row.number_of_visitors} visitor{row.number_of_visitors === 1 ? '' : 's'}</p></td><td className="px-3 py-3"><p className="font-medium text-slate-800">{row.person_to_meet_name}</p><p className="mt-1 text-xs capitalize text-slate-500">{row.person_to_meet_role.replaceAll('_', ' ')}</p></td><td className="px-3 py-3"><p>{row.visit_date}</p><p className="mt-1 text-xs text-slate-500">{row.category}</p></td><td className="px-3 py-3">{dateTime(row.checked_in_at)}</td><td className="px-3 py-3">{dateTime(row.checked_out_at)}</td><td className="px-3 py-3"><StatusBadge status={row.status}/>{row.decision_remarks && <p className="mt-1 max-w-48 text-xs text-slate-500">{row.decision_remarks}</p>}</td><td className="px-3 py-3">{row.status === 'approved' ? <button type="button" disabled={busyId === row.id} onClick={() => void moveVisitor(row, 'check-in')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><LogIn size={14}/>{busyId === row.id ? 'Saving…' : 'Check in'}</button> : row.status === 'inside' ? <button type="button" disabled={busyId === row.id} onClick={() => void moveVisitor(row, 'check-out')} className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 px-3 py-2 text-xs font-semibold text-violet-800 disabled:opacity-50"><LogOut size={14}/>{busyId === row.id ? 'Saving…' : 'Check out'}</button> : <span className="text-xs text-slate-400">—</span>}</td></tr>)}</tbody></table></div> : <p className="rounded-xl border border-dashed border-violet-200 bg-violet-50/50 px-4 py-10 text-center text-sm text-slate-500">No visitor records match these filters.</p>}
    </section>}
  </div>;
}

export function VisitorApprovalPage({ user }: { user: User }) {
  const [rows, setRows] = useState<VisitorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const response = await api.visitors.get('/visitors/approvals'); setRows(response.data || []); }
    catch (loadError) { setError(errorMessage(loadError, 'Unable to load visitor approvals.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function decide(row: VisitorRow, decision: 'approved' | 'rejected') {
    setBusyId(row.id); setError(''); setMessage('');
    try {
      await api.visitors.patch(`/visitors/${encodeURIComponent(row.id)}/decision`, { decision, remarks: remarks[row.id] || '' });
      setMessage(`${row.visitor_full_name}’s visit was ${decision}.`);
      await load();
    } catch (reviewError) { setError(errorMessage(reviewError, 'Unable to review this visitor request.')); }
    finally { setBusyId(''); }
  }

  return <div className="space-y-5">
    <PageHeader title="Visitor Approvals" subtitle={`Review visitor requests addressed to you or your department, ${user.name}.`} />
    {(error || message) && <p role={error ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || message}</p>}
    <section className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-slate-900">Pending visitor requests</h2><p className="mt-1 text-sm text-slate-500">Approved visitors can be checked in by Security after arriving at the gate.</p></div><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800 disabled:opacity-60"><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/>Refresh</button></div>
      {loading ? <p role="status" className="py-8 text-center text-sm text-slate-500"><Loader /></p> : rows.length ? <div className="space-y-3">{rows.map((row) => <article key={row.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{row.visitor_full_name}</h3><p className="mt-1 text-sm text-slate-500">{row.mobile_number}{row.email_address ? ` · ${row.email_address}` : ''}</p></div><StatusBadge status={row.status}/></div><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3"><div><dt className="text-xs font-semibold uppercase text-slate-500">Visit category</dt><dd className="mt-1 text-slate-800">{row.category}</dd></div><div><dt className="text-xs font-semibold uppercase text-slate-500">Visit date / visitors</dt><dd className="mt-1 text-slate-800">{row.visit_date} · {row.number_of_visitors}</dd></div><div><dt className="text-xs font-semibold uppercase text-slate-500">Registered by</dt><dd className="mt-1 text-slate-800">{row.registered_by_name || 'Security staff'}</dd></div><div className="sm:col-span-2 lg:col-span-3"><dt className="text-xs font-semibold uppercase text-slate-500">Reason and purpose</dt><dd className="mt-1 whitespace-pre-wrap text-slate-800">{row.reason}<br/>{row.purpose}</dd></div>{row.vehicle_registration_number && <div><dt className="text-xs font-semibold uppercase text-slate-500">Vehicle</dt><dd className="mt-1 text-slate-800">{row.vehicle_registration_number}</dd></div>}</dl><div className="mt-4 flex flex-col gap-2 sm:flex-row"><input maxLength={500} value={remarks[row.id] || ''} onChange={(event) => setRemarks((current) => ({ ...current, [row.id]: event.target.value }))} placeholder="Optional decision note" className={`${inputClass} min-w-0 flex-1`} /><button type="button" disabled={busyId === row.id} onClick={() => void decide(row, 'rejected')} className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50">Reject</button><button type="button" disabled={busyId === row.id} onClick={() => void decide(row, 'approved')} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><ShieldCheck size={15}/>{busyId === row.id ? 'Saving…' : 'Approve'}</button></div></article>)}</div> : <p className="rounded-xl border border-dashed border-violet-200 bg-violet-50/50 px-4 py-10 text-center text-sm text-slate-500">There are no visitor requests waiting for your review.</p>}
    </section>
  </div>;
}
