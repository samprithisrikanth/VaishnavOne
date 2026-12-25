export const departmentOf = user => String(user.department_id || user.academic_department_id || '');
export const academicYearNumber = value => ({
  '1': 1, '2': 2, '3': 3, '1st': 1, '2nd': 2, '3rd': 3,
  i: 1, ii: 2, iii: 3, ist: 1, iind: 2, iiird: 3, iv: 4,
}[String(value || '').toLowerCase().replace(/\s*year\s*/g, '').trim()] || 0);

// Plan additions only. Existing assignments, including those outside the current
// department, reserve their student and contribute to the mentor's workload.
export function planMentorDistribution(staff, students, allocations, target = 15) {
  const reserved = new Set(allocations.map(a => String(a.student_id)));
  const mentors = shuffled(staff.filter(m => departmentOf(m)));
  const pools = new Map();
  for (const student of [...students].sort((a, b) =>
    String(a.register_number || a._id).localeCompare(String(b.register_number || b._id)) || String(a._id).localeCompare(String(b._id)))) {
    const dept = departmentOf(student), year = academicYearNumber(student.academic_year);
    if (!dept || year < 1 || year > 3 || reserved.has(String(student._id))) continue;
    if (!pools.has(dept)) pools.set(dept, [[], [], []]);
    pools.get(dept)[year - 1].push(student);
  }
  for (const pool of pools.values()) {
    for (let i = 0; i < pool.length; i++) pool[i] = shuffled(pool[i]);
  }
  const summaries = mentors.map(mentor => {
    const existing = allocations.filter(a => String(a.mentor_id) === String(mentor._id));
    const years = [0, 0, 0];
    for (const row of existing) {
      const year = academicYearNumber(row.academic_year);
      if (year >= 1 && year <= 3) years[year - 1]++;
    }
    return { mentor, existing: existing.length, added: 0, years };
  });
  const pairs = [];
  let changed;
  do {
    changed = false;
    for (const summary of summaries) {
      if (summary.existing + summary.added >= target) continue;
      const pool = pools.get(departmentOf(summary.mentor));
      if (!pool) continue;
      const choices = shuffled([0, 1, 2].filter(i => pool[i].length)).sort((a, b) => summary.years[a] - summary.years[b]);
      if (!choices.length) continue;
      const index = choices[0], student = pool[index].shift();
      pairs.push({ student, mentor: summary.mentor });
      summary.years[index]++; summary.added++; changed = true;
    }
  } while (changed);
  return { pairs, summaries };
}
import { randomInt } from 'node:crypto';

function shuffled(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

