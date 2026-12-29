import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';

const staffAccounts = [
  { email: 'devasena.t@sdnbvc.edu.in', full_name: 'Devasena T' },
  { email: 'hemamalini.v@sdnbvc.edu.in', full_name: 'Hemamalini V' },
];

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  const initialPassword = process.env.DEMO_PASSWORD;
  if (!mongoUri) throw new Error('MONGODB_URI is required.');
  if (!initialPassword || initialPassword.length < 8) {
    throw new Error('Set DEMO_PASSWORD to a password with at least 8 characters.');
  }

  await mongoose.connect(mongoUri);
  try {
    const Department = modelFor('departments');
    const department = await Department.findOne({ code: 'CS', is_active: { $ne: false } }).lean();
    if (!department) throw new Error('Create or activate the BSc Computer Science with Cognitive Systems department before provisioning staff.');

    const emails = staffAccounts.map(({ email }) => email);
    const existing = await User.find({ email: { $in: emails } }).select('email role').lean();
    const conflict = existing.find((user) => user.role !== 'staff');
    if (conflict) throw new Error(`The roster email ${conflict.email} belongs to a non-staff account; no accounts were changed.`);

    const passwordHash = await bcrypt.hash(initialPassword, 12);
    let created = 0;
    let updated = 0;
    const now = new Date().toISOString();
    for (const account of staffAccounts) {
      const current = await User.findOne({ email: account.email }).select('_id').lean();
      const profile = {
        full_name: account.full_name,
        role: 'staff',
        department_id: String(department._id),
        academic_department_id: String(department._id),
        is_active: true,
        updated_at: now,
      };
      if (current) {
        await User.updateOne({ _id: current._id }, { $set: profile });
        updated += 1;
      } else {
        await User.create({ ...profile, email: account.email, password_hash: passwordHash, created_at: now });
        created += 1;
      }
    }
    console.log(`Provisioned staff for BSc Computer Science with Cognitive Systems. Created ${created}; refreshed ${updated} existing staff profiles. Existing passwords were preserved.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(async (error) => {
  console.error(`Staff provisioning failed: ${error.message}`);
  if (mongoose.connection.readyState) await mongoose.disconnect();
  process.exitCode = 1;
});
