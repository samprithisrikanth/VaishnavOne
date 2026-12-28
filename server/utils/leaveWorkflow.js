const validDate = value =>
  /^\d{4}-\d{2}-\d{2}$/.test(value || '') &&
  Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) &&
  new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;

export function getInitialLeaveStage(applicantRole, durationDays) {
  return applicantRole === 'student' && durationDays <= 2
    ? 'department_staff'
    : 'hod';
}

export function getLeavePeriodRange(period, date) {
  if (!['week', 'month'].includes(period) || !validDate(date)) {
    throw new Error('Choose a valid week or month for the leave report.');
  }

  const start = new Date(`${date}T00:00:00.000Z`);
  if (period === 'week') {
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  } else {
    start.setUTCDate(1);
  }

  const end = new Date(start);
  if (period === 'week') end.setUTCDate(end.getUTCDate() + 6);
  else {
    end.setUTCMonth(end.getUTCMonth() + 1);
    end.setUTCDate(0);
  }

  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

function leaveReasonCategory(value) {
  const reason = String(value || '').trim().toLowerCase();
  if (!reason) return 'Unspecified';
  if (/\b(health|medical|sick|illness|doctor|hospital|surgery|treatment|fever)\b/.test(reason)) return 'Health / medical';
  if (/\b(family|parent|child|caregiving|bereavement|marriage|wedding)\b/.test(reason)) return 'Family / caregiving';
  if (/\b(exam|examination|academic|study|course|college|university|education)\b/.test(reason)) return 'Academic';
  if (/\b(personal|urgent|emergency|travel|religious|function)\b/.test(reason)) return 'Personal';
  return 'Other';
}

export function summarizeLeaveApplications(applications, departmentNames, from, to) {
  const departments = new Map();

  for (const application of applications) {
    const start = application.start_date > from ? application.start_date : from;
    const end = application.end_date < to ? application.end_date : to;
    if (start > end) continue;

    const days = application.start_date === application.end_date
      ? Number(application.duration_days || 0)
      : Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86400000) + 1;
    const departmentId = String(application.department_id || '');
    const departmentName = departmentNames.get(departmentId) || 'Unassigned';
    const departmentKey = departmentId || 'unassigned';
    let department = departments.get(departmentKey);
    if (!department) {
      department = { department: departmentName, applications: 0, days: 0, reasons: new Map() };
      departments.set(departmentKey, department);
    }

    const reason = leaveReasonCategory(application.reason);
    let reasonSummary = department.reasons.get(reason);
    if (!reasonSummary) {
      reasonSummary = { reason, applications: 0, days: 0 };
      department.reasons.set(reason, reasonSummary);
    }

    department.applications += 1;
    department.days += days;
    reasonSummary.applications += 1;
    reasonSummary.days += days;
  }

  return [...departments.values()]
    .map(department => ({
      department: department.department,
      applications: department.applications,
      days: department.days,
      reasons: [...department.reasons.values()].sort((a, b) => b.applications - a.applications || a.reason.localeCompare(b.reason)),
    }))
    .sort((a, b) => a.department.localeCompare(b.department));
}
