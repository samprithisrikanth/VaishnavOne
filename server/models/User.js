import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  _id: { type: String, default: () => randomUUID() },
  full_name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  personal_email: { type: String, default: null, lowercase: true, trim: true },
  phone_number: { type: String, default: null, trim: true },
  employee_id: { type: String, default: null, trim: true },
  designation: { type: String, default: null, trim: true },
  notification_preferences: { type: mongoose.Schema.Types.Mixed, default: () => ({ in_app_enabled: true }) },
  password_hash: { type: String, required: true, select: false },
  session_version: { type: Number, default: 0, select: false },
  password_reset_token_hash: { type: String, select: false },
  password_reset_expires_at: { type: Date, select: false },
  role: { type: String, enum: ['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator','apollo_caretaker','librarian','canteen_staff'], required: true },
  canteen_outlet_id: { type: String, default: null, trim: true },
  register_number: { type: String, default: null, trim: true },
  academic_year: { type: String, default: null, trim: true },
  academic_program: { type: String, default: null, trim: true },
  section: { type: String, default: null, trim: true },
  shift: { type: String, enum: ['shift_1', 'shift_2', null], default: null },
  department_id: { type: String, default: null },
  academic_department_id: { type: String, default: null },
  is_active: { type: Boolean, default: true },
  created_at: { type: String, default: () => new Date().toISOString() },
  updated_at: { type: String, default: () => new Date().toISOString() },
  last_login_at: { type: String, default: null },
  login_history: { type: [mongoose.Schema.Types.Mixed], default: () => [] },
  security_activity_history: { type: [mongoose.Schema.Types.Mixed], default: () => [] },
}, { timestamps: false, collection: 'users', versionKey: false, strict: 'throw' });

userSchema.index({ role: 1, department_id: 1, is_active: 1 });
userSchema.index({ password_reset_token_hash: 1 }, { sparse: true });

export default mongoose.models.User || mongoose.model('User', userSchema);
