import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../models/User.js';

const identities = [
  ['student.cs', 'student', 'Student', 'student'],
  ['staff.cs', 'staff', 'Staff', 'staff'],
  ['hod.cs', 'hod', 'HOD', 'hod'],
  ['librarian', 'librarian', 'Librarian', 'librarian'],
  ['canteen.staff', 'canteenstaff', 'Canteen Staff', 'canteen_staff'],
  ['events.cs', 'eventcoordinator', 'Event Coordinator', 'event_coordinator'],
  ['medical_caretaker', 'caretaker', 'Apollo Shine Caretaker', 'apollo_caretaker'],
  ['maintenance.cs', 'maintenancestaff', 'Maintenance Staff', 'maintenance'],
  ['security', 'security', 'Security', 'security'],
  ['superadmin', 'superadmin', 'Super Admin', 'super_admin'],
  ['campusadmin', 'campusadmin', 'Campus Admin', 'campus_admin'],
];

if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
if (process.env.NODE_ENV === 'production') throw new Error('Demo identity migration is disabled in production.');
await mongoose.connect(process.env.MONGODB_URI);
try {
  const changes = [];
  for (const [oldLocal, local, full_name, role] of identities) {
    const oldEmail = oldLocal + '@demo.vaishnavone.test';
    const email = role === 'student'
      ? local + '.demo@demo.vaishnavone.test'
      : local + '.demo@sdnbvc.edu.in';
    const old = await User.findOne({ email: oldEmail }).select('_id role').lean();
    const target = await User.findOne({ email }).select('_id role').lean();
    if (old && target && old._id !== target._id) console.log('Keeping legacy account unchanged for ' + role + ' because the requested email already exists.');
    const user = target || old;
    if (!user) { console.log('No existing demo account for ' + role); continue; }
    if (user.role !== role) throw new Error('Role mismatch for ' + role);
    changes.push({ id: user._id, email, full_name });
  }
  for (const change of changes) {
    await User.updateOne({ _id: change.id }, { $set: { email: change.email, full_name: change.full_name } }, { runValidators: true });
    console.log('Updated ' + change.email);
  }
} finally {
  await mongoose.disconnect();
}
