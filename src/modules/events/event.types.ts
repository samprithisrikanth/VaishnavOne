
export type EventCategory =
  | 'Technical'
  | 'Cultural'
  | 'Sports'
  | 'Workshop'
  | 'Seminar'
  | 'Other';

export type EventStatus =
  | 'pending_hod'
  | 'pending_admin'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'completed';

export type EventRegistrationType = 'individual' | 'team';

export interface CampusEvent {
  id: string;
  title: string;
  category: EventCategory;
  description: string;
  chief_guest?: string;
  resource_requirements?: string[];
  event_date: string;
  start_time: string;
  end_time: string;
  venue_id: string | null;
  venue_name?: string;
  capacity: number;
  department_id: string | null;
  department_scope?: 'department' | 'all';
  created_by: string;
  created_at: string;
  status: EventStatus;
  registration_type: EventRegistrationType;
  min_team_size: number | null;
  max_team_size: number | null;
}

export interface CampusHall {
  id: string;
  name: string;
  location: string;
  capacity: number;
  is_active: boolean;
}

export interface CreateEventInput {
  title: string;
  category: EventCategory;
  description: string;
  chief_guest?: string;
  objectives?: string[];
  resource_requirements?: string[];
  event_date: string;
  start_time: string;
  end_time: string;
  venue_id: string | null;
  department_id: string | null;
  department_scope: 'department' | 'all';
  capacity: number;
  registration_type: EventRegistrationType;
  min_team_size: number | null;
  max_team_size: number | null;
}

export interface EventDepartment {
  id: string;
  name: string;
}

export interface EventRegistration {
  id: string;
  event_id: string;
  student_id: string;
  status: 'registered' | 'cancelled' | 'attended';
  registered_at: string;
  team_id?: string | null;
}

export interface EventApproval {
  id: string;
  event_id: string;
  approval_level: 'hod' | 'campus_admin';
  reviewer_id: string;
  reviewer_name: string;
  reviewer_role: string;
  decision: 'approved' | 'rejected';
  comments: string | null;
  reviewed_at: string;
}

export interface EventParticipant {
  registration_id: string;
  student_id: string;
  student_name: string;
  registration_status: 'registered' | 'cancelled' | 'attended';
  registered_at: string;
  team_name?: string | null;
}

// ─── Feedback ────────────────────────────────────────────────────────────────

export type FeedbackRating = 1 | 2 | 3 | 4 | 5;

export interface EventFeedback {
  id: string;
  event_id: string;
  student_id: string;
  rating: FeedbackRating;
  comments: string | null;
  submitted_at: string;
}

export interface FeedbackSummary {
  total_responses: number;
  average_rating: number;
  rating_breakdown: Record<FeedbackRating, number>;
  recent_comments: string[];
}

export interface SubmitFeedbackInput {
  event_id: string;
  rating: FeedbackRating;
  comments?: string;
}

// ─── Team Registration ────────────────────────────────────────────────────────

export interface EventTeam {
  id: string;
  event_id: string;
  team_name: string;
  join_code: string;
  registration_id?: string;
  created_by: string;
  created_at: string;
  member_count: number;
  members: TeamMember[];
}

export interface TeamMember {
  student_id: string;
  student_name: string;
  is_leader: boolean;
  joined_at: string;
}

export interface CreateTeamInput {
  event_id: string;
  team_name: string;
}

// ─── Notifications ────────────────────────────────────────────────────────────

export type NotificationType =
  | 'event_approved'
  | 'event_rejected'
  | 'event_reminder'
  | 'registration_confirmed'
  | 'attendance_recorded'
  | 'certificate_ready';

export interface EventNotification {
  id: string;
  user_id: string;
  event_id: string;
  event_title: string;
  type: NotificationType;
  message: string;
  is_read: boolean;
  created_at: string;
}
