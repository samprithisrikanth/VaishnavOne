import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { publishNotification } from '../services/liveNotifications.js';
import { seedDemoLibraryBooksWhenEmpty } from '../services/demoLibraryBooks.js';

const router = Router();
const librarians = ['librarian', 'campus_admin', 'super_admin'];
const readers = ['student', 'staff', 'hod', 'librarian', 'campus_admin', 'super_admin'];
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const allow = (...roles) => (req, res, next) => roles.includes(req.user?.role)
  ? next() : res.status(403).json({ error: 'You do not have permission to access the Library.' });
const campusAbility = (key) => asyncRoute(async (req, res, next) => {
  if (req.user?.role !== 'campus_admin') return next();
  const config = await modelFor('library_settings').findOne({ setting_key: 'platform' }).lean();
  if (config?.campus_admin_permissions?.[key] === false) return res.status(403).json({ error: `Campus Admin does not have permission to ${key.replaceAll('_', ' ')} in the Library.` });
  next();
});
const clean = (doc) => {
  const row = doc?.toObject ? doc.toObject() : { ...doc };
  if (!row) return row;
  row.id = String(row._id);
  delete row._id;
  delete row.__v;
  return row;
};
const text = (value, max = 180) => String(value || '').trim().slice(0, max);
const audit = (req, action, targetId, summary, details = {}) => modelFor('library_audit_logs').create({ action, actor_id: req.user.id, actor_name: req.user.name || req.user.full_name || '', actor_role: req.user.role, target_id: String(targetId || ''), summary, details, created_at: new Date().toISOString() });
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

router.post('/books', allow(...librarians), campusAbility('manage_books'), asyncRoute(async (req, res) => {
  const body = req.body || {};
  const title = text(body.title, 180), author = text(body.author, 140);
  const total = Number(body.total_copies);
  if (!title || !author || !Number.isInteger(total) || total < 1 || total > 10000) return res.status(400).json({ error: 'Enter a book title, author, and a valid copy count.' });
  const isbn = text(body.isbn, 32);
  if (isbn && await modelFor('library_books').exists({ isbn })) return res.status(409).json({ error: 'A catalogue item with this ISBN already exists.' });
  const now = new Date().toISOString();
  const imagePath = text(body.image_path, 300);
  if (imagePath && (!imagePath.startsWith(`${req.user.id}/`) || imagePath.split('/').some((part) => !part || part === '.' || part === '..'))) return res.status(400).json({ error: 'Choose a valid uploaded cover image.' });
  const book = await modelFor('library_books').create({
    title, author, isbn: isbn || undefined, category: text(body.category, 80), publisher: text(body.publisher, 140),
    publication_year: Number.isInteger(Number(body.publication_year)) ? Number(body.publication_year) : undefined,
    shelf_location: text(body.shelf_location, 80), description: text(body.description, 2000), image_path: imagePath || undefined,
    total_copies: total, available_copies: total, status: 'active', created_by: req.user.id,
    created_at: now, updated_at: now,
  });
  await audit(req, 'book_created', book._id, `Added “${title}” to the catalogue.`);
  res.status(201).json({ data: clean(book) });
}));

router.patch('/books/:id', allow(...librarians), campusAbility('manage_books'), asyncRoute(async (req, res) => {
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
  await audit(req, 'book_updated', book._id, `Updated “${book.title}”.`);
  res.json({ data: clean(book) });
}));

router.delete('/books/:id', allow(...librarians), campusAbility('manage_books'), asyncRoute(async (req, res) => {
  const Book = modelFor('library_books');
  const book = await Book.findById(req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found.' });
  const outstanding = await modelFor('library_loans').exists({ book_id: String(book._id), status: { $in: ['requested', 'borrowed', 'overdue'] } });
  if (outstanding) return res.status(409).json({ error: 'This book has open requests or loans and cannot be removed yet.' });
  book.status = 'inactive';
  book.updated_by = req.user.id;
  book.updated_at = new Date().toISOString();
  await book.save();
  await audit(req, 'book_archived', book._id, `Removed “${book.title}” from the active catalogue.`);
  res.json({ data: clean(book) });
}));

router.get('/loans', allow(...readers), asyncRoute(async (req, res) => {
  const filter = ['student', 'staff', 'hod'].includes(req.user.role)
    ? { borrower_id: req.user.id }
    : {};
  const loans = await modelFor('library_loans').find(filter).sort({ created_at: -1 }).limit(1000).lean();
  res.json({ data: loans.map(clean) });
}));

router.post('/loans', allow('student', 'staff', 'hod'), asyncRoute(async (req, res) => {
  const bookId = text(req.body?.book_id, 80);
  const book = await modelFor('library_books').findOne({ _id: bookId, status: { $ne: 'inactive' } }).lean();
  if (!book) return res.status(404).json({ error: 'Book not found in the active catalogue.' });
  if (book.available_copies < 1) return res.status(409).json({ error: 'No copies are currently available to request.' });
  const rules = await modelFor('library_settings').findOne({ setting_key: 'platform' }).lean() || { max_active_loans: 3 };
  const openLoans = await modelFor('library_loans').countDocuments({ borrower_id: req.user.id, status: { $in: ['requested', 'borrowed', 'overdue'] } });
  if (openLoans >= Number(rules.max_active_loans || 3)) return res.status(409).json({ error: `Your active borrowing limit is ${rules.max_active_loans || 3} books.` });
  const activeLoan = await modelFor('library_loans').exists({ borrower_id: req.user.id, book_id: bookId, status: { $in: ['requested', 'borrowed', 'overdue'] } });
  if (activeLoan) return res.status(409).json({ error: 'You already have an open request or loan for this book.' });
  const student = await User.findById(req.user.id).select('full_name register_number department_id academic_department_id role').lean();
  const now = new Date().toISOString();
  const loan = await modelFor('library_loans').create({
    book_id: bookId, book_title: book.title, borrower_id: req.user.id, borrower_name: student?.full_name || req.user.name,
    borrower_role: student?.role || req.user.role, register_number: student?.register_number || '', department_id: String(student?.department_id || student?.academic_department_id || ''),
    status: 'requested', requested_at: now, created_at: now, updated_at: now,
  });
  res.status(201).json({ data: clean(loan) });
}));

router.patch('/loans/:id', allow('librarian'), asyncRoute(async (req, res) => {
  const action = text(req.body?.action, 20);
  const Loan = modelFor('library_loans');
  const filter = { _id: req.params.id };
  const loan = await Loan.findOne(filter);
  if (!loan) return res.status(404).json({ error: 'Loan request not found in your permitted scope.' });
  const Book = modelFor('library_books');
  const now = new Date().toISOString();

  if (action === 'reject') {
    const rejected = await Loan.findOneAndUpdate({ _id: loan._id, status: 'requested' }, { $set: { status: 'rejected', decision_note: text(req.body?.note, 500), issued_by: req.user.id, issued_by_name: req.user.name, updated_at: now } }, { returnDocument: 'after' });
    if (!rejected) return res.status(409).json({ error: 'This request has already been processed.' });
    await notifyUser(loan.borrower_id, 'Library request declined', `${loan.book_title}: ${rejected.decision_note || 'The library could not approve this request.'}`);
    return res.json({ data: clean(rejected) });
  }

  if (action === 'issue') {
    const dueAt = String(req.body?.due_at || '');
    const dueTime = Date.parse(dueAt);
    const rules = await modelFor('library_settings').findOne({ setting_key: 'platform' }).lean() || { loan_period_days: 14 };
    if (!Number.isFinite(dueTime) || dueTime <= Date.now() || dueTime > Date.now() + 90 * 86400000) return res.status(400).json({ error: 'Set a future due date within the next 90 days.' });
    if (dueTime > Date.now() + Number(rules.loan_period_days || 14) * 86400000 + 86400000) return res.status(400).json({ error: `The configured borrowing period is ${rules.loan_period_days || 14} days.` });
    const claimedCopy = await Book.updateOne({ _id: loan.book_id, status: { $ne: 'inactive' }, available_copies: { $gt: 0 } }, { $inc: { available_copies: -1 }, $set: { updated_at: now } });
    if (!claimedCopy.modifiedCount) return res.status(409).json({ error: 'No copies are currently available to issue.' });
    const issued = await Loan.findOneAndUpdate({ _id: loan._id, status: 'requested' }, { $set: { status: 'borrowed', issued_at: now, due_at: new Date(dueTime).toISOString(), issued_by: req.user.id, issued_by_name: req.user.name, updated_at: now } }, { returnDocument: 'after' });
    if (!issued) {
      await Book.updateOne({ _id: loan.book_id }, { $inc: { available_copies: 1 }, $set: { updated_at: now } });
      return res.status(409).json({ error: 'This request has already been processed.' });
    }
    await notifyUser(loan.borrower_id, 'Library book issued', `${loan.book_title} is due ${new Date(issued.due_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}.`);
    return res.json({ data: clean(issued) });
  }

  if (action === 'return') {
    const returned = await Loan.findOneAndUpdate({ _id: loan._id, status: { $in: ['borrowed', 'overdue'] } }, { $set: { status: 'returned', returned_at: now, return_recorded_by: req.user.id, return_recorded_by_name: req.user.name, updated_at: now } }, { returnDocument: 'after' });
    if (!returned) return res.status(409).json({ error: 'This loan is not currently awaiting return.' });
    await Book.updateOne({ _id: loan.book_id }, { $inc: { available_copies: 1 }, $set: { updated_at: now } });
    await audit(req, 'book_returned', loan._id, `Recorded return of “${loan.book_title}”.`);
    await notifyUser(loan.borrower_id, 'Library return recorded', `${loan.book_title} has been marked as returned.`);
    return res.json({ data: clean(returned) });
  }

  res.status(400).json({ error: 'Choose issue, reject, or return.' });
}));

router.get('/repeat-readers', allow('librarian', 'campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await modelFor('library_loans').aggregate([
    { $match: { status: { $in: ['borrowed', 'overdue', 'returned'] } } },
    { $group: { _id: '$borrower_id', name: { $first: '$borrower_name' }, register_number: { $first: '$register_number' }, books_borrowed: { $sum: 1 }, last_activity: { $max: '$created_at' } } },
    { $sort: { books_borrowed: -1, last_activity: -1 } }, { $limit: 20 },
  ]);
  res.json({ data: rows.map((row) => ({ student_id: String(row._id), name: row.name || 'Student', register_number: row.register_number || '', books_borrowed: row.books_borrowed, last_activity: row.last_activity })) });
}));

router.get('/popular-books', allow('librarian', 'campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await modelFor('library_loans').aggregate([
    { $match: { status: { $in: ['borrowed', 'overdue', 'returned'] } } },
    { $group: { _id: '$book_title', circulation_count: { $sum: 1 }, last_activity: { $max: '$created_at' } } },
    { $sort: { circulation_count: -1 } }, { $limit: 20 },
  ]);
  res.json({ data: rows.map((row) => ({ title: row._id || 'Book', circulation_count: row.circulation_count, last_activity: row.last_activity })) });
}));

router.get('/donations', allow('librarian', 'campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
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
  const admins = await User.find({ role: 'campus_admin', is_active: { $ne: false } }).select('_id').lean();
  await notifyUsers(admins.map((admin) => admin._id), 'Library donation awaiting approval', `${title} (${quantity} ${quantity === 1 ? 'copy' : 'copies'}) was submitted by ${req.user.name} for review.`);
  res.status(201).json({ data: clean(donation) });
}));

router.patch('/donations/:id', allow('super_admin'), asyncRoute(async (req, res) => {
  const action = text(req.body?.action, 20);
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'Choose approve or reject.' });
  const Donation = modelFor('library_donations');
  const now = new Date().toISOString();
  const donation = await Donation.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { $set: { status: 'processing', reviewed_by: req.user.id, reviewed_by_name: req.user.name, reviewed_at: now, updated_at: now } }, { returnDocument: 'after' });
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
  const filter = ['student', 'staff', 'hod'].includes(req.user.role) ? { status: 'approved' } : {};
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

router.patch('/announcements/:id', allow('campus_admin'), asyncRoute(async (req, res) => {
  const action = text(req.body?.action, 20);
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'Choose approve or reject.' });
  const Announcement = modelFor('library_announcements');
  const announcement = await Announcement.findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { $set: { status: action === 'approve' ? 'approved' : 'rejected', reviewed_by: req.user.id, reviewed_by_name: req.user.name, reviewed_at: new Date().toISOString(), decision_note: text(req.body?.note, 500), updated_at: new Date().toISOString() } },
    { returnDocument: 'after' },
  );
  if (!announcement) return res.status(409).json({ error: 'This announcement has already been reviewed or no longer exists.' });
  if (action === 'approve') {
    const readers = await User.find({ role: { $in: ['student', 'staff', 'hod'] }, is_active: { $ne: false } }).select('_id').lean();
    await notifyUsers(readers.map((reader) => reader._id), `Library announcement: ${announcement.title}`, 'An approved announcement is now available in the Library module.');
  } else {
    await notifyUser(announcement.submitted_by, 'Library announcement declined', `${announcement.title}: ${announcement.decision_note || 'Please review and resubmit this announcement.'}`);
  }
  res.json({ data: clean(announcement) });
}));

router.get('/settings', allow('librarian', 'campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const settings = await modelFor('library_settings').findOne({ setting_key: 'platform' }).lean();
  res.json({ data: settings || { setting_key: 'platform', max_active_loans: 3, loan_period_days: 14, fine_per_day: 5, campus_admin_permissions: { manage_books: true, manage_circulation: true, manage_fines: true, manage_staff: true, edit_policies: true, view_reports: true } } });
}));

router.patch('/settings', allow('campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  if (req.user.role === 'campus_admin' && req.body?.campus_admin_permissions !== undefined) return res.status(403).json({ error: 'Only Super Admin can configure Campus Admin Library permissions.' });
  if (req.user.role === 'campus_admin') {
    const config = await modelFor('library_settings').findOne({ setting_key: 'platform' }).lean();
    if (config?.campus_admin_permissions?.edit_policies === false) return res.status(403).json({ error: 'Campus Admin does not have permission to edit Library policies.' });
  }
  const maxActive = Number(req.body?.max_active_loans), loanDays = Number(req.body?.loan_period_days), finePerDay = Number(req.body?.fine_per_day);
  if (![maxActive, loanDays, finePerDay].every(Number.isFinite) || maxActive < 1 || maxActive > 20 || loanDays < 1 || loanDays > 90 || finePerDay < 0 || finePerDay > 10000) return res.status(400).json({ error: 'Enter valid loan limits, loan period, and fine rate.' });
  const now = new Date().toISOString();
  const permissions = req.user.role === 'super_admin' && req.body?.campus_admin_permissions ? req.body.campus_admin_permissions : undefined;
  if (permissions && Object.values(permissions).some((value) => typeof value !== 'boolean')) return res.status(400).json({ error: 'Library permissions must be boolean values.' });
  const settings = await modelFor('library_settings').findOneAndUpdate({ setting_key: 'platform' }, { $set: { setting_key: 'platform', max_active_loans: maxActive, loan_period_days: loanDays, fine_per_day: finePerDay, ...(permissions ? { campus_admin_permissions: permissions } : {}), updated_by: req.user.id, updated_at: now }, $setOnInsert: { created_at: now } }, { returnDocument: 'after', upsert: true });
  await audit(req, 'settings_updated', settings._id, 'Updated Library borrowing policies.');
  res.json({ data: clean(settings) });
}));

router.get('/fines', allow('student', 'hod', 'librarian', 'campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  let filter = {};
  if (req.user.role === 'student') filter = { student_id: req.user.id };
  if (req.user.role === 'hod') {
    const departmentId = String(req.user.department_id || req.user.academic_department_id || '');
    if (!departmentId) return res.json({ data: [] });
    const departmentStudents = await User.find({ role: 'student', $or: [{ department_id: departmentId }, { academic_department_id: departmentId }] }).distinct('_id');
    filter = { $or: [{ department_id: departmentId }, { student_id: { $in: departmentStudents.map(String) } }] };
  }
  const rows = await modelFor('library_fines').find(filter).sort({ created_at: -1 }).limit(1000).lean();
  res.json({ data: rows.map(clean) });
}));

router.post('/fines', allow('librarian', 'campus_admin'), campusAbility('manage_fines'), asyncRoute(async (req, res) => {
  const amount = Number(req.body?.amount), studentId = text(req.body?.student_id, 80), studentName = text(req.body?.student_name, 180), bookTitle = text(req.body?.book_title, 180), reason = text(req.body?.reason, 500);
  if ((!studentId && !studentName) || !bookTitle || !reason || !Number.isFinite(amount) || amount <= 0 || amount > 100000) return res.status(400).json({ error: 'Enter the student, book, damage details, and a valid fine amount.' });
  const studentQuery = studentId ? { _id: studentId, role: 'student' } : { full_name: { $regex: `^${studentName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' }, role: 'student' };
  const student = await User.findOne(studentQuery).select('full_name department_id academic_department_id').lean();
  if (!student) return res.status(404).json({ error: 'Student account not found.' });
  const now = new Date().toISOString();
  const fine = await modelFor('library_fines').create({ loan_id: text(req.body?.loan_id, 80), book_id: text(req.body?.book_id, 80), book_title: bookTitle, student_id: String(student._id), student_name: student.full_name, department_id: String(student.department_id || student.academic_department_id || ''), reason, amount, status: 'unpaid', recorded_by: req.user.id, recorded_by_name: req.user.name || req.user.full_name, created_at: now, updated_at: now });
  await audit(req, 'fine_assessed', fine._id, `Assessed a damage fine for ${student.full_name}.`, { amount, book_title: bookTitle });
  await notifyUser(String(student._id), 'Library fine recorded', `A fine of ₹${amount.toFixed(2)} was recorded for ${bookTitle}.`);
  const departmentId = String(student.department_id || student.academic_department_id || '');
  const hods = departmentId ? await User.find({ role: 'hod', is_active: { $ne: false }, $or: [{ department_id: departmentId }, { academic_department_id: departmentId }] }).select('_id').lean() : [];
  await notifyUsers(hods.map((hod) => hod._id), 'Library fine recorded', `${student.full_name} has a ₹${amount.toFixed(2)} fine for ${bookTitle}.`);
  res.status(201).json({ data: clean(fine) });
}));

router.patch('/fines/:id', allow('librarian'), asyncRoute(async (req, res) => {
  if (text(req.body?.action, 20) !== 'paid') return res.status(400).json({ error: 'Choose paid to record fine payment.' });
  const paymentMethod = text(req.body?.payment_method, 30).toLowerCase();
  if (!['cash', 'upi'].includes(paymentMethod)) return res.status(400).json({ error: 'Choose cash or UPI as the payment method.' });
  const now = new Date().toISOString();
  const fine = await modelFor('library_fines').findOneAndUpdate({ _id: req.params.id, status: 'unpaid' }, { $set: { status: 'paid', paid_at: now, paid_by: req.user.id, payment_method: paymentMethod, payment_reference: text(req.body?.payment_reference, 120), updated_at: now } }, { returnDocument: 'after' });
  if (!fine) return res.status(409).json({ error: 'Fine is already paid or no longer exists.' });
  await audit(req, 'fine_paid', fine._id, `Recorded payment for ${fine.student_name}.`, { amount: fine.amount, payment_method: paymentMethod });
  await notifyUser(fine.student_id, 'Library fine paid', `Your ₹${Number(fine.amount).toFixed(2)} fine for ${fine.book_title} was marked paid by the Librarian via ${paymentMethod.toUpperCase()}.`);
  const fineStudent = fine.department_id ? null : await User.findById(fine.student_id).select('department_id academic_department_id').lean();
  const departmentId = fine.department_id || String(fineStudent?.department_id || fineStudent?.academic_department_id || '');
  const hods = departmentId ? await User.find({ role: 'hod', is_active: { $ne: false }, $or: [{ department_id: departmentId }, { academic_department_id: departmentId }] }).select('_id').lean() : [];
  await notifyUsers(hods.map((hod) => hod._id), 'Library fine payment recorded', `${fine.student_name} paid the ₹${Number(fine.amount).toFixed(2)} fine for ${fine.book_title} via ${paymentMethod.toUpperCase()}.`);
  res.json({ data: clean(fine) });
}));

router.get('/audit-logs', allow('campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await modelFor('library_audit_logs').find({}).sort({ created_at: -1 }).limit(500).lean();
  res.json({ data: rows.map(clean) });
}));

router.get('/staff', allow('campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await User.find({ role: 'librarian' }).select('full_name email role is_active created_at').sort({ full_name: 1 }).lean();
  res.json({ data: rows.map((row) => ({ id: String(row._id), ...row, _id: undefined })) });
}));

router.get('/students', allow('librarian', 'campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await User.find({ role: 'student', is_active: { $ne: false } }).select('full_name email register_number').sort({ full_name: 1 }).limit(5000).lean();
  res.json({ data: rows.map((row) => ({ id: String(row._id), name: row.full_name, email: row.email, register_number: row.register_number || '' })) });
}));

router.patch('/staff/:id', allow('campus_admin', 'super_admin'), campusAbility('manage_staff'), asyncRoute(async (req, res) => {
  if (typeof req.body?.is_active !== 'boolean') return res.status(400).json({error: 'Choose an active or inactive status.'});
  const target = await User.findOneAndUpdate({ _id: req.params.id, role: 'librarian' }, {
    $set: { is_active: req.body.is_active, updated_at: new Date().toISOString() },
    $inc: { session_version: 1 }, $unset: { password_reset_token_hash: 1, password_reset_expires_at: 1 },
  }, { returnDocument: 'after' }).select('full_name email role is_active');
  if (!target) return res.status(404).json({ error: 'Librarian account not found.' });
  await audit(req, 'librarian_account_updated', target._id, `${target.is_active ? 'Activated' : 'Deactivated'} librarian account ${target.email}.`);
  res.json({ data: clean(target) });
}));

export default router;
