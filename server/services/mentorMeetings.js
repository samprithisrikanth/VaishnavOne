import { createHash } from 'node:crypto';
import { modelFor } from '../models/Record.js';
import { publishNotification } from './liveNotifications.js';

export const Meetings = modelFor('mentor_meetings');
const Slots = modelFor('mentor_meeting_slots');
const Notifications = modelFor('event_notifications');
export const meetingMessage = m => `${m.mentor_name} · ${m.date} ${m.start_time}–${m.end_time} · ${m.venue} · ${m.agenda}`;
export async function sendMeetingNotice(ids, title, message, key) {
  const now = new Date().toISOString();
  for (const user of new Set(ids.map(String))) {
    const id = createHash('sha256').update(`${key}:${user}`).digest('hex');
    const result = await Notifications.updateOne({ _id: id }, { $setOnInsert: { user_id: user, title, message, is_read: false, created_at: now, updated_at: now } }, { upsert: true });
    if (result.upsertedCount) publishNotification(user, { id, user_id: user, title, message, is_read: false, created_at: now });
  }
}
export function meetingTimes(date, start, end) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end || '')) return null;
  const starts = new Date(`${date}T${start}:00+05:30`), ends = new Date(`${date}T${end}:00+05:30`);
  if (!Number.isFinite(starts.getTime()) || ends <= starts || starts.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === '') return null;
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(starts);
  const parts = Object.fromEntries(local.map(p => [p.type, p.value]));
  if (`${parts.year}-${parts.month}-${parts.day}` !== date) return null;
  return { date, start_time: start, end_time: end, starts_at: starts.toISOString(), ends_at: ends.toISOString() };
}
export async function reserveMeeting(id, token, participants, times) {
  try {
    for (const participant of new Set(participants.map(String))) {
      const key = `${participant}:${times.date}`;
      await Slots.findOneAndUpdate(
        { _id: key, reservations: { $not: { $elemMatch: { meeting_id: { $ne: id }, start: { $lt: times.end_time }, end: { $gt: times.start_time } } } } },
        { $setOnInsert: { participant_id: participant, date: times.date, created_at: new Date().toISOString() }, $push: { reservations: { meeting_id: id, token, start: times.start_time, end: times.end_time } } },
        { upsert: true, returnDocument: 'after' },
      );
    }
  } catch (error) {
    await releaseMeeting(token);
    if (error.code === 11000) throw Object.assign(new Error('A participant already has a meeting during this time.'), { status: 409 });
    throw error;
  }
}
export async function releaseMeeting(token) {
  if (token) await Slots.updateMany({ 'reservations.token': token }, { $pull: { reservations: { token } } });
}
export async function runMentorReminders(now = new Date()) {
  const end = new Date(now.getTime() + 86400000).toISOString();
  const meetings = await Meetings.find({ status: { $in: ['scheduled', 'rescheduled'] }, starts_at: { $gt: now.toISOString(), $lte: end } }).lean();
  for (const m of meetings) {
    const remaining = Date.parse(m.starts_at) - now.getTime();
    for (const hours of [24, 1]) {
      if (remaining > hours * 3600000) continue;
      await sendMeetingNotice(m.student_ids, `Mentor meeting reminder · ${hours}h`, meetingMessage(m), `${m._id}:${m.starts_at}:reminder:${hours}`);
    }
  }
  await Meetings.updateMany({ status: { $in: ['scheduled', 'rescheduled'] }, ends_at: { $lte: now.toISOString() } }, { $set: { status: 'completed', updated_at: now.toISOString() }, $inc: { version: 1 } });
}
export function startMentorReminderSchedule() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await runMentorReminders(); } catch (e) { console.error('Mentor reminders failed:', e); }
    finally { running = false; }
  };
  void run();
  const timer = setInterval(() => { void run(); }, 60000);
  timer.unref?.();
  return () => clearInterval(timer);
}
