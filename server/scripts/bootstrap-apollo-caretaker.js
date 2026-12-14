import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';

const email = 'medical_caretaker@demo.vaishnavone.test';

async function main() {
  const password = process.env.APOLLO_CARETAKER_PASSWORD;
  if (!password || password.length < 8) throw new Error('Set APOLLO_CARETAKER_PASSWORD (8+ characters) in the server environment. Do not put it in frontend configuration.');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
  if (process.env.NODE_ENV === 'production') throw new Error('The demo caretaker bootstrap refuses to run in production. Create a caretaker account from Super Admin using a unique secure password.');
  await mongoose.connect(process.env.MONGODB_URI);
  const password_hash = await bcrypt.hash(password, 12);
  await User.updateOne(
    { email },
    { $set: { full_name: 'Apollo Shine Caretaker', email, password_hash, role: 'apollo_caretaker', department_id: null, academic_department_id: null, is_active: true, updated_at: new Date().toISOString() }, $setOnInsert: { created_at: new Date().toISOString() } },
    { upsert: true, runValidators: true },
  );
  console.log(`Apollo Shine caretaker account is ready for ${email}. Password was read from APOLLO_CARETAKER_PASSWORD.`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
