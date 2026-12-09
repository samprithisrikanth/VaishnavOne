import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';

const {
  MONGODB_URI,
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_PASSWORD,
  BOOTSTRAP_ADMIN_NAME = 'System Super Admin',
} = process.env;

if (!MONGODB_URI || !BOOTSTRAP_ADMIN_EMAIL || !BOOTSTRAP_ADMIN_PASSWORD) {
  console.error('Configure MONGODB_URI, BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD in server/.env');
  process.exit(1);
}
if (BOOTSTRAP_ADMIN_PASSWORD.length < 8) {
  console.error('BOOTSTRAP_ADMIN_PASSWORD must be at least 8 characters long.');
  process.exit(1);
}

await mongoose.connect(MONGODB_URI);
try {
  const email = BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase();
  const existing = await User.findOne({ email }).select('_id role').lean();
  if (existing) {
    if (existing.role !== 'super_admin') throw new Error('That email already belongs to a non-Super Admin account. Choose another email.');
    console.log(`Super Admin already exists: ${email}`);
  } else {
    const user = await User.create({
      full_name: BOOTSTRAP_ADMIN_NAME.trim(),
      email,
      password_hash: await bcrypt.hash(BOOTSTRAP_ADMIN_PASSWORD, 12),
      role: 'super_admin',
      is_active: true,
    });
    console.log(`Created the first Super Admin: ${user.email}`);
  }
} finally {
  await mongoose.disconnect();
}
