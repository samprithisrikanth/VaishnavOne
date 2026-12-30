const topics = {
  gatePass: {
    name: 'gate passes',
    match: /\bgate\s*pass(?:es)?\b|\bexit\s*pass\b/i,
    modules: ['gate-pass'],
    student: 'Open Requests → Gate Pass. In Request a Gate Pass, enter the destination, reason, departure time and expected return time, and submit it for review. Check My Gate Pass Requests for the status. Once approved, use Generate / Reissue QR and show it to Security for verification.',
    staff: 'Open Requests → Gate Pass to see your department’s requests. Staff can view the history. HODs can review pending requests for their department.',
  },
  complaints: {
    name: 'complaints',
    match: /\bcomplaints?\b|\btickets?\b|\bcmp-[a-z0-9-]+/i,
    modules: ['student', 'staff-complaints', 'admin-complaints', 'maintenance'],
    student: 'Open Requests → My Complaints to see your status and previous complaints. To report something new, choose New Complaint and describe the issue and location. Use the complaint code when asking about a specific report.',
    staff: 'Open Requests → Complaints (Complaint Management for campus and super admins) to check items visible to your role. Maintenance staff can use Assigned Complaints.',
  },
  assignments: {
    name: 'assignments',
    match: /\bassignments?\b|\bhomework\b|\bsubmissions?\b/i,
    modules: [],
    student: 'Go to Today → Student Hub → Academics → Assignments. Check the due date and submission method on the assignment. Follow its upload or Google Drive instructions, then check the submission state on the assignment card.',
    staff: 'Open Study → Academics → Assignments to see the assignment tools for your role.',
  },
  attendance: {
    name: 'attendance',
    match: /\battendance\b|\babsen(?:t|ce)\b/i,
    modules: [],
    student: 'Open Today for your attendance summary, or Today → Student Hub → Academics → Attendance for details. Ask the faculty member who marked the class if a record looks incorrect.',
    staff: 'Open Study → Academics → Attendance. Check the selected class and date before recording or viewing attendance.',
  },
  exams: {
    name: 'exams',
    match: /\bexams?\b|\bexaminations?\b/i,
    modules: [],
    student: 'Open Today → Student Hub → Academics → Exam Schedule for the date, time and venue shown on each exam. Your Today page shows upcoming exams.',
    staff: 'Open Study → Academics → Exam Schedule for the timetable and publishing tools available to your role.',
  },
  timetable: {
    name: 'timetable',
    match: /\btimetable\b|\bclass schedule\b|\bday order\b/i,
    modules: ['student-profile', 'academic-hub'],
    student: 'Open Today for today’s classes. For the full timetable, go to Today → Student Hub → Academics → Timetable.',
    staff: 'Open Today for your timetable. To see the full schedule, open Study → Academics → Timetable.',
  },
  leaves: {
    name: 'leave requests',
    match: /\bleave (?:request|application|management|history)\b|\b(?:apply for|submit|request|medical|sick) leave\b/i,
    modules: ['leaves'],
    student: 'Open Requests → Leave Management. Complete the leave dates, type and reason, add any required supporting information, and submit. Check the status in My leave history.',
    staff: 'Open Requests → Leave Management. Your role determines which requests and reports you can access.',
  },
  library: {
    name: 'the library',
    match: /\blibrary\b|\bbooks?\b|\bborrow(?:ed|ing)?\b/i,
    modules: ['library'],
    student: 'Open Study → Library to search the catalogue and check your borrowing details. Ask library staff about borrowing a copy or resolving an issue with your account.',
    staff: 'Open Library to check the tools and information available to your role.',
  },
  canteen: {
    name: 'the canteen',
    match: /\bcanteen\b|\bcafeteria\b|\bfood order\b/i,
    modules: ['canteen'],
    student: 'Open Campus → College Canteen, select an outlet, and browse its menu. Check My Orders for updates after placing an order.',
    staff: 'Open College Canteen to browse outlets and check your available order options.',
  },
  events: {
    name: 'campus events',
    match: /\bevents?\b|\bworkshops?\b|\bseminars?\b/i,
    modules: ['events'],
    student: 'Open Campus → Events to browse events you can see. Open the event details for its schedule, eligibility and registration options.',
    staff: 'Open Campus → Events to view the event schedule and the management tools available to your role.',
  },
  mentor: {
    name: 'Mentor Connect',
    match: /\bmentor(?:connect|s|ing)?\b/i,
    modules: ['mentor-connect'],
    student: 'Open Study → Mentor Connect to see your mentor and meeting information. If no mentor is shown, please check with your department.',
    staff: 'Open Study → Mentor Connect to see the mentoring tools available to your role.',
  },
  scholarships: {
    name: 'scholarships',
    match: /\bscholarships?\b/i,
    modules: ['scholarships'],
    student: 'Open Study → Scholarships to see published opportunities. Open an opportunity to check eligibility, deadlines and registration details.',
    staff: 'Open Study → Scholarships to review the opportunities and tools available to your role.',
  },
  medical: {
    name: 'Apollo Shine',
    match: /\bapollo\b|\bmedical (?:room|help|request|pass)\b/i,
    modules: ['apollo-shine'],
    student: 'Open Campus → Apollo Shine Medical for the campus medical request workflow and announcements. If you need immediate help, contact campus staff in person.',
    staff: 'Open Campus → Apollo Shine to see the announcement or medical workflows available to your role.',
  },
  notices: {
    name: 'official announcements',
    match: /\bofficial (?:announcements?|information)\b|\bnotices?\b/i,
    modules: ['official-information'],
    student: 'Open Notices → Official Announcements to see updates shared with your account.',
    staff: 'Open Notices → Official Announcements. Campus Admin can switch to Meeting announcements inside that page.',
  },
  meetings: {
    name: 'meeting announcements',
    match: /\b(?:faculty |staff |department )?meeting announcements?\b|\b(?:staff|faculty|department) meetings?\b/i,
    modules: ['meeting-announcements'],
    student: 'Faculty and staff meeting announcements are sent to eligible campus roles. Open Notices → Official Announcements for updates shared with students.',
    staff: 'Campus Admin can publish from Notices → Official Announcements → Meeting announcements. Other eligible roles receive the meetings shared with them under Official Announcements.',
  },
  halls: {
    name: 'hall bookings',
    match: /\bhall (?:booking|request|availability)\b|\bbook (?:a |the )?(?:hall|auditorium)\b/i,
    modules: ['hall-booking'],
    student: 'Students can ask faculty or the event coordinator about reserving a venue. For an event venue, check that event’s details under Campus → Events.',
    staff: 'Open Hall Booking to check venue availability and manage bookings permitted by your role.',
  },
  classrooms: {
    name: 'classrooms',
    match: /\bclassrooms?\b|\broom availability\b/i,
    modules: ['classrooms'],
    student: 'For your class location, check Today’s timetable or Today → Student Hub → Academics → Timetable.',
    staff: 'Open Campus → Classroom Management to see rooms and allocations available to your role.',
  },
};

const followUp = /^(?:and|also|then|what about)\b|\b(?:it|that|this|those|there|they|them|next|status|approv\w*|how long|after that|qr)\b/i;
const complaintCode = /\bCMP-[A-Z0-9-]{1,40}\b/i;

function findTopic(text) {
  return Object.keys(topics).find(key => topics[key].match.test(text));
}

export function readHelpConversation({ message, history, module }) {
  const question = typeof message === 'string' ? message.trim().slice(0, 1200) : '';
  if (!question) throw Object.assign(new Error('Please enter a question.'), { status: 400 });

  const recent = Array.isArray(history) ? history.slice(-16).flatMap(turn => {
    if (!['user', 'assistant'].includes(turn?.role) || typeof turn.content !== 'string') return [];
    const content = turn.content.trim().slice(0, turn.role === 'user' ? 1200 : 1800);
    return content ? [{ role: turn.role, content }] : [];
  }) : [];
  const userQuestions = recent.filter(turn => turn.role === 'user').map(turn => turn.content).reverse();
  const moduleTopic = Object.keys(topics).find(key => topics[key].modules.includes(module));
  const previousTopic = userQuestions.map(findTopic).find(Boolean)
    || recent.filter(turn => turn.role === 'assistant').reverse().map(turn => findTopic(turn.content)).find(Boolean);
  const questionTopic = findTopic(question);
  const topic = questionTopic || (followUp.test(question) ? previousTopic : undefined) || moduleTopic;

  // A new explicit complaint question starts a fresh lookup unless it refers back to the previous one.
  const code = topic === 'complaints'
    ? question.match(complaintCode)?.[0] || ((!questionTopic || followUp.test(question)) && previousTopic === 'complaints'
      ? userQuestions.find(query => findTopic(query) === 'complaints')?.match(complaintCode)?.[0] : undefined)
    : undefined;
  return { question, recent, topic, code, module: typeof module === 'string' && /^[a-z-]{1,40}$/.test(module) ? module : 'today' };
}

export function helpGuide(topic, role) {
  const entry = Object.hasOwn(topics, topic) ? topics[topic] : undefined;
  return entry?.[role === 'student' ? 'student' : 'staff'];
}

export function offlineHelp(conversation, role, records) {
  const { question, topic, code } = conversation;
  const guide = helpGuide(topic, role);
  if (!guide) return role === 'student'
    ? 'I can help you find assignments, check attendance, request a gate pass or use campus services in VaishnavOne. Which would you like help with?'
    : 'I can help you find your way around VaishnavOne. Which campus task or page would you like help with?';

  if (topic === 'gatePass' && role === 'student') {
    if (/\b(?:who|approve[sd]? by)\b/i.test(question) && /\bapprov\w*\b/i.test(question)) {
      return 'Your department HOD or a campus administrator can review your gate pass request. Check for a decision under Requests → Gate Pass → My Gate Pass Requests.';
    }
    if (/\bqr\b|after .*approv/i.test(question)) {
      return 'After approval, open Requests → Gate Pass → My Gate Pass Requests. Choose Generate / Reissue QR on the approved request and show the code to Security for verification.';
    }
  }
  if (/\b(?:status|pending|approved|rejected|where is|what happened)\b/i.test(question)) {
    if (topic === 'gatePass' && role === 'student' && records?.length) {
      return `Your most recent gate pass request is marked ${records[0].status}. Open Requests → Gate Pass → My Gate Pass Requests to see its details.`;
    }
    if (topic === 'complaints' && role === 'student' && records?.length) {
      const record = records[0];
      return `${code ? 'Complaint' : 'Your most recent complaint'} ${record.code || ''} is marked ${record.status}. Open Requests → My Complaints for the full details.`;
    }
    if (code && records?.length === 0) return 'I couldn’t find that complaint in your account. Please check the code under Requests → My Complaints.';
  }
  if (/\b(?:how long|when will|when do)\b/i.test(question) && ['gatePass', 'complaints', 'leaves'].includes(topic)) {
    return `I can’t confirm a turnaround time for ${topics[topic].name}. ${guide}`;
  }
  return guide;
}
