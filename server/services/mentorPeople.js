import User from '../models/User.js';

// Resolve display names from current profiles, retaining saved names for archived accounts.
export async function mentorPeople(ids) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const people = await User.find({ _id: { $in: unique } })
    .select('_id full_name academic_year').lean();
  return new Map(people.map(person => [String(person._id), person]));
}

export function meetingPeople(meeting, people) {
  const saved = new Map((meeting.attendees || []).map(a => [String(a.student_id), a]));
  return {
    ...meeting,
    mentor_name: people.get(String(meeting.mentor_id))?.full_name || meeting.mentor_name || '',
    attendees: (meeting.student_ids || []).map(id => ({
      ...saved.get(String(id)),
      student_id: String(id),
      student_name: people.get(String(id))?.full_name || saved.get(String(id))?.student_name || '',
    })),
  };
}
