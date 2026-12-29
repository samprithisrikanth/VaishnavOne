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
  scholarships: {
    fields: fields({ text: ['name','provider','source_url','source_key','fingerprint','application_url','deadline','description','status','created_by','reviewed_by','reviewed_at','review_remarks','published_at'], number: ['amount','income_max'], array: ['categories','courses','departments','years','documents'], object: ['history'] }),
    indexes: [{ fields: { source_key: 1 }, options: { unique: true } }, { fields: { fingerprint: 1 }, options: { unique: true } }, { fields: { status: 1, deadline: 1 } }],
  },
  scholarship_registrations: {
    fields: fields({ text: ['scholarship_id','scholarship_name','student_id','student_name','department_id','academic_year','status'], object: ['history'] }),
    indexes: [{ fields: { scholarship_id: 1, student_id: 1 }, options: { unique: true } }, { fields: { department_id: 1, scholarship_id: 1 } }],
  },
  scholarship_announcements: {
    fields: fields({ text: ['scholarship_id','department_id','sent_by','message'], array: ['student_ids'] }),
    indexes: [{ fields: { scholarship_id: 1, department_id: 1 }, options: { unique: true } }],
  },
  scholarship_reports: {
    fields: fields({ text: ['scholarship_id','department_id','submitted_by'], number: ['interested','registered','applied','completed'], object: ['history'] }),
    indexes: [{ fields: { scholarship_id: 1, department_id: 1 }, options: { unique: true } }],
  },
  mentor_meetings: {
    fields: fields({ text: ['mentor_id', 'mentor_name', 'department_id', 'academic_year', 'date', 'start_time', 'end_time', 'starts_at', 'ends_at', 'venue', 'agenda', 'status', 'reservation_token'], number: ['version'], array: ['student_ids'], object: ['attendees', 'responses', 'reschedule_requests', 'history', 'attendance'] }),
    indexes: [{ fields: { mentor_id: 1, starts_at: 1 } }, { fields: { student_ids: 1, starts_at: 1 } }, { fields: { status: 1, starts_at: 1 } }],
  },
  mentor_meeting_slots: {
    fields: fields({ text: ['participant_id', 'date'], object: ['reservations'] }),
  },
  mentor_counselling_notes: {
    fields: fields({ text: ['meeting_id', 'mentor_id', 'student_id', 'department_id', 'academic_year', 'note', 'follow_up_date', 'follow_up_status', 'completed_at'], array: ['categories'] }),
    indexes: [{ fields: { mentor_id: 1, student_id: 1, created_at: -1 } }, { fields: { department_id: 1, follow_up_status: 1, follow_up_date: 1 } }],
  },
  mentor_progress_audit: {
    fields: fields({ text: ['actor_id', 'actor_role', 'action', 'meeting_id', 'student_id', 'mentor_id', 'department_id', 'status', 'date'] }),
    indexes: [{ fields: { department_id: 1, created_at: -1 } }],
  },
  mentor_allocations: {
    fields: fields({ text: ['student_id', 'student_name', 'mentor_id', 'mentor_name', 'department_id', 'academic_year', 'status', 'updated_by'], number: ['slot'], object: ['history'] }),
    indexes: [{ fields: { student_id: 1 }, options: { unique: true } }, { fields: { mentor_id: 1, slot: 1 }, options: { unique: true } }, { fields: { department_id: 1, academic_year: 1 } }],
  },
  mentor_settings: {
    fields: fields({ text: ['key', 'distribution', 'updated_by'], number: ['max_mentees'] }),
    indexes: [{ fields: { key: 1 }, options: { unique: true } }],
  },
  leave_applications: {
    fields: fields({ text: ['applicant_id', 'applicant_name', 'applicant_email', 'applicant_role', 'department_id', 'academic_year', 'letter_from', 'letter_to', 'letter_subject', 'letter_date', 'leave_type', 'start_date', 'end_date', 'partial_day', 'reason', 'status', 'current_stage', 'document_path', 'document_name', 'document_mime_type', 'document_size', 'created_at', 'updated_at'], number: ['duration_days'], object: ['approval_history'] }),
    indexes: [{ fields: { applicant_id: 1, start_date: -1 } }, { fields: { department_id: 1, status: 1, current_stage: 1, start_date: -1 } }, { fields: { applicant_id: 1, start_date: 1, end_date: 1 } }],
  },
  leave_date_claims: {
    fields: fields({ text: ['applicant_id', 'date', 'leave_id'] }),
    indexes: [{ fields: { applicant_id: 1, date: 1 }, options: { unique: true } }, { fields: { leave_id: 1 } }],
  },
  leave_documents: {
    fields: fields({ text: ['uploaded_by', 'file_name', 'mime_type'], number: ['size_bytes'], custom: { content: { type: Buffer, required: true } } }),
    indexes: [{ fields: { uploaded_by: 1, created_at: -1 } }],
  },
  leave_types: {
    fields: fields({ text: ['name', 'code', 'applies_to', 'created_by', 'updated_by'], flag: ['is_active', 'requires_document', 'paid'] }),
    indexes: [{ fields: { code: 1 }, options: { unique: true } }],
  },
  leave_balances: {
    fields: fields({ text: ['staff_id', 'staff_name', 'department_id', 'leave_type', 'year', 'updated_by'], number: ['allocated', 'used', 'remaining'], object: ['history'] }),
    indexes: [{ fields: { staff_id: 1, leave_type: 1, year: 1 }, options: { unique: true } }, { fields: { department_id: 1, year: 1 } }],
  },
  official_information: {
    fields: fields({ text: ['title', 'message', 'audience', 'department_id', 'created_by', 'author_name', 'author_role', 'status', 'published_at'] }),
    indexes: [{ fields: { status: 1, published_at: -1 } }, { fields: { department_id: 1, published_at: -1 } }],
  },
  meeting_announcements: {
    fields: fields({ text: ['title', 'message', 'meeting_type', 'audience', 'department_id', 'department_name', 'recipient_id', 'recipient_name', 'event_date', 'event_time', 'venue', 'created_by', 'created_by_name'], array: ['recipient_ids', 'target_roles'] }),
    indexes: [{ fields: { created_at: -1 } }, { fields: { recipient_ids: 1, created_at: -1 } }, { fields: { department_id: 1, created_at: -1 } }],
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
    fields: fields({ text: ['room_code', 'name', 'room_type', 'building', 'department_id', 'availability_status', 'availability_note', 'description', 'remarks', 'location'], number: ['capacity', 'floor'], flag: ['is_active', 'isBookable'], array: ['facilities'] }),
    indexes: [{ fields: { room_code: 1 }, options: { unique: true, sparse: true } }],
  },
  classroom_allocations: {
    fields: fields({ text: ['classroom_id', 'department_id', 'department_name', 'academic_year', 'section', 'weekday', 'booking_date', 'start_time', 'end_time', 'status', 'created_by', 'requested_by', 'requester_name', 'updated_by', 'notes'], number: ['day_order', 'period_start', 'period_end'] }),
    indexes: [{ fields: { classroom_id: 1, weekday: 1, start_time: 1, end_time: 1, status: 1 } }, { fields: { department_id: 1, academic_year: 1, section: 1 } }],
  },
  classroom_change_requests: {
    fields: fields({ text: ['request_type', 'requested_by', 'requester_name', 'requester_role', 'department_id', 'classroom_id', 'requested_classroom_id', 'requested_date', 'weekday', 'start_time', 'end_time', 'reason', 'status', 'reviewed_by', 'reviewer_name', 'reviewed_at', 'review_comment'] }),
    indexes: [{ fields: { department_id: 1, status: 1, created_at: -1 } }, { fields: { requested_by: 1, created_at: -1 } }],
  },
  classroom_maintenance_requests: {
    fields: fields({ text: ['classroom_id', 'room_code', 'room_name', 'department_id', 'reported_by', 'reporter_name', 'reporter_role', 'issue_type', 'description', 'priority', 'status', 'assigned_to', 'resolution_note', 'resolved_by', 'resolved_at'] }),
    indexes: [{ fields: { department_id: 1, status: 1, created_at: -1 } }, { fields: { classroom_id: 1, status: 1 } }],
  },
  classroom_settings: {
    fields: fields({ text: ['setting_key', 'updated_by'], custom: { settings: mixed } }),
    indexes: [{ fields: { setting_key: 1 }, options: { unique: true } }],
  },
  classroom_audit_logs: {
    fields: fields({ text: ['actor_id', 'actor_name', 'actor_role', 'action', 'entity_type', 'entity_id', 'summary'], custom: { metadata: mixed } }),
    indexes: [{ fields: { created_at: -1 } }, { fields: { entity_type: 1, entity_id: 1, created_at: -1 } }],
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
  latecomer_settings: {
    fields: fields({ text: ['setting_key', 'updated_by'], number: ['weekly_threshold'] }),
    indexes: [{ fields: { setting_key: 1 }, options: { unique: true } }],
  },
  latecomer_parent_followups: {
    fields: fields({ text: ['student_id', 'department_id', 'department_name', 'week_start', 'student_name', 'message', 'contacted_by', 'contacted_by_name', 'contacted_at', 'meeting_completed_by', 'meeting_completed_by_name', 'meeting_completed_at'], number: ['late_arrivals'] }),
    indexes: [{ fields: { student_id: 1, week_start: 1 }, options: { unique: true } }, { fields: { department_id: 1, week_start: 1 } }],
  },
  gate_pass_requests: {
    fields: fields({ text: ['student_id', 'department_id', 'reason', 'destination', 'departure_at', 'expected_return_at', 'shift', 'status', 'reviewed_by', 'reviewed_at', 'review_comment', 'entry_verified_at', 'exit_verified_at', 'return_verified_at', 'qr_token_hash', 'qr_token_expires_at'] }),
    indexes: [{ fields: { student_id: 1, created_at: -1 } }, { fields: { department_id: 1, status: 1 } }, { fields: { qr_token_hash: 1 }, options: { sparse: true } }],
  },
  gate_pass_verifications: {
    fields: fields({ text: ['request_id', 'verified_by', 'action', 'verification_method', 'verification_note', 'verified_at'], number: ['latitude', 'longitude'] }),
    indexes: [{ fields: { request_id: 1, verified_at: 1 } }],
  },
  visitors: {
    fields: fields({ text: ['visitor_full_name','mobile_number','email_address','category','reason','person_to_meet_id','person_to_meet_name','person_to_meet_role','department_id','visit_date','purpose','vehicle_registration_number','status','registered_by','registered_by_name','reviewed_by','reviewed_by_name','reviewed_at','decision_remarks','checked_in_by','checked_in_by_name','checked_in_at','checked_out_by','checked_out_by_name','checked_out_at'], number: ['number_of_visitors'] }),
    indexes: [{ fields: { visit_date: 1, status: 1 } }, { fields: { person_to_meet_id: 1, status: 1, visit_date: 1 } }, { fields: { department_id: 1, status: 1, visit_date: 1 } }, { fields: { mobile_number: 1, created_at: -1 } }],
  },
  hall_bookings: {
    fields: fields({ text: ['hall_id', 'requested_by', 'event_title', 'event_name', 'chief_guest', 'purpose', 'booking_date', 'date', 'start_time', 'end_time', 'status', 'reviewed_by', 'reviewed_at', 'review_comment', 'department_id'], number: ['participants', 'capacity'] }),
    indexes: [{ fields: { hall_id: 1, booking_date: 1, status: 1, start_time: 1, end_time: 1 } }, { fields: { requested_by: 1, created_at: -1 } }],
  },
  hall_booking_settings: {
    fields: fields({ text: ['setting_key', 'updated_by'], number: ['max_advance_days', 'max_duration_hours', 'min_notice_hours'] }),
    indexes: [{ fields: { setting_key: 1 }, options: { unique: true } }],
  },
  hall_audit_logs: {
    fields: fields({ text: ['action', 'actor_id', 'actor_name', 'actor_role', 'target_id', 'summary', 'reason'] }),
    indexes: [{ fields: { created_at: -1 } }],
  },
  events: {
    fields: fields({
      text: ['title', 'category', 'description', 'chief_guest', 'event_date', 'start_time', 'end_time', 'venue_id', 'created_by', 'department_id', 'department_scope', 'status', 'approval_status', 'hod_approval_status', 'campus_approval_status', 'published_at', 'registration_type', 'announcement', 'cancellation_reason', 'cancelled_by', 'cancelled_at'],
      number: ['capacity', 'min_team_size', 'max_team_size'], flag: ['published'], array: ['objectives', 'resource_requirements'],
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
  event_management_settings: {
    fields: fields({ text: ['setting_key', 'updated_by'], custom: { settings: mixed } }),
    indexes: [{ fields: { setting_key: 1 }, options: { unique: true } }],
  },
  event_activity_logs: {
    fields: fields({ text: ['actor_id', 'actor_name', 'actor_role', 'action', 'event_id', 'summary'], custom: { metadata: mixed } }),
    indexes: [{ fields: { created_at: -1 } }, { fields: { event_id: 1, created_at: -1 } }],
  },
  academic_attendance_sessions: {
    fields: fields({ text: ['course', 'session_date', 'department_id', 'department_name', 'academic_program', 'academic_year', 'section', 'marked_by', 'marked_by_name'], object: ['records'] }),
    indexes: [{ fields: { department_id: 1, session_date: -1 } }, { fields: { department_id: 1, academic_year: 1, section: 1, session_date: -1 } }],
  },
  academic_timetables: {
    fields: fields({ text: ['course', 'weekday', 'start_time', 'end_time', 'venue', 'department_id', 'department_name', 'academic_program', 'academic_year', 'section', 'created_by', 'created_by_name', 'substitute_staff_id', 'substitute_staff_name', 'status'], number: ['day_order', 'period_start', 'period_end'] }),
    indexes: [{ fields: { department_id: 1, academic_year: 1, section: 1, day_order: 1, period_start: 1 } }],
  },
  substitute_requests: {
    fields: fields({ text: ['requester_id', 'requester_name', 'department_id', 'absence_date', 'reason', 'timetable_id', 'academic_year', 'section', 'subject', 'period', 'class_name', 'status', 'substitute_id', 'substitute_name', 'reviewed_at', 'created_at', 'updated_at'], array: ['candidate_ids'] }),
    indexes: [{ fields: { requester_id: 1, absence_date: -1 } }, { fields: { substitute_id: 1, status: 1 } }],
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
    fields: fields({ text: ['book_id', 'book_title', 'borrower_id', 'borrower_name', 'borrower_role', 'register_number', 'department_id', 'status', 'requested_at', 'issued_at', 'due_at', 'returned_at', 'issued_by', 'issued_by_name', 'return_recorded_by', 'return_recorded_by_name', 'last_reminder_date', 'decision_note'] }),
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
  library_fines: {
    fields: fields({ text: ['loan_id', 'book_id', 'book_title', 'student_id', 'student_name', 'department_id', 'reason', 'status', 'recorded_by', 'recorded_by_name', 'paid_at', 'paid_by', 'payment_method', 'payment_reference'], number: ['amount'] }),
    indexes: [{ fields: { student_id: 1, created_at: -1 } }, { fields: { status: 1, created_at: -1 } }],
  },
  library_settings: {
    fields: fields({ text: ['setting_key', 'updated_by'], number: ['max_active_loans', 'loan_period_days', 'fine_per_day'], custom: { campus_admin_permissions: mixed } }),
    indexes: [{ fields: { setting_key: 1 }, options: { unique: true } }],
  },
  library_audit_logs: {
    fields: fields({ text: ['action', 'actor_id', 'actor_name', 'actor_role', 'target_id', 'summary'], object: ['details'] }),
    indexes: [{ fields: { created_at: -1 } }],
  },
  canteen_outlets: {
    fields: fields({ text: ['name', 'slug', 'location', 'description', 'status'], flag: ['is_active'], array: ['categories'] }),
    indexes: [{ fields: { slug: 1 }, options: { unique: true } }],
  },
  canteen_menu_items: {
    fields: fields({ text: ['outlet_id', 'name', 'description', 'category', 'image_url', 'status', 'created_by', 'updated_by'], flag: ['is_available'], number: ['price', 'preparation_minutes'] }),
    indexes: [{ fields: { outlet_id: 1, status: 1, is_available: 1 } }, { fields: { outlet_id: 1, name: 1 } }],
  },
  canteen_announcements: {
    fields: fields({ text: ['outlet_id', 'outlet_name', 'title', 'message', 'status', 'submitted_by', 'submitted_by_name', 'reviewed_by', 'reviewed_by_name', 'review_remarks', 'reviewed_at'] }),
    indexes: [{ fields: { status: 1, created_at: -1 } }, { fields: { outlet_id: 1, status: 1, created_at: -1 } }],
  },
  canteen_orders: {
    fields: fields({ text: ['order_number', 'outlet_id', 'outlet_name', 'customer_group', 'student_id', 'student_name', 'student_email', 'payment_method', 'payment_status', 'order_status', 'pickup_code', 'confirmed_at', 'staff_approved_at', 'staff_approved_by', 'staff_rejected_at', 'staff_rejected_by', 'rejection_reason', 'cash_received_at', 'cash_received_by', 'ready_at', 'ready_by', 'completed_at', 'completed_by', 'collected_at', 'collected_by', 'student_received_at', 'student_received_by', 'upi_transaction_id'], number: ['total_amount'], object: ['items'] }),
    indexes: [{ fields: { order_number: 1 }, options: { unique: true } }, { fields: { outlet_id: 1, order_status: 1, created_at: -1 } }, { fields: { student_id: 1, created_at: -1 } }, { fields: { pickup_code: 1 }, options: { unique: true } }],
  },
  canteen_payments: {
    fields: fields({ text: ['order_id', 'student_id', 'method', 'status', 'provider', 'provider_reference', 'upi_transaction_id', 'verified_by', 'verified_at', 'failure_reason'], number: ['amount'] }),
    indexes: [{ fields: { order_id: 1 }, options: { unique: true } }, { fields: { provider_reference: 1 }, options: { unique: true, sparse: true } }],
  },
  canteen_audit_logs: {
    fields: fields({ text: ['action', 'actor_id', 'actor_name', 'actor_role', 'target_id', 'outlet_id', 'summary'], object: ['details'] }),
    indexes: [{ fields: { created_at: -1 } }, { fields: { outlet_id: 1, created_at: -1 } }],
  },
  canteen_settings: {
    fields: fields({ text: ['setting_key', 'updated_by'] , flag: ['orders_enabled', 'cash_enabled', 'upi_enabled'] }),
    indexes: [{ fields: { setting_key: 1 }, options: { unique: true } }],
  },
  service_feedback: {
    fields: fields({ text: ['service', 'feedback_type', 'student_id', 'student_name', 'submitter_role', 'department_id', 'outlet_id', 'outlet_name', 'title', 'message', 'status', 'reviewed_by', 'reviewed_by_name', 'reviewed_at', 'staff_response'] }),
    indexes: [{ fields: { service: 1, created_at: -1 } }, { fields: { student_id: 1, service: 1, created_at: -1 } }, { fields: { status: 1, service: 1 } }],
  },
  medical_requests: {
    fields: fields({
      text: ['request_code', 'student_id', 'student_name', 'register_number', 'department_id', 'department_name', 'academic_year', 'section', 'reason', 'description', 'status', 'requested_at', 'staff_reviewed_by', 'staff_reviewer_name', 'staff_reviewed_at', 'staff_remarks', 'caretaker_reviewed_by', 'caretaker_reviewer_name', 'caretaker_reviewed_at', 'caretaker_remarks', 'entry_pass_issued_at', 'entry_pass_code_hash', 'entry_pass_code_expires_at', 'checked_in_at', 'checked_out_at', 'visit_exit_at', 'visit_disposition', 'visit_disposition_note', 'visit_disposition_by', 'visit_disposition_by_name', 'visit_disposition_at'],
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
  medical_medicine_stocks: {
    fields: fields({ text: ['medicine_key', 'name', 'stock_status', 'expiry_date', 'updated_by', 'updated_by_name', 'out_of_stock_reported_at', 'restocked_at', 'restocked_by', 'restocked_by_name', 'confirmed_at', 'confirmed_by', 'confirmed_by_name'], number: ['quantity', 'restocked_quantity'] }),
    indexes: [{ fields: { medicine_key: 1 }, options: { unique: true } }, { fields: { stock_status: 1, expiry_date: 1 } }],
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
