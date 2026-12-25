import test from 'node:test';
import assert from 'node:assert/strict';
import { academicYearNumber, planMentorDistribution } from '../services/mentorDistribution.js';

const mentor = (id, department_id) => ({ _id: id, department_id });
const student = (id, department_id, academic_year) => ({ _id: id, department_id, academic_year, register_number: id });
const cohort = (dept, count) => [1, 2, 3].flatMap(year =>
  Array.from({ length: count }, (_, i) => student(`${dept}-${year}-${i}`, dept, ['I Year', 'IInd Year', 'IIIrd Year'][year - 1])));

test('balances years and mentors within departments without duplicating students', () => {
  const staff = [mentor('m1', 'a'), mentor('m2', 'a'), mentor('m3', 'b')];
  const students = [...cohort('a', 12), ...cohort('b', 6)];
  const existing = [{ student_id: students[0]._id, mentor_id: 'm1', academic_year: 'I Year' }];
  const { pairs, summaries } = planMentorDistribution(staff, students, existing);
  assert.equal(pairs.length, 44);
  assert.equal(new Set(pairs.map(p => p.student._id)).size, pairs.length);
  assert.ok(pairs.every(p => p.student.department_id === p.mentor.department_id));
  assert.ok(pairs.every(p => p.student._id !== existing[0].student_id));
  assert.ok(summaries.every(s => s.existing + s.added === 15));
  assert.ok(summaries.every(s => Math.max(...s.years) - Math.min(...s.years) <= 1));
  const saved = [...existing, ...pairs.map(p => ({ student_id: p.student._id, mentor_id: p.mentor._id, academic_year: p.student.academic_year }))];
  assert.equal(planMentorDistribution(staff, students, saved).pairs.length, 0);
});

test('preserves existing workloads and reports shortages without crossing departments', () => {
  const existing = Array.from({ length: 16 }, (_, i) => ({ student_id: 'old-' + i, mentor_id: 'full', academic_year: 'II Year' }));
  const plan = planMentorDistribution([mentor('full', 'a'), mentor('empty', 'b')], cohort('a', 2), existing);
  assert.equal(plan.pairs.length, 0);
  assert.equal(plan.summaries.find(s => s.mentor._id === 'full').existing, 16);
  assert.equal(plan.summaries.find(s => s.mentor._id === 'empty').added, 0);
  assert.equal(academicYearNumber('II Year'), 2);
});
