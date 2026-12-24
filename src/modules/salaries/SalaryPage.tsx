import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Save, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import type { Role } from '@/types';

type Breakdown = { basic_pay: number; hra: number; allowances: number; deductions: number; net_salary: number };
type Revision = { previous_amount: number; revised_amount: number; previous_breakdown?: Breakdown; revised_breakdown?: Breakdown; previous_status?: string; previous_payment_date?: string | null; previous_published_at?: string | null; effective_date: string; updated_by_name: string; recorded_at?: string };
type Payment = { amount: number; payment_date: string; recorded_by: string };
type Row = { id: string; staff_id: string; staff_name: string; staff_email: string; department_id: string; month: string; basic_pay: number; hra: number; allowances: number; deductions: number; net_salary: number; status: string; payment_date?: string; published_at?: string; revision_history?: Revision[]; payment_entries?: Payment[] };
type StaffOption = { id: string; name: string; email: string; department_id: string };
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm';

export function SalaryPage({ role }: { role: Role }) {
  const admin = role === 'campus_admin' || role === 'super_admin';
  const [rows, setRows] = useState<Row[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [search, setSearch] = useState('');
  const [recordSearch, setRecordSearch] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [form, setForm] = useState({ staff_id: '', month: new Date().toISOString().slice(0, 7), basic_pay: '', hra: '', allowances: '', deductions: '', effective_date: new Date().toISOString().slice(0, 10) });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const result = await api.salaries.get(); setRows(result.data || []); setStaff(result.staff || []); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to load salary details.', 'error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const staffOptions = useMemo(() => staff.filter(person => `${person.name} ${person.email} ${person.department_id}`.toLowerCase().includes(search.toLowerCase())), [staff, search]);
  const visibleRows = useMemo(() => rows.filter(row => `${row.staff_name} ${row.staff_email} ${row.department_id} ${row.month}`.toLowerCase().includes(recordSearch.toLowerCase())), [rows, recordSearch]);
  const netSalary = Math.max(0, Number(form.basic_pay || 0) + Number(form.hra || 0) + Number(form.allowances || 0) - Number(form.deductions || 0));
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true);
    try { await api.salaries.post({ ...form, status: 'Pending' }); toast('Salary details saved and published.', 'success'); setForm({ ...form, staff_id: '', basic_pay: '', hra: '', allowances: '', deductions: '' }); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to save salary.', 'error'); }
    finally { setBusy(false); }
  };
  const recordPayment = async (row: Row) => {
    try { await api.salaries.patch(row.id, { payment_date: paymentDate }); toast('Payment recorded.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to record payment.', 'error'); }
  };
  const downloadPayslip = (row: Row) => {
    const win = window.open('', '_blank', 'width=800,height=900'); if (!win) return;
    const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] || char));
    win.document.write(`<!doctype html><html><head><title>VaishnavOne Payslip ${escape(row.month)}</title><style>body{font:16px Arial,sans-serif;color:#172033;max-width:720px;margin:48px auto}h1{color:#5521a6}table{width:100%;border-collapse:collapse;margin:24px 0}td{padding:12px;border-bottom:1px solid #ddd}.amount{text-align:right;font-weight:600}.total{font-size:20px;font-weight:bold}</style></head><body><h1>VaishnavOne Payslip</h1><h2>${escape(row.staff_name)}</h2><p>${escape(row.month)} · ${escape(row.staff_email)}</p><hr/><table><tr><td>Basic Pay</td><td class="amount">₹${Number(row.basic_pay || 0).toFixed(2)}</td></tr><tr><td>HRA</td><td class="amount">₹${Number(row.hra || 0).toFixed(2)}</td></tr><tr><td>Allowances</td><td class="amount">₹${Number(row.allowances || 0).toFixed(2)}</td></tr><tr><td>Deductions</td><td class="amount">− ₹${Number(row.deductions || 0).toFixed(2)}</td></tr><tr><td class="total">Net Salary</td><td class="amount total">₹${Number(row.net_salary || 0).toFixed(2)}</td></tr></table><p>Payment status: ${escape(row.status)}${row.payment_date ? ` · Paid ${escape(row.payment_date)}` : ''}</p><p>Published: ${escape(row.published_at || '—')}</p><script>window.onload=()=>window.print()</script></body></html>`); win.document.close(); win.focus();
  };
  return <main className="space-y-5">
    <header className="flex items-center justify-between"><div><h1 className="text-2xl font-bold text-slate-900">Salary Details</h1><p className="mt-1 text-sm text-slate-600">Monthly salary breakdown, payslips and payment history.</p></div><button type="button" onClick={() => void load()} className="rounded-lg border border-violet-200 bg-white p-2 text-violet-800" aria-label="Refresh salaries"><RefreshCw size={17}/></button></header>
    {admin && <form onSubmit={event => void save(event)} className="rounded-xl border border-violet-200 bg-violet-50/50 p-5"><h2 className="mb-3 font-semibold">Publish or revise monthly salary</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-sm">Find staff<Search size={15} className="absolute mt-3 ml-3 text-slate-400"/><input className={`${field} mt-1 pl-9`} placeholder="Search name, email or department" value={search} onChange={event => setSearch(event.target.value)}/><select required className={`${field} mt-2`} value={form.staff_id} onChange={event => setForm({ ...form, staff_id: event.target.value })}><option value="">Select staff member</option>{staffOptions.map(person => <option key={person.id} value={person.id}>{person.name} · {person.email} · {person.department_id}</option>)}</select></label>
      <label className="text-sm">Month<input required type="month" className={`${field} mt-1`} value={form.month} onChange={event => setForm({ ...form, month: event.target.value, effective_date: `${event.target.value}-01` })}/></label>
      <label className="text-sm">Effective date<input required type="date" className={`${field} mt-1`} value={form.effective_date} onChange={event => setForm({ ...form, effective_date: event.target.value })}/></label>
      {(['basic_pay','hra','allowances','deductions'] as const).map(key => <label className="text-sm capitalize" key={key}>{key.replace('_',' ')}<input required min="0" type="number" step="0.01" className={`${field} mt-1`} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })}/></label>)}
    </div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="rounded-lg border border-violet-100 bg-white px-3 py-2 text-sm font-semibold text-violet-950">Calculated Net Salary: ₹{netSalary.toFixed(2)}</p><button disabled={busy || !form.staff_id} className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Save size={15}/>Save & publish</button></div></form>}
    {admin && <label className="block text-sm text-slate-600">Filter salary and payroll history<input className={`${field} mt-1`} value={recordSearch} onChange={event => setRecordSearch(event.target.value)} placeholder="Search staff, department or month"/></label>}
    <section className="space-y-3">{visibleRows.length ? visibleRows.map(row => <article key={row.id} className="rounded-xl border border-violet-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-900">{row.staff_name} · {row.month}</h2><p className="text-sm text-slate-500">{row.staff_email} · {row.department_id}</p></div><span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800">{row.status}{row.payment_date ? ` · ${row.payment_date}` : ''}</span></div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{[['Basic Pay',row.basic_pay],['HRA',row.hra],['Allowances',row.allowances],['Deductions',row.deductions],['Net Salary',row.net_salary]].map(([label,value]) => <div key={String(label)} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 font-semibold">₹{Number(value).toFixed(2)}</p></div>)}</div>
      <div className="mt-4 flex flex-wrap items-end gap-2"><button type="button" onClick={() => downloadPayslip(row)} className="inline-flex items-center gap-2 rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800"><Download size={15}/>Download payslip PDF</button>{admin && row.status !== 'Paid' && <><label className="text-xs text-slate-600">Payment date<input type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} className={`${field} mt-1`}/></label><button type="button" onClick={() => void recordPayment(row)} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white">Record payment</button></>}</div>
      {!!row.revision_history?.length && <section className="mt-4 rounded-lg border border-violet-100 bg-violet-50/40 p-4"><h3 className="font-semibold text-violet-950">Previous salary revisions and payslips</h3><div className="mt-2 divide-y divide-violet-100">{row.revision_history.map((revision,index) => <div key={`${revision.recorded_at||revision.effective_date}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-slate-700"><span>₹{Number(revision.previous_amount).toFixed(2)} → ₹{Number(revision.revised_amount).toFixed(2)} <span className="text-slate-500">· Effective {revision.effective_date} · Updated by {revision.updated_by_name || 'Administrator'}</span></span>{revision.previous_breakdown && <button type="button" onClick={() => downloadPayslip({ ...row, ...revision.previous_breakdown!, status: revision.previous_status || 'Pending', payment_date: revision.previous_payment_date || undefined, published_at: revision.previous_published_at || undefined } as Row)} className="inline-flex items-center gap-1 rounded border border-violet-200 bg-white px-2 py-1 text-xs font-semibold text-violet-800"><Download size={13}/>Previous payslip</button>}</div>)}</div></section>}
      <section className="mt-3 rounded-lg bg-emerald-50/60 p-4"><h3 className="font-semibold text-emerald-950">Payment history</h3><p className="mt-1 text-sm text-slate-700">{row.month} · ₹{Number(row.net_salary).toFixed(2)} · {row.status}{row.payment_date ? ` · ${row.payment_date}` : ' · Payment date not recorded'}</p>{row.payment_entries?.map((payment,index)=><p key={`${payment.payment_date}-${index}`} className="mt-1 text-sm text-slate-600">Previous payment · ₹{Number(payment.amount).toFixed(2)} · Paid · {payment.payment_date}</p>)}</section></article>) : <p className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">{recordSearch ? 'No salary records match this search.' : admin ? 'No salary records yet. Publish a monthly salary above to make the record available to the staff member.' : 'No published salary records are available yet. Your salary details and payslips will appear here after an administrator publishes them.'}</p>}</section>
  </main>;
}
