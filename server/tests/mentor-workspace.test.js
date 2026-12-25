import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import router from '../routes/mentorConnect.js';
import { meetingPeople } from '../services/mentorPeople.js';

test('workspace returns the expected people and allocation names for each role', async t => {
  const people = [
    { _id: 'mentor', full_name: 'Mentor Example', email: 'mentor@example.test', role: 'staff', department_id: 'dept' },
    { _id: 'student', full_name: 'Student Example', email: 'student@example.test', role: 'student', department_id: 'dept', academic_year: 'II Year' },
  ];
  const rows = [{ _id: 'allocation', student_id: 'student', mentor_id: 'mentor', department_id: 'dept', academic_year: 'II Year' }];
  const allocations = modelFor('mentor_allocations');
  const settings = modelFor('mentor_settings');
  t.mock.method(allocations, 'find', filter => ({
    lean: async () => rows.filter(row => Object.entries(filter).every(([key, value]) => row[key] === value)),
  }));
  t.mock.method(settings, 'findOne', () => ({ lean: async () => null }));
  t.mock.method(User, 'find', filter => {
    let projection = '';
    const chain = {
      select(fields) { projection = fields; return chain; },
      sort() { return chain; },
      async lean() {
        const selected = filter._id
          ? people.filter(p => filter._id.$in.includes(p._id))
          : people.filter(p => filter.role.$in.includes(p.role));
        const fields = new Set(projection.split(' '));
        return selected.map(p => Object.fromEntries(Object.entries(p).filter(([key]) => fields.has(key))));
      },
    };
    return chain;
  });
  let currentUser;
  const app = express();
  app.use((req, _res, next) => { req.user = currentUser; next(); });
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/workspace`;
  for (const [role, id] of [['super_admin','admin'], ['campus_admin','admin'], ['hod','hod'], ['staff','mentor'], ['student','student']]) {
    currentUser = { id, role, department_id: 'dept' };
    const response = await fetch(url + (role === 'hod' ? '?include_allocations=1' : ''));
    assert.equal(response.status, 200, role);
    const { data } = await response.json();
    assert.equal(data.staff[0].name, 'Mentor Example', role);
    assert.equal(data.students[0].name, 'Student Example', role);
    assert.equal(data.allocations[0].mentor_name, 'Mentor Example', role);
    assert.equal(data.allocations[0].student_name, 'Student Example', role);
    assert.equal(data.allocations[0].academic_year, 'II Year', role);
    assert.equal(data.settings.max_mentees, 45, role);
  }
});

test('meeting display names are restored from profiles when snapshots are missing', () => {
  const people = new Map([
    ['mentor', { full_name: 'Mentor Example' }],
    ['student', { full_name: 'Student Example' }],
  ]);
  const result = meetingPeople({ mentor_id: 'mentor', student_ids: ['student', 'archived'],
    attendees: [{ student_id: 'archived', student_name: 'Saved Name' }] }, people);
  assert.equal(result.mentor_name, 'Mentor Example');
  assert.deepEqual(result.attendees.map(a => a.student_name), ['Student Example', 'Saved Name']);
});
