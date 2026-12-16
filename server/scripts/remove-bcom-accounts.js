import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';

const globalRoles = new Set(['super_admin', 'campus_admin']);
const bcomText = /b\s*\.?\s*com/i;

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const Department = modelFor('departments');
    const departments = await Department.find({}).select('_id name code').lean();
    const bcomDepartments = departments.filter((item) => bcomText.test(`${item.name || ''} ${item.code || ''}`));
    if (!bcomDepartments.length) throw new Error('No BCom department was found; no accounts were changed.');

    const departmentIds = bcomDepartments.map((item) => String(item._id));
    const candidates = await User.find({
      $or: [
        { department_id: { $in: departmentIds } },
        { academic_department_id: { $in: departmentIds } },
        { academic_program: bcomText },
      ],
    }).select('_id full_name email role department_id academic_department_id academic_program').lean();
    const targetUsers = candidates.filter((user) => !globalRoles.has(user.role));
    const skippedGlobalAdmins = candidates.filter((user) => globalRoles.has(user.role));

    console.log(`BCom department matches: ${bcomDepartments.map((item) => `${item.name} (${item.code || 'no code'})`).join(', ')}`);
    console.log(`Accounts to remove: ${targetUsers.length}`);
    for (const user of targetUsers) console.log(`- ${user.full_name} <${user.email}> — ${user.role}`);
    if (skippedGlobalAdmins.length) console.log(`Preserving ${skippedGlobalAdmins.length} global administrator account(s).`);

    if (!process.argv.includes('--apply')) {
      console.log('Dry run only. Pass --apply to delete these user accounts and their login credentials.');
      return;
    }
    if (!targetUsers.length) {
      console.log('No departmental accounts need removal.');
      return;
    }
    const result = await User.deleteMany({ _id: { $in: targetUsers.map((user) => user._id) } });
    console.log(`Removed ${result.deletedCount} BCom departmental login account(s). Related operational records were left intact.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(async (error) => {
  console.error(`BCom account removal failed: ${error.message}`);
  if (mongoose.connection.readyState) await mongoose.disconnect();
  process.exitCode = 1;
});
