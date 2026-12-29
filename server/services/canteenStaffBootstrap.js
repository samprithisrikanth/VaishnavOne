import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';

// Provision the demo billing account only when it does not already exist.
// Password is read from the server environment and only its hash is stored.
export async function ensureDemoCanteenStaff() {
  const password = process.env.DEMO_PASSWORD;
  if (!password || process.env.NODE_ENV === 'production') return false;
  if (password.length < 8) throw new Error('DEMO_PASSWORD must contain at least 8 characters.');
  const email = 'canteenstaff.demo@sdnbvc.edu.in';
  if (await User.exists({ email })) return false;
  const outlet = await modelFor('canteen_outlets').findOne({ slug: 'main-canteen', is_active: true }).lean();
  if (!outlet) throw new Error('Main Canteen is not initialized; cannot provision its billing account.');
  await User.create({
    full_name: 'Canteen Staff',
    email,
    role: 'canteen_staff',
    canteen_outlet_id: outlet.slug,
    password_hash: await bcrypt.hash(password, 12),
    is_active: true,
  });
  console.log(`Created demo Canteen Billing Staff account for ${outlet.name}.`);
  return true;
}
