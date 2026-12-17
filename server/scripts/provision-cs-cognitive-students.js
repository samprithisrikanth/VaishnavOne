import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { classRosters } from '../data/class-rosters.js';

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  const initialPassword = process.env.STUDENT_INITIAL_PASSWORD || process.env.DEMO_PASSWORD;
  if (!mongoUri) throw new Error('MONGODB_URI is required.');
  if (!initialPassword || initialPassword.length < 8) {
    throw new Error('Set STUDENT_INITIAL_PASSWORD (or DEMO_PASSWORD) to a password with at least 8 characters.');
  }

  const rosters = classRosters.filter((item) => item.department_code === 'CS' && item.academic_program === 'BSc Computer Science with Cognitive Systems' && ['Ist Year', 'IIIrd Year'].includes(item.academic_year));
  if (rosters.length !== 2) throw new Error('The CS Cognitive Systems first- and third-year rosters were not found.');

  await mongoose.connect(mongoUri);
  try {
    const Department = modelFor('departments');
    const department = await Department.findOne({ code: 'CS', is_active: { $ne: false } }).lean();
    if (!department) throw new Error('Create or activate the CS department before provisioning students.');

    const students = rosters.flatMap((roster) => roster.students.map((student) => ({ ...student, roster })));
    const emails = students.map((student) => student.email);
    const existing = await User.find({ email: { $in: emails } }).select('email role').lean();
    const invalid = existing.find((user) => user.role !== 'student');
    if (invalid) throw new Error(`The roster email ${invalid.email} belongs to a non-student account; no accounts were changed.`);

    const passwordHash = await bcrypt.hash(initialPassword, 12);
    let created = 0;
    let updated = 0;
    for (const student of students) {
      const current = await User.findOne({ email: student.email }).select('_id').lean();
      const profile = {
        full_name: student.name,
        role: 'student',
        register_number: student.register_number,
        department_id: String(department._id),
        academic_department_id: String(department._id),
        academic_program: student.roster.academic_program,
        academic_year: student.roster.academic_year,
        section: null,
        is_active: true,
        updated_at: new Date().toISOString(),
      };
      if (current) {
        await User.updateOne({ _id: current._id }, { $set: profile });
        updated += 1;
      } else {
        await User.create({ ...profile, email: student.email, password_hash: passwordHash, created_at: new Date().toISOString() });
        created += 1;
      }
    }
    console.log(`Provisioned the CS Cognitive Systems first- and third-year rosters. Created ${created} accounts; refreshed ${updated} existing student profiles. Existing passwords were preserved.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(async (error) => {
  console.error(`Student provisioning failed: ${error.message}`);
  if (mongoose.connection.readyState) await mongoose.disconnect();
  process.exitCode = 1;
});
