import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { authenticate } from '../middleware/auth.js';
import medicalRoutes from '../routes/medical.js';

if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) throw new Error('MONGODB_URI and JWT_SECRET are required.');
const mongo = new URL(process.env.MONGODB_URI);
const isLocal = ['localhost', '127.0.0.1', '::1'].includes(mongo.hostname);
if (!isLocal && process.env.APOLLO_WORKFLOW_TEST_ALLOW_REMOTE !== '1') {
  throw new Error('This workflow test writes and removes temporary test data. For a remote database, set APOLLO_WORKFLOW_TEST_ALLOW_REMOTE=1 for this run only.');
}
if (process.env.NODE_ENV === 'production') throw new Error('Refusing to run the workflow test with NODE_ENV=production.');

const suffix = crypto.randomUUID();
const departmentId = `apollo-test-dept-${suffix}`;
const identities = [
  { id: `apollo-test-student-${suffix}`, full_name: 'Apollo Workflow Test Student', role: 'student', department_id: departmentId, register_number: 'TEST-STUDENT-001', academic_year: 'IInd Year', academic_program: 'BSc Computer Science with Cognitive Systems', section: null },
  { id: `apollo-test-student-other-${suffix}`, full_name: 'Apollo Workflow Other Student', role: 'student', department_id: `other-${suffix}` },
  { id: `apollo-test-staff-${suffix}`, full_name: 'Apollo Workflow Test Staff', role: 'staff', department_id: departmentId },
  { id: `apollo-test-staff-other-${suffix}`, full_name: 'Apollo Workflow Other Staff', role: 'staff', department_id: `other-${suffix}` },
  { id: `apollo-test-caretaker-${suffix}`, full_name: 'Apollo Workflow Test Caretaker', role: 'apollo_caretaker', department_id: null },
  { id: `apollo-test-admin-${suffix}`, full_name: 'Apollo Workflow Test Admin', role: 'campus_admin', department_id: null },
];
const ids = identities.map((item) => item.id);
const tokens = Object.fromEntries(identities.map((item) => [item.id, jwt.sign({ sub: item.id, role: item.role }, process.env.JWT_SECRET, { expiresIn: '20m' })]));
const requestModel = modelFor('medical_requests');
const announcementModel = modelFor('medical_announcements');
const notificationModel = modelFor('event_notifications');
let server;

async function call(base, identity, path, { method = 'GET', body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${tokens[identity]}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, body: payload };
}

async function main() {
  const studentId = identities[0].id;
  const otherStudentId = identities[1].id;
  const staffId = identities[2].id;
  const otherStaffId = identities[3].id;
  const caretakerId = identities[4].id;

  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const passwordHash = await bcrypt.hash(crypto.randomBytes(20).toString('hex'), 10);
    await User.insertMany(identities.map((item) => ({ _id: item.id, email: `${item.id}@example.invalid`, password_hash: passwordHash, full_name: item.full_name, role: item.role, department_id: item.department_id, academic_department_id: item.department_id, register_number: item.register_number, academic_year: item.academic_year, academic_program: item.academic_program, section: item.section, is_active: true })));

    const app = express();
    app.use(express.json());
    app.use('/api', authenticate);
    app.use('/api', (req, res, next) => req.user.role === 'apollo_caretaker' && !req.path.startsWith('/medical')
      ? res.status(403).json({ error: 'Apollo Caretaker accounts can only access Apollo Shine medical services.' })
      : next());
    app.use('/api/medical', medicalRoutes);
    app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
    server = await new Promise((resolve, reject) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      instance.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    let result = await call(base, studentId, '/medical/profile');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.academic_year, 'IInd Year');
    assert.equal(result.body.data.department_name, 'BSc Computer Science with Cognitive Systems');
    assert.equal(result.body.data.register_number, 'TEST-STUDENT-001');
    assert.equal(result.body.data.section, '');

    result = await call(base, studentId, '/medical/requests', { method: 'POST', body: { reason: 'Headache/Fever', description: 'Workflow test visit.' } });
    assert.equal(result.status, 201, `student request: ${result.body.error || result.status}`);
    const requestId = result.body.data.id;
    assert.equal(result.body.data.status, 'PENDING_STAFF_APPROVAL');
    assert.equal(result.body.data.department_name, 'BSc Computer Science with Cognitive Systems');
    assert.equal(result.body.data.academic_year, 'IInd Year');

    result = await call(base, studentId, '/medical/requests');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.length, 1, 'student can see their own request');
    result = await call(base, otherStudentId, '/medical/requests');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.length, 0, 'student cannot see another student request');

    result = await call(base, otherStaffId, `/medical/requests/${requestId}/staff-review`, { method: 'POST', body: { decision: 'approve' } });
    assert.equal(result.status, 404, 'staff from another department cannot review this request');
    result = await call(base, staffId, `/medical/requests/${requestId}/staff-review`, { method: 'POST', body: { decision: 'approve', remarks: 'Department approval test.' } });
    assert.equal(result.status, 200, `staff approval: ${result.body.error || result.status}`);
    assert.equal(result.body.data.status, 'ENTRY_APPROVED', 'staff approval issues an entry pass directly');
    result = await call(base, staffId, `/medical/requests/${requestId}/staff-review`, { method: 'POST', body: { decision: 'approve' } });
    assert.equal(result.status, 409, 'duplicate staff approval is rejected');

    result = await call(base, studentId, `/medical/requests/${requestId}/pass`);
    assert.equal(result.status, 200, `student pass: ${result.body.error || result.status}`);
    const passCode = result.body.data.otp;
    assert.match(passCode, /^\d{8}$/, 'approved pass returns an 8-digit one-time code');

    result = await call(base, caretakerId, '/medical/verify-pass', { method: 'POST', body: { otp: passCode } });
    assert.equal(result.status, 200, `caretaker verifies staff approval: ${result.body.error || result.status}`);
    assert.equal(result.body.data.staff_reviewer_name, 'Apollo Workflow Test Staff');
    assert.equal(result.body.data.register_number, 'TEST-STUDENT-001');

    result = await call(base, caretakerId, '/medical/check-in', { method: 'POST', body: { otp: passCode } });
    assert.equal(result.status, 200, `caretaker check-in: ${result.body.error || result.status}`);
    assert.equal(result.body.data.status, 'CHECKED_IN');
    result = await call(base, caretakerId, '/medical/check-in', { method: 'POST', body: { otp: passCode } });
    assert.equal(result.status, 409, 'entry pass cannot check in twice');
    result = await call(base, caretakerId, `/medical/requests/${requestId}/check-out`, { method: 'POST', body: {} });
    assert.equal(result.status, 400, 'check-out requires a care outcome');
    const rest = { method: 'POST', body: { disposition: 'resting_at_apollo_shine' } };
    result = await call(base, caretakerId, `/medical/requests/${requestId}/check-out`, rest);
    assert.equal(result.status, 200);
    assert.equal(result.body.data.status, 'CHECKED_IN');
    assert.ok(!result.body.data.checked_out_at);
    result = await call(base, caretakerId, `/medical/requests/${requestId}/check-out`, rest);
    assert.equal(result.status, 409, 'rest can only be recorded once');
    result = await call(base, caretakerId, `/medical/requests/${requestId}/check-out`, { method: 'POST', body: { disposition: 'sent_home' } });
    assert.equal(result.status, 200, `caretaker check-out: ${result.body.error || result.status}`);
    assert.equal(result.body.data.status, 'COMPLETED');
    result = await call(base, caretakerId, `/medical/requests/${requestId}/check-out`, { method: 'POST', body: { disposition: 'sent_home' } });
    assert.equal(result.status, 409, 'duplicate check-out is rejected');

    result = await call(base, caretakerId, '/private/unrelated-admin-data');
    assert.equal(result.status, 403, 'caretaker cannot access unrelated API routes');

    const friday = new Date();
    friday.setUTCDate(friday.getUTCDate() + ((5 - friday.getUTCDay() + 7) % 7 || 7));
    const eventDate = friday.toISOString().slice(0, 10);
    result = await call(base, caretakerId, '/medical/announcements', { method: 'POST', body: { title: 'Workflow test checkup', description: 'Temporary healthcare announcement.', category: 'Gynaecologist Visit', event_date: eventDate, event_time: '10:30', venue: 'Apollo Shine test room', audience: 'department', department_ids: [departmentId] } });
    assert.equal(result.status, 201, `caretaker announcement: ${result.body.error || result.status}`);
    const announcementId = result.body.data.id;
    assert.equal(result.body.data.approval_status, 'pending');
    result = await call(base, studentId, '/medical/announcements');
    assert.equal(result.body.data.some(row => row.id === announcementId), false, 'pending notices are hidden');
    result = await call(base, identities[5].id, `/medical/announcements/${announcementId}/review`, { method: 'POST', body: { decision: 'approve' } });
    assert.equal(result.status, 200, 'campus administrator can approve a notice');
    result = await call(base, studentId, '/medical/announcements');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.length, 1, 'target department student can see announcement');
    result = await call(base, otherStudentId, '/medical/announcements');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.length, 0, 'other department student cannot see announcement');
    result = await call(base, caretakerId, `/medical/announcements/${announcementId}`, { method: 'PATCH', body: { title: 'Workflow test checkup rescheduled', event_time: '11:00' } });
    assert.equal(result.status, 200, `caretaker can edit/reschedule: ${result.body.error || result.status}`);
    result = await call(base, caretakerId, `/medical/announcements/${announcementId}`, { method: 'PATCH', body: { status: 'cancelled' } });
    assert.equal(result.status, 200, `caretaker can cancel: ${result.body.error || result.status}`);

    const rejected = await call(base, studentId, '/medical/requests', { method: 'POST', body: { reason: 'Other' } });
    assert.equal(rejected.status, 201);
    result = await call(base, staffId, `/medical/requests/${rejected.body.data.id}/staff-review`, { method: 'POST', body: { decision: 'reject', remarks: 'Please follow up with the department office.' } });
    assert.equal(result.status, 200);
    assert.equal(result.body.data.status, 'STAFF_REJECTED');

    result = await call(base, caretakerId, `/medical/requests/${requestId}/caretaker-review`, { method: 'POST', body: { decision: 'approve' } });
    assert.equal(result.status, 404, 'separate caretaker approval endpoint is removed');

    console.log('Apollo Shine workflow passed: student request/privacy, department-scoped staff approve/reject, immediate QR issuance, caretaker approval verification, one-time check-in, check-out, notification audience, and announcement edit/cancel.');
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
      await requestModel.deleteMany({ student_id: { $in: ids.filter((id) => id.includes('student')) } });
      await announcementModel.deleteMany({ created_by: caretakerId });
      await notificationModel.deleteMany({ user_id: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
    }
    await mongoose.disconnect().catch(() => undefined);
  }
}

main().catch((error) => {
  console.error(`Apollo Shine workflow failed: ${error.message}`);
  process.exitCode = 1;
});
