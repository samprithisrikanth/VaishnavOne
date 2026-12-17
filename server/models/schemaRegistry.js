import mongoose from 'mongoose';

const { Mixed } = mongoose.Schema.Types;
const str = { type: String };
const num = { type: Number };
const bool = { type: Boolean };
const mixed = { type: Mixed };
const strings = { type: [String], default: undefined };
const mixedArray = { type: [Mixed], default: undefined };
const optionalText = (name) => ({ [name]: str });

// Dates are stored as ISO-8601 strings across the API. This keeps all
// timestamps consistent with the frontend and supports predictable sorting.
const timeFields = ['created_at', 'updated_at'];
const common = Object.fromEntries(timeFields.map((name) => [name, str]));

function fields({ text = [], number = [], flag = [], array = [], object = [], custom = {} }) {
  const result = { ...common };
  for (const name of text) result[name] = str;
  for (const name of number) result[name] = num;
  for (const name of flag) result[name] = bool;
  for (const name of array) result[name] = strings;
  for (const name of object) result[name] = mixedArray;
  Object.assign(result, custom);
  return result;
}

export const collectionDefinitions = {
  official_information: {
    fields: fields({ text: ['title', 'message', 'audience', 'department_id', 'created_by', 'author_name', 'author_role', 'status', 'published_at'] }),
    indexes: [{ fields: { status: 1, published_at: -1 } }, { fields: { department_id: 1, published_at: -1 } }],
  },
  departments: {
    fields: fields({ text: ['name', 'code', 'description', 'hod_id', 'head_of_department', 'email'], flag: ['is_active'], indexes: [] }),
    indexes: [{ fields: { code: 1 }, options: { unique: true, sparse: true } }],
  },
  academic_departments: {
    fields: fields({ text: ['name', 'code', 'department_id', 'hod_id', 'description'], flag: ['is_active'] }),
    indexes: [{ fields: { code: 1 }, options: { unique: true, sparse: true } }],
  },
  classrooms: {
    fields: fields({ text: ['room_code', 'name', 'room_type', 'building', 'availability_status', 'availability_note', 'description', 'remarks', 'location'], number: ['capacity', 'floor'], flag: ['is_active'], array: ['facilities'] }),
    indexes: [{ fields: { room_code: 1 }, options: { unique: true, sparse: true } }],
  },
  campus_halls: {
    fields: fields({ text: ['name', 'location', 'availability_status', 'description'], number: ['capacity'], flag: ['is_active'], array: ['facilities'] }),
    indexes: [{ fields: { name: 1 }, options: { unique: true, sparse: true } }],
  },
  complaints: {
    fields: fields({
      text: ['code', 'title', 'description', 'category', 'location', 'priority', 'status', 'submitted_by', 'submitted_date', 'department_id', 'academic_department_id', 'assigned_to', 'resolved_at', 'resolution_summary', 'ai_summary', 'ai_priority_reason', 'ai_priority', 'similarity_group', 'similarity_status', 'similarity_reason', 'review_remark', 'reviewed_by', 'reviewed_at', 'rejection_reason'],
      number: ['upvotes'], flag: ['has_image', 'verified'], object: ['complaint_history', 'history'],
      custom: { attachments: mixedArray },
    }),
    indexes: [
      { fields: { code: 1 }, options: { unique: true, sparse: true } },
      { fields: { submitted_by: 1, created_at: -1 } },
      { fields: { department_id: 1, status: 1, created_at: -1 } },
      { fields: { assigned_to: 1, status: 1 } },
    ],
  },
  anonymous_feedback: {
    fields: fields({ text: ['category', 'target', 'message'] }),
    indexes: [{ fields: { created_at: -1 } }],
  },
  student_suggestions: {
    fields: fields({ text: ['title', 'category', 'suggestion', 'submitted_by', 'department_id', 'status', 'reviewed_by', 'review_comment'] }),
    indexes: [{ fields: { submitted_by: 1, created_at: -1 } }, { fields: { department_id: 1, created_at: -1 } }],
  },
  complaint_attachments: {
    fields: fields({ text: ['complaint_id', 'uploaded_by', 'file_name', 'storage_path', 'mime_type', 'public_url', 'file_url'], number: ['size_bytes'] }),
    indexes: [{ fields: { complaint_id: 1, created_at: -1 } }],
  },
  resolution_verifications: {
    fields: fields({ text: ['complaint_id', 'submitted_by', 'assigned_to', 'department_id', 'decision', 'resolution_summary', 'verification_remark', 'verified_by', 'verified_at'] }),
    indexes: [{ fields: { complaint_id: 1, decision: 1 } }],
  },
  latecomer_records: {
    fields: fields({ text: ['student_id', 'department_id', 'arrival_at', 'reason', 'id_card_status', 'id_card_collected_at', 'id_card_received_by_hod_at', 'id_card_returned_at', 'recorded_by', 'remarks', 'notes', 'status'] }),
    indexes: [{ fields: { student_id: 1, arrival_at: -1 } }, { fields: { department_id: 1, arrival_at: -1 } }],
  },
  gate_pass_requests: {
    fields: fields({ text: ['student_id', 'department_id', 'reason', 'destination', 'departure_at', 'expected_return_at', 'status', 'reviewed_by', 'reviewed_at', 'review_comment', 'entry_verified_at', 'exit_verified_at', 'return_verified_at', 'qr_token_hash', 'qr_token_expires_at'] }),
    indexes: [{ fields: { student_id: 1, created_at: -1 } }, { fields: { department_id: 1, status: 1 } }, { fields: { qr_token_hash: 1 }, options: { sparse: true } }],
  },
  gate_pass_verifications: {
    fields: fields({ text: ['request_id', 'verified_by', 'action', 'verification_method', 'verification_note', 'verified_at'], number: ['latitude', 'longitude'] }),
    indexes: [{ fields: { request_id: 1, verified_at: 1 } }],
  },
  hall_bookings: {
    fields: fields({ text: ['hall_id', 'requested_by', 'event_title', 'event_name', 'chief_guest', 'purpose', 'booking_date', 'date', 'start_time', 'end_time', 'status', 'reviewed_by', 'reviewed_at', 'review_comment', 'department_id'], number: ['participants', 'capacity'] }),
    indexes: [{ fields: { hall_id: 1, booking_date: 1, status: 1, start_time: 1, end_time: 1 } }, { fields: { requested_by: 1, created_at: -1 } }],
  },
  events: {
    fields: fields({
      text: ['title', 'category', 'description', 'chief_guest', 'event_date', 'start_time', 'end_time', 'venue_id', 'created_by', 'department_id', 'status', 'approval_status', 'hod_approval_status', 'campus_approval_status', 'published_at', 'registration_type', 'announcement'],
      number: ['capacity', 'min_team_size', 'max_team_size'], flag: ['published'], array: ['objectives'],
    }),
    indexes: [{ fields: { status: 1, event_date: 1 } }, { fields: { department_id: 1, status: 1 } }],
  },
  event_approvals: {
    fields: fields({ text: ['event_id', 'approval_level', 'reviewer_id', 'decision', 'comments', 'reviewed_at'] }),
    indexes: [{ fields: { event_id: 1, approval_level: 1, reviewed_at: -1 } }],
  },
  event_registrations: {
    fields: fields({ text: ['event_id', 'student_id', 'status', 'registered_at', 'team_id', 'team_name', 'attendance_status', 'attended_at', 'marked_by', 'attendance_token_hash', 'attendance_token_expires_at'] }),
    indexes: [{ fields: { event_id: 1, student_id: 1 }, options: { unique: true } }, { fields: { attendance_token_hash: 1 }, options: { sparse: true } }],
  },
  event_team_members: {
    fields: fields({ text: ['event_id', 'team_name', 'created_by', 'leader_id', 'join_code'], array: ['member_ids'] }),
    indexes: [{ fields: { event_id: 1, team_name: 1 } }, { fields: { join_code: 1 }, options: { unique: true, sparse: true } }],
  },
  event_feedback: {
    fields: fields({ text: ['event_id', 'student_id', 'comments', 'submitted_at'], number: ['rating'] }),
    indexes: [{ fields: { event_id: 1, student_id: 1 }, options: { unique: true } }],
  },
  event_notifications: {
    fields: fields({ text: ['user_id', 'event_id', 'title', 'message', 'read_at'], flag: ['is_read'] }),
    indexes: [{ fields: { user_id: 1, is_read: 1, created_at: -1 } }],
  },
  academic_attendance_sessions: {
    fields: fields({ text: ['course', 'session_date', 'department_id', 'department_name', 'academic_program', 'academic_year', 'section', 'marked_by', 'marked_by_name'], object: ['records'] }),
    indexes: [{ fields: { department_id: 1, session_date: -1 } }, { fields: { department_id: 1, academic_year: 1, section: 1, session_date: -1 } }],
  },
  academic_timetables: {
    fields: fields({ text: ['course', 'weekday', 'start_time', 'end_time', 'venue', 'department_id', 'department_name', 'academic_program', 'academic_year', 'section', 'created_by', 'created_by_name', 'status'], number: ['day_order', 'period_start', 'period_end'] }),
    indexes: [{ fields: { department_id: 1, academic_year: 1, section: 1, day_order: 1, period_start: 1 } }],
  },
  academic_exams: {
    fields: fields({ text: ['title', 'course', 'exam_type', 'exam_date', 'start_time', 'end_time', 'venue', 'department_id', 'department_name', 'academic_program', 'academic_year', 'section', 'created_by', 'created_by_name', 'status'] }),
    indexes: [{ fields: { department_id: 1, academic_year: 1, section: 1, exam_date: 1 } }],
  },
  academic_assignments: {
    fields: fields({ text: ['title', 'course', 'description', 'due_at', 'resource_url', 'drive_folder_url', 'submission_method', 'question_paper_path', 'question_paper_name', 'question_paper_type', 'department_id', 'department_name', 'academic_program', 'academic_year', 'section', 'created_by', 'created_by_name', 'status', 'deleted_at'], object: ['question_items'] }),
    indexes: [{ fields: { department_id: 1, academic_year: 1, section: 1, due_at: 1 } }],
  },
  academic_assignment_submissions: {
    fields: fields({ text: ['assignment_id', 'student_id', 'student_name', 'student_email', 'department_id', 'status', 'submitted_at'], object: ['attachments'] }),
    indexes: [{ fields: { assignment_id: 1, student_id: 1 }, options: { unique: true } }, { fields: { department_id: 1, submitted_at: -1 } }],
  },
  library_books: {
    fields: fields({ text: ['title', 'author', 'isbn', 'category', 'publisher', 'shelf_location', 'description', 'image_path', 'image_url', 'source_url', 'status', 'created_by', 'updated_by'], flag: ['is_demo'], number: ['publication_year', 'total_copies', 'available_copies'] }),
    indexes: [{ fields: { title: 'text', author: 'text', isbn: 'text', category: 'text' } }, { fields: { isbn: 1 }, options: { unique: true, sparse: true } }],
  },
  library_loans: {
    fields: fields({ text: ['book_id', 'book_title', 'borrower_id', 'borrower_name', 'register_number', 'department_id', 'status', 'requested_at', 'issued_at', 'due_at', 'returned_at', 'issued_by', 'issued_by_name', 'return_recorded_by', 'return_recorded_by_name', 'last_reminder_date', 'decision_note'] }),
    indexes: [{ fields: { borrower_id: 1, created_at: -1 } }, { fields: { department_id: 1, status: 1, created_at: -1 } }, { fields: { status: 1, due_at: 1 } }],
  },
  library_donations: {
    fields: fields({ text: ['title', 'author', 'isbn', 'category', 'publisher', 'donor_name', 'notes', 'status', 'submitted_by', 'submitted_by_name', 'reviewed_by', 'reviewed_by_name', 'reviewed_at', 'decision_note', 'book_id'], number: ['quantity'] }),
    indexes: [{ fields: { status: 1, created_at: -1 } }, { fields: { submitted_by: 1, created_at: -1 } }],
  },
  library_announcements: {
    fields: fields({ text: ['title', 'message', 'status', 'submitted_by', 'submitted_by_name', 'reviewed_by', 'reviewed_by_name', 'reviewed_at', 'decision_note'] }),
    indexes: [{ fields: { status: 1, created_at: -1 } }],
  },
  service_feedback: {
    fields: fields({ text: ['service', 'feedback_type', 'student_id', 'student_name', 'department_id', 'title', 'message', 'status', 'reviewed_by', 'reviewed_by_name', 'reviewed_at', 'staff_response'] }),
    indexes: [{ fields: { service: 1, created_at: -1 } }, { fields: { student_id: 1, service: 1, created_at: -1 } }, { fields: { status: 1, service: 1 } }],
  },
  medical_requests: {
    fields: fields({
      text: ['request_code', 'student_id', 'student_name', 'register_number', 'department_id', 'department_name', 'academic_year', 'section', 'reason', 'description', 'status', 'requested_at', 'staff_reviewed_by', 'staff_reviewer_name', 'staff_reviewed_at', 'staff_remarks', 'caretaker_reviewed_by', 'caretaker_reviewer_name', 'caretaker_reviewed_at', 'caretaker_remarks', 'entry_pass_issued_at', 'entry_pass_code_hash', 'entry_pass_code_expires_at', 'checked_in_at', 'checked_out_at'],
      number: ['entry_pass_code_attempts'],
      custom: { approval_history: mixedArray },
    }),
    indexes: [
      { fields: { request_code: 1 }, options: { unique: true } },
      { fields: { student_id: 1, created_at: -1 } },
      { fields: { department_id: 1, status: 1, created_at: -1 } },
      { fields: { status: 1, created_at: -1 } },
      { fields: { checked_in_at: -1 } },
    ],
  },
  medical_announcements: {
    fields: fields({
      text: ['title', 'description', 'category', 'event_date', 'event_time', 'venue', 'audience', 'created_by', 'status', 'approval_status', 'submitted_by_name', 'reviewed_by', 'reviewer_name', 'review_remarks', 'reviewed_at', 'updated_by'],
      array: ['department_ids'],
    }),
    indexes: [{ fields: { status: 1, event_date: 1 } }, { fields: { department_ids: 1, status: 1, event_date: 1 } }],
  },
  agent_runs: {
    fields: fields({ text: ['agent_name', 'task', 'status', 'triggered_by', 'input_summary', 'result_summary', 'started_at', 'completed_at', 'error'] }),
    indexes: [{ fields: { created_at: -1 } }],
  },
  agent_steps: {
    fields: fields({ text: ['run_id', 'step_name', 'status', 'output_summary'], number: ['step_order'] }),
    indexes: [{ fields: { run_id: 1, step_order: 1 } }],
  },
  representation_approvals: {
    fields: fields({ text: ['subject', 'requested_by', 'department_id', 'status', 'decision', 'reviewed_by', 'comments', 'remarks', 'reviewed_at'] }),
    indexes: [{ fields: { department_id: 1, status: 1 } }],
  },
  representation_dispatches: {
    fields: fields({ text: ['approval_id', 'authority_name', 'recipient_name', 'recipient_role', 'recipient_email', 'submission_method', 'reference_number', 'submission_note', 'dispatched_by', 'submitted_at', 'dispatched_at', 'dispatch_status', 'message'] }),
    indexes: [{ fields: { approval_id: 1, dispatched_at: -1 } }],
  },
  authority_responses: {
    fields: fields({ text: ['dispatch_id', 'authority_name', 'response_type', 'response_summary', 'authority_reference', 'action_taken', 'next_follow_up_at', 'response_date', 'recorded_by'], flag: ['follow_up_required'] }),
    indexes: [{ fields: { dispatch_id: 1, response_date: -1 } }],
  },
};
