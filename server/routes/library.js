import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { publishNotification } from '../services/liveNotifications.js';
import { seedDemoLibraryBooksWhenEmpty } from '../services/demoLibraryBooks.js';

const router = Router();
const librarians = ['librarian'];
const readers = ['student', 'librarian', 'super_admin'];
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const allow = (...roles) => (req, res, next) => roles.includes(req.user?.role)
  ? next() : res.status(403).json({ error: 'You do not have permission to access the Library.' });
const clean = (doc) => {
  const row = doc?.toObject ? doc.toObject() : { ...doc };
  if (!row) return row;
  row.id = String(row._id);
  delete row._id;
  delete row.__v;
  return row;
};
const text = (value, max = 180) => String(value || '').trim().slice(0, max);
const notifyUser = async (userId, title, message) => {
  const now = new Date().toISOString();
  const record = await modelFor('event_notifications').create({ user_id: String(userId), title, message, is_read: false, created_at: now, updated_at: now });
  publishNotification(String(userId), clean(record));
};
const notifyUsers = async (userIds, title, message) => {
  const now = new Date().toISOString();
  const uniqueIds = [...new Set(userIds.map(String))];
  if (!uniqueIds.length) return;
  const records = await modelFor('event_notifications').insertMany(uniqueIds.map((user_id) => ({ user_id, title, message, is_read: false, created_at: now, updated_at: now })));
  records.forEach((record) => publishNotification(String(record.user_id), clean(record)));
};

router.get('/books', allow(...readers), asyncRoute(async (req, res) => {
  await seedDemoLibraryBooksWhenEmpty();
  const filter = { status: { $ne: 'inactive' } };
  const search = text(req.query.search, 120);
  if (search) {
    const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(safe, 'i');
    filter.$or = ['title', 'author', 'isbn', 'category'].map((field) => ({ [field]: pattern }));
  }
  const category = text(req.query.category, 80);
  if (category) filter.category = category;
  const books = await modelFor('library_books').find(filter).sort({ title: 1 }).limit(500).lean();
  res.json({ data: books.map(clean) });
}));

router.post('/books', allow(...librarians), asyncRoute(async (req, res) => {
  const body = req.body || {};
  const title = text(body.title, 180), author = text(body.author, 140);
  const total = Number(body.total_copies);
  if (!title || !author || !Number.isInteger(total) || total < 1 || total > 10000) return res.status(400).json({ error: 'Enter a book title, author, and a valid copy count.' });
  const isbn = text(body.isbn, 32);
  if (isbn && await modelFor('library_books').exists({ isbn })) return res.status(409).json({ error: 'A catalogue item with this ISBN already exists.' });
  const now = new Date().toISOString();
  const imagePath = text(body.image_path, 300);
  if (imagePath && (req.user.role !== 'librarian' || !imagePath.startsWith(`${req.user.id}/`) || imagePath.split('/').some((part) => !part || part === '.' || part === '..'))) return res.status(400).json({ error: 'Choose a valid uploaded cover image.' });
  const book = await modelFor('library_books').create({
    title, author, isbn: isbn || undefined, category: text(body.category, 80), publisher: text(body.publisher, 140),
    publication_year: Number.isInteger(Number(body.publication_year)) ? Number(body.publication_year) : undefined,
    shelf_location: text(body.shelf_location, 80), description: text(body.description, 2000), image_path: imagePath || undefined,
    total_copies: total, available_copies: total, status: 'active', created_by: req.user.id,
    created_at: now, updated_at: now,
  });
  res.status(201).json({ data: clean(book) });
}));

router.patch('/books/:id', allow(...librarians), asyncRoute(async (req, res) => {
  const body = req.body || {};
  const book = await modelFor('library_books').findById(req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found.' });
  if (body.status === 'inactive') {
    const outstanding = await modelFor('library_loans').exists({ book_id: String(book._id), status: { $in: ['requested', 'borrowed', 'overdue'] } });
    if (outstanding) return res.status(409).json({ error: 'This book has outstanding loans and cannot be archived yet.' });
    book.status = 'inactive';
  }
  for (const key of ['title', 'author', 'isbn', 'category', 'publisher', 'shelf_location', 'description']) {
    if (body[key] !== undefined) book[key] = key === 'isbn' ? (text(body[key], 32) || undefined) : text(body[key], key === 'description' ? 2000 : key === 'title' ? 180 : 140);
  }
  if (body.total_copies !== undefined) {
    const total = Number(body.total_copies);
    const borrowed = await modelFor('library_loans').countDocuments({ book_id: String(book._id), status: { $in: ['borrowed', 'overdue'] } });
    if (!Number.isInteger(total) || total < borrowed || total > 10000) return res.status(400).json({ error: `Copy count must be at least the ${borrowed} currently borrowed copies.` });
    book.total_copies = total;
    book.available_copies = total - borrowed;
  }
  book.updated_by = req.user.id;
  book.updated_at = new Date().toISOString();
  await book.save();
  res.json({ data: clean(book) });
}));

router.delete('/books/:id', allow(...librarians), asyncRoute(async (req, res) => {
  const Book = modelFor('library_books');
  const book = await Book.findById(req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found.' });
  const outstanding = await modelFor('library_loans').exists({ book_id: String(book._id), status: { $in: ['requested', 'borrowed', 'overdue'] } });
  if (outstanding) return res.status(409).json({ error: 'This book has open requests or loans and cannot be removed yet.' });
  book.status = 'inactive';
  book.updated_by = req.user.id;
  book.updated_at = new Date().toISOString();
  await book.save();
  res.json({ data: clean(book) });
}));

router.get('/loans', allow(...readers), asyncRoute(async (req, res) => {
  const filter = req.user.role === 'student'
    ? { borrower_id: req.user.id }
    : {};
  const loans = await modelFor('library_loans').find(filter).sort({ created_at: -1 }).limit(1000).lean();
  res.json({ data: loans.map(clean) });
}));

router.post('/loans', allow('student'), asyncRoute(async (req, res) => {
  const bookId = text(req.body?.book_id, 80);
  const book = await modelFor('library_books').findOne({ _id: bookId, status: { $ne: 'inactive' } }).lean();
  if (!book) return res.status(404).json({ error: 'Book not found in the active catalogue.' });
  if (book.available_copies < 1) return res.status(409).json({ error: 'No copies are currently available to request.' });
  const activeLoan = await modelFor('library_loans').exists({ borrower_id: req.user.id, book_id: bookId, status: { $in: ['requested', 'borrowed', 'overdue'] } });
  if (activeLoan) return res.status(409).json({ error: 'You already have an open request or loan for this book.' });
  const student = await User.findById(req.user.id).select('full_name register_number department_id academic_department_id').lean();
  const now = new Date().toISOString();
  const loan = await modelFor('library_loans').create({
    book_id: bookId, book_title: book.title, borrower_id: req.user.id, borrower_name: student?.full_name || req.user.name,
    register_number: student?.register_number || '', department_id: String(student?.department_id || student?.academic_department_id || ''),
    status: 'requested', requested_at: now, created_at: now, updated_at: now,
  });
  res.status(201).json({ data: clean(loan) });
}));

router.patch('/loans/:id', allow(...librarians), asyncRoute(async (req, res) => {
  const action = text(req.body?.action, 20);
  const Loan = modelFor('library_loans');
  const filter = { _id: req.params.id };
  const loan = await Loan.findOne(filter);
  if (!loan) return res.status(404).json({ error: 'Loan request not found in your permitted scope.' });
  const Book = modelFor('library_books');
  const now = new Date().toISOString();

  if (action === 'reject') {
    const rejected = await Loan.findOneAndUpdate({ _id: loan._id, status: 'requested' }, { $set: { status: 'rejected', decision_note: text(req.body?.note, 500), issued_by: req.user.id, issued_by_name: req.user.name, updated_at: now } }, { new: true });
    if (!rejected) return res.status(409).json({ error: 'This request has already been processed.' });
    await notifyUser(loan.borrower_id, 'Library request declined', `${loan.book_title}: ${rejected.decision_note || 'The library could not approve this request.'}`);
    return res.json({ data: clean(rejected) });
  }

  if (action === 'issue') {
    const dueAt = String(req.body?.due_at || '');
    const dueTime = Date.parse(dueAt);
    if (!Number.isFinite(dueTime) || dueTime <= Date.now() || dueTime > Date.now() + 90 * 86400000) return res.status(400).json({ error: 'Set a future due date within the next 90 days.' });
    const claimedCopy = await Book.updateOne({ _id: loan.book_id, status: { $ne: 'inactive' }, available_copies: { $gt: 0 } }, { $inc: { available_copies: -1 }, $set: { updated_at: now } });
    if (!claimedCopy.modifiedCount) return res.status(409).json({ error: 'No copies are currently available to issue.' });
    const issued = await Loan.findOneAndUpdate({ _id: loan._id, status: 'requested' }, { $set: { status: 'borrowed', issued_at: now, due_at: new Date(dueTime).toISOString(), issued_by: req.user.id, issued_by_name: req.user.name, updated_at: now } }, { new: true });
    if (!issued) {
      await Book.updateOne({ _id: loan.book_id }, { $inc: { available_copies: 1 }, $set: { updated_at: now } });
      return res.status(409).json({ error: 'This request has already been processed.' });
    }
    await notifyUser(loan.borrower_id, 'Library book issued', `${loan.book_title} is due ${new Date(issued.due_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}.`);
    return res.json({ data: clean(issued) });
  }

  if (action === 'return') {
    const returned = await Loan.findOneAndUpdate({ _id: loan._id, status: { $in: ['borrowed', 'overdue'] } }, { $set: { status: 'returned', returned_at: now, return_recorded_by: req.user.id, return_recorded_by_name: req.user.name, updated_at: now } }, { new: true });
    if (!returned) return res.status(409).json({ error: 'This loan is not currently awaiting return.' });
    await Book.updateOne({ _id: loan.book_id }, { $inc: { available_copies: 1 }, $set: { updated_at: now } });
    await notifyUser(loan.borrower_id, 'Library return recorded', `${loan.book_title} has been marked as returned.`);
    return res.json({ data: clean(returned) });
  }

  res.status(400).json({ error: 'Choose issue, reject, or return.' });
}));

router.get('/repeat-readers', allow('librarian', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await modelFor('library_loans').aggregate([
    { $match: { status: { $in: ['borrowed', 'overdue', 'returned'] } } },
    { $group: { _id: '$borrower_id', name: { $first: '$borrower_name' }, register_number: { $first: '$register_number' }, books_borrowed: { $sum: 1 }, last_activity: { $max: '$created_at' } } },
    { $sort: { books_borrowed: -1, last_activity: -1 } }, { $limit: 20 },
  ]);
  res.json({ data: rows.map((row) => ({ student_id: String(row._id), name: row.name || 'Student', register_number: row.register_number || '', books_borrowed: row.books_borrowed, last_activity: row.last_activity })) });
}));

router.get('/donations', allow('librarian', 'super_admin'), asyncRoute(async (req, res) => {
  const rows = await modelFor('library_donations').find({}).sort({ created_at: -1 }).limit(500).lean();
  res.json({ data: rows.map(clean) });
}));

router.post('/donations', allow('librarian'), asyncRoute(async (req, res) => {
  const body = req.body || {};
  const title = text(body.title, 180), author = text(body.author, 140), quantity = Number(body.quantity);
  if (!title || !author || !Number.isInteger(quantity) || quantity < 1 || quantity > 5000) return res.status(400).json({ error: 'Enter the donated book title, author, and a valid quantity.' });
  const now = new Date().toISOString();
  const donation = await modelFor('library_donations').create({
    title, author, isbn: text(body.isbn, 32) || undefined, category: text(body.category, 80),
    publisher: text(body.publisher, 140), quantity, donor_name: text(body.donor_name, 140),
    notes: text(body.notes, 1000), status: 'pending', submitted_by: req.user.id,
    submitted_by_name: req.user.name, created_at: now, updated_at: now,
  });
  const admins = await User.find({ role: 'super_admin', is_active: { $ne: false } }).select('_id').lean();
  await notifyUsers(admins.map((admin) => admin._id), 'Library donation awaiting approval', `${title} (${quantity} ${quantity === 1 ? 'copy' : 'copies'}) was submitted by ${req.user.name} for review.`);
  res.status(201).json({ data: clean(donation) });
}));

router.patch('/donations/:id', allow('super_admin'), asyncRoute(async (req, res) => {
  const action = text(req.body?.action, 20);
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'Choose approve or reject.' });
  const Donation = modelFor('library_donations');
  const now = new Date().toISOString();
  const donation = await Donation.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status: 'processing', reviewed_by: req.user.id, reviewed_by_name: req.user.name, reviewed_at: now, updated_at: now } }, { new: true });
  if (!donation) return res.status(409).json({ error: 'This donation has already been reviewed or no longer exists.' });
  let bookId = null;
  try {
    if (action === 'approve') {
      const Book = modelFor('library_books');
      let book = donation.isbn ? await Book.findOne({ isbn: donation.isbn }) : null;
      if (!book) book = await Book.findOne({ title: new RegExp(`^${String(donation.title).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), author: new RegExp(`^${String(donation.author).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
      if (book) {
        book.total_copies += donation.quantity;
        book.available_copies += donation.quantity;
        book.status = 'active';
        if (!book.isbn && donation.isbn) book.isbn = donation.isbn;
        if (!book.category && donation.category) book.category = donation.category;
        book.updated_by = req.user.id;
        book.updated_at = now;
        await book.save();
      } else {
        book = await Book.create({ title: donation.title, author: donation.author, isbn: donation.isbn || undefined, category: donation.category || '', publisher: donation.publisher || '', total_copies: donation.quantity, available_copies: donation.quantity, status: 'active', created_by: req.user.id, created_at: now, updated_at: now });
      }
      bookId = String(book._id);
    }
  } catch (error) {
    await Donation.updateOne({ _id: donation._id, status: 'processing' }, { $set: { status: 'pending', reviewed_by: null, reviewed_by_name: null, reviewed_at: null, updated_at: new Date().toISOString() } });
    throw error;
  }
  donation.status = action === 'approve' ? 'approved' : 'rejected';
  donation.reviewed_by = req.user.id;
  donation.reviewed_by_name = req.user.name;
  donation.reviewed_at = now;
  donation.decision_note = text(req.body?.note, 500);
  donation.book_id = bookId;
  donation.updated_at = now;
  await donation.save();
  await notifyUser(donation.submitted_by, action === 'approve' ? 'Library donation approved' : 'Library donation declined', `${donation.title}: ${action === 'approve' ? `${donation.quantity} copies were added to the catalogue.` : donation.decision_note || 'The donation was not approved.'}`);
  res.json({ data: clean(donation) });
}));

router.get('/announcements', allow(...readers), asyncRoute(async (req, res) => {
  const filter = req.user.role === 'student' ? { status: 'approved' } : {};
  const rows = await modelFor('library_announcements').find(filter).sort({ created_at: -1 }).limit(300).lean();
  res.json({ data: rows.map(clean) });
}));

router.post('/announcements', allow('librarian'), asyncRoute(async (req, res) => {
  const title = text(req.body?.title, 180), message = text(req.body?.message, 5000);
  if (!title || !message) return res.status(400).json({ error: 'Enter an announcement title and message.' });
  const now = new Date().toISOString();
  const announcement = await modelFor('library_announcements').create({ title, message, status: 'pending', submitted_by: req.user.id, submitted_by_name: req.user.name, created_at: now, updated_at: now });
  const admins = await User.find({ role: 'super_admin', is_active: { $ne: false } }).select('_id').lean();
  await notifyUsers(admins.map((admin) => admin._id), 'Library announcement awaiting approval', `${title} was submitted by ${req.user.name} for review.`);
  res.status(201).json({ data: clean(announcement) });
}));

router.patch('/announcements/:id', allow('super_admin'), asyncRoute(async (req, res) => {
  const action = text(req.body?.action, 20);
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'Choose approve or reject.' });
  const Announcement = modelFor('library_announcements');
  const announcement = await Announcement.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { $set: { status: action === 'approve' ? 'approved' : 'rejected', reviewed_by: req.user.id, reviewed_by_name: req.user.name, reviewed_at: new Date().toISOString(), decision_note: text(req.body?.note, 500), updated_at: new Date().toISOString() } },
    { new: true },
  );
  if (!announcement) return res.status(409).json({ error: 'This announcement has already been reviewed or no longer exists.' });
  if (action === 'approve') {
    const students = await User.find({ role: 'student', is_active: { $ne: false } }).select('_id').lean();
    await notifyUsers(students.map((student) => student._id), `Library announcement: ${announcement.title}`, announcement.message);
  } else {
    await notifyUser(announcement.submitted_by, 'Library announcement declined', `${announcement.title}: ${announcement.decision_note || 'Please review and resubmit this announcement.'}`);
  }
  res.json({ data: clean(announcement) });
}));

export default router;
