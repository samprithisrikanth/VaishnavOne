import test from 'node:test';
import assert from 'node:assert/strict';
import { getInitialLeaveStage, getLeavePeriodRange, summarizeLeaveApplications } from '../utils/leaveWorkflow.js';

test('routes student leave of up to two days to staff and longer leave to HOD', () => {
  assert.equal(getInitialLeaveStage('student', 1), 'department_staff');
  assert.equal(getInitialLeaveStage('student', 2), 'department_staff');
  assert.equal(getInitialLeaveStage('student', 2.5), 'hod');
  assert.equal(getInitialLeaveStage('staff', 1), 'hod');
});

test('calculates Monday-based weeks and calendar months', () => {
  assert.deepEqual(getLeavePeriodRange('week', '2026-12-27'), { from: '2026-12-21', to: '2026-12-27' });
  assert.deepEqual(getLeavePeriodRange('month', '2026-02-10'), { from: '2026-02-01', to: '2026-02-28' });
  assert.throws(() => getLeavePeriodRange('year', '2026-02-10'));
});

test('summarizes approved leave by broad reason category without exposing letter text', () => {
  const letter = 'Subject: Request for Medical Leave. I am a student from BSc Computer Science with Cognitive Systems and am unable to attend college due to health issues.';
  const result = summarizeLeaveApplications([
    { department_id: 'dept-a', start_date: '2026-12-20', end_date: '2026-12-23', duration_days: 4, reason: letter },
    { department_id: 'dept-a', start_date: '2026-12-24', end_date: '2026-12-24', duration_days: 0.5, reason: 'Medical' },
    { department_id: 'dept-b', start_date: '2026-12-21', end_date: '2026-12-22', duration_days: 2, reason: 'Family' },
  ], new Map([['dept-a', 'Arts']]), '2026-12-21', '2026-12-27');

  assert.deepEqual(result, [
    {
      department: 'Arts',
      applications: 2,
      days: 3.5,
      reasons: [{ reason: 'Health / medical', applications: 2, days: 3.5 }],
    },
    {
      department: 'Unassigned',
      applications: 1,
      days: 2,
      reasons: [{ reason: 'Family / caregiving', applications: 1, days: 2 }],
    },
  ]);
  assert.equal(JSON.stringify(result).includes('Pooja'), false);
  assert.equal(JSON.stringify(result).includes('Subject:'), false);
});
