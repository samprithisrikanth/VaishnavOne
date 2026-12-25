import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, BookOpen, Check, Clock3, Loader2, Plus, RefreshCw, Search, Users, X } from 'lucide-react';
import type { Role, User } from '@/types';
import type { PageId } from '@/nav';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import { ReportChart } from '@/components/ui/ReportChart';
import { ServiceFeedbackPanel } from '@/components/ServiceFeedbackPanel';

type Book = { id: string; title: string; author: string; isbn?: string; category?: string; publisher?: string; publication_year?: number; shelf_location?: string; description?: string; image_path?: string; image_url?: string; source_url?: string; is_demo?: boolean; total_copies: number; available_copies: number };
type Loan = { id: string; book_id: string; book_title: string; borrower_id: string; borrower_name: string; borrower_role?: 'student' | 'staff' | 'hod'; register_number?: string; status: 'requested' | 'borrowed' | 'overdue' | 'returned' | 'rejected'; requested_at: string; issued_at?: string; due_at?: string; returned_at?: string; decision_note?: string };
type Donation = { id: string; title: string; author: string; isbn?: string; category?: string; publisher?: string; donor_name?: string; notes?: string; quantity: number; status: 'pending' | 'approved' | 'rejected'; submitted_by_name: string; reviewed_by_name?: string; reviewed_at?: string; decision_note?: string };
type Announcement = { id: string; title: string; message: string; status: 'pending' | 'approved' | 'rejected'; submitted_by_name: string; created_at: string; reviewed_by_name?: string; decision_note?: string };
type Reader = { student_id: string; name: string; register_number: string; books_borrowed: number; last_activity?: string };
type Tab = 'books' | 'my-fines' | 'department-fines' | 'lending' | 'circulation' | 'donations' | 'readers' | 'announcements' | 'feedback' | 'monitoring';
type Fine = { id: string; student_id: string; student_name: string; book_title: string; reason: string; amount: number; status: 'unpaid' | 'paid'; payment_method?: 'cash' | 'upi'; paid_at?: string; created_at: string };
type LibrarySettings = { max_active_loans: number; loan_period_days: number; fine_per_day: number; campus_admin_permissions?: Record<string, boolean> };
type LibraryStaff = { id: string; full_name: string; email: string; is_active: boolean };
type LibraryStudent = { id: string; name: string; email: string; register_number: string };
type LibraryAudit = { id: string; action: string; actor_name: string; actor_role: string; summary: string; created_at: string };
type PopularBook = { title: string; circulation_count: number; last_activity?: string };
const librarianRole: Role = 'librarian';
const control = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100';
const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
const dateAfter = (days: number) => { const date = new Date(Date.now() + days * 86400000); const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000); return local.toISOString().slice(0, 10); };
const displayDate = (value?: string) => value ? new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) : '—';
const indiaPeriod = (value?: string, granularity: 'day' | 'month' | 'year' = 'day') => value ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', ...(granularity !== 'year' ? { month: '2-digit' } : {}), ...(granularity === 'day' ? { day: '2-digit' } : {}) }).format(new Date(value)) : '';

export function LibraryPage({ user, onNavigate, view = 'dashboard' }: { user: User; onNavigate: (page: PageId) => void; view?: 'dashboard' | 'add-book' }) {
  const isLibrarian = user.role === librarianRole;
  const isSuperAdmin = user.role === 'super_admin';
  const isCampusAdmin = user.role === 'campus_admin';
  const isLibraryAdmin = isSuperAdmin || isCampusAdmin;
  const canManage = isLibrarian || isLibraryAdmin;
  const isStudent = user.role === 'student';
  const isHod = user.role === 'hod';
  const isBorrower = ['student', 'staff', 'hod'].includes(user.role);
  const [tab, setTab] = useState<Tab>('books');
  const [lendingAudience, setLendingAudience] = useState<'students' | 'faculty'>('students');
  const [feedbackAudience, setFeedbackAudience] = useState<'students' | 'faculty'>('students');
  const [books, setBooks] = useState<Book[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [readers, setReaders] = useState<Reader[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dueDates, setDueDates] = useState<Record<string, string>>({});
  const [bookDraft, setBookDraft] = useState({ title: '', author: '', isbn: '', category: '', publisher: '', publication_year: '', shelf_location: '', description: '', total_copies: '1' });
  const [donationDraft, setDonationDraft] = useState({ title: '', author: '', isbn: '', category: '', publisher: '', donor_name: '', quantity: '1', notes: '' });
  const [announcementDraft, setAnnouncementDraft] = useState({ title: '', message: '' });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [fines, setFines] = useState<Fine[]>([]);
  const [settings, setSettings] = useState<LibrarySettings>({ max_active_loans: 3, loan_period_days: 14, fine_per_day: 5, campus_admin_permissions: { manage_books: true, manage_circulation: true, manage_fines: true, manage_staff: true, edit_policies: true, view_reports: true } });
  const [staffAccounts, setStaffAccounts] = useState<LibraryStaff[]>([]);
  const [libraryStudents, setLibraryStudents] = useState<LibraryStudent[]>([]);
  const [auditLogs, setAuditLogs] = useState<LibraryAudit[]>([]);
  const [popularBooks, setPopularBooks] = useState<PopularBook[]>([]);
  const [fineDraft, setFineDraft] = useState({ student_id: '', student_name: '', book_title: '', reason: '', amount: '' });
  const [finePaymentMethods, setFinePaymentMethods] = useState<Record<string, 'cash' | 'upi'>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams();
      if (search.trim()) query.set('search', search.trim());
      if (category) query.set('category', category);
      const tasks: Promise<any>[] = [api.library.get(`/books?${query.toString()}`), api.library.get('/loans')];
      if (isLibrarian || isLibraryAdmin) tasks.push(api.library.get('/donations'), api.library.get('/announcements'));
      else tasks.push(Promise.resolve({ data: [] }), api.library.get('/announcements'));
      if (isLibrarian || isLibraryAdmin) tasks.push(api.library.get('/repeat-readers'), api.library.get('/popular-books'));
      else tasks.push(Promise.resolve({ data: [] }));
      if (canManage) tasks.push(api.library.get('/fines'), api.library.get('/settings'), api.library.get('/students'));
      const readerFineIndex = isStudent || isHod ? tasks.length : -1;
      if (isStudent || isHod) tasks.push(api.library.get('/fines'));
      if (isLibraryAdmin) tasks.push(api.library.get('/staff'), api.library.get('/audit-logs'));
      const results = await Promise.all(tasks);
      const [bookResult, loanResult, donationResult, announcementResult, readerResult] = results;
      setBooks(bookResult.data || []);
      const imageEntries = await Promise.all((bookResult.data || []).filter((book: Book) => book.image_path).map(async (book: Book) => {
        const result = await api.storage.from('library-books').createSignedUrl(book.image_path!, 300);
        return [book.id, result.data?.signedUrl || ''] as const;
      }));
      setCoverUrls(Object.fromEntries(imageEntries));
      setLoans(loanResult.data || []);
      setDonations(donationResult.data || []);
      setAnnouncements(announcementResult.data || []);
      setReaders(readerResult?.data || []);
      let resultIndex = 5;
      if (isLibrarian || isLibraryAdmin) setPopularBooks(results[resultIndex++]?.data || []);
      if (canManage) {
        const fineResult = results[resultIndex++]?.data || [];
        const settingsResult = results[resultIndex++]?.data || {};
        const studentResult = results[resultIndex++]?.data || [];
        setFines(fineResult);
        setSettings((current) => ({ ...current, ...settingsResult }));
        setLibraryStudents(studentResult);
      }
      if (isStudent || isHod) setFines(results[readerFineIndex]?.data || []);
      if (isLibraryAdmin) { setStaffAccounts(results[resultIndex++]?.data || []); setAuditLogs(results[resultIndex]?.data || []); }
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to load the Library.', 'error'); }
    finally { setLoading(false); }
  }, [search, category, isLibrarian, isSuperAdmin, isCampusAdmin, isStudent, isHod, canManage, isLibraryAdmin]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 180); return () => window.clearTimeout(timer); }, [load]);

  const categories = useMemo(() => [...new Set(books.map((book) => book.category).filter(Boolean) as string[])].sort(), [books]);
  const tabs: { id: Tab; label: string }[] = isStudent
    ? [{ id: 'books', label: 'Book catalogue' }, { id: 'circulation', label: 'My borrowing' }, { id: 'my-fines', label: 'My fines' }, { id: 'announcements', label: 'Announcements' }, { id: 'feedback', label: 'Suggestions & feedback' }]
      : isLibrarian
      ? [{ id: 'books', label: 'Book list' }, { id: 'lending', label: 'Lending' }, { id: 'monitoring', label: 'Library Monitoring' }, { id: 'donations', label: 'Donation books' }, { id: 'readers', label: 'Frequent readers' }, { id: 'announcements', label: 'Announcements' }, { id: 'feedback', label: 'Feedback' }]
      : isLibraryAdmin
        ? [{ id: 'books', label: 'Catalogue management' }, { id: 'circulation', label: 'Circulation' }, { id: 'monitoring', label: 'Library Monitoring' }, { id: 'donations', label: 'Donations' }, { id: 'announcements', label: 'Announcements' }, { id: 'feedback', label: 'Student feedback' }]
        : isHod ? [{ id: 'books', label: 'Catalogue' }, { id: 'circulation', label: 'My borrowing' }, { id: 'department-fines', label: 'Department fines' }, { id: 'announcements', label: 'Announcements' }, { id: 'feedback', label: 'Suggestions & feedback' }]
        : [{ id: 'books', label: 'Catalogue' }, { id: 'circulation', label: 'My borrowing' }, { id: 'announcements', label: 'Announcements' }, { id: 'feedback', label: 'Suggestions & feedback' }];

  async function requestBook(book: Book) {
    setSaving(true);
    try { await api.library.post('/loans', { book_id: book.id }); toast('Borrow request sent to the Librarian.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to request this book.', 'error'); }
    finally { setSaving(false); }
  }

  async function addBook(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try {
      let image_path: string | undefined;
      if (coverFile) {
        const extension = coverFile.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const upload = await api.storage.from('library-books').upload(`${user.id}/${crypto.randomUUID()}.${extension}`, coverFile);
        if (upload.error) throw upload.error;
        image_path = upload.data?.path;
      }
      await api.library.post('/books', { ...bookDraft, image_path, total_copies: Number(bookDraft.total_copies), publication_year: bookDraft.publication_year ? Number(bookDraft.publication_year) : undefined });
      toast('Book added to the catalogue.', 'success');
      setBookDraft({ title: '', author: '', isbn: '', category: '', publisher: '', publication_year: '', shelf_location: '', description: '', total_copies: '1' });
      setCoverFile(null); setCoverPreview(''); onNavigate('library');
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to add this book.', 'error'); }
    finally { setSaving(false); }
  }

  useEffect(() => { if (!coverFile) { setCoverPreview(''); return; } const url = URL.createObjectURL(coverFile); setCoverPreview(url); return () => URL.revokeObjectURL(url); }, [coverFile]);

  async function archiveBook(book: Book) {
    if (!window.confirm(`Remove “${book.title}” from the active catalogue?`)) return;
    setSaving(true);
    try { await api.library.delete(`/books/${book.id}`); toast('Book removed from the active catalogue.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to remove this book.', 'error'); }
    finally { setSaving(false); }
  }

  async function editBook(book: Book) {
    const title = window.prompt('Book title', book.title); if (title === null) return;
    const author = window.prompt('Author', book.author); if (author === null) return;
    const categoryValue = window.prompt('Category', book.category || ''); if (categoryValue === null) return;
    const publisher = window.prompt('Publisher', book.publisher || ''); if (publisher === null) return;
    const copiesValue = window.prompt('Total copies', String(book.total_copies)); if (copiesValue === null) return;
    setSaving(true);
    try { await api.library.patch(`/books/${book.id}`, { title, author, category: categoryValue, publisher, total_copies: Number(copiesValue) }); toast('Book record updated.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to update this book.', 'error'); }
    finally { setSaving(false); }
  }

  async function createFine(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try { await api.library.post('/fines', { ...fineDraft, amount: Number(fineDraft.amount) }); setFineDraft({ student_id: '', student_name: '', book_title: '', reason: '', amount: '' }); toast('Damage fine recorded.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to record this fine.', 'error'); }
    finally { setSaving(false); }
  }

  async function markFinePaid(fine: Fine) {
    setSaving(true);
    try { await api.library.patch(`/fines/${fine.id}`, { action: 'paid', payment_method: finePaymentMethods[fine.id] || 'cash' }); toast('Fine payment recorded.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to record payment.', 'error'); }
    finally { setSaving(false); }
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try { const { data } = await api.library.patch('/settings', { ...settings, ...(isSuperAdmin ? { campus_admin_permissions: settings.campus_admin_permissions } : {}) }); setSettings(data); toast('Library policies and permissions saved.', 'success'); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to save policies.', 'error'); }
    finally { setSaving(false); }
  }

  async function toggleLibrarian(staff: LibraryStaff) {
    setSaving(true);
    try { await api.library.patch(`/staff/${staff.id}`, { is_active: !staff.is_active }); toast('Librarian account permission updated.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to update librarian account.', 'error'); }
    finally { setSaving(false); }
  }

  async function processLoan(loan: Loan, action: 'issue' | 'reject' | 'return') {
    setSaving(true);
    try {
      const body: Record<string, string> = { action, note: notes[loan.id] || '' };
      if (action === 'issue') body.due_at = new Date(`${dueDates[loan.id] || dateAfter(settings.loan_period_days)}T23:59:59+05:30`).toISOString();
      await api.library.patch(`/loans/${loan.id}`, body);
      toast(action === 'issue' ? 'Book issued and due date recorded.' : action === 'return' ? 'Student return recorded.' : 'Borrow request declined.', 'success');
      await load();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to update this borrowing record.', 'error'); }
    finally { setSaving(false); }
  }

  async function submitDonation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try {
      await api.library.post('/donations', { ...donationDraft, quantity: Number(donationDraft.quantity) });
      toast('Donation submitted to Super Admin for approval.', 'success');
      setDonationDraft({ title: '', author: '', isbn: '', category: '', publisher: '', donor_name: '', quantity: '1', notes: '' });
      await load();
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to submit this donation.', 'error'); }
    finally { setSaving(false); }
  }

  async function reviewDonation(donation: Donation, action: 'approve' | 'reject') {
    setSaving(true);
    try { await api.library.patch(`/donations/${donation.id}`, { action, note: notes[donation.id] || '' }); toast(action === 'approve' ? 'Donation approved and added to the catalogue.' : 'Donation rejected.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to review this donation.', 'error'); }
    finally { setSaving(false); }
  }

  async function submitAnnouncement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try { await api.library.post('/announcements', announcementDraft); toast('Announcement sent to Campus Admin for approval.', 'success'); setAnnouncementDraft({ title: '', message: '' }); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to submit this announcement.', 'error'); }
    finally { setSaving(false); }
  }

  async function reviewAnnouncement(announcement: Announcement, action: 'approve' | 'reject') {
    setSaving(true);
    try { await api.library.patch(`/announcements/${announcement.id}`, { action, note: notes[announcement.id] || '' }); toast(action === 'approve' ? 'Announcement approved. Students, HODs, and Staff have been notified.' : 'Announcement rejected.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to review this announcement.', 'error'); }
    finally { setSaving(false); }
  }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-violet-500 pl-4">
      <div><h1 className="text-2xl font-bold text-slate-900">{view === 'add-book' ? 'Add a book' : 'Library'}</h1><p className="mt-1 text-sm text-slate-500">{view === 'add-book' ? 'Add a title, cover image, and catalogue details.' : isLibrarian ? 'Catalogue, circulation, donations, reader activity, and notices.' : isSuperAdmin ? 'Review Library donations and announcements.' : 'Search books, track borrowing, and read Library announcements.'}</p></div>
      {view === 'add-book' ? <button type="button" onClick={() => onNavigate('library')} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}>Back to Library</button> : <button onClick={() => void load()} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}><RefreshCw size={16}/>Refresh</button>}
    </header>

    {view === 'add-book' && canManage && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-6"><form onSubmit={addBook} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Title *"><input required maxLength={180} value={bookDraft.title} onChange={(e) => setBookDraft({ ...bookDraft, title: e.target.value })} className={control} placeholder="Book title"/></Field>
      <Field label="Author *"><input required value={bookDraft.author} onChange={(e) => setBookDraft({ ...bookDraft, author: e.target.value })} className={control} placeholder="Author name"/></Field>
      <Field label="Publisher name"><input value={bookDraft.publisher} onChange={(e) => setBookDraft({ ...bookDraft, publisher: e.target.value })} className={control} placeholder="Publisher"/></Field>
      <Field label="ISBN"><input value={bookDraft.isbn} onChange={(e) => setBookDraft({ ...bookDraft, isbn: e.target.value })} className={control}/></Field>
      <Field label="Category"><input value={bookDraft.category} onChange={(e) => setBookDraft({ ...bookDraft, category: e.target.value })} className={control} placeholder="e.g. Computing"/></Field>
      <Field label="Publication year"><input type="number" min="1000" max="2100" value={bookDraft.publication_year} onChange={(e) => setBookDraft({ ...bookDraft, publication_year: e.target.value })} className={control}/></Field>
      <Field label="Shelf location"><input value={bookDraft.shelf_location} onChange={(e) => setBookDraft({ ...bookDraft, shelf_location: e.target.value })} className={control} placeholder="e.g. A-12"/></Field>
      <Field label="Number of copies *"><input required type="number" min="1" max="10000" value={bookDraft.total_copies} onChange={(e) => setBookDraft({ ...bookDraft, total_copies: e.target.value })} className={control}/></Field>
      <Field label="Book cover image"><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { const file = e.target.files?.[0] || null; if (file && file.size > 5 * 1024 * 1024) { toast('Choose a cover image smaller than 5 MB.', 'error'); e.target.value = ''; return; } setCoverFile(file); }} className={control}/></Field>
      {coverPreview && <div className="sm:col-span-2 lg:col-span-3"><img src={coverPreview} alt="Selected book cover preview" className="h-40 w-28 rounded-lg border border-violet-200 object-cover"/></div>}
      <Field label="Description" className="sm:col-span-2 lg:col-span-3"><textarea rows={3} maxLength={2000} value={bookDraft.description} onChange={(e) => setBookDraft({ ...bookDraft, description: e.target.value })} className={`${control} resize-y`}/></Field>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3"><button disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{saving ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>}Add book</button><button type="button" onClick={() => onNavigate('library')} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}>Cancel</button></div>
    </form></section>}

    {view === 'dashboard' && <>

    {tab !== 'monitoring' && <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Summary tone="violet" label="Active book titles" value={books.length}/>
      <Summary tone="sky" label="Available book copies" value={books.reduce((sum, book) => sum + Number(book.available_copies || 0), 0)}/>
      <Summary tone="amber" label={isSuperAdmin ? 'Items awaiting approval' : isLibrarian ? 'Requests awaiting action' : 'My open requests'} value={isSuperAdmin ? donations.filter((item) => item.status === 'pending').length + announcements.filter((item) => item.status === 'pending').length : loans.filter((loan) => loan.status === 'requested').length}/>
      <Summary tone="emerald" label="Current loans" value={loans.filter((loan) => ['borrowed', 'overdue'].includes(loan.status)).length}/>
    </section>}

    <LibraryTabs options={tabs} value={tab} onChange={setTab}/>

    {tab === 'books' && <div className="space-y-4">
      {canManage && <div className="flex justify-end"><button type="button" onClick={() => onNavigate('library-add-book')} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}><Plus size={16}/>Add a book</button></div>}
      <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
        <div className="flex flex-wrap items-end gap-3 border-b border-violet-100 bg-violet-50/60 p-4"><label className="min-w-[220px] flex-1 text-sm font-medium text-slate-700">Search catalogue<div className="relative mt-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} className={`${control} pl-9`} placeholder="Title, author, ISBN, or category"/></div></label><label className="w-full text-sm font-medium text-slate-700 sm:w-56">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className={`${control} mt-1`}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label></div>
        {loading ? <Loading/> : books.length ? <div className="divide-y divide-violet-100">{books.map((book) => <article key={book.id} className="flex flex-col gap-4 p-4 transition hover:bg-violet-50/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"><div className="flex min-w-0 gap-3">{(coverUrls[book.id] || book.image_url) ? <img src={coverUrls[book.id] || book.image_url} alt={`${book.title} cover`} onError={(event) => { event.currentTarget.style.display = 'none'; }} className="h-24 w-16 shrink-0 rounded-lg border border-violet-100 object-cover"/> : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700"><BookOpen size={25}/></div>}<div className="min-w-0"><h3 className="font-semibold text-slate-900">{book.title}{book.is_demo && <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-800">Demo</span>}</h3><p className="mt-0.5 text-sm text-slate-600">{book.author}{book.publication_year ? ` · ${book.publication_year}` : ''}{book.publisher ? ` · ${book.publisher}` : ''}</p><p className="mt-1 text-xs text-slate-500">{[book.category, book.isbn && `ISBN ${book.isbn}`, book.shelf_location && `Shelf ${book.shelf_location}`].filter(Boolean).join(' · ') || 'General collection'}{book.description ? ` · ${book.description}` : ''}</p>{book.source_url && <a className="mt-1 inline-block text-xs font-semibold text-violet-700 hover:underline" href={book.source_url} target="_blank" rel="noreferrer">Book source ↗</a>}</div></div><div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:justify-end"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${book.available_copies ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{book.available_copies} available of {book.total_copies}</span>{isBorrower && <button disabled={saving || book.available_copies < 1 || loans.some((loan) => loan.book_id === book.id && ['requested', 'borrowed', 'overdue'].includes(loan.status))} onClick={() => void requestBook(book)} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{loans.some((loan) => loan.book_id === book.id && ['requested', 'borrowed', 'overdue'].includes(loan.status)) ? 'Already requested' : 'Request to borrow'}</button>}{canManage && <><button disabled={saving} onClick={() => void editBook(book)} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}>Edit</button><button disabled={saving} onClick={() => void archiveBook(book)} className={`${button} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}><Archive size={15}/>Remove</button></>}</div></article>)}</div> : <Empty>No books match this search.</Empty>}
      </section>
    </div>}

    {tab === 'circulation' && isLibraryAdmin && <section className="space-y-4 rounded-2xl border border-violet-200 bg-white p-4 sm:p-5"><PanelTitle title="Circulation overview" subtitle="Read-only issue and return activity. Librarians handle all issue, rejection, and return actions."/>{loading ? <Loading/> : <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{(['requested','borrowed','overdue','returned'] as const).map((status) => { const count = loans.filter((loan) => loan.status === status || (status === 'overdue' && loan.status === 'borrowed' && loan.due_at && Date.parse(loan.due_at) < Date.now())).length; const max = Math.max(1, ...(['requested','borrowed','overdue','returned'] as const).map((key) => loans.filter((loan) => loan.status === key).length)); return <div key={status} className="rounded-xl border border-violet-100 bg-violet-50/60 p-4"><div className="flex justify-between text-sm"><span className="capitalize text-slate-700">{status}</span><strong className="text-violet-900">{count}</strong></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-violet-600" style={{ width: `${Math.min(100, count / max * 100)}%` }}/></div></div>; })}</div><div className="rounded-xl border border-sky-100 bg-sky-50/40 p-4"><h3 className="font-semibold text-slate-900">Monthly issue and return totals</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><div><p className="text-xs font-semibold uppercase text-slate-500">Books issued</p><div className="mt-2 space-y-2">{Array.from({ length: 6 }, (_, index) => { const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - (5 - index)); const key = indiaPeriod(date.toISOString(), 'month'); const count = loans.filter((loan) => loan.issued_at && indiaPeriod(loan.issued_at, 'month') === key).length; return <div key={key} className="flex items-center gap-3 text-xs"><span className="w-16 text-slate-600">{date.toLocaleDateString('en-IN',{month:'short',year:'2-digit'})}</span><div className="h-2 flex-1 rounded-full bg-white"><div className="h-2 rounded-full bg-violet-600" style={{width:`${Math.min(100,count/Math.max(1,...loans.map((loan)=>loan.issued_at?1:0))*100)}%`}}/></div><b className="w-6 text-right">{count}</b></div>; })}</div></div><div><p className="text-xs font-semibold uppercase text-slate-500">Books returned</p><div className="mt-2 space-y-2">{Array.from({ length: 6 }, (_, index) => { const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - (5 - index)); const key = indiaPeriod(date.toISOString(), 'month'); const count = loans.filter((loan) => loan.returned_at && indiaPeriod(loan.returned_at, 'month') === key).length; return <div key={key} className="flex items-center gap-3 text-xs"><span className="w-16 text-slate-600">{date.toLocaleDateString('en-IN',{month:'short',year:'2-digit'})}</span><div className="h-2 flex-1 rounded-full bg-white"><div className="h-2 rounded-full bg-emerald-600" style={{width:`${Math.min(100,count/Math.max(1,...loans.map((loan)=>loan.returned_at?1:0))*100)}%`}}/></div><b className="w-6 text-right">{count}</b></div>; })}</div></div></div></div></>}</section>}

    {tab === 'lending' && isLibrarian && <LibrarySubtabs options={[{ id: 'students', label: 'Student lending' }, { id: 'faculty', label: 'Faculty lending' }]} value={lendingAudience} onChange={setLendingAudience}/>}
    {tab === 'feedback' && isLibrarian && <LibrarySubtabs options={[{ id: 'students', label: 'Student feedback' }, { id: 'faculty', label: 'Faculty feedback' }]} value={feedbackAudience} onChange={setFeedbackAudience}/>}
    {(tab === 'lending' && isLibrarian || tab === 'circulation' && !isLibraryAdmin) && <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title={isLibrarian ? (lendingAudience === 'faculty' ? 'Faculty lending records' : 'Student lending records') : 'My borrowing records'} subtitle={isLibrarian ? 'Review requests, issue books, and record returns for this borrower group.' : 'Requests, issued books, due dates, and returns.'}/>{loading ? <Loading/> : (isLibrarian ? loans.filter((loan) => lendingAudience === 'faculty' ? ['staff', 'hod'].includes(loan.borrower_role || '') : loan.borrower_role === 'student' || !loan.borrower_role) : loans).length ? <div className="divide-y divide-violet-100">{(isLibrarian ? loans.filter((loan) => lendingAudience === 'faculty' ? ['staff', 'hod'].includes(loan.borrower_role || '') : loan.borrower_role === 'student' || !loan.borrower_role) : loans).map((loan) => <article key={loan.id} className="space-y-3 p-4 transition hover:bg-violet-50/50 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{loan.book_title}</h3><p className="mt-1 text-sm text-slate-600">{isLibrarian ? <>{loan.borrower_name}{loan.register_number ? ` · ${loan.register_number}` : ''} · </> : null}Requested {displayDate(loan.requested_at)}</p></div><Status status={loan.status}/></div><div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">{loan.issued_at && <span>Issued {displayDate(loan.issued_at)}</span>}{loan.due_at && <span>Due {displayDate(loan.due_at)}</span>}{loan.returned_at && <span>Returned {displayDate(loan.returned_at)}</span>}{loan.decision_note && <span>Note: {loan.decision_note}</span>}</div>{isLibrarian && <div className="flex flex-wrap items-end gap-2">{loan.status === 'requested' && <><Field label="Due date"><input type="date" min={dateAfter(0)} value={dueDates[loan.id] || dateAfter(settings.loan_period_days)} onChange={(e) => setDueDates({ ...dueDates, [loan.id]: e.target.value })} className={control}/></Field><button disabled={saving} onClick={() => void processLoan(loan, 'issue')} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}><Check size={15}/>Issue book</button><button disabled={saving} onClick={() => void processLoan(loan, 'reject')} className={`${button} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}><X size={15}/>Decline</button></>}{['borrowed', 'overdue'].includes(loan.status) && <button disabled={saving} onClick={() => void processLoan(loan, 'return')} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}><Check size={15}/>Record borrower return</button>}</div>}</article>)}</div> : <Empty>No borrowing records yet.</Empty>}</section>}
    {tab === 'my-fines' && isStudent && <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title="My fines and payments" subtitle="View library fines and the cash or UPI method recorded by the Librarian."/>{loading ? <Loading/> : fines.length ? <div className="divide-y divide-violet-100">{fines.map((fine) => <article key={fine.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"><div><h3 className="font-semibold text-slate-900">{fine.book_title}</h3><p className="mt-1 text-sm text-slate-600">{fine.reason} · ₹{Number(fine.amount || 0).toFixed(2)}</p><p className="mt-1 text-xs text-slate-500">Recorded {displayDate(fine.created_at)}{fine.paid_at ? ` · Paid ${displayDate(fine.paid_at)}` : ''}</p></div><div className="text-right"><Status status={fine.status}/>{fine.status === 'paid' && <p className="mt-1 text-xs font-semibold text-emerald-700">Paid via {fine.payment_method?.toUpperCase() || 'not recorded'}</p>}</div></article>)}</div> : <Empty>You have no library fines.</Empty>}</section>}
    {tab === 'department-fines' && isHod && <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white"><PanelTitle title="Department library fines" subtitle="Fines recorded for students in your department. Payment is recorded by the Librarian."/>{loading ? <Loading/> : fines.length ? <div className="divide-y divide-amber-100">{fines.map((fine) => <article key={fine.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"><div><h3 className="font-semibold text-slate-900">{fine.student_name} · {fine.book_title}</h3><p className="mt-1 text-sm text-slate-600">{fine.reason} · ₹{Number(fine.amount || 0).toFixed(2)}</p><p className="mt-1 text-xs text-slate-500">Recorded {displayDate(fine.created_at)}{fine.paid_at ? ` · Paid ${displayDate(fine.paid_at)}` : ''}</p></div><div className="text-right"><Status status={fine.status}/>{fine.status === 'paid' && <p className="mt-1 text-xs font-semibold text-emerald-700">Paid via {fine.payment_method?.toUpperCase() || 'not recorded'}</p>}</div></article>)}</div> : <Empty>No library fines are recorded for your department.</Empty>}</section>}

    {tab === 'donations' && <div className="space-y-4">
      {isLibrarian && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5"><h2 className="font-semibold text-violet-950">Submit donated books</h2><p className="mt-1 text-sm text-slate-600">Donations are added to the catalogue after Super Admin approval.</p><form onSubmit={submitDonation} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Field label="Book title *"><input required value={donationDraft.title} onChange={(e) => setDonationDraft({ ...donationDraft, title: e.target.value })} className={control}/></Field><Field label="Author *"><input required value={donationDraft.author} onChange={(e) => setDonationDraft({ ...donationDraft, author: e.target.value })} className={control}/></Field><Field label="ISBN"><input value={donationDraft.isbn} onChange={(e) => setDonationDraft({ ...donationDraft, isbn: e.target.value })} className={control}/></Field><Field label="Quantity *"><input required type="number" min="1" max="5000" value={donationDraft.quantity} onChange={(e) => setDonationDraft({ ...donationDraft, quantity: e.target.value })} className={control}/></Field><Field label="Category"><input value={donationDraft.category} onChange={(e) => setDonationDraft({ ...donationDraft, category: e.target.value })} className={control}/></Field><Field label="Publisher"><input value={donationDraft.publisher} onChange={(e) => setDonationDraft({ ...donationDraft, publisher: e.target.value })} className={control}/></Field><Field label="Donor name"><input value={donationDraft.donor_name} onChange={(e) => setDonationDraft({ ...donationDraft, donor_name: e.target.value })} className={control}/></Field><Field label="Notes"><input value={donationDraft.notes} onChange={(e) => setDonationDraft({ ...donationDraft, notes: e.target.value })} className={control}/></Field><div className="sm:col-span-2 lg:col-span-4"><button disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{saving ? 'Submitting…' : 'Submit for Super Admin approval'}</button></div></form></section>}
      <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title={isSuperAdmin ? 'Donation approvals' : 'Donation submissions'}/>{loading ? <Loading/> : donations.length ? <div className="divide-y divide-violet-100">{donations.map((donation) => <article key={donation.id} className="space-y-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{donation.title}</h3><p className="mt-1 text-sm text-slate-600">{donation.author} · {donation.quantity} {donation.quantity === 1 ? 'copy' : 'copies'}{donation.isbn ? ` · ISBN ${donation.isbn}` : ''}</p><p className="mt-1 text-xs text-slate-500">Submitted by {donation.submitted_by_name}{donation.donor_name ? ` · Donor: ${donation.donor_name}` : ''}</p></div><Status status={donation.status}/></div>{donation.notes && <p className="text-sm text-slate-600">{donation.notes}</p>}{donation.status === 'pending' && isSuperAdmin && <ReviewActions id={donation.id} saving={saving} note={notes[donation.id] || ''} onNote={(note) => setNotes({ ...notes, [donation.id]: note })} onApprove={() => void reviewDonation(donation, 'approve')} onReject={() => void reviewDonation(donation, 'reject')}/>}</article>)}</div> : <Empty>No book donations have been submitted.</Empty>}</section>
    </div>}

    {tab === 'readers' && isLibrarian && <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title="Students who use the Library most" subtitle="Ranked by the number of books issued or returned in their borrowing history."/>{loading ? <Loading/> : readers.length ? <div className="divide-y divide-violet-100">{readers.map((reader, index) => <article key={reader.student_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 hover:bg-violet-50/50 sm:px-5"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-800">{index + 1}</span><div><p className="font-semibold text-slate-900">{reader.name}</p><p className="text-xs text-slate-500">{reader.register_number || 'Register number not available'} · Last activity {displayDate(reader.last_activity)}</p></div></div><span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800"><Users size={14}/>{reader.books_borrowed} books</span></article>)}</div> : <Empty>No repeat readers to report yet.</Empty>}</section>}

    {tab === 'monitoring' && canManage && <div className="space-y-4">
      <header className="border-l-4 border-emerald-500 pl-4"><h2 className="text-xl font-semibold text-slate-900">Library Monitoring</h2><p className="mt-1 text-sm text-slate-600">Inventory, circulation, overdue returns, and fines at a glance.</p></header>
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7"><CompactSummary label="Available copies" value={books.reduce((sum, book) => sum + Number(book.available_copies || 0), 0)}/><CompactSummary label="Currently borrowed" value={loans.filter((loan) => ['borrowed', 'overdue'].includes(loan.status)).length}/><CompactSummary label="Overdue books" value={loans.filter((loan) => loan.status === 'overdue' || (loan.status === 'borrowed' && loan.due_at && Date.parse(loan.due_at) < Date.now())).length}/><CompactSummary label="Unpaid fines" value={fines.filter((fine) => fine.status === 'unpaid').length}/><CompactSummary label="Issues today" value={loans.filter((loan) => indiaPeriod(loan.issued_at) === indiaPeriod(new Date().toISOString())).length}/><CompactSummary label="Returns today" value={loans.filter((loan) => indiaPeriod(loan.returned_at) === indiaPeriod(new Date().toISOString())).length}/><CompactSummary label="Circulation this month" value={loans.filter((loan) => indiaPeriod(loan.issued_at, 'month') === indiaPeriod(new Date().toISOString(), 'month') || indiaPeriod(loan.returned_at, 'month') === indiaPeriod(new Date().toISOString(), 'month')).length}/></section>
      {(isCampusAdmin || isSuperAdmin) && <section className="rounded-2xl border border-violet-200 bg-white p-4 sm:p-5"><PanelTitle title="Daily, monthly, and yearly circulation reports" subtitle="Issue and return totals for the current reporting periods."/><div className="mt-3 grid gap-3 md:grid-cols-3">{(['day', 'month', 'year'] as const).map((period) => { const key = indiaPeriod(new Date().toISOString(), period); const issued = loans.filter((loan) => loan.issued_at && indiaPeriod(loan.issued_at, period) === key).length; const returned = loans.filter((loan) => loan.returned_at && indiaPeriod(loan.returned_at, period) === key).length; return <div key={period} className="rounded-xl border border-violet-100 bg-violet-50/60 p-4"><h3 className="font-semibold capitalize text-violet-950">{period}</h3><p className="mt-2 text-sm text-slate-700">{issued} issued · {returned} returned</p></div>; })}</div></section>}
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5"><PanelTitle title="Popular books" subtitle="Books with the most recorded issues and returns."/> <ReportChart title="Circulations by book" rows={popularBooks.map(book => ({ label: book.title, value: book.circulation_count }))}/>{popularBooks.length ? <div className="mt-3 divide-y divide-emerald-100">{popularBooks.map((book, index) => <div key={book.title} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="font-medium text-slate-800">{index + 1}. {book.title}</span><span className="text-slate-600">{book.circulation_count} circulations</span></div>)}</div> : <Empty>No circulation data yet.</Empty>}</section>
      <section className="rounded-2xl border border-violet-200 bg-white p-4 sm:p-5"><PanelTitle title="Damage fines and payments" subtitle="Record a damaged or lost book fine and track whether payment is pending or paid."/>{(isLibrarian || isCampusAdmin) && <form onSubmit={(event) => void createFine(event)} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Field label="Student *"><input required list="library-fine-students" value={fineDraft.student_name} onChange={(e) => { const studentName = e.target.value; const matches = libraryStudents.filter((student) => student.name.toLowerCase() === studentName.trim().toLowerCase()); setFineDraft({ ...fineDraft, student_name: studentName, student_id: matches.length === 1 ? matches[0].id : '' }); }} className={control} placeholder="Type or select a student"/><datalist id="library-fine-students">{libraryStudents.map((student) => <option key={student.id} value={student.name} label={student.register_number ? `${student.name} · ${student.register_number}` : student.email}/>)}</datalist></Field><Field label="Book *"><input required list="library-fine-books" value={fineDraft.book_title} onChange={(e) => setFineDraft({ ...fineDraft, book_title: e.target.value })} className={control} placeholder="Type or select a book"/><datalist id="library-fine-books">{books.map((book) => <option key={book.id} value={book.title}/>)}</datalist></Field><Field label="Damage / loss details *"><input required value={fineDraft.reason} onChange={(e) => setFineDraft({ ...fineDraft, reason: e.target.value })} className={control} placeholder="Describe damage or loss"/></Field><Field label="Fine amount (₹) *"><input required type="number" min="1" max="100000" value={fineDraft.amount} onChange={(e) => setFineDraft({ ...fineDraft, amount: e.target.value })} className={control}/></Field><div className="sm:col-span-2 lg:col-span-4"><button disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>Record fine</button></div></form>}
        {fines.length ? <div className="mt-4 divide-y divide-violet-100 border-t border-violet-100">{fines.map((fine) => <article key={fine.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold text-slate-900">{fine.student_name} · {fine.book_title}</p><p className="text-sm text-slate-600">{fine.reason} · ₹{Number(fine.amount || 0).toFixed(2)} · Recorded {displayDate(fine.created_at)}</p>{fine.status === 'paid' && <p className="mt-1 text-xs font-medium text-emerald-700">Paid via {fine.payment_method?.toUpperCase() || 'not recorded'} · {displayDate(fine.paid_at)}</p>}</div><div className="flex flex-wrap items-center gap-2"><Status status={fine.status}/>{fine.status === 'unpaid' && isLibrarian && <><select aria-label={`Payment method for ${fine.student_name}`} value={finePaymentMethods[fine.id] || 'cash'} onChange={(event) => setFinePaymentMethods({ ...finePaymentMethods, [fine.id]: event.target.value as 'cash' | 'upi' })} className={`${control} w-auto`}><option value="cash">Cash</option><option value="upi">UPI</option></select><button disabled={saving} onClick={() => void markFinePaid(fine)} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}>Mark paid</button></>}</div></article>)}</div> : <Empty>No fine or payment records yet.</Empty>}
      </section>
      {(isCampusAdmin || isSuperAdmin) && <><section className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 sm:p-5"><PanelTitle title="Borrowing policies" subtitle="Set active loan limits, the loan period, and the daily overdue fine."/><form onSubmit={(event) => void saveSettings(event)} className="mt-4 grid gap-3 sm:grid-cols-3"><Field label="Maximum active loans"><input type="number" min="1" max="20" value={settings.max_active_loans} onChange={(e) => setSettings({ ...settings, max_active_loans: Number(e.target.value) })} className={control}/></Field><Field label="Loan period (days)"><input type="number" min="1" max="90" value={settings.loan_period_days} onChange={(e) => setSettings({ ...settings, loan_period_days: Number(e.target.value) })} className={control}/></Field><Field label="Fine per overdue day (₹)"><input type="number" min="0" max="10000" value={settings.fine_per_day} onChange={(e) => setSettings({ ...settings, fine_per_day: Number(e.target.value) })} className={control}/></Field>{isSuperAdmin && <div className="grid gap-2 rounded-xl border border-sky-100 bg-white p-3 sm:col-span-3 sm:grid-cols-3">{[['manage_books','Manage catalogue'],['manage_circulation','Manage issue and return'],['manage_fines','Manage fines and payments'],['manage_staff','Manage librarian access'],['edit_policies','Edit borrowing policies'],['view_reports','View reports']].map(([key,label]) => <label key={key} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={settings.campus_admin_permissions?.[key] !== false} onChange={(e) => setSettings({ ...settings, campus_admin_permissions: { ...settings.campus_admin_permissions, [key]: e.target.checked } })}/>{label}</label>)}</div>}<button disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800 sm:col-span-3`}>{isSuperAdmin ? 'Save policies and Campus Admin permissions' : 'Save borrowing policies'}</button></form></section><section className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5"><PanelTitle title="Library staff accounts" subtitle="Review librarian access and enable or deactivate accounts."/>{staffAccounts.length ? <div className="mt-3 divide-y divide-amber-100">{staffAccounts.map((staff) => <div key={staff.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold text-slate-900">{staff.full_name}</p><p className="text-sm text-slate-600">{staff.email}</p></div><button disabled={saving} onClick={() => void toggleLibrarian(staff)} className={`${button} ${staff.is_active ? 'border border-rose-200 bg-white text-rose-700' : 'bg-emerald-700 text-white'}`}>{staff.is_active ? 'Deactivate' : 'Activate'}</button></div>)}</div> : <Empty>No librarian accounts are registered.</Empty>}</section><section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><PanelTitle title="Library activity log" subtitle="Recent account, inventory, policy, and fine activity."/>{auditLogs.length ? <div className="mt-3 divide-y divide-slate-100">{auditLogs.map((entry) => <div key={entry.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span className="text-slate-800">{entry.summary} <span className="text-slate-500">· {entry.actor_name} ({entry.actor_role})</span></span><time className="text-slate-500">{displayDate(entry.created_at)}</time></div>)}</div> : <Empty>No library activity has been logged yet.</Empty>}</section></>}
    </div>}

    {tab === 'announcements' && <div className="space-y-4">
      {isLibrarian && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5"><h2 className="font-semibold text-violet-950">Submit a Library announcement</h2><p className="mt-1 text-sm text-slate-600">Campus Admin approval is required before students, HODs, and Staff are notified.</p><form onSubmit={submitAnnouncement} className="mt-4 space-y-3"><Field label="Title *"><input required maxLength={180} value={announcementDraft.title} onChange={(e) => setAnnouncementDraft({ ...announcementDraft, title: e.target.value })} className={control} placeholder="Opening hours, service notice, or update"/></Field><Field label="Announcement *"><textarea required maxLength={5000} rows={4} value={announcementDraft.message} onChange={(e) => setAnnouncementDraft({ ...announcementDraft, message: e.target.value })} className={`${control} resize-y`} placeholder="Write the information for students"/></Field><button disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{saving ? 'Submitting…' : 'Submit to Campus Admin'}</button></form></section>}
      <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title={isStudent ? 'Library announcements' : isCampusAdmin ? 'Announcement approvals' : isSuperAdmin ? 'Library announcements' : 'Announcement submissions'}/>{loading ? <Loading/> : announcements.length ? <div className="divide-y divide-violet-100">{announcements.map((announcement) => <article key={announcement.id} className="space-y-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{announcement.title}</h3><p className="mt-1 text-xs text-slate-500">{isStudent || ['staff', 'hod'].includes(user.role) ? `Published ${displayDate(announcement.created_at)}` : `Submitted by ${announcement.submitted_by_name} · ${displayDate(announcement.created_at)}`}</p></div>{!['student', 'staff', 'hod'].includes(user.role) && <Status status={announcement.status}/>}</div><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{announcement.message}</p>{announcement.decision_note && <p className="text-xs text-slate-500">Review note: {announcement.decision_note}</p>}{announcement.status === 'pending' && isCampusAdmin && <ReviewActions id={announcement.id} saving={saving} note={notes[announcement.id] || ''} onNote={(note) => setNotes({ ...notes, [announcement.id]: note })} onApprove={() => void reviewAnnouncement(announcement, 'approve')} onReject={() => void reviewAnnouncement(announcement, 'reject')}/>}</article>)}</div> : <Empty>{['student', 'staff', 'hod'].includes(user.role) ? 'No Library announcements are available.' : 'No Library announcements have been submitted.'}</Empty>}</section>
    </div>}
    {tab === 'feedback' && <ServiceFeedbackPanel user={user} service="library" audience={isLibrarian ? feedbackAudience : isLibraryAdmin ? 'students' : undefined}/>}
    </>}
  </div>;
}

function Field({ label, className = '', children }: { label: string; className?: string; children: React.ReactNode }) { return <label className={`block space-y-1 text-sm font-medium text-slate-700 ${className}`}>{label}{children}</label>; }
const summaryTones = { violet: 'border-violet-200 bg-violet-50 text-violet-900', sky: 'border-sky-200 bg-sky-50 text-sky-900', amber: 'border-amber-200 bg-amber-50 text-amber-900', emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900', rose: 'border-rose-200 bg-rose-50 text-rose-900' };
function CompactSummary({ label, value }: { label: string; value: number }) { return <div className="min-w-0 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-violet-900"><p className="truncate text-xs font-medium">{label}</p><p className="mt-0.5 text-lg font-bold leading-tight">{value}</p></div>; }
function LibrarySubtabs<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (value: T) => void }) { return <div className="flex flex-wrap gap-2 rounded-xl border border-violet-100 bg-violet-50/50 p-2">{options.map((option) => <button key={option.id} type="button" onClick={() => onChange(option.id)} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${value === option.id ? 'bg-violet-700 text-white shadow-sm' : 'bg-white text-violet-900 hover:bg-violet-100'}`}>{option.label}</button>)}</div>; }
function Summary({ label, value, tone }: { label: string; value: number; tone: keyof typeof summaryTones }) { return <div className={`rounded-lg border px-3 py-2.5 ${summaryTones[tone]}`}><p className="text-xs font-medium leading-tight">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>; }
function LibraryTabs({ options, value, onChange }: { options: { id: Tab; label: string }[]; value: Tab; onChange: (tab: Tab) => void }) { return <><nav aria-label="Library sections" className="flex flex-wrap gap-2.5">{options.map(({ id, label }, index) => { const tones = ['border-violet-200 bg-violet-50 text-violet-900', 'border-sky-200 bg-sky-50 text-sky-900', 'border-emerald-200 bg-emerald-50 text-emerald-900', 'border-amber-200 bg-amber-50 text-amber-900', 'border-rose-200 bg-rose-50 text-rose-900', 'border-teal-200 bg-teal-50 text-teal-900']; return <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`min-h-12 rounded-xl border px-5 py-3 text-sm font-semibold transition ${tones[index % tones.length]} ${value === id ? 'ring-2 ring-violet-500 ring-offset-2 shadow-sm' : 'hover:-translate-y-0.5 hover:shadow-sm'}`}>{label}</button>; })}</nav><div className="border-t border-slate-200"/></>; }
function PanelTitle({ title, subtitle }: { title: string; subtitle?: string }) { return <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3"><h2 className="font-semibold text-violet-950">{title}</h2>{subtitle && <p className="mt-1 text-xs text-slate-600">{subtitle}</p>}</div>; }
function Status({ status }: { status: string }) { const classes = status === 'borrowed' ? 'bg-blue-50 text-blue-700' : status === 'overdue' || status === 'rejected' ? 'bg-rose-50 text-rose-700' : status === 'returned' || status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'; return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold capitalize ${classes}`}>{status === 'overdue' ? <Clock3 size={13}/> : null}{status}</span>; }
function ReviewActions({ id, saving, note, onNote, onApprove, onReject }: { id: string; saving: boolean; note: string; onNote: (value: string) => void; onApprove: () => void; onReject: () => void }) { return <div className="flex flex-wrap items-end gap-2 border-t border-violet-100 pt-3"><label className="min-w-[220px] flex-1 text-xs font-medium text-slate-600">Review note (optional)<input value={note} onChange={(e) => onNote(e.target.value)} className={`${control} mt-1`}/></label><button disabled={saving} onClick={onReject} className={`${button} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}><X size={15}/>Reject</button><button disabled={saving} onClick={onApprove} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}><Check size={15}/>Approve</button></div>; }
function Empty({ children }: { children: string }) { return <p className="px-4 py-12 text-center text-sm text-slate-500">{children}</p>; }
function Loading() { return <p className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500"><Loader2 size={17} className="animate-spin text-violet-700"/>Loading Library…</p>; }
