import 'dotenv/config';
import mongoose from 'mongoose';

if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
const apply = process.argv.includes('--apply');
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000, autoIndex: false, autoCreate: false });
  const db = mongoose.connection.db;
  const collections = ['mentor_meetings', 'mentor_meeting_slots', 'mentor_counselling_notes', 'mentor_progress_audit'];
  const results = {};
  for (const name of collections) {
    const collection = db.collection(name);
    results[name] = apply ? (await collection.deleteMany({})).deletedCount : await collection.countDocuments();
  }
  const notices = db.collection('event_notifications');
  const filter = { title: { $regex: '^Mentor meeting (scheduled|cancelled|rescheduled|reminder)' } };
  results.mentorMeetingNotifications = apply ? (await notices.deleteMany(filter)).deletedCount : await notices.countDocuments(filter);
  console.log(JSON.stringify({ mode: apply ? 'deleted' : 'preview', results }));
} finally {
  await mongoose.disconnect();
}
