import { Loader } from '@/components/ui/Loader';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Building2, CalendarCheck2, CalendarDays, Clock3, Copy, FileText, RefreshCw, Send, Settings2, Sparkles } from 'lucide-react';
import type { User } from '@/types';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import { ReportChart } from '@/components/ui/ReportChart';
import { StatCard } from '@/components/ui/StatCard';

type LeaveType = { id: string; code: string; name: string; applies_to: string; is_active?: boolean; paid?: boolean; requires_document?: boolean };
type Decision = { action: string; actor_id: string; actor_name: string; actor_role: string; remarks?: string; at: string };
type Application = { id: string; applicant_id: string; applicant_name: string; applicant_email: string; applicant_role: string; department_id: string; academic_year: string; letter_from?: string; letter_to?: string; letter_subject?: string; letter_date?: string; leave_type: string; start_date: string; end_date: string; partial_day: string; duration_days: number; reason: string; status: string; current_stage: string; approval_history: Decision[]; document_path?: string; document_name?: string; document_mime_type?: string; can_approve?: boolean };
type Staff = { id: string; name: string; email: string; department_id: string };
type Balance = { id: string; staff_id: string; staff_name: string; department_id: string; leave_type: string; year: string; allocated: number; used: number; remaining: number };
type Data = { data: Application[]; types: LeaveType[]; balances: Balance[]; staff: Staff[] };
type LeaveReport = { period: 'week' | 'month'; from: string; to: string; departments: { department: string; applications: number; days: number; reasons: { reason: string; applications: number; days: number }[] }[] };
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400';
const button = 'inline-flex items-center justify-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-semibold text-violet-800 disabled:opacity-50';
const today = () => new Date().toISOString().slice(0, 10);
const adminRoles = ['campus_admin', 'super_admin'];
const dateLabel = (value: string) => value ? new Date(`${value}T00:00:00`).toLocaleDateString() : '—';
const stageLabel = (stage: string) => ({ department_staff: 'Department staff review', hod: 'HOD review', campus_admin: 'HOD review', closed: 'Complete' }[stage] || stage);

export function LeavePage({ user }: { user: User }) {
  const admin = adminRoles.includes(user.role);
  const student = user.role === 'student';
  const [view, setView] = useState<'applications' | 'balances' | 'types'>('applications');
  const [data, setData] = useState<Data | null>(null);
  const [report, setReport] = useState<LeaveReport | null>(null);
  const [reportPeriod, setReportPeriod] = useState<'week' | 'month'>('week');
  const [reportDate, setReportDate] = useState(today());
  const [parentMessages, setParentMessages] = useState<Record<string, string>>({});
  const [parentMessageLoading, setParentMessageLoading] = useState<string | null>(null);
  const [filter, setFilter] = useState({ department: '', year: '', applicant_role: '', applicant: '', status: '', from: '', to: '' });
  const [form, setForm] = useState({ leave_type: '', start_date: today(), end_date: today(), partial_day: 'full', reason: '', letter_to: user.role === 'student' ? `The Department Staff and Head of Department${user.department ? `, ${user.department}` : ''}` : '', letter_subject: 'Request for Leave', letter_date: today() });
  const [file, setFile] = useState<File | null>(null);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [typeForm, setTypeForm] = useState({ code: '', name: '', applies_to: 'all', paid: true, requires_document: false });
  const [balanceForm, setBalanceForm] = useState({ staff_id: '', leave_type: '', year: String(new Date().getFullYear()), allocated: '' });
  const [busy, setBusy] = useState(false);
  const query = useMemo(() => { const params = new URLSearchParams(); Object.entries(filter).forEach(([key, value]) => { if (value) params.set(key, value); }); return params.toString(); }, [filter]);
  const load = useCallback(async () => {
    try {
      if (admin) setReport((await api.leaves.stats(reportPeriod, reportDate)).data);
      else setData(await api.leaves.get(query));
    }
    catch (e) { toast(e instanceof Error ? e.message : 'Unable to load leave records.', 'error'); }
  }, [admin, query, reportDate, reportPeriod]);
  useEffect(() => { void load(); }, [load]);
  const run = async (task: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try { await task(); toast(success, 'success'); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Leave action failed.', 'error'); }
    finally { setBusy(false); }
  };
  const availableTypes = (data?.types || []).filter(type => type.is_active !== false && (type.applies_to === 'all' || type.applies_to === user.role || (user.role === 'hod' && type.applies_to === 'staff')));
  const filteredApplications = data?.data || [];
  const pending = filteredApplications.filter(row => row.status === 'pending').length;
  const approved = filteredApplications.filter(row => row.status === 'approved').length;
  const duration = form.partial_day === 'full' ? Math.max(1, Math.floor((Date.parse(`${form.end_date}T00:00:00`) - Date.parse(`${form.start_date}T00:00:00`)) / 86400000) + 1) : 0.5;
  const apply = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      let documentFields = {};
      if (file) { const uploaded = await api.leaves.upload(file); documentFields = { document_path: uploaded.data.id }; }
      await api.leaves.post({ ...form, ...documentFields });
      setForm({ leave_type: '', start_date: today(), end_date: today(), partial_day: 'full', reason: '', letter_to: user.role === 'student' ? `The Department Staff and Head of Department${user.department ? `, ${user.department}` : ''}` : '', letter_subject: 'Request for Leave', letter_date: today() }); setFile(null);
      const input = document.getElementById('leave-supporting-document') as HTMLInputElement | null; if (input) input.value = '';
    }, 'Leave application submitted.');
  };
  const openDocument = async (row: Application) => {
    try { await api.leaves.openDocument(row.document_path || ''); }
    catch (e) { toast(e instanceof Error ? e.message : 'Unable to open supporting document.', 'error'); }
  };
  const exportReport = () => {
    const headers = ['Applicant', 'Role', 'Department', 'Academic year', 'Leave type', 'Start date', 'End date', 'Duration days', 'Reason', 'Status', 'Current approval stage', 'Approval history'];
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const lines = [headers, ...filteredApplications.map(row => [row.applicant_name, row.applicant_role, row.department_id, row.academic_year, row.leave_type, row.start_date, row.end_date, row.duration_days, row.reason, row.status, row.current_stage, (row.approval_history || []).map(item => `${item.actor_name} ${item.action}${item.remarks ? `: ${item.remarks}` : ''}`).join(' | ')])].map(line => line.map(escape).join(','));
    const url = URL.createObjectURL(new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `leave-report-${today()}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const setTypeStatus = (type: LeaveType) => void run(() => api.leaves.updateType(type.id, { is_active: type.is_active === false }), type.is_active === false ? 'Leave type activated.' : 'Leave type deactivated.');
  const generateParentMessage = async (row: Application) => {
    setParentMessageLoading(row.id);
    try {
      const { data: result, error: requestError } = await api.functions.invoke('classify-weekly-latecomers', {
        body: { action: 'leave-parent-message', applicationId: row.id },
      });
      if (requestError || !result?.success || !result.message) throw requestError ?? new Error(result?.error || 'Unable to prepare a parent message.');
      setParentMessages(current => ({ ...current, [row.id]: result.message }));
      toast(result.warning || `Parent message prepared (${result.provider || 'AI'}). Review it before use.`, result.warning ? 'info' : 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Unable to prepare a parent message.', 'error');
    } finally {
      setParentMessageLoading(null);
    }
  };
  const exportStatistics = () => {
    if (!report) return;
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = [['Department', 'Reason category', 'Applications', 'Leave days']];
    report.departments.forEach(department => department.reasons.forEach(reason => rows.push([
      department.department, reason.reason, String(reason.applications), String(reason.days),
    ])));
    const url = URL.createObjectURL(new Blob([`\uFEFF${rows.map(row => row.map(escape).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `leave-statistics-${report.from}-${report.to}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  if (admin) {
    const totalApplications = report?.departments.reduce((total, item) => total + item.applications, 0) || 0;
    const totalDays = report?.departments.reduce((total, item) => total + item.days, 0) || 0;
    const reasonTotals = new Map<string, number>();
    report?.departments.forEach(department => department.reasons.forEach(reason => {
      reasonTotals.set(reason.reason, (reasonTotals.get(reason.reason) || 0) + reason.applications);
    }));
    const departmentChart = (report?.departments || [])
      .map(item => ({ label: item.department, value: item.days }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
    const reasonChart = [...reasonTotals]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
    return <main className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-violet-600 pl-4">
        <div><h1 className="text-2xl font-bold text-slate-900">Student Leave Overview</h1><p className="mt-1 text-sm text-slate-600">Campus-wide approved leave trends by department and reason. No letters or individual applications are displayed.</p></div>
        <button onClick={() => void load()} className={secondary} type="button" aria-label="Refresh leave statistics"><RefreshCw size={16}/>Refresh</button>
      </header>
      <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium text-slate-700">Report period<select className={`${field} mt-1 min-w-36`} value={reportPeriod} onChange={event => setReportPeriod(event.target.value as 'week' | 'month')}><option value="week">Weekly</option><option value="month">Monthly</option></select></label>
          <label className="text-sm font-medium text-slate-700">{reportPeriod === 'week' ? 'Choose a date in the week' : 'Report month'}<input type={reportPeriod === 'week' ? 'date' : 'month'} className={`${field} mt-1`} value={reportPeriod === 'week' ? reportDate : reportDate.slice(0, 7)} onChange={event => setReportDate(reportPeriod === 'week' ? event.target.value : `${event.target.value}-01`)}/></label>
          {report && <p className="pb-2 text-sm font-medium text-violet-900">{dateLabel(report.from)} – {dateLabel(report.to)}</p>}
        </div>
        <button type="button" onClick={exportStatistics} disabled={!report?.departments.length} className={`${secondary} disabled:opacity-50`}>Export statistics CSV</button>
      </section>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Approved requests" value={totalApplications} icon={CalendarCheck2} color="navy" subtitle="Student leave in this period"/>
        <StatCard label="Leave days taken" value={totalDays} icon={Clock3} color="teal" subtitle="Days overlapping the selected period"/>
        <StatCard label="Departments affected" value={report?.departments.filter(item => item.department !== 'Unassigned').length || 0} icon={Building2} color="sky" subtitle="With approved student leave"/>
        <StatCard label="Average days per request" value={totalApplications ? (totalDays / totalApplications).toFixed(1) : '0.0'} icon={BarChart3} color="amber" subtitle="Across approved requests"/>
      </section>
      {report?.departments.length ? <>
        <section className="grid gap-4 xl:grid-cols-2">
          <ReportChart title="Leave days by department" description="Departments with the most approved student leave days in this period." unit=" days" rows={departmentChart}/>
          <ReportChart title="Leave reason categories" description="Broad categories inferred from approved requests, not the letter text." unit=" requests" rows={reasonChart}/>
        </section>
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-sm">
          <header className="border-b border-violet-100 bg-violet-50/70 px-4 py-4 sm:px-5"><h2 className="font-semibold text-violet-950">Department breakdown</h2><p className="mt-1 text-sm text-slate-600">Approved request totals and broad reason categories. Leave letters and personal details are excluded.</p></header>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-white text-xs uppercase tracking-wide text-slate-500"><tr><th className="p-3 sm:p-4">Department / reason category</th><th className="p-3 text-right sm:p-4">Requests</th><th className="p-3 text-right sm:p-4">Leave days</th></tr></thead><tbody>{report.departments.map(department => <Fragment key={department.department}><tr className="border-t border-slate-100 bg-slate-50/70"><td className="p-3 font-semibold text-slate-900 sm:p-4">{department.department}</td><td className="p-3 text-right font-semibold tabular-nums sm:p-4">{department.applications}</td><td className="p-3 text-right font-semibold tabular-nums sm:p-4">{department.days}</td></tr>{department.reasons.map((item, index) => <tr key={`${item.reason}-${index}`} className="border-t border-slate-50"><td className="py-2 pl-7 pr-3 text-slate-600 sm:pl-9">↳ {item.reason}</td><td className="p-3 text-right tabular-nums text-slate-600">{item.applications}</td><td className="p-3 text-right tabular-nums text-slate-600">{item.days}</td></tr>)}</Fragment>)}</tbody></table></div>
        </section>
      </> : <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><CalendarDays className="mx-auto h-8 w-8 text-slate-400"/><p className="mt-3 font-semibold text-slate-800">{report ? 'No approved student leave for this period' : <Loader />}</p><p className="mt-1 text-sm text-slate-500">{report ? 'Try selecting another week or month to view department statistics.' : null}</p></section>}
    </main>;
  }

  return <main className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">Leave Management</h1><p className="mt-1 text-sm text-slate-600">{student ? 'Submit and track your leave requests.' : admin ? 'View student leave statistics.' : 'Review student leave requests and track their approval history.'}</p></div><button onClick={() => void load()} className={secondary} type="button" aria-label="Refresh leave records"><RefreshCw size={16}/></button></header>
    {!student && <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-violet-200 bg-violet-50 p-4"><p className="text-sm text-violet-800">Applications in view</p><p className="mt-1 text-2xl font-bold">{filteredApplications.length}</p></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-sm text-amber-900">Pending</p><p className="mt-1 text-2xl font-bold">{pending}</p></div><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-sm text-emerald-900">Approved</p><p className="mt-1 text-2xl font-bold">{approved}</p></div></div>}
    {!student && <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">{([['applications','Applications'],['balances','Staff leave balances'],...(admin ? [['types','Leave types']] : [])] as string[][]).map(([key,label]) => <button key={key} type="button" onClick={() => setView(key as typeof view)} className={view === key ? button : secondary}>{key === 'types' && <Settings2 size={15}/>} {label}</button>)}</nav>}

    {view === 'applications' && <>
      {student && <form onSubmit={apply} className="space-y-4 rounded-xl border border-violet-200 bg-violet-50/50 p-5"><div><h2 className="font-semibold text-violet-950">Apply for leave</h2><p className="mt-1 text-sm text-slate-600">Your request is sent through the applicable department approval workflow.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm">Leave type<select required className={`${field} mt-1`} value={form.leave_type} onChange={e => setForm({ ...form, leave_type: e.target.value })}><option value="">Select leave type</option>{availableTypes.map(type => <option key={type.id} value={type.code}>{type.name}</option>)}</select></label><label className="text-sm">From<input required type="date" min={today()} className={`${field} mt-1`} value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value, end_date: e.target.value > form.end_date ? e.target.value : form.end_date, partial_day: e.target.value === form.end_date ? form.partial_day : 'full' })}/></label><label className="text-sm">To<input required type="date" min={form.start_date} className={`${field} mt-1`} value={form.end_date} onChange={e => setForm({ ...form, end_date: e.target.value, partial_day: e.target.value === form.start_date ? form.partial_day : 'full' })}/></label><label className="text-sm">Duration type<select className={`${field} mt-1`} value={form.partial_day} disabled={form.start_date !== form.end_date} onChange={e => setForm({ ...form, partial_day: e.target.value })}><option value="full">Full day</option><option value="first_half">First half</option><option value="second_half">Second half</option></select></label></div>
        <label className="block text-sm">Reason<textarea required maxLength={3000} className={`${field} mt-1 min-h-24`} value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="Explain the reason for your leave"/></label>
        <label className="block text-sm">Supporting document (optional, PDF/JPG/PNG, up to 10 MB)<input id="leave-supporting-document" type="file" accept="application/pdf,image/jpeg,image/png" className={`${field} mt-1`} onChange={e => setFile(e.target.files?.[0] || null)}/></label>
        <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-slate-600">Requested duration: {duration} day{duration === 1 ? '' : 's'}</span><button disabled={busy || !availableTypes.length} className={button}><Send size={15}/>{busy ? 'Submitting…' : 'Submit leave application'}</button></div>
      </form>}
      {!student && <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6"><label className="text-xs font-semibold text-slate-600">Department<input className={`${field} mt-1`} placeholder="All departments" value={filter.department} onChange={e => setFilter({ ...filter, department: e.target.value })} disabled={user.role === 'hod' || user.role === 'staff'}/></label><label className="text-xs font-semibold text-slate-600">Academic year<input className={`${field} mt-1`} value={filter.year} onChange={e => setFilter({ ...filter, year: e.target.value })} placeholder="Any year"/></label><label className="text-xs font-semibold text-slate-600">Applicant role<select className={`${field} mt-1`} value={filter.applicant_role} onChange={e => setFilter({ ...filter, applicant_role: e.target.value })}><option value="">All roles</option><option value="student">Student</option><option value="staff">Staff</option><option value="hod">HOD</option></select></label>{admin && <label className="text-xs font-semibold text-slate-600">Staff applicant<select className={`${field} mt-1`} value={filter.applicant} onChange={e => setFilter({ ...filter, applicant: e.target.value })}><option value="">All applicants</option>{data?.staff.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}<label className="text-xs font-semibold text-slate-600">Status<select className={`${field} mt-1`} value={filter.status} onChange={e => setFilter({ ...filter, status: e.target.value })}><option value="">All statuses</option>{['pending','approved','rejected','cancelled'].map(s => <option key={s}>{s}</option>)}</select></label><label className="text-xs font-semibold text-slate-600">From<input type="date" className={`${field} mt-1`} value={filter.from} onChange={e => setFilter({ ...filter, from: e.target.value })}/></label><label className="text-xs font-semibold text-slate-600">To<input type="date" className={`${field} mt-1`} value={filter.to} onChange={e => setFilter({ ...filter, to: e.target.value })}/></label></section>}
      <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-slate-900">{student ? 'My leave history' : 'Leave applications and approval history'}</h2>{!student && <button type="button" onClick={exportReport} className={secondary}>Generate CSV report</button>}</div>{filteredApplications.length ? filteredApplications.map(row => <article key={row.id} className="space-y-3 rounded-xl border border-violet-200 bg-white p-4 sm:p-5"><header className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-violet-950">{row.applicant_name || row.applicant_role} · {row.leave_type || 'Leave request'}</h3><p className="mt-1 text-sm text-slate-600">{dateLabel(row.start_date)}{row.end_date !== row.start_date ? ` – ${dateLabel(row.end_date)}` : ''} · {row.duration_days} day{row.duration_days === 1 ? '' : 's'}{row.partial_day && row.partial_day !== 'full' ? ` · ${row.partial_day.replace('_',' ')}` : ''}</p><p className="mt-1 text-xs text-slate-500">{row.applicant_role} · {row.department_id || 'Department not recorded'}{row.academic_year ? ` · ${row.academic_year}` : ''}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${row.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : row.status === 'rejected' ? 'bg-rose-100 text-rose-800' : row.status === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>{row.status === 'pending' ? stageLabel(row.current_stage) : row.status}</span></header>
        <p className="whitespace-pre-wrap text-sm text-slate-700">{row.reason}</p>
        {row.document_path && <button type="button" onClick={() => void openDocument(row)} className="inline-flex items-center gap-2 rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800"><FileText size={15}/>{row.document_name || 'Open supporting document'}</button>}
        {!!row.approval_history?.length && <div className="space-y-2 rounded-lg bg-slate-50 p-3"><h4 className="text-sm font-semibold">Approval history</h4>{row.approval_history.map((entry,index) => <div key={`${entry.at}-${index}`} className="border-t border-slate-200 pt-2 text-sm"><p className="font-medium capitalize">{entry.action} · {entry.actor_name} ({entry.actor_role}) <span className="font-normal text-slate-500">· {new Date(entry.at).toLocaleString()}</span></p>{entry.remarks && <p className="mt-1 text-slate-600">{entry.remarks}</p>}</div>)}</div>}
        {row.can_approve && row.status === 'pending' && <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
          {user.role === 'hod' && row.applicant_role === 'student' && row.duration_days > 2 && <div className="space-y-2 rounded-lg border border-violet-200 bg-white p-3"><div><p className="font-semibold text-violet-950">Parent concern (optional)</p><p className="text-xs text-slate-600">Prepare an AI-assisted message, review it, and contact the parent through your usual channel if needed.</p></div>{parentMessages[row.id] ? <><textarea className={field} rows={6} value={parentMessages[row.id]} onChange={event => setParentMessages(current => ({ ...current, [row.id]: event.target.value }))}/><button type="button" className={secondary} onClick={async () => { try { await navigator.clipboard.writeText(parentMessages[row.id]); toast('Parent message copied.', 'success'); } catch { toast('Unable to copy the message in this browser.', 'error'); } }}><Copy size={14}/>Copy parent message</button></> : <button type="button" disabled={parentMessageLoading === row.id} className={secondary} onClick={() => void generateParentMessage(row)}><Sparkles size={14}/>{parentMessageLoading === row.id ? 'Preparing message…' : 'Prepare parent message'}</button>}</div>}
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]"><textarea className={field} rows={2} placeholder="Approval remarks (required when rejecting)" value={remarks[row.id] || ''} onChange={e => setRemarks({ ...remarks, [row.id]: e.target.value })}/><button type="button" disabled={busy} className={button} onClick={() => void run(() => api.leaves.review(row.id, { action: 'approve', remarks: remarks[row.id] || '' }), 'Leave request approved.')}>Approve</button><button type="button" disabled={busy || !(remarks[row.id] || '').trim()} className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" onClick={() => void run(() => api.leaves.review(row.id, { action: 'reject', remarks: remarks[row.id] }), 'Leave request rejected.')}>Reject</button></div>
        </div>}
        {row.applicant_id === user.id && row.status === 'pending' && <button type="button" disabled={busy} className={secondary} onClick={() => { if (window.confirm('Cancel this pending leave application?')) void run(() => api.leaves.cancel(row.id), 'Leave application cancelled.'); }}>Cancel pending application</button>}
      </article>) : <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">No leave applications match this view.</p>}</section>
    </>}

    {view === 'balances' && <section className="space-y-4"><h2 className="font-semibold">{admin ? 'Staff leave balances' : 'My available leave balance'}</h2>{admin && <form className="grid gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-4 sm:grid-cols-2 lg:grid-cols-5" onSubmit={e => { e.preventDefault(); void run(() => api.leaves.setBalance({ ...balanceForm, allocated: Number(balanceForm.allocated) }), 'Staff leave balance saved.'); }}><label className="text-sm">Staff<select required className={`${field} mt-1`} value={balanceForm.staff_id} onChange={e => setBalanceForm({ ...balanceForm, staff_id: e.target.value })}><option value="">Select staff</option>{data?.staff.map(person => <option key={person.id} value={person.id}>{person.name} · {person.department_id}</option>)}</select></label><label className="text-sm">Leave type<select required className={`${field} mt-1`} value={balanceForm.leave_type} onChange={e => setBalanceForm({ ...balanceForm, leave_type: e.target.value })}><option value="">Select leave type</option>{data?.types.map(type => <option key={type.id} value={type.name}>{type.name}</option>)}</select></label><label className="text-sm">Year<input required pattern="[0-9]{4}" className={`${field} mt-1`} value={balanceForm.year} onChange={e => setBalanceForm({ ...balanceForm, year: e.target.value })}/></label><label className="text-sm">Allocated days<input required type="number" min="0" max="366" step="0.5" className={`${field} mt-1`} value={balanceForm.allocated} onChange={e => setBalanceForm({ ...balanceForm, allocated: e.target.value })}/></label><button disabled={busy} className={`${button} self-end`}>Save balance</button></form>}
      {data?.balances.length ? <div className="overflow-x-auto rounded-xl border border-violet-200 bg-white"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-violet-50 text-violet-950"><tr>{['Staff','Leave type','Year','Allocated','Used','Remaining'].map(label => <th key={label} className="p-3">{label}</th>)}</tr></thead><tbody>{data.balances.map(balance => <tr key={balance.id} className="border-t border-slate-100"><td className="p-3">{balance.staff_name}</td><td className="p-3">{balance.leave_type}</td><td className="p-3">{balance.year}</td><td className="p-3">{balance.allocated}</td><td className="p-3">{balance.used}</td><td className="p-3 font-semibold">{balance.remaining}</td></tr>)}</tbody></table></div> : <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-500">No leave balances have been configured.</p>}</section>}

    {view === 'types' && admin && <section className="space-y-4"><h2 className="font-semibold">Manage leave types</h2><form className="grid gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-4 sm:grid-cols-2 lg:grid-cols-5" onSubmit={e => { e.preventDefault(); void run(() => api.leaves.createType(typeForm), 'Leave type created.'); setTypeForm({ code: '', name: '', applies_to: 'all', paid: true, requires_document: false }); }}><label className="text-sm">Code<input required pattern="[a-zA-Z0-9_-]{2,40}" className={`${field} mt-1`} value={typeForm.code} onChange={e => setTypeForm({ ...typeForm, code: e.target.value })}/></label><label className="text-sm">Name<input required className={`${field} mt-1`} value={typeForm.name} onChange={e => setTypeForm({ ...typeForm, name: e.target.value })}/></label><label className="text-sm">Available to<select className={`${field} mt-1`} value={typeForm.applies_to} onChange={e => setTypeForm({ ...typeForm, applies_to: e.target.value })}><option value="all">Students and staff</option><option value="student">Students</option><option value="staff">Staff</option></select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={typeForm.paid} onChange={e => setTypeForm({ ...typeForm, paid: e.target.checked })}/>Paid leave</label><button disabled={busy} className={`${button} self-end`}>Add leave type</button></form><div className="space-y-2">{data?.types.map(type => <article key={type.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3"><div><p className="font-semibold">{type.name}</p><p className="text-xs text-slate-500">{type.code} · {type.applies_to} · {type.paid ? 'Paid' : 'Unpaid'}</p></div>{type.id.startsWith('default-') ? <span className="text-xs text-slate-500">Built-in option</span> : <button type="button" disabled={busy} className={secondary} onClick={() => setTypeStatus(type)}>{type.is_active === false ? 'Activate' : 'Deactivate'}</button>}</article>)}</div></section>}
  </main>;
}
