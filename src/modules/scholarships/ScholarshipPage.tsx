import { Loader } from '@/components/ui/Loader';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, BarChart3, BookOpen, Check, ChevronDown, ExternalLink, Link, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import type { Role } from '@/types';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import { ReportChart } from '@/components/ui/ReportChart';

type Opportunity = { id: string; name: string; provider: string; source_url: string; application_url: string; deadline: string; description: string; status: string; categories: string[]; courses: string[]; departments: string[]; years: string[]; documents: string[]; amount: number | null; income_max: number | null; can_edit?: boolean; needs_super_review?: boolean; review_remarks?: string; history: { action: string; at: string }[] };
type Registration = { id: string; scholarship_id: string; scholarship_name?: string; student_id: string; student_name: string; department_id: string; academic_year: string; status: string; history: { status: string; at: string }[] };
type Report = { id: string; scholarship_id: string; department_id: string; interested: number; registered: number; applied: number; completed: number; updated_at: string };
type Announcement = { id: string; scholarship_id: string; department_id: string; message: string; created_at: string };
type Department = { id: string; name: string };
type Workspace = { awards: Opportunity[]; registrations: Registration[]; department_counts?: Omit<Report, 'id' | 'updated_at'>[]; reports: Report[]; announcements: Announcement[]; department_id: string; department_names: Record<string,string>; categories: string[] };
type Editor = { name: string; provider: string; source_url: string; application_url: string; deadline: string; description: string; categories: string[]; courses: string; departments: string; years: string; documents: string; amount: string; income_max: string };
const empty: Editor = { name: '', provider: '', source_url: '', application_url: '', deadline: '', description: '', categories: [], courses: '', departments: '', years: '', documents: '', amount: '', income_max: '' };
const split = (s: string) => s.split(/[\n,]/).map(x => x.trim()).filter(Boolean);
const labels: Record<string,string> = { pending: 'Pending review', approved: 'Approved', rejected: 'Rejected', published: 'Published', interested: 'Interested', registered: 'Registered', official_submitted: 'Official application submitted', completed: 'Completed' };
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-500';
const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50';
const secondary = 'inline-flex items-center justify-center gap-2 rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-50';
const toEditor = (a: Partial<Opportunity>): Editor => ({ name: a.name || '', provider: a.provider || '', source_url: a.source_url || '', application_url: a.application_url || '', deadline: a.deadline || '', description: a.description || '', categories: a.categories || [], courses: (a.courses || []).join(', '), departments: (a.departments || []).join(', '), years: (a.years || []).join(', '), documents: (a.documents || []).join(', '), amount: a.amount == null ? '' : String(a.amount), income_max: a.income_max == null ? '' : String(a.income_max) });
const counts = (rows: Registration[]) => ({ interested: rows.length, registered: rows.filter(r => ['registered','official_submitted','completed'].includes(r.status)).length, applied: rows.filter(r => ['official_submitted','completed'].includes(r.status)).length, completed: rows.filter(r => r.status === 'completed').length });

export function ScholarshipPage({ role }: { role: Role }) {
  const admin = role === 'campus_admin' || role === 'super_admin';
  const [data, setData] = useState<Workspace | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [tab, setTab] = useState('opportunities');
  const [selected, setSelected] = useState('');
  const [detailTab, setDetailTab] = useState<'overview' | 'review' | 'participation'>('overview');
  const [editor, setEditor] = useState<Editor>(empty);
  const [editing, setEditing] = useState('');
  const [departmentPickerOpen, setDepartmentPickerOpen] = useState(false);
  const [departmentSearch, setDepartmentSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [remarks, setRemarks] = useState('');
  const [filter, setFilter] = useState('all');
  const departmentPickerRef = useRef<HTMLDivElement>(null);
  const departmentSearchRef = useRef<HTMLInputElement>(null);
  const normalizeDepartments = (values: string[]) => values.map(value =>
    departments.find(department =>
      department.id === value || department.name.toLocaleLowerCase() === value.toLocaleLowerCase()
    )?.id || value
  );
  const selectedDepartments = normalizeDepartments(split(editor.departments));
  const selectedDepartmentOptions = selectedDepartments.map(value =>
    departments.find(department => department.id === value) || { id: value, name: value }
  );
  const filteredDepartments = departments.filter(department =>
    department.name.toLocaleLowerCase().includes(departmentSearch.trim().toLocaleLowerCase())
  );
  const load = useCallback(async () => {
    const result = await api.scholarships.get() as { data: Workspace };
    setData(result.data);
  }, []);
  useEffect(() => { void load().catch(e => toast(e.message, 'error')); }, [load]);
  useEffect(() => {
    if (!admin) return;
    let active = true;
    void api.from('departments').select('id, name').neq('is_active', false).order('name').then(({ data: rows, error }: { data: Department[] | null; error: { message: string } | null }) => {
      if (!active) return;
      if (error) {
        toast(error.message || 'Unable to load departments.', 'error');
        return;
      }
      setDepartments(rows || []);
    });
    return () => { active = false; };
  }, [admin]);
  useEffect(() => {
    if (!departmentPickerOpen) return;
    departmentSearchRef.current?.focus();
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !departmentPickerRef.current?.contains(event.target)) {
        setDepartmentPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [departmentPickerOpen]);
  const run = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try { await action(); if (success) toast(success, 'success'); await load(); }
    catch (e) { toast(e instanceof Error ? e.message : 'Scholarship action failed.', 'error'); }
    finally { setBusy(false); }
  };
  const award = data?.awards.find(a => a.id === selected);
  const awards = data?.awards || [];
  const registrations = data?.registrations || [];
  const awardRows = registrations.filter(r => r.scholarship_id === selected);
  const own = awardRows[0];
  const summaries = data?.department_counts || [];
  const sumCounts = (items: typeof summaries) => items.reduce((acc, r) => ({ interested: acc.interested + r.interested, registered: acc.registered + r.registered, applied: acc.applied + r.applied, completed: acc.completed + r.completed }), { interested: 0, registered: 0, applied: 0, completed: 0 });
  const totals = admin ? sumCounts(summaries) : counts(registrations);
  const visible = (data?.awards || []).filter(a => filter === 'all' || a.status === filter);
  const open = (id: string) => { setSelected(id); setMessage(''); setRemarks(''); setDetailTab('overview'); setTab('detail'); };
  const startEdit = (a?: Opportunity) => {
    setEditing(a?.id || '');
    const draft = a ? toEditor(a) : empty;
    if (a) draft.departments = normalizeDepartments(split(draft.departments)).join(', ');
    setEditor(draft);
    setTab('edit');
  };
  const toggleDepartment = (departmentId: string, checked: boolean) => {
    const current = selectedDepartments;
    const next = checked
      ? [...new Set([...current, departmentId])]
      : current.filter(id => id !== departmentId);
    setEditor({ ...editor, departments: next.join(', ') });
  };
  const save = () => void run(async () => {
    const body = { ...editor, courses: split(editor.courses), departments: normalizeDepartments(split(editor.departments)), years: split(editor.years), documents: split(editor.documents) };
    if (editing) { await api.scholarships.action(editing, { action: 'edit', details: body }); setSelected(editing); setDetailTab('review'); setTab('detail'); }
    else { const result = await api.scholarships.create(body); setSelected(result.data.id); setDetailTab('review'); setTab('detail'); }
  }, 'Scholarship saved for review.');
  const extract = () => void run(async () => {
    const result = await api.scholarships.extract(editor.source_url);
    const draft = toEditor(result.data);
    draft.departments = normalizeDepartments(split(draft.departments)).join(', ');
    setEditor(draft);
    if (result.data.needs_manual) toast(result.data.message, 'error');
    else toast('Draft extracted. Review every field before saving.', 'success');
  });
  const review = (action: string) => void run(() => api.scholarships.action(selected, { action, remarks }), 'Scholarship updated.');
  const registrationAction = (id: string, registration?: Registration) => {
    const registered = !!registration && registration.status !== 'interested';
    const deadline = awards.find(a => a.id === id)?.deadline;
    return registered
      ? <span className="inline-flex items-center gap-2 rounded-lg bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900"><Check size={15}/>Registered</span>
      : <button type="button" disabled={busy || (!!deadline && deadline < new Date().toISOString().slice(0,10))} className={primary} onClick={() => void run(() => registration ? api.scholarships.updateRegistration(id, 'registered') : api.scholarships.register(id), 'Scholarship registration recorded.')}>I have submitted all documents and registered for the scholarship</button>;
  };
  const departmentName = (id: string) => data?.department_names[id] || id || 'Unassigned';
  const nav = (id: string, label: string) => <button key={id} type="button" onClick={() => { setTab(id); setFilter('all'); }} className={tab === id ? primary : secondary}>{label}</button>;
  const registrationList = (rows: Registration[]) => rows.length ? <div className="divide-y divide-violet-100 rounded-xl border border-violet-100 bg-white">{rows.map(r => <div key={r.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm"><span className="font-semibold">{r.student_name} · {departmentName(r.department_id)} · {r.academic_year}</span><span className="rounded-full bg-violet-100 px-3 py-1 text-violet-900">{labels[r.status]}</span></div>)}</div> : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No registrations yet.</p>;
  const reportMetrics = (c: ReturnType<typeof counts>) => <dl className="grid grid-cols-2 divide-x divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70 sm:grid-cols-4 sm:divide-y-0">
    {([['Interested',c.interested],['Registered',c.registered],['Officially applied',c.applied],['Completed',c.completed]] as const).map(([label,value]) => <div key={label} className="px-4 py-3"><dt className="text-xs font-medium text-slate-600">{label}</dt><dd className="mt-1 text-xl font-bold text-slate-900">{value}</dd></div>)}
  </dl>;
  const deadlineLabel = (date: string) => date ? new Date(date + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not specified';
  const deadlineState = (date: string) => {
    const today = new Date().toISOString().slice(0,10);
    if (!date) return 'unspecified';
    if (date < today) return 'closed';
    return date <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0,10) ? 'soon' : 'open';
  };
  return <main className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-100 via-sky-50 to-emerald-50 p-5">
      <div className="flex items-center gap-3"><div className="rounded-xl bg-white p-3 text-violet-700"><Award size={25}/></div><div><h1 className="text-2xl font-bold text-slate-900">Scholarship Management</h1><p className="mt-1 text-sm text-slate-600">Discover opportunities, review eligibility and track participation.</p></div></div>
      <button type="button" disabled={busy} className={secondary} onClick={() => void run(load)}><RefreshCw size={15}/>Refresh</button>
    </header>
    <nav className="flex flex-wrap gap-2 border-b border-violet-100 pb-3" aria-label="Scholarship sections">
      {nav('opportunities','Opportunities')}{admin && <button type="button" className={tab === 'edit' && !editing ? primary : secondary} onClick={() => startEdit()}>Add scholarship</button>}{nav('participation',role === 'student' ? 'My history' : 'Participation & reports')}
      {tab === 'detail' && nav('detail','Scholarship details')}
    </nav>
    {!data && <p className="text-sm text-slate-600"><Loader /></p>}
    {tab === 'opportunities' && <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold text-violet-950">{admin ? 'All opportunities' : 'Published opportunities'}</h2>{admin && <select aria-label="Filter by status" className={field + ' !w-auto'} value={filter} onChange={e => setFilter(e.target.value)}>{['all','pending','approved','published','rejected'].map(s => <option key={s} value={s}>{s === 'all' ? 'All statuses' : labels[s]}</option>)}</select>}</div>
      {visible.length ? <div className="grid gap-3 md:grid-cols-2">{visible.map(a => <article key={a.id} className="space-y-3 rounded-2xl border border-violet-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">{a.categories.map(c => <span key={c} className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-900">{c}</span>)}<span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-900">{labels[a.status]}</span></div>
        <div><h3 className="font-semibold text-slate-950">{a.name}</h3><p className="text-sm text-slate-600">{a.provider}</p></div>
        <p className="text-sm text-slate-600">Deadline · {a.deadline || 'Not specified'} {a.amount != null && ` · ₹${a.amount.toLocaleString('en-IN')}`}</p>
        {role === 'student' && (data?.announcements || []).filter(comment => comment.scholarship_id === a.id).map(comment => <div key={comment.id} className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-3">
          <p className="text-xs font-semibold text-sky-900">Department comment</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{comment.message}</p>
          <p className="mt-2 text-xs text-slate-500">{new Date(comment.created_at).toLocaleString()}</p>
        </div>)}
        {role === 'student' && <div className="space-y-2">{registrationAction(a.id, registrations.find(r => r.scholarship_id === a.id))}</div>}
        <button type="button" className={secondary} onClick={() => open(a.id)}><BookOpen size={15}/>View details</button>
      </article>)}</div> : <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">No scholarships are available in this view.</p>}
    </section>}
    {tab === 'edit' && admin && <form className="space-y-4 rounded-2xl border border-violet-200 bg-violet-50/50 p-5" onSubmit={e => { e.preventDefault(); save(); }}>
      <h2 className="text-lg font-semibold text-violet-950">{editing ? 'Edit scholarship' : 'Add scholarship'}</h2>
      <div className="flex flex-wrap items-end gap-3"><label className="min-w-56 flex-1 text-sm font-medium">Source or post link<input required type="url" className={field + ' mt-1'} value={editor.source_url} onChange={e => setEditor({ ...editor, source_url: e.target.value })} placeholder="https://"/></label>
        <button type="button" disabled={busy || !editor.source_url} className={primary} onClick={extract}><Sparkles size={16}/>Extract with AI</button></div>
      <p className="text-sm text-slate-600">If the page cannot be read, enter the details below. Verify all extracted information before approval.</p>
      <div className="grid gap-3 sm:grid-cols-2">{(['name','provider','application_url','deadline','amount','income_max'] as const).map(key => <label key={key} className="text-sm font-medium">{{ name: 'Scholarship name', provider: 'Provider', application_url: 'Official application link', deadline: 'Deadline', amount: 'Amount in ₹', income_max: 'Maximum annual income in ₹' }[key]}<input className={field + ' mt-1'} required={key === 'name' || key === 'provider'} type={key === 'deadline' ? 'date' : key === 'application_url' ? 'url' : ['amount','income_max'].includes(key) ? 'number' : 'text'} min={['amount','income_max'].includes(key) ? 0 : undefined} value={editor[key]} onChange={e => setEditor({ ...editor, [key]: e.target.value })}/></label>)}</div>
      <fieldset><legend className="mb-2 text-sm font-semibold">Categories</legend><div className="flex flex-wrap gap-3">{(data?.categories || []).map(c => <label key={c} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm"><input type="checkbox" checked={editor.categories.includes(c)} onChange={e => setEditor({ ...editor, categories: e.target.checked ? [...editor.categories,c] : editor.categories.filter(x => x !== c) })}/>{c}</label>)}</div></fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['courses','years','documents'] as const).map(key => <label key={key} className="text-sm font-medium">{{ courses: 'Courses', years: 'Academic years', documents: 'Required documents' }[key]}<input className={field + ' mt-1'} value={editor[key]} onChange={e => setEditor({ ...editor, [key]: e.target.value })} placeholder="Separate entries with commas"/></label>)}
        <div ref={departmentPickerRef} className="relative">
          <span className="text-sm font-medium">Departments</span>
          <button
            type="button"
            aria-expanded={departmentPickerOpen}
            aria-controls="scholarship-department-options"
            onClick={() => setDepartmentPickerOpen(open => !open)}
            className="mt-1 flex min-h-10 w-full items-center justify-between rounded-lg border border-violet-200 bg-white px-3 py-2 text-left text-sm text-slate-800 outline-none transition hover:border-violet-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
          >
            <span className={selectedDepartmentOptions.length ? 'font-medium text-slate-800' : 'text-slate-500'}>
              {selectedDepartmentOptions.length
                ? `${selectedDepartmentOptions.length} department${selectedDepartmentOptions.length === 1 ? '' : 's'} selected`
                : 'Select applicable departments'}
            </span>
            <ChevronDown size={16} className={`shrink-0 text-slate-500 transition-transform ${departmentPickerOpen ? 'rotate-180' : ''}`} />
          </button>
          {selectedDepartmentOptions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {selectedDepartmentOptions.map(department => (
                <span key={department.id} className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800">
                  {department.name}
                  <button
                    type="button"
                    aria-label={`Remove ${department.name}`}
                    onClick={() => toggleDepartment(department.id, false)}
                    className="rounded-full p-0.5 text-violet-600 hover:bg-violet-200 hover:text-violet-900"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          {departmentPickerOpen && (
            <div
              id="scholarship-department-options"
              onKeyDown={event => {
                if (event.key === 'Escape') setDepartmentPickerOpen(false);
              }}
              className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-xl border border-violet-200 bg-white shadow-xl"
            >
              <div className="border-b border-slate-100 p-2">
                <div className="relative">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={departmentSearchRef}
                    aria-label="Search departments"
                    value={departmentSearch}
                    onChange={event => setDepartmentSearch(event.target.value)}
                    placeholder="Search departments"
                    className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                  />
                </div>
              </div>
              <div role="group" aria-label="Available departments" className="max-h-56 overflow-y-auto p-1.5">
                {filteredDepartments.map(department => (
                  <label key={department.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-violet-50">
                    <input
                      type="checkbox"
                      checked={selectedDepartments.includes(department.id)}
                      onChange={event => toggleDepartment(department.id, event.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-violet-700 focus:ring-violet-500"
                    />
                    <span className="flex-1">{department.name}</span>
                    {selectedDepartments.includes(department.id) && <Check size={15} className="text-violet-700" />}
                  </label>
                ))}
                {selectedDepartments.filter(value => !departments.some(department => department.id === value)).map(value => (
                  <label key={value} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-violet-50">
                    <input
                      type="checkbox"
                      checked
                      onChange={event => toggleDepartment(value, event.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-violet-700 focus:ring-violet-500"
                    />
                    <span className="flex-1">{value}</span>
                    <span className="text-xs text-slate-400">Existing value</span>
                  </label>
                ))}
                {!filteredDepartments.length && !selectedDepartments.some(value => !departments.some(department => department.id === value)) && (
                  <p className="px-3 py-5 text-center text-sm text-slate-500">No departments match your search.</p>
                )}
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
                <span className="text-xs text-slate-500">{selectedDepartmentOptions.length} selected</span>
                <button type="button" onClick={() => setDepartmentPickerOpen(false)} className="text-xs font-semibold text-violet-700 hover:text-violet-900">Done</button>
              </div>
            </div>
          )}
          <span className="mt-1 block text-xs font-normal text-slate-500">Choose one or more departments for eligibility.</span>
        </div>
      </div>
      <label className="block text-sm font-medium">Eligibility and details<textarea className={field + ' mt-1 min-h-24'} value={editor.description} onChange={e => setEditor({ ...editor, description: e.target.value })}/></label>
      <button className={primary} disabled={busy}>{editing ? 'Save changes for review' : 'Save for admin review'}</button>
    </form>}
    {tab === 'detail' && award && <section className="space-y-4 rounded-2xl border border-violet-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-violet-700">{labels[award.status]}</p><h2 className="mt-1 text-xl font-bold">{award.name}</h2><p className="text-sm text-slate-600">{award.provider}</p></div><button type="button" className={secondary} onClick={() => setTab('opportunities')}>Back to opportunities</button></div>
      <p className="whitespace-pre-wrap text-sm text-slate-700">{award.description || 'No additional details provided.'}</p>
      <div className="grid gap-2 sm:grid-cols-2">{[['Deadline',award.deadline],['Amount',award.amount == null ? 'Not specified' : '₹' + award.amount.toLocaleString('en-IN')],['Courses',award.courses.join(', ')],['Departments',award.departments.map(departmentName).join(', ')],['Years',award.years.join(', ')],['Income limit',award.income_max == null ? 'Not specified' : '₹' + award.income_max.toLocaleString('en-IN')],['Documents',award.documents.join(', ')]].map(([k,v]) => <div key={k} className="rounded-lg bg-violet-50/60 p-3 text-sm"><span className="font-semibold">{k} · </span>{v || 'Not specified'}</div>)}</div>
      <div className="flex flex-wrap gap-2">{award.application_url && <a className={primary} href={award.application_url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>Official application</a>}<a className={secondary} href={award.source_url} target="_blank" rel="noreferrer"><Link size={15}/>Source link</a></div>
      {admin && <div className="space-y-3 rounded-xl bg-violet-50 p-4">
        <p className="text-sm font-semibold">Review and publication</p>{role === 'campus_admin' && <p className="text-sm text-slate-600">Super Admin reviews, approves and publishes this scholarship.</p>}{award.review_remarks && <p className="text-sm">{award.review_remarks}</p>}
        {role === 'super_admin' && (award.status === 'pending' || award.needs_super_review) && <label className="block text-sm">Review remarks<input className={field + ' mt-1'} value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Required for rejection"/></label>}
        <div className="flex flex-wrap gap-2">{award.can_edit && <button type="button" disabled={busy} className={secondary} onClick={() => startEdit(award)}>Edit details</button>}
          {role === 'super_admin' && (award.status === 'pending' || award.needs_super_review) && <><button type="button" disabled={busy} className={primary} onClick={() => review('approve')}><Check size={15}/>Approve</button><button type="button" disabled={busy || !remarks.trim()} className={secondary} onClick={() => review('reject')}>Reject</button></>}
          {role === 'super_admin' && award.status === 'approved' && !award.needs_super_review && <button type="button" disabled={busy} className={primary} onClick={() => review('publish')}>Publish</button>}</div>
        {award.history?.map((h,i) => <p key={i} className="text-xs text-slate-600">{h.action} · {new Date(h.at).toLocaleString()}</p>)}
      </div>}
      {role === 'student' && <div className="space-y-3 rounded-xl bg-emerald-50 p-4"><h3 className="font-semibold text-emerald-950">My registration</h3>
        <p className="text-sm text-slate-600">{own && own.status !== 'interested' ? 'Your registration has been recorded.' : 'After submitting all documents and registering for the scholarship in person, confirm below.'}</p>
        {registrationAction(selected, own)}
        {own?.history.map((h,i) => <p key={i} className="text-xs text-slate-600">{labels[h.status]} · {new Date(h.at).toLocaleString()}</p>)}
      </div>}
      {role === 'staff' && <div className="space-y-3 rounded-xl bg-sky-50 p-4"><h3 className="font-semibold text-sky-950">Share announcement</h3>
        <p className="text-sm text-slate-600">All students in your department will receive this announcement.</p>
        <label className="block text-sm">Announcement message<textarea className={field + ' mt-1'} value={message} onChange={e => setMessage(e.target.value)} placeholder="Add a message for your department"/></label>
        <button type="button" disabled={busy || !!data?.announcements.some(a => a.scholarship_id === selected)} className={primary} onClick={() => void run(() => api.scholarships.announce(selected, message), 'Announcement sent to your department.')}>{data?.announcements.some(a => a.scholarship_id === selected) ? 'Already announced' : 'Send department announcement'}</button>
      </div>}
    </section>}
    {tab === 'participation' && <section className="space-y-4"><h2 className="flex items-center gap-2 text-lg font-semibold text-violet-950"><BarChart3 size={19}/>{role === 'student' ? 'My scholarship history' : 'Participation and reports'}</h2>
      {role === 'student' ? registrations.length ? registrations.map(r => <article key={r.id} className="space-y-2 rounded-xl border border-violet-200 bg-white p-4"><h3 className="font-semibold">{data?.awards.find(a => a.id === r.scholarship_id)?.name || r.scholarship_name || 'Scholarship'}</h3><p className="text-sm">{labels[r.status]}</p>{r.history.map((h,i) => <p key={i} className="text-xs text-slate-600">{labels[h.status]} · {new Date(h.at).toLocaleString()}</p>)}{data?.awards.some(a => a.id === r.scholarship_id) && <button className={secondary} onClick={() => open(r.scholarship_id)}>View details</button>}</article>) : <p className="text-sm text-slate-600">No scholarship registrations yet.</p> : <>
        <ReportChart title="Scholarship participation" description="Stages are cumulative. Later stages also count toward earlier stages." rows={[{ label: 'Interested', value: totals.interested }, { label: 'Registered', value: totals.registered }, { label: 'Officially applied', value: totals.applied }, { label: 'Completed', value: totals.completed }]}/>
        <p className="text-sm text-slate-600">Across scholarships · {totals.interested} interested · {totals.registered} registered · {totals.applied} officially applied · {totals.completed} completed</p>
        {(data?.awards || []).filter(a => a.status === 'published').sort((a,b) => (a.deadline || '9999').localeCompare(b.deadline || '9999')).map(a => {
          const rows = registrations.filter(r => r.scholarship_id === a.id);
          const state = deadlineState(a.deadline);
          const reports = (data?.reports || []).filter(r => r.scholarship_id === a.id);
          return <article key={a.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="text-lg font-semibold text-slate-900">{a.name}</h3><p className="text-sm text-slate-600">{a.provider}</p></div>
              <div className={`rounded-lg px-3 py-2 text-sm ${state === 'soon' ? 'bg-amber-100 text-amber-950' : state === 'closed' ? 'bg-rose-100 text-rose-950' : 'bg-sky-50 text-sky-950'}`}>
                <span className="font-semibold">Deadline · {deadlineLabel(a.deadline)}</span>
                {state === 'soon' && <span className="ml-2 text-xs font-medium">Approaching</span>}{state === 'closed' && <span className="ml-2 text-xs font-medium">Closed</span>}
              </div>
            </div>
            {reportMetrics(admin ? sumCounts(summaries.filter(r => r.scholarship_id === a.id)) : counts(rows))}
            {(role === 'hod' || role === 'staff') && <div className="space-y-2">{registrationList(rows.filter(r => r.status !== 'interested'))}{role === 'hod' && <button type="button" disabled={busy} className={primary} onClick={() => void run(() => api.scholarships.report(a.id), 'Verified department counts submitted.')}>Verify and submit department counts</button>}</div>}
            {admin && summaries.some(r => r.scholarship_id === a.id) && <div className="space-y-2"><h4 className="text-sm font-semibold text-slate-700">Department participation</h4>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">{summaries.filter(r => r.scholarship_id === a.id).map(c => {
                const dept = c.department_id;
                return <div key={dept} className="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm"><strong className="text-slate-800">{departmentName(dept)}</strong><span className="text-slate-600">{c.interested} interested · {c.registered} registered · {c.applied} applied · {c.completed} completed</span></div>;
              })}</div></div>}
            {!!reports.length && <div className="space-y-2"><h4 className="text-sm font-semibold text-slate-700">Verified department reports</h4>{reports.map(r => <div key={r.id} className="rounded-lg bg-violet-50 px-3 py-2 text-sm text-violet-950"><strong>{departmentName(r.department_id)}</strong> · {r.interested} interested · {r.registered} registered · {r.applied} applied · {r.completed} completed <span className="text-xs text-violet-700">· {new Date(r.updated_at).toLocaleDateString()}</span></div>)}</div>}
          </article>;
        })}
        {!(data?.awards || []).some(a => a.status === 'published') && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No published scholarships to report yet.</p>}
        {(data?.reports || []).some(r => !awards.some(a => a.id === r.scholarship_id && a.status === 'published')) && <div className="space-y-2"><h3 className="font-semibold text-slate-800">Earlier department reports</h3>{data?.reports.filter(r => !awards.some(a => a.id === r.scholarship_id && a.status === 'published')).map(r => <div key={r.id} className="rounded-lg bg-slate-50 p-3 text-sm"><strong>{awards.find(a => a.id === r.scholarship_id)?.name || 'Scholarship'}</strong> · {departmentName(r.department_id)} · {r.interested} interested · {r.registered} registered · {r.applied} applied · {r.completed} completed</div>)}</div>}
      </>}
    </section>}
  </main>;
}
