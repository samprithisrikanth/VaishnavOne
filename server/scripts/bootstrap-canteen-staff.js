import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';

const email = 'canteen.staff@demo.vaishnavone.test';
const name = 'Canteen Billing Staff';
const outletSlug = process.env.CANTEEN_STAFF_OUTLET || 'main-canteen';

async function main() {
  const password = process.env.DEMO_PASSWORD;
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
  if (!password || password.length < 8) throw new Error('Set DEMO_PASSWORD (at least 8 characters) in server/.env.');
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const outlet = await modelFor('canteen_outlets').findOne({ slug: outletSlug, is_active: true }).lean();
    if (!outlet) throw new Error(`Outlet ${outletSlug} is missing. Start the API once to seed the outlets.`);
    const hash = await bcrypt.hash(password, 12);
    const existing = await User.findOne({ email }).select('_id').lean();
    if (existing) {
      await User.updateOne({ _id: existing._id }, { $set: { full_name: name, role: 'canteen_staff', canteen_outlet_id: outletSlug, password_hash: hash, is_active: true, updated_at: new Date().toISOString() } });
    } else {
      await User.create({ full_name: name, email, role: 'canteen_staff', canteen_outlet_id: outletSlug, password_hash: hash, is_active: true });
    }
    console.log(`Canteen billing staff account ready for ${outlet.name}: ${email}`);
  } finally { await mongoose.disconnect(); }
}

main().catch(async (error) => { console.error(`Canteen staff bootstrap failed: ${error.message}`); if (mongoose.connection.readyState) await mongoose.disconnect(); process.exitCode = 1; });
