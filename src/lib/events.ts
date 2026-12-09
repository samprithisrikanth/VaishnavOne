import { api } from './api';
import type {
  CampusEvent,
  CampusHall,
  CreateEventInput,
  EventRegistration,
  EventApproval,
  EventParticipant,
  EventFeedback,
  FeedbackSummary,
  FeedbackRating,
  SubmitFeedbackInput,
  EventTeam,
  CreateTeamInput,
  EventNotification,
} from '@/modules/events/event.types';

// ─── Events ───────────────────────────────────────────────────────────────────

/**
 * Fetch events visible to the currently authenticated user.
 * Supabase RLS determines which records the user can access.
 */
export async function getCampusEvents(): Promise<CampusEvent[]> {
  const { data: events, error } = await api
    .from('events')
    .select('*')
    .order('event_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (error) throw error;
  if (!events || events.length === 0) return [];

  const venueIds = [
    ...new Set(
      events
        .map((event: { venue_id: string | null }) => event.venue_id)
        .filter((id: string | null): id is string => Boolean(id))
    ),
  ];

  let venueMap = new Map<string, string>();

  if (venueIds.length > 0) {
    const { data: halls, error: hallsError } = await api
      .from('campus_halls')
      .select('id, name')
      .in('id', venueIds);

    if (hallsError) throw hallsError;

    venueMap = new Map(
      (halls ?? []).map((hall: { id: string; name: string }) => [hall.id, hall.name])
    );
  }

  return events.map((event: Record<string, unknown> & { venue_id: string | null }) => ({
    ...event,
    venue_name: event.venue_id
      ? venueMap.get(event.venue_id) ?? 'Venue unavailable'
      : 'Venue not specified',
  })) as CampusEvent[];
}

/**
 * Fetch active campus halls for the event venue dropdown.
 */
export async function getCampusHalls(): Promise<CampusHall[]> {
  const { data, error } = await api
    .from('campus_halls')
    .select('id, name, location, capacity, is_active')
    .eq('is_active', true)
    .order('name');

  if (error) throw error;
  return (data ?? []) as CampusHall[];
}

/**
 * Create an event through the database RPC.
 * The database assigns the creator's department and starts
 * the HOD approval workflow.
 */
export async function createCampusEvent(
  input: CreateEventInput
): Promise<string> {
  const { data, error } = await api.rpc('create_campus_event', {
    p_title: input.title,
    p_category: input.category,
    p_description: input.description,
    p_event_date: input.event_date,
    p_start_time: input.start_time,
    p_end_time: input.end_time,
    p_venue_id: input.venue_id,
    p_capacity: input.capacity,
    p_registration_type: input.registration_type,
    p_min_team_size: input.min_team_size,
    p_max_team_size: input.max_team_size,
  });

  if (error) throw error;
  return data as string;
}

/**
 * HOD or Campus Administrator reviews an event.
 * Actual authorization is enforced by the database function.
 */
export async function reviewCampusEvent(
  eventId: string,
  decision: 'approved' | 'rejected',
  comments?: string
): Promise<string> {
  const { data, error } = await api.rpc('review_campus_event', {
    p_event_id: eventId,
    p_decision: decision,
    p_comments: comments?.trim() || null,
  });

  if (error) throw error;
  return data as string;
}

/**
 * Register the currently authenticated student for an individual event.
 */
export async function registerForCampusEvent(
  eventId: string
): Promise<string> {
  const { data, error } = await api.rpc('register_for_campus_event', {
    p_event_id: eventId,
  });

  if (error) throw error;
  return data as string;
}

/**
 * Fetch the current user's registrations.
 * RLS provides an additional ownership restriction.
 */
export async function getMyEventRegistrations(): Promise<EventRegistration[]> {
  const {
    data: { user },
    error: userError,
  } = await api.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('You must be logged in.');

  const { data, error } = await api
    .from('event_registrations')
    .select('*')
    .eq('student_id', user.id)
    .eq('status', 'registered')
    .order('registered_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as EventRegistration[];
}

/**
 * Fetch approval history for an event.
 */
export async function getEventApprovalHistory(
  eventId: string
): Promise<EventApproval[]> {
  const { data, error } = await api
    .from('event_approvals')
    .select(`
      id,
      event_id,
      approval_level,
      reviewer_id,
      decision,
      comments,
      reviewed_at,
      reviewer:profiles!event_approvals_reviewer_id_fkey (
        full_name,
        role
      )
    `)
    .eq('event_id', eventId)
    .order('reviewed_at', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((item: {
    id: string;
    event_id: string;
    approval_level: 'hod' | 'campus_admin';
    reviewer_id: string | null;
    reviewer?: Array<{ full_name: string | null; role: string }>;
    decision: 'approved' | 'rejected';
    comments: string | null;
    reviewed_at: string;
  }) => ({
    id: item.id,
    event_id: item.event_id,
    approval_level: item.approval_level as 'hod' | 'campus_admin',
    reviewer_id: item.reviewer_id,
    reviewer_name: item.reviewer?.[0]?.full_name ?? 'Unknown reviewer',
reviewer_role: item.reviewer?.[0]?.role ?? item.approval_level,
    decision: item.decision as 'approved' | 'rejected',
    comments: item.comments,
    reviewed_at: item.reviewed_at,
  }));
}

export async function getEventParticipants(
  eventId: string
): Promise<EventParticipant[]> {
  const { data, error } = await api.rpc('get_event_participants', {
    p_event_id: eventId,
  });

  if (error) {
    throw new Error(error.message || 'Unable to load event participants.');
  }

  return (data ?? []) as EventParticipant[];
}

// ─── Feedback ─────────────────────────────────────────────────────────────────

/**
 * Submit feedback for a completed event (students only).
 */
export async function submitEventFeedback(
  input: SubmitFeedbackInput
): Promise<void> {
  const {
    data: { user },
    error: userError,
  } = await api.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('You must be logged in.');

  const { error } = await api.from('event_feedback').upsert(
    {
      event_id: input.event_id,
      student_id: user.id,
      rating: input.rating,
      comments: input.comments?.trim() || null,
    },
    { onConflict: 'event_id,student_id' }
  );

  if (error) throw error;
}

/**
 * Fetch the current user's feedback for a specific event.
 */
export async function getMyEventFeedback(
  eventId: string
): Promise<EventFeedback | null> {
  const {
    data: { user },
    error: userError,
  } = await api.auth.getUser();

  if (userError) throw userError;
  if (!user) return null;

  const { data, error } = await api
    .from('event_feedback')
    .select('*')
    .eq('event_id', eventId)
    .eq('student_id', user.id)
    .maybeSingle();

  if (error) throw error;
  return data as EventFeedback | null;
}

/**
 * Fetch feedback summary for an event (admin/staff/hod/event_coordinator only).
 * Calls an RPC that aggregates ratings without exposing individual identities.
 */
export async function getEventFeedbackSummary(
  eventId: string
): Promise<FeedbackSummary> {
  const { data, error } = await api.rpc('get_event_feedback_summary', {
    p_event_id: eventId,
  });

  if (error) throw error;

  const result = data as {
    total_responses: number;
    average_rating: number;
    rating_breakdown: Record<string, number>;
    recent_comments: string[];
  };

  return {
    total_responses: result.total_responses ?? 0,
    average_rating: Number((result.average_rating ?? 0).toFixed(1)),
    rating_breakdown: {
      1: result.rating_breakdown?.['1'] ?? 0,
      2: result.rating_breakdown?.['2'] ?? 0,
      3: result.rating_breakdown?.['3'] ?? 0,
      4: result.rating_breakdown?.['4'] ?? 0,
      5: result.rating_breakdown?.['5'] ?? 0,
    } as Record<FeedbackRating, number>,
    recent_comments: result.recent_comments ?? [],
  };
}

// ─── Team Registration ────────────────────────────────────────────────────────

/**
 * Create a new team for a team-registration event.
 * The creator is automatically added as leader.
 */
export async function createEventTeam(
  input: CreateTeamInput
): Promise<EventTeam> {
  const { data, error } = await api.rpc('create_event_team', {
    p_event_id: input.event_id,
    p_team_name: input.team_name.trim(),
  });

  if (error) throw error;
  return data as EventTeam;
}

/**
 * Join an existing team by team ID.
 */
export async function joinEventTeam(teamId: string): Promise<string> {
  const { data, error } = await api.rpc('join_event_team', {
    p_team_id: teamId,
  });

  if (error) throw error;
  return data as string;
}

/**
 * Fetch all teams for a specific event.
 */
export async function getEventTeams(eventId: string): Promise<EventTeam[]> {
  const { data, error } = await api.rpc('get_event_teams', {
    p_event_id: eventId,
  });

  if (error) throw error;
  return (data ?? []) as EventTeam[];
}

/**
 * Fetch the current user's team for a specific event (null if not in a team).
 */
export async function getMyEventTeam(
  eventId: string
): Promise<EventTeam | null> {
  const {
    data: { user },
    error: userError,
  } = await api.auth.getUser();

  if (userError) throw userError;
  if (!user) return null;

  const { data, error } = await api
    .from('event_team_members')
    .select(`
      team_id,
      is_leader,
      joined_at,
      team:event_teams!event_team_members_team_id_fkey (
        id,
        event_id,
        team_name,
        created_by,
        created_at
      )
    `)
    .eq('student_id', user.id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  // Fetch full team with members using the RPC
  const teams = await getEventTeams(eventId);
  return teams.find((t) => t.id === data.team_id) ?? null;
}

// ─── Notifications ────────────────────────────────────────────────────────────

/**
 * Fetch unread (and recent read) notifications for the current user.
 */
export async function getMyEventNotifications(): Promise<EventNotification[]> {
  const {
    data: { user },
    error: userError,
  } = await api.auth.getUser();

  if (userError) throw userError;
  if (!user) return [];

  const { data, error } = await api
    .from('event_notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw error;
  return (data ?? []) as EventNotification[];
}

/**
 * Mark a notification as read.
 */
export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await api
    .from('event_notifications')
    .update({ is_read: true })
    .eq('id', id);

  if (error) throw error;
}

/**
 * Mark all unread notifications as read.
 */
export async function markAllNotificationsRead(): Promise<void> {
  const {
    data: { user },
    error: userError,
  } = await api.auth.getUser();

  if (userError) throw userError;
  if (!user) return;

  const { error } = await api
    .from('event_notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false);

  if (error) throw error;
}
