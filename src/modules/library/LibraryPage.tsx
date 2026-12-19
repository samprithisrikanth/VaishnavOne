import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, BookOpen, Check, Clock3, Loader2, Plus, RefreshCw, Search, Users, X } from 'lucide-react';
import type { Role, User } from '@/types';
import type { PageId } from '@/nav';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import { ServiceFeedbackPanel } from '@/components/ServiceFeedbackPanel';
import { SectionSelector } from '@/components/ui/SectionSelector';

type Book = { id: string; title: string; author: string; isbn?: string; category?: string; publisher?: string; publication_year?: number; shelf_location?: string; description?: string; image_path?: string; image_url?: string; source_url?: string; is_demo?: boolean; total_copies: number; available_copies: number };
type Loan = { id: string; book_id: string; book_title: string; borrower_id: string; borrower_name: string; register_number?: string; status: 'requested' | 'borrowed' | 'overdue' | 'returned' | 'rejected'; requested_at: string; issued_at?: string; due_at?: string; returned_at?: string; decision_note?: string };
type Donation = { id: string; title: string; author: string; isbn?: string; category?: string; publisher?: string; donor_name?: string; notes?: string; quantity: number; status: 'pending' | 'approved' | 'rejected'; submitted_by_name: string; reviewed_by_name?: string; reviewed_at?: string; decision_note?: string };
type Announcement = { id: string; title: string; message: string; status: 'pending' | 'approved' | 'rejected'; submitted_by_name: string; created_at: string; reviewed_by_name?: string; decision_note?: string };
type Reader = { student_id: string; name: string; register_number: string; books_borrowed: number; last_activity?: string };
type Tab = 'books' | 'circulation' | 'donations' | 'readers' | 'announcements' | 'feedback';
const librarianRole: Role = 'librarian';
const control = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100';
const button = 'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
const dateAfter = (days: number) => { const date = new Date(Date.now() + days * 86400000); const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000); return local.toISOString().slice(0, 10); };
const displayDate = (value?: string) => value ? new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) : '—';

export function LibraryPage({ user, onNavigate, view = 'dashboard' }: { user: User; onNavigate: (page: PageId) => void; view?: 'dashboard' | 'add-book' }) {
  const isLibrarian = user.role === librarianRole;
  const isSuperAdmin = user.role === 'super_admin';
  const isStudent = user.role === 'student';
  const [tab, setTab] = useState<Tab>('books');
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams();
      if (search.trim()) query.set('search', search.trim());
      if (category) query.set('category', category);
      const tasks: Promise<any>[] = [api.library.get(`/books?${query.toString()}`), api.library.get('/loans')];
      if (isLibrarian || isSuperAdmin) tasks.push(api.library.get('/donations'), api.library.get('/announcements'));
      else tasks.push(Promise.resolve({ data: [] }), api.library.get('/announcements'));
      if (isLibrarian) tasks.push(api.library.get('/repeat-readers'));
      const [bookResult, loanResult, donationResult, announcementResult, readerResult] = await Promise.all(tasks);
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
    } catch (error) { toast(error instanceof Error ? error.message : 'Unable to load the Library.', 'error'); }
    finally { setLoading(false); }
  }, [search, category, isLibrarian, isSuperAdmin]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 180); return () => window.clearTimeout(timer); }, [load]);

  const categories = useMemo(() => [...new Set(books.map((book) => book.category).filter(Boolean) as string[])].sort(), [books]);
  const tabs: { id: Tab; label: string }[] = isStudent
    ? [{ id: 'books', label: 'Book catalogue' }, { id: 'circulation', label: 'My borrowing' }, { id: 'announcements', label: 'Announcements' }, { id: 'feedback', label: 'Suggestions & feedback' }]
    : isLibrarian
      ? [{ id: 'books', label: 'Book list' }, { id: 'circulation', label: 'Student entry & returns' }, { id: 'donations', label: 'Donation books' }, { id: 'readers', label: 'Frequent readers' }, { id: 'announcements', label: 'Announcements' }, { id: 'feedback', label: 'Student feedback' }]
      : [{ id: 'books', label: 'Catalogue' }, { id: 'donations', label: `Donation approvals${donations.filter((item) => item.status === 'pending').length ? ` (${donations.filter((item) => item.status === 'pending').length})` : ''}` }, { id: 'announcements', label: `Announcement approvals${announcements.filter((item) => item.status === 'pending').length ? ` (${announcements.filter((item) => item.status === 'pending').length})` : ''}` }];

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

  async function processLoan(loan: Loan, action: 'issue' | 'reject' | 'return') {
    setSaving(true);
    try {
      const body: Record<string, string> = { action, note: notes[loan.id] || '' };
      if (action === 'issue') body.due_at = new Date(`${dueDates[loan.id] || dateAfter(14)}T23:59:59+05:30`).toISOString();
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
    try { await api.library.post('/announcements', announcementDraft); toast('Announcement sent to Super Admin for approval.', 'success'); setAnnouncementDraft({ title: '', message: '' }); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to submit this announcement.', 'error'); }
    finally { setSaving(false); }
  }

  async function reviewAnnouncement(announcement: Announcement, action: 'approve' | 'reject') {
    setSaving(true);
    try { await api.library.patch(`/announcements/${announcement.id}`, { action, note: notes[announcement.id] || '' }); toast(action === 'approve' ? 'Announcement approved and students notified.' : 'Announcement rejected.', 'success'); await load(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to review this announcement.', 'error'); }
    finally { setSaving(false); }
  }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-violet-500 pl-4">
      <div><h1 className="text-2xl font-bold text-slate-900">{view === 'add-book' ? 'Add a book' : 'Library'}</h1><p className="mt-1 text-sm text-slate-500">{view === 'add-book' ? 'Add a title, cover image, and catalogue details.' : isLibrarian ? 'Catalogue, circulation, donations, reader activity, and notices.' : isSuperAdmin ? 'Review Library donations and announcements.' : 'Search books, track borrowing, and read Library announcements.'}</p></div>
      {view === 'add-book' ? <button type="button" onClick={() => onNavigate('library')} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}>Back to Library</button> : <button onClick={() => void load()} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}><RefreshCw size={16}/>Refresh</button>}
    </header>

    {view === 'add-book' && isLibrarian && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-6"><form onSubmit={addBook} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Summary tone="violet" label="Active book titles" value={books.length}/>
      <Summary tone="sky" label="Available book copies" value={books.reduce((sum, book) => sum + Number(book.available_copies || 0), 0)}/>
      <Summary tone="amber" label={isSuperAdmin ? 'Items awaiting approval' : isLibrarian ? 'Requests awaiting action' : 'My open requests'} value={isSuperAdmin ? donations.filter((item) => item.status === 'pending').length + announcements.filter((item) => item.status === 'pending').length : loans.filter((loan) => loan.status === 'requested').length}/>
      <Summary tone="emerald" label="Current loans" value={loans.filter((loan) => ['borrowed', 'overdue'].includes(loan.status)).length}/>
    </section>

    <SectionSelector options={tabs} value={tab} onChange={setTab}/>

    {tab === 'books' && <div className="space-y-4">
      {isLibrarian && <div className="flex justify-end"><button type="button" onClick={() => onNavigate('library-add-book')} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}><Plus size={16}/>Add a book</button></div>}
      <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
        <div className="flex flex-wrap items-end gap-3 border-b border-violet-100 bg-violet-50/60 p-4"><label className="min-w-[220px] flex-1 text-sm font-medium text-slate-700">Search catalogue<div className="relative mt-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} className={`${control} pl-9`} placeholder="Title, author, ISBN, or category"/></div></label><label className="w-full text-sm font-medium text-slate-700 sm:w-56">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className={`${control} mt-1`}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label></div>
        {loading ? <Loading/> : books.length ? <div className="divide-y divide-violet-100">{books.map((book) => <article key={book.id} className="flex flex-col gap-4 p-4 transition hover:bg-violet-50/60 sm:flex-row sm:items-center sm:justify-between sm:px-5"><div className="flex min-w-0 gap-3">{(coverUrls[book.id] || book.image_url) ? <img src={coverUrls[book.id] || book.image_url} alt={`${book.title} cover`} onError={(event) => { event.currentTarget.style.display = 'none'; }} className="h-24 w-16 shrink-0 rounded-lg border border-violet-100 object-cover"/> : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700"><BookOpen size={25}/></div>}<div className="min-w-0"><h3 className="font-semibold text-slate-900">{book.title}{book.is_demo && <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-800">Demo</span>}</h3><p className="mt-0.5 text-sm text-slate-600">{book.author}{book.publication_year ? ` · ${book.publication_year}` : ''}{book.publisher ? ` · ${book.publisher}` : ''}</p><p className="mt-1 text-xs text-slate-500">{[book.category, book.isbn && `ISBN ${book.isbn}`, book.shelf_location && `Shelf ${book.shelf_location}`].filter(Boolean).join(' · ') || 'General collection'}{book.description ? ` · ${book.description}` : ''}</p>{book.source_url && <a className="mt-1 inline-block text-xs font-semibold text-violet-700 hover:underline" href={book.source_url} target="_blank" rel="noreferrer">Book source ↗</a>}</div></div><div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:justify-end"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${book.available_copies ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{book.available_copies} available of {book.total_copies}</span>{isStudent && <button disabled={saving || book.available_copies < 1 || loans.some((loan) => loan.book_id === book.id && ['requested', 'borrowed', 'overdue'].includes(loan.status))} onClick={() => void requestBook(book)} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{loans.some((loan) => loan.book_id === book.id && ['requested', 'borrowed', 'overdue'].includes(loan.status)) ? 'Already requested' : 'Request to borrow'}</button>}{isLibrarian && <button disabled={saving} onClick={() => void archiveBook(book)} className={`${button} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}><Archive size={15}/>Remove</button>}</div></article>)}</div> : <Empty>No books match this search.</Empty>}
      </section>
    </div>}

    {tab === 'circulation' && <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title={isLibrarian ? 'Student entry and return records' : 'My borrowing records'} subtitle={isLibrarian ? 'Issue requests, record returns, and review each student transaction.' : 'Requests, issued books, due dates, and returns.'}/>{loading ? <Loading/> : loans.length ? <div className="divide-y divide-violet-100">{loans.map((loan) => <article key={loan.id} className="space-y-3 p-4 transition hover:bg-violet-50/50 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{loan.book_title}</h3><p className="mt-1 text-sm text-slate-600">{isLibrarian ? <>{loan.borrower_name}{loan.register_number ? ` · ${loan.register_number}` : ''} · </> : null}Requested {displayDate(loan.requested_at)}</p></div><Status status={loan.status}/></div><div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">{loan.issued_at && <span>Issued {displayDate(loan.issued_at)}</span>}{loan.due_at && <span>Due {displayDate(loan.due_at)}</span>}{loan.returned_at && <span>Returned {displayDate(loan.returned_at)}</span>}{loan.decision_note && <span>Note: {loan.decision_note}</span>}</div>{isLibrarian && <div className="flex flex-wrap items-end gap-2">{loan.status === 'requested' && <><Field label="Due date"><input type="date" min={dateAfter(0)} value={dueDates[loan.id] || dateAfter(14)} onChange={(e) => setDueDates({ ...dueDates, [loan.id]: e.target.value })} className={control}/></Field><button disabled={saving} onClick={() => void processLoan(loan, 'issue')} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}><Check size={15}/>Issue book</button><button disabled={saving} onClick={() => void processLoan(loan, 'reject')} className={`${button} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}><X size={15}/>Decline</button></>}{['borrowed', 'overdue'].includes(loan.status) && <button disabled={saving} onClick={() => void processLoan(loan, 'return')} className={`${button} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}><Check size={15}/>Record student return</button>}</div>}</article>)}</div> : <Empty>No borrowing records yet.</Empty>}</section>}

    {tab === 'donations' && <div className="space-y-4">
      {isLibrarian && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5"><h2 className="font-semibold text-violet-950">Submit donated books</h2><p className="mt-1 text-sm text-slate-600">Donations are added to the catalogue after Super Admin approval.</p><form onSubmit={submitDonation} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Field label="Book title *"><input required value={donationDraft.title} onChange={(e) => setDonationDraft({ ...donationDraft, title: e.target.value })} className={control}/></Field><Field label="Author *"><input required value={donationDraft.author} onChange={(e) => setDonationDraft({ ...donationDraft, author: e.target.value })} className={control}/></Field><Field label="ISBN"><input value={donationDraft.isbn} onChange={(e) => setDonationDraft({ ...donationDraft, isbn: e.target.value })} className={control}/></Field><Field label="Quantity *"><input required type="number" min="1" max="5000" value={donationDraft.quantity} onChange={(e) => setDonationDraft({ ...donationDraft, quantity: e.target.value })} className={control}/></Field><Field label="Category"><input value={donationDraft.category} onChange={(e) => setDonationDraft({ ...donationDraft, category: e.target.value })} className={control}/></Field><Field label="Publisher"><input value={donationDraft.publisher} onChange={(e) => setDonationDraft({ ...donationDraft, publisher: e.target.value })} className={control}/></Field><Field label="Donor name"><input value={donationDraft.donor_name} onChange={(e) => setDonationDraft({ ...donationDraft, donor_name: e.target.value })} className={control}/></Field><Field label="Notes"><input value={donationDraft.notes} onChange={(e) => setDonationDraft({ ...donationDraft, notes: e.target.value })} className={control}/></Field><div className="sm:col-span-2 lg:col-span-4"><button disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{saving ? 'Submitting…' : 'Submit for Super Admin approval'}</button></div></form></section>}
      <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title={isSuperAdmin ? 'Donation approvals' : 'Donation submissions'}/>{loading ? <Loading/> : donations.length ? <div className="divide-y divide-violet-100">{donations.map((donation) => <article key={donation.id} className="space-y-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{donation.title}</h3><p className="mt-1 text-sm text-slate-600">{donation.author} · {donation.quantity} {donation.quantity === 1 ? 'copy' : 'copies'}{donation.isbn ? ` · ISBN ${donation.isbn}` : ''}</p><p className="mt-1 text-xs text-slate-500">Submitted by {donation.submitted_by_name}{donation.donor_name ? ` · Donor: ${donation.donor_name}` : ''}</p></div><Status status={donation.status}/></div>{donation.notes && <p className="text-sm text-slate-600">{donation.notes}</p>}{donation.status === 'pending' && isSuperAdmin && <ReviewActions id={donation.id} saving={saving} note={notes[donation.id] || ''} onNote={(note) => setNotes({ ...notes, [donation.id]: note })} onApprove={() => void reviewDonation(donation, 'approve')} onReject={() => void reviewDonation(donation, 'reject')}/>}</article>)}</div> : <Empty>No book donations have been submitted.</Empty>}</section>
    </div>}

    {tab === 'readers' && isLibrarian && <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title="Students who use the Library most" subtitle="Ranked by the number of books issued or returned in their borrowing history."/>{loading ? <Loading/> : readers.length ? <div className="divide-y divide-violet-100">{readers.map((reader, index) => <article key={reader.student_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 hover:bg-violet-50/50 sm:px-5"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-800">{index + 1}</span><div><p className="font-semibold text-slate-900">{reader.name}</p><p className="text-xs text-slate-500">{reader.register_number || 'Register number not available'} · Last activity {displayDate(reader.last_activity)}</p></div></div><span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800"><Users size={14}/>{reader.books_borrowed} books</span></article>)}</div> : <Empty>No repeat readers to report yet.</Empty>}</section>}

    {tab === 'announcements' && <div className="space-y-4">
      {isLibrarian && <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5"><h2 className="font-semibold text-violet-950">Submit a Library announcement</h2><p className="mt-1 text-sm text-slate-600">Super Admin approval is required before students can see it.</p><form onSubmit={submitAnnouncement} className="mt-4 space-y-3"><Field label="Title *"><input required maxLength={180} value={announcementDraft.title} onChange={(e) => setAnnouncementDraft({ ...announcementDraft, title: e.target.value })} className={control} placeholder="Opening hours, service notice, or update"/></Field><Field label="Announcement *"><textarea required maxLength={5000} rows={4} value={announcementDraft.message} onChange={(e) => setAnnouncementDraft({ ...announcementDraft, message: e.target.value })} className={`${control} resize-y`} placeholder="Write the information for students"/></Field><button disabled={saving} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{saving ? 'Submitting…' : 'Submit to Super Admin'}</button></form></section>}
      <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white"><PanelTitle title={isStudent ? 'Library announcements' : isSuperAdmin ? 'Announcement approvals' : 'Announcement submissions'}/>{loading ? <Loading/> : announcements.length ? <div className="divide-y divide-violet-100">{announcements.map((announcement) => <article key={announcement.id} className="space-y-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{announcement.title}</h3><p className="mt-1 text-xs text-slate-500">{isStudent ? `Published ${displayDate(announcement.created_at)}` : `Submitted by ${announcement.submitted_by_name} · ${displayDate(announcement.created_at)}`}</p></div>{!isStudent && <Status status={announcement.status}/>}</div><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{announcement.message}</p>{announcement.decision_note && <p className="text-xs text-slate-500">Review note: {announcement.decision_note}</p>}{announcement.status === 'pending' && isSuperAdmin && <ReviewActions id={announcement.id} saving={saving} note={notes[announcement.id] || ''} onNote={(note) => setNotes({ ...notes, [announcement.id]: note })} onApprove={() => void reviewAnnouncement(announcement, 'approve')} onReject={() => void reviewAnnouncement(announcement, 'reject')}/>}</article>)}</div> : <Empty>{isStudent ? 'No Library announcements are available.' : 'No Library announcements have been submitted.'}</Empty>}</section>
    </div>}
    {tab === 'feedback' && <ServiceFeedbackPanel user={user} service="library"/>}
    </>}
  </div>;
}

function Field({ label, className = '', children }: { label: string; className?: string; children: React.ReactNode }) { return <label className={`block space-y-1 text-sm font-medium text-slate-700 ${className}`}>{label}{children}</label>; }
const summaryTones = { violet: 'border-violet-200 bg-violet-50 text-violet-900', sky: 'border-sky-200 bg-sky-50 text-sky-900', amber: 'border-amber-200 bg-amber-50 text-amber-900', emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900' };
function Summary({ label, value, tone }: { label: string; value: number; tone: keyof typeof summaryTones }) { return <div className={`rounded-xl border p-4 ${summaryTones[tone]}`}><p className="text-sm font-medium">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>; }
function PanelTitle({ title, subtitle }: { title: string; subtitle?: string }) { return <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3"><h2 className="font-semibold text-violet-950">{title}</h2>{subtitle && <p className="mt-1 text-xs text-slate-600">{subtitle}</p>}</div>; }
function Status({ status }: { status: string }) { const classes = status === 'borrowed' ? 'bg-blue-50 text-blue-700' : status === 'overdue' || status === 'rejected' ? 'bg-rose-50 text-rose-700' : status === 'returned' || status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'; return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold capitalize ${classes}`}>{status === 'overdue' ? <Clock3 size={13}/> : null}{status}</span>; }
function ReviewActions({ id, saving, note, onNote, onApprove, onReject }: { id: string; saving: boolean; note: string; onNote: (value: string) => void; onApprove: () => void; onReject: () => void }) { return <div className="flex flex-wrap items-end gap-2 border-t border-violet-100 pt-3"><label className="min-w-[220px] flex-1 text-xs font-medium text-slate-600">Review note (optional)<input value={note} onChange={(e) => onNote(e.target.value)} className={`${control} mt-1`}/></label><button disabled={saving} onClick={onReject} className={`${button} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}><X size={15}/>Reject</button><button disabled={saving} onClick={onApprove} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}><Check size={15}/>Approve</button></div>; }
function Empty({ children }: { children: string }) { return <p className="px-4 py-12 text-center text-sm text-slate-500">{children}</p>; }
function Loading() { return <p className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500"><Loader2 size={17} className="animate-spin text-violet-700"/>Loading Library…</p>; }
