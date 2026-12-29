import 'dotenv/config';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';

const IDS = {
  departmentCs: 'demo-department-cs',
  departmentBcom: 'demo-department-bcom',
  superAdmin: 'demo-user-super-admin',
  campusAdmin: 'demo-user-campus-admin',
  hodCs: 'demo-user-hod-cs',
  hodBcom: 'demo-user-hod-bcom',
  staff: 'demo-user-staff-cs',
  student: 'demo-user-student-cs',
  studentBcom: 'demo-user-student-bcom',
  security: 'demo-user-security',
  maintenance: 'demo-user-maintenance',
  maintenanceBcom: 'demo-user-maintenance-bcom',
  coordinator: 'demo-user-event-coordinator',
  apolloCaretaker: 'demo-user-apollo-caretaker',
  hallAuditorium: 'demo-hall-auditorium',
  hallMiniAuditorium: 'demo-hall-mini-auditorium',
  hallSeminar: 'demo-hall-seminar',
  hallSeminarTwo: 'demo-hall-seminar-two',
  hallConferenceRoom: 'demo-hall-conference-room',
  hallPreviewTheatre: 'demo-hall-preview-theatre',
  hallIndoorStadium: 'demo-hall-indoor-stadium',
  eventPast: 'demo-event-design-day',
  eventPublished: 'demo-event-innovation-showcase',
  eventPendingHod: 'demo-event-community-workshop',
  eventPendingAdmin: 'demo-event-research-forum',
  complaintPending: 'demo-complaint-wifi',
  complaintVerified: 'demo-complaint-projector',
  complaintAssigned: 'demo-complaint-water',
  complaintInProgress: 'demo-complaint-lab-light',
  complaintPendingVerification: 'demo-complaint-classroom-fan',
  complaintResolved: 'demo-complaint-washroom',
};

const DEMO_ACCOUNTS = [
  { _id: IDS.superAdmin, full_name: 'Super Admin', email: 'superadmin.demo@sdnbvc.edu.in', role: 'super_admin' },
  { _id: IDS.campusAdmin, full_name: 'Campus Admin', email: 'campusadmin.demo@sdnbvc.edu.in', role: 'campus_admin' },
  { _id: IDS.hodCs, full_name: 'HOD', email: 'hod.demo@sdnbvc.edu.in', role: 'hod', department_id: IDS.departmentCs },
  { _id: IDS.hodBcom, full_name: 'Dr. Arjun Iyer', email: 'hod.bcom@demo.vaishnavone.test', role: 'hod', department_id: IDS.departmentBcom },
  { _id: IDS.staff, full_name: 'Staff', email: 'staff.demo@sdnbvc.edu.in', role: 'staff', department_id: IDS.departmentCs },
  { _id: IDS.student, full_name: 'Demo Student A', email: 'student.cs.demo@demo.vaishnavone.test', role: 'student', department_id: IDS.departmentCs, register_number: 'DEMO-CS-001', academic_year: 'IInd Year', academic_program: 'BSc Computer Science with Cognitive Systems', section: null },
  { _id: IDS.studentBcom, full_name: 'Demo Student B', email: 'student.bcom.demo@demo.vaishnavone.test', role: 'student', department_id: IDS.departmentBcom, register_number: 'DEMO-BCOM-001', academic_year: 'II Year', section: 'B' },
  { _id: IDS.security, full_name: 'Security', email: 'security.demo@sdnbvc.edu.in', role: 'security' },
  { _id: IDS.maintenance, full_name: 'Maintenance Staff', email: 'maintenancestaff.demo@sdnbvc.edu.in', role: 'maintenance', department_id: IDS.departmentCs },
  { _id: IDS.maintenanceBcom, full_name: 'Ravi Subramanian', email: 'maintenance.bcom@demo.vaishnavone.test', role: 'maintenance', department_id: IDS.departmentBcom },
  { _id: IDS.coordinator, full_name: 'Event Coordinator', email: 'eventcoordinator.demo@sdnbvc.edu.in', role: 'event_coordinator', department_id: IDS.departmentCs },
  { _id: IDS.apolloCaretaker, full_name: 'Apollo Shine Caretaker', email: 'caretaker.demo@sdnbvc.edu.in', role: 'apollo_caretaker' },
];

function dateOnly(daysFromToday = 0) {
  const date = new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function campusTime(daysFromToday, hour, minute = 0) {
  return `${dateOnly(daysFromToday)}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`;
}

function daysAgo(days, hour = 10) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000 + hour * 60 * 60 * 1000).toISOString();
}

function buildSeed(passwordHash) {
  const now = new Date().toISOString();
  const users = DEMO_ACCOUNTS.map((account) => ({
    ...account,
    department_id: account.department_id ?? null,
    academic_department_id: account.department_id ?? null,
    password_hash: passwordHash,
    is_active: true,
    created_at: now,
    updated_at: now,
  }));

  const departments = [
    { _id: IDS.departmentCs, name: 'BSc Computer Science with Cognitive Systems', code: 'CS', description: 'BSc Computer Science with Cognitive Systems.', hod_id: IDS.hodCs, head_of_department: 'Dr. Meera Krishnan', email: 'cs@demo.vaishnavone.test', is_active: true, created_at: now, updated_at: now },
    { _id: IDS.departmentBcom, name: 'Bcom', code: 'Bcom', description: 'Bachelor of Commerce.', hod_id: IDS.hodBcom, head_of_department: 'Dr. Arjun Iyer', email: 'bcom@demo.vaishnavone.test', is_active: true, created_at: now, updated_at: now },
  ];

  const campusHalls = [
    { _id: IDS.hallAuditorium, name: 'Main Auditorium', location: 'Central Campus', capacity: 500, facilities: ['Stage', 'Projector', 'Audio System', 'Wi-Fi'], availability_status: 'available', description: 'Main venue for campus-wide events and performances.', is_active: true, created_at: now, updated_at: now },
    { _id: IDS.hallMiniAuditorium, name: 'Mini Auditorium in Media Block', location: 'Media Block', capacity: 150, facilities: ['Stage', 'Projector', 'Audio System', 'Air Conditioning'], availability_status: 'available', description: 'Auditorium for departmental events and screenings.', is_active: true, created_at: now, updated_at: now },
    { _id: IDS.hallSeminar, name: 'Seminar hall 1 in GB Block', location: 'GB Block', capacity: 120, facilities: ['Projector', 'Smart Board', 'Wi-Fi', 'Air Conditioning'], availability_status: 'available', description: 'Seminar and workshop space.', is_active: true, created_at: now, updated_at: now },
    { _id: IDS.hallSeminarTwo, name: 'Seminar hall 2 in GB Block', location: 'GB Block', capacity: 120, facilities: ['Projector', 'Smart Board', 'Wi-Fi', 'Air Conditioning'], availability_status: 'available', description: 'Seminar and workshop space.', is_active: true, created_at: now, updated_at: now },
    { _id: IDS.hallConferenceRoom, name: 'Conference room in IT Block', location: 'IT Block', capacity: 40, facilities: ['Projector', 'Wi-Fi', 'Air Conditioning'], availability_status: 'available', description: 'Conference and meeting space.', is_active: true, created_at: now, updated_at: now },
    { _id: IDS.hallPreviewTheatre, name: 'Preview theatre in Media Block', location: 'Media Block', capacity: 100, facilities: ['Projector', 'Audio System', 'Air Conditioning'], availability_status: 'available', description: 'Theatre for film previews and media screenings.', is_active: true, created_at: now, updated_at: now },
    { _id: IDS.hallIndoorStadium, name: 'Indoor Stadium', location: 'Central Campus', capacity: 1000, facilities: ['Stage', 'Audio System', 'Wi-Fi'], availability_status: 'available', description: 'Indoor venue for sports and large campus events.', is_active: true, created_at: now, updated_at: now },
  ];

  const classrooms = [
    { _id: 'demo-room-cs-201', room_code: 'CS-201', name: 'Collaborative Learning Room', room_type: 'classroom', building: 'IT Block', department_id: IDS.departmentCs, floor: 2, capacity: 60, facilities: ['Wi-Fi', 'Smart Board', 'Air Conditioning'], description: 'Flexible BSc Computer Science with Cognitive Systems classroom with hybrid teaching equipment.', availability_status: 'available', availability_note: '', is_active: true, created_at: now, updated_at: now },
    { _id: 'demo-room-cs-lab-02', room_code: 'CS-LAB-02', name: 'Software Systems Laboratory', room_type: 'laboratory', building: 'IT Block', department_id: IDS.departmentCs, floor: 3, capacity: 40, facilities: ['Wi-Fi', 'Computers', 'Projector', 'Air Conditioning'], description: 'Teaching laboratory with 40 workstations.', availability_status: 'occupied', availability_note: 'Scheduled lab session until 1:00 PM.', is_active: true, created_at: now, updated_at: now },
    { _id: 'demo-room-bcom-301', room_code: 'BCOM-301', name: 'Commerce Learning Laboratory', room_type: 'laboratory', building: 'Autonomous Block', floor: 3, capacity: 32, facilities: ['Computers', 'Projector', 'CCTV'], description: 'Practical laboratory for commerce and business studies.', availability_status: 'available', availability_note: '', is_active: true, created_at: now, updated_at: now },
    { _id: 'demo-room-gb-204', room_code: 'GB-204', name: 'Seminar Room 204', room_type: 'seminar_hall', building: 'GB Block', floor: 2, capacity: 80, facilities: ['Wi-Fi', 'Projector', 'Audio System'], description: 'Small group seminar space.', availability_status: 'maintenance', availability_note: 'Projector service scheduled this afternoon.', is_active: true, created_at: now, updated_at: now },
  ];

  const complaint = (id, code, title, category, status, submitter, assignedTo, priority, ageDays, more = {}) => ({
    _id: id, code, title, category, status, submitted_by: submitter, assigned_to: assignedTo ?? null,
    department_id: submitter === IDS.studentBcom ? IDS.departmentBcom : IDS.departmentCs,
    academic_department_id: submitter === IDS.studentBcom ? IDS.departmentBcom : IDS.departmentCs,
    description: more.description ?? title,
    location: more.location ?? 'IT Block, 2nd Floor',
    priority,
    submitted_date: daysAgo(ageDays),
    created_at: daysAgo(ageDays),
    updated_at: daysAgo(Math.max(0, ageDays - 1)),
    has_image: false,
    upvotes: more.upvotes ?? 0,
    complaint_history: more.history ?? [{ id: `${id}-created`, created_at: daysAgo(ageDays), actor_id: submitter, action: 'Complaint submitted', remark: 'Awaiting department review' }],
    ...(more.fields ?? {}),
  });

  const complaints = [
    complaint(IDS.complaintPending, 'CMP-DEMO-001', 'Wi-Fi disconnects in BSc Computer Science with Cognitive Systems classrooms', 'Wi-Fi', 'Pending', IDS.student, null, 'Medium', 1, { description: 'The campus network drops repeatedly during afternoon classes in room CS-201.', location: 'IT Block, 2nd Floor', upvotes: 4 }),
    complaint(IDS.complaintVerified, 'CMP-DEMO-002', 'Projector image is out of focus', 'Classroom', 'Verified', IDS.student, null, 'Low', 4, { history: [{ id: 'demo-hist-projector-1', created_at: daysAgo(4), actor_id: IDS.student, action: 'Complaint submitted', remark: 'Awaiting department review' }, { id: 'demo-hist-projector-2', created_at: daysAgo(3), actor_id: IDS.hodCs, action: 'Complaint verified', remark: 'Approved for assignment' }] }),
    complaint(IDS.complaintAssigned, 'CMP-DEMO-003', 'Drinking water tap needs attention', 'Drinking Water', 'Assigned', IDS.student, IDS.maintenance, 'Medium', 5, { location: 'Garden Block, 1st Floor', fields: { verified: true } }),
    complaint(IDS.complaintInProgress, 'CMP-DEMO-004', 'Laboratory light above station 12 is flickering', 'Electricity', 'In Progress', IDS.studentBcom, IDS.maintenanceBcom, 'High', 3, { location: 'Bcom-301', fields: { verified: true, ai_summary: 'A flickering lab light needs an electrical inspection.', ai_priority: 'High', ai_priority_reason: 'Intermittent lighting affects safe laboratory work.' } }),
    complaint(IDS.complaintPendingVerification, 'CMP-DEMO-005', 'Classroom fan repair requires confirmation', 'Infrastructure', 'Pending Verification', IDS.student, IDS.maintenance, 'Medium', 2, { description: 'The fan in room CS-201 was repaired. Please confirm that it is operating normally.', fields: { verified: true, resolution_summary: 'Capacitor replaced and fan tested at all speeds.' }, history: [{ id: 'demo-hist-fan-1', created_at: daysAgo(2), actor_id: IDS.student, action: 'Complaint submitted', remark: 'Awaiting department review' }, { id: 'demo-hist-fan-2', created_at: daysAgo(2, 14), actor_id: IDS.hodCs, action: 'Complaint verified', remark: 'Assigned to maintenance' }, { id: 'demo-hist-fan-3', created_at: daysAgo(1, 11), actor_id: IDS.maintenance, action: 'Resolution submitted', remark: 'Capacitor replaced and fan tested at all speeds.' }] }),
    complaint(IDS.complaintResolved, 'CMP-DEMO-006', 'Washroom hand dryer not working', 'Infrastructure', 'Resolved', IDS.student, IDS.maintenance, 'Low', 10, { location: 'GB Block, Ground Floor', fields: { verified: true, resolved_at: daysAgo(7), resolution_summary: 'Replaced the faulty dryer switch and completed a safety check.' } }),
    complaint('demo-complaint-bcom-projector', 'CMP-DEMO-007', 'Projector cable is loose in Bcom-301', 'Classroom', 'Pending', IDS.studentBcom, null, 'High', 0, { location: 'Bcom-301' }),
  ];

  const latecomerRecords = [
    { _id: 'demo-late-001', student_id: IDS.student, department_id: IDS.departmentCs, arrival_at: daysAgo(14, 9), reason: 'Bus delay', id_card_status: 'returned', id_card_collected_at: daysAgo(14, 9), id_card_returned_at: daysAgo(14, 12), recorded_by: IDS.security, remarks: 'First recorded late arrival.', created_at: daysAgo(14, 9), updated_at: daysAgo(14, 12) },
    { _id: 'demo-late-002', student_id: IDS.student, department_id: IDS.departmentCs, arrival_at: daysAgo(6, 9), reason: 'Heavy traffic', id_card_status: 'collected', id_card_collected_at: daysAgo(6, 9), recorded_by: IDS.security, remarks: 'Repeat late arrival. ID card is available at security.', created_at: daysAgo(6, 9), updated_at: daysAgo(6, 9) },
    { _id: 'demo-late-003', student_id: IDS.student, department_id: IDS.departmentCs, arrival_at: daysAgo(2, 9), reason: 'Transport delay', id_card_status: 'returned', id_card_collected_at: daysAgo(2, 9), id_card_returned_at: daysAgo(2, 13), recorded_by: IDS.security, remarks: 'Third arrival in the sample reporting period.', created_at: daysAgo(2, 9), updated_at: daysAgo(2, 13) },
    { _id: 'demo-late-004', student_id: IDS.studentBcom, department_id: IDS.departmentBcom, arrival_at: daysAgo(3, 9), reason: 'Medical appointment', id_card_status: 'returned', id_card_collected_at: daysAgo(3, 9), id_card_returned_at: daysAgo(3, 11), recorded_by: IDS.security, created_at: daysAgo(3, 9), updated_at: daysAgo(3, 11) },
  ];

  const gatePassRequests = [
    { _id: 'demo-gate-pending', student_id: IDS.student, department_id: IDS.departmentCs, reason: 'Family appointment', destination: 'T. Nagar', departure_at: campusTime(2, 14), expected_return_at: campusTime(2, 18), status: 'pending', created_at: daysAgo(0, 8), updated_at: now },
    { _id: 'demo-gate-approved', student_id: IDS.studentBcom, department_id: IDS.departmentBcom, reason: 'Medical appointment', destination: 'Adyar Clinic', departure_at: campusTime(1, 11), expected_return_at: campusTime(1, 15), status: 'approved', reviewed_by: IDS.hodBcom, reviewed_at: daysAgo(0, 8), review_comment: 'Approved by the department.', created_at: daysAgo(1, 8), updated_at: daysAgo(0, 8) },
    { _id: 'demo-gate-completed', student_id: IDS.student, department_id: IDS.departmentCs, reason: 'Document collection', destination: 'Mylapore', departure_at: campusTime(-2, 10), expected_return_at: campusTime(-2, 13), status: 'completed', reviewed_by: IDS.hodCs, reviewed_at: daysAgo(3, 9), exit_verified_at: campusTime(-2, 10, 6), return_verified_at: campusTime(-2, 12, 42), created_at: daysAgo(3, 8), updated_at: campusTime(-2, 12, 42) },
  ];

  const gatePassVerifications = [
    { _id: 'demo-gate-verification-exit', request_id: 'demo-gate-completed', verified_by: IDS.security, action: 'exit', verification_method: 'qr', verified_at: campusTime(-2, 10, 6), created_at: campusTime(-2, 10, 6) },
    { _id: 'demo-gate-verification-return', request_id: 'demo-gate-completed', verified_by: IDS.security, action: 'return', verification_method: 'qr', verified_at: campusTime(-2, 12, 42), created_at: campusTime(-2, 12, 42) },
  ];

  const hallBookings = [
    { _id: 'demo-booking-pending', hall_id: IDS.hallSeminar, requested_by: IDS.student, event_title: 'BSc Computer Science with Cognitive Systems peer mentoring session', event_name: 'BSc Computer Science with Cognitive Systems peer mentoring session', purpose: 'Peer mentoring session', booking_date: dateOnly(3), start_time: '09:00', end_time: '11:00', participants: 72, capacity: 120, status: 'pending', department_id: IDS.departmentCs, created_at: daysAgo(0, 9), updated_at: now },
    { _id: 'demo-booking-approved', hall_id: IDS.hallAuditorium, requested_by: IDS.staff, event_title: 'Department project presentations', event_name: 'Department project presentations', purpose: 'Student project presentations', booking_date: dateOnly(5), start_time: '10:00', end_time: '12:00', participants: 260, capacity: 500, status: 'approved', department_id: IDS.departmentCs, reviewed_by: IDS.campusAdmin, reviewed_at: daysAgo(1), review_comment: 'Approved. Please coordinate AV setup with campus operations.', created_at: daysAgo(2), updated_at: daysAgo(1) },
    { _id: 'demo-booking-rejected', hall_id: IDS.hallSeminar, requested_by: IDS.studentBcom, event_title: 'Bcom study group', event_name: 'Bcom study group', purpose: 'Study group session', booking_date: dateOnly(7), start_time: '13:00', end_time: '15:00', participants: 34, capacity: 120, status: 'rejected', department_id: IDS.departmentBcom, reviewed_by: IDS.hodBcom, reviewed_at: daysAgo(1), review_comment: 'Please resubmit with a faculty contact for room access.', created_at: daysAgo(2), updated_at: daysAgo(1) },
  ];

  const event = (id, title, dateOffset, start, end, status, approval, more = {}) => ({
    _id: id, title, category: more.category ?? 'Technical', description: more.description ?? title,
    event_date: dateOnly(dateOffset), start_time: start, end_time: end, venue_id: more.venue ?? IDS.hallAuditorium,
    capacity: more.capacity ?? 180, created_by: more.createdBy ?? IDS.coordinator, department_id: IDS.departmentCs,
    status, approval_status: approval, hod_approval_status: more.hodStatus ?? 'approved',
    campus_approval_status: more.campusStatus ?? (status === 'approved' ? 'approved' : 'pending'),
    published: status === 'approved', ...(status === 'approved' ? { published_at: daysAgo(1) } : {}),
    registration_type: more.registrationType ?? 'individual', min_team_size: more.minTeamSize ?? 1,
    max_team_size: more.maxTeamSize ?? 1, objectives: more.objectives ?? [],
    announcement: more.announcement ?? '', created_at: daysAgo(status === 'approved' ? 5 : 1), updated_at: now,
  });

  const events = [
    event(IDS.eventPast, 'Design for Community Day', -4, '10:00', '13:00', 'approved', 'approved', { category: 'Cultural', venue: IDS.hallSeminar, capacity: 100, registrationType: 'team', minTeamSize: 2, maxTeamSize: 4, createdBy: IDS.coordinator }),
    event(IDS.eventPublished, 'Innovation and Design Showcase', 8, '10:00', '15:00', 'approved', 'approved', { description: 'Student teams present practical technology and design projects to the campus community.', objectives: ['Present student projects', 'Connect students with faculty mentors'], announcement: 'Registration is open to all students.' }),
    event(IDS.eventPendingHod, 'Digital Safety for Everyone', 12, '11:00', '12:30', 'pending_hod', 'pending', { category: 'Workshop', venue: IDS.hallSeminar, capacity: 90, hodStatus: 'pending', campusStatus: 'pending', description: 'A student-led workshop on safer online habits.', createdBy: IDS.coordinator }),
    event(IDS.eventPendingAdmin, 'Undergraduate Research Forum', 15, '09:30', '12:30', 'pending_admin', 'pending', { category: 'Seminar', capacity: 240, hodStatus: 'approved', campusStatus: 'pending', description: 'Research presentations from BSc Computer Science with Cognitive Systems and BCom students.' }),
  ];

  const eventApprovals = [
    { _id: 'demo-approval-design-hod', event_id: IDS.eventPast, approval_level: 'hod', reviewer_id: IDS.hodCs, decision: 'approved', comments: 'Department event approved.', reviewed_at: daysAgo(7), created_at: daysAgo(7) },
    { _id: 'demo-approval-design-campus', event_id: IDS.eventPast, approval_level: 'campus_admin', reviewer_id: IDS.campusAdmin, decision: 'approved', comments: 'Venue and schedule confirmed.', reviewed_at: daysAgo(6), created_at: daysAgo(6) },
    { _id: 'demo-approval-showcase-hod', event_id: IDS.eventPublished, approval_level: 'hod', reviewer_id: IDS.hodCs, decision: 'approved', comments: 'Approved for campus review.', reviewed_at: daysAgo(4), created_at: daysAgo(4) },
    { _id: 'demo-approval-showcase-campus', event_id: IDS.eventPublished, approval_level: 'campus_admin', reviewer_id: IDS.campusAdmin, decision: 'approved', comments: 'Published to student registration.', reviewed_at: daysAgo(3), created_at: daysAgo(3) },
    { _id: 'demo-approval-research-hod', event_id: IDS.eventPendingAdmin, approval_level: 'hod', reviewer_id: IDS.hodCs, decision: 'approved', comments: 'Forwarded for campus approval.', reviewed_at: daysAgo(1), created_at: daysAgo(1) },
  ];

  const eventRegistrations = [
    { _id: 'demo-registration-design-cs', event_id: IDS.eventPast, student_id: IDS.student, status: 'attended', registered_at: daysAgo(12), attendance_status: 'present', attended_at: daysAgo(4), marked_by: IDS.coordinator, team_id: 'demo-team-design-spark' },
    { _id: 'demo-registration-design-bcom', event_id: IDS.eventPast, student_id: IDS.studentBcom, status: 'attended', registered_at: daysAgo(11), attendance_status: 'present', attended_at: daysAgo(4), marked_by: IDS.coordinator, team_id: 'demo-team-design-spark' },
    { _id: 'demo-registration-showcase-cs', event_id: IDS.eventPublished, student_id: IDS.student, status: 'registered', registered_at: daysAgo(1), attendance_status: 'registered' },
    { _id: 'demo-registration-showcase-bcom', event_id: IDS.eventPublished, student_id: IDS.studentBcom, status: 'registered', registered_at: now, attendance_status: 'registered' },
  ].map((record) => ({ ...record, created_at: record.registered_at, updated_at: now }));

  const eventTeamMembers = [
    { _id: 'demo-team-design-spark', event_id: IDS.eventPast, team_name: 'Spark Studio', created_by: IDS.student, leader_id: IDS.student, member_ids: [IDS.student, IDS.studentBcom], created_at: daysAgo(10), updated_at: now },
  ];

  const eventFeedback = [
    { _id: 'demo-feedback-design-cs', event_id: IDS.eventPast, student_id: IDS.student, rating: 5, comments: 'Well organized and inspiring student projects.', submitted_at: daysAgo(3), created_at: daysAgo(3), updated_at: daysAgo(3) },
    { _id: 'demo-feedback-design-bcom', event_id: IDS.eventPast, student_id: IDS.studentBcom, rating: 4, comments: 'Great event. A longer Q and A would be useful next time.', submitted_at: daysAgo(3), created_at: daysAgo(3), updated_at: daysAgo(3) },
  ];

  const resolutionVerifications = [
    { _id: 'demo-resolution-fan', complaint_id: IDS.complaintPendingVerification, submitted_by: IDS.student, assigned_to: IDS.maintenance, department_id: IDS.departmentCs, decision: 'pending', resolution_summary: 'Capacitor replaced and fan tested at all speeds.', created_at: daysAgo(1) },
  ];

  const eventNotifications = [
    { _id: 'demo-notification-showcase', user_id: IDS.student, event_id: IDS.eventPublished, title: 'Registration is open', message: 'Registration is open for the Innovation and Design Showcase.', is_read: false, created_at: daysAgo(1) },
    { _id: 'demo-notification-gate', user_id: IDS.student, title: 'Gate pass update', message: 'Your family appointment request is awaiting department review.', is_read: false, created_at: now },
    { _id: 'demo-notification-approved', user_id: IDS.studentBcom, title: 'Gate pass approved', message: 'Your medical appointment request has been approved. Generate a fresh QR before leaving.', is_read: true, read_at: now, created_at: daysAgo(0, 8) },
  ];

  return {
    users,
    collections: {
      departments,
      campus_halls: campusHalls,
      classrooms,
      complaints,
      latecomer_records: latecomerRecords,
      gate_pass_requests: gatePassRequests,
      gate_pass_verifications: gatePassVerifications,
      hall_bookings: hallBookings,
      events,
      event_approvals: eventApprovals,
      event_registrations: eventRegistrations,
      event_team_members: eventTeamMembers,
      event_feedback: eventFeedback,
      resolution_verifications: resolutionVerifications,
      event_notifications: eventNotifications,
    },
  };
}

function assertReferences(seed) {
  const users = new Set(seed.users.map((user) => user._id));
  const collections = seed.collections;
  const departments = new Set(collections.departments.map((item) => item._id));
  const halls = new Set(collections.campus_halls.map((item) => item._id));
  const events = new Set(collections.events.map((item) => item._id));
  const complaints = new Set(collections.complaints.map((item) => item._id));
  const gatePasses = new Set(collections.gate_pass_requests.map((item) => item._id));
  const check = (label, value, set) => assert.ok(set.has(value), `${label} refers to missing seed record ${value}`);

  for (const user of seed.users) if (user.department_id) check('user.department_id', user.department_id, departments);
  for (const item of collections.departments) check('department.hod_id', item.hod_id, users);
  for (const item of collections.complaints) {
    check('complaint.submitted_by', item.submitted_by, users);
    check('complaint.department_id', item.department_id, departments);
    if (item.assigned_to) check('complaint.assigned_to', item.assigned_to, users);
  }
  for (const item of collections.latecomer_records) {
    check('latecomer.student_id', item.student_id, users);
    check('latecomer.department_id', item.department_id, departments);
    check('latecomer.recorded_by', item.recorded_by, users);
  }
  for (const item of collections.gate_pass_requests) {
    check('gate_pass.student_id', item.student_id, users);
    check('gate_pass.department_id', item.department_id, departments);
  }
  for (const item of collections.gate_pass_verifications) {
    check('gate_pass_verification.request_id', item.request_id, gatePasses);
    check('gate_pass_verification.verified_by', item.verified_by, users);
  }
  for (const item of collections.hall_bookings) {
    check('hall_booking.hall_id', item.hall_id, halls);
    check('hall_booking.requested_by', item.requested_by, users);
    check('hall_booking.department_id', item.department_id, departments);
  }
  for (const item of collections.events) {
    check('event.venue_id', item.venue_id, halls);
    check('event.created_by', item.created_by, users);
    check('event.department_id', item.department_id, departments);
  }
  for (const item of collections.event_approvals) {
    check('event_approval.event_id', item.event_id, events);
    check('event_approval.reviewer_id', item.reviewer_id, users);
  }
  for (const item of collections.event_registrations) {
    check('event_registration.event_id', item.event_id, events);
    check('event_registration.student_id', item.student_id, users);
  }
  for (const item of collections.event_feedback) {
    check('event_feedback.event_id', item.event_id, events);
    check('event_feedback.student_id', item.student_id, users);
  }
  for (const item of collections.resolution_verifications) {
    check('resolution_verification.complaint_id', item.complaint_id, complaints);
    check('resolution_verification.submitted_by', item.submitted_by, users);
    check('resolution_verification.assigned_to', item.assigned_to, users);
  }
  for (const item of collections.event_notifications) check('event_notification.user_id', item.user_id, users);
}

async function validateSeed(seed) {
  assertReferences(seed);
  for (const document of seed.users) await new User(document).validate();
  for (const [collection, documents] of Object.entries(seed.collections)) {
    const Model = modelFor(collection);
    for (const document of documents) await new Model(document).validate();
  }
}

function writeOperations(documents) {
  return documents.map(({ _id, ...fields }) => ({
    updateOne: { filter: { _id }, update: { $set: fields }, upsert: true },
  }));
}

async function checkUniqueConflicts(Model, documents, fields, label) {
  for (const document of documents) {
    const uniqueFilter = Object.fromEntries(fields.map((field) => [field, document[field]]));
    const conflict = await Model.findOne({ ...uniqueFilter, _id: { $ne: document._id } }).select('_id').lean();
    if (conflict) throw new Error(`${label} conflicts with existing record ${conflict._id}. The seed has not written any records.`);
  }
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const demoPassword = process.env.DEMO_PASSWORD;
  if (!checkOnly && !demoPassword) throw new Error('Set DEMO_PASSWORD before seeding. Use at least 8 characters and keep it private.');
  if (demoPassword && demoPassword.length < 8) throw new Error('DEMO_PASSWORD must contain at least 8 characters.');
  if (!checkOnly && !process.env.MONGODB_URI) throw new Error('MONGODB_URI is required. Configure server/.env before seeding.');
  if (!checkOnly && process.env.NODE_ENV === 'production') throw new Error('The demo seeder refuses to run when NODE_ENV=production.');

  const passwordHash = checkOnly ? 'offline-schema-check-only' : await bcrypt.hash(demoPassword, 8);
  const seed = buildSeed(passwordHash);
  await validateSeed(seed);

  if (checkOnly) {
    const recordCount = Object.values(seed.collections).reduce((count, documents) => count + documents.length, 0);
    console.log(`Seed schema check passed: ${seed.users.length} accounts and ${recordCount} operational records across ${Object.keys(seed.collections).length} collections.`);
    return;
  }

  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const userIds = seed.users.map((user) => user._id);
    const userEmails = seed.users.map((user) => user.email);
    const accountConflict = await User.find({ email: { $in: userEmails }, _id: { $nin: userIds } }).select('_id email').lean();
    if (accountConflict.length) {
      throw new Error(`Demo email ${accountConflict[0].email} is already used by another account. No demo records were written.`);
    }

    await User.init();
    const uniqueChecks = [
      ['departments', ['code']],
      ['campus_halls', ['name']],
      ['classrooms', ['room_code']],
      ['complaints', ['code']],
      ['event_registrations', ['event_id', 'student_id']],
    ];
    for (const [collection, fields] of uniqueChecks) {
      const Model = modelFor(collection);
      await Model.init();
      await checkUniqueConflicts(Model, seed.collections[collection], fields, collection);
    }
    for (const collection of Object.keys(seed.collections)) await modelFor(collection).init();

    await User.bulkWrite(writeOperations(seed.users), { ordered: true });
    for (const [collection, documents] of Object.entries(seed.collections)) {
      await modelFor(collection).bulkWrite(writeOperations(documents), { ordered: true });
    }

    const recordCount = Object.values(seed.collections).reduce((count, documents) => count + documents.length, 0);
    console.log(`Seeded ${seed.users.length} demo accounts and ${recordCount} records. All demo accounts use the DEMO_PASSWORD value.`);
    console.log('Seed is repeatable: it updates only the records with the stable demo-* IDs.');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(async (error) => {
  console.error(`Demo seed failed: ${error.message}`);
  if (mongoose.connection.readyState) await mongoose.disconnect();
  process.exitCode = 1;
});
