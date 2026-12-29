import { modelFor } from '../models/Record.js';
import { publishNotification } from './liveNotifications.js';

const campusDay = (date) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);

export async function runLibraryReminders(now = new Date()) {
  const today = campusDay(now);
  const cutoff = new Date(now.getTime() + 3 * 86400000).toISOString();
  const Loan = modelFor('library_loans');
  const dueLoans = await Loan.find({ status: { $in: ['borrowed', 'overdue'] }, due_at: { $lte: cutoff } }).limit(5000).lean();
  const Notification = modelFor('event_notifications');
  for (const loan of dueLoans) {
    if (!loan.due_at) continue;
    const isOverdue = Date.parse(loan.due_at) < now.getTime();
    if (isOverdue && loan.status !== 'overdue') {
      await Loan.updateOne({ _id: loan._id, status: 'borrowed' }, { $set: { status: 'overdue', updated_at: now.toISOString() } });
    }
    const claimed = await Loan.findOneAndUpdate(
      { _id: loan._id, status: { $in: ['borrowed', 'overdue'] }, last_reminder_date: { $ne: today } },
      { $set: { last_reminder_date: today, updated_at: now.toISOString() } },
      { returnDocument: 'after' },
    );
    if (!claimed) continue;
    const dueLabel = new Date(loan.due_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' });
    const title = isOverdue ? 'Library book overdue' : 'Library return reminder';
    const message = isOverdue
      ? `Please return “${loan.book_title}”, which was due on ${dueLabel}.`
      : `“${loan.book_title}” is due on ${dueLabel}. Please return it to the library on time.`;
    const notification = await Notification.create({ user_id: String(loan.borrower_id), title, message, is_read: false, created_at: now.toISOString(), updated_at: now.toISOString() });
    publishNotification(String(loan.borrower_id), { ...notification.toObject(), id: String(notification._id) });
  }
}

export function startLibraryReminderSchedule() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await runLibraryReminders(); }
    catch (error) { console.error('Library due reminder run failed:', error); }
    finally { running = false; }
  };
  void run();
  const timer = setInterval(() => { void run(); }, 6 * 60 * 60 * 1000);
  timer.unref?.();
  return () => clearInterval(timer);
}
