
import { api } from './api';

import type {
  CreateLatecomerInput,
  LatecomerFilters,
  LatecomerRecord,
  LatecomerSummary,
  RepeatLatecomer,
} from '@/modules/latecomers/latecomer.types';

const LATECOMER_COLUMNS = `
  id,
  student_id,
  department_id,
  arrival_at,
  reason,
  id_card_collected_at,
  id_card_received_by_hod_at,
  id_card_returned_at,
  recorded_by,
  notes,
  created_at,
  updated_at,
  student:profiles!latecomer_records_student_id_fkey(full_name),
  department:departments!latecomer_records_department_id_fkey(name)
`;

// Fetch all records permitted by the current user's RLS policies.
export async function getLatecomerRecords(
  filters: LatecomerFilters = {}
): Promise<LatecomerRecord[]> {
  let query = api
    .from('latecomer_records')
    .select(LATECOMER_COLUMNS)
    .order('arrival_at', { ascending: false });

  if (filters.departmentId) {
    query = query.eq('department_id', filters.departmentId);
  }

  if (filters.from) {
    query = query.gte('arrival_at', filters.from);
  }

  if (filters.to) {
    query = query.lte('arrival_at', filters.to);
  }

  const { data, error } = await query;

  if (error) throw error;

  return (data ?? []) as unknown as LatecomerRecord[];
}

// Fetch records belonging to a particular student.
// RLS still enforces ownership.
export async function getMyLatecomerRecords(
  studentId: string
): Promise<LatecomerRecord[]> {
  const { data, error } = await api
    .from('latecomer_records')
    .select(LATECOMER_COLUMNS)
    .eq('student_id', studentId)
    .order('arrival_at', { ascending: false });

  if (error) throw error;

  return (data ?? []) as unknown as LatecomerRecord[];
}

// Staff/Admin records a student's late arrival.
export async function createLatecomerRecord(
  input: CreateLatecomerInput
): Promise<LatecomerRecord> {
  const studentId = input.studentId.trim();
  const reason = input.reason?.trim() || null;
  const notes = input.notes?.trim() || null;

  if (!studentId) {
    throw new Error('Please select a student.');
  }

  const { data, error } = await api
    .from('latecomer_records')
    .insert({
      student_id: studentId,
      arrival_at: new Date().toISOString(),
      reason,
      notes,
    })
    .select(LATECOMER_COLUMNS)
    .single();

  if (error) throw new Error(error.message || 'Unable to record late arrival.');

  try {
    const { error: proposalError } = await api.functions.invoke('latecomer-threshold-proposal', {
      body: { studentId },
    });
    if (proposalError) console.warn('Unable to notify the department HOD about recurring late arrivals.', proposalError);
  } catch (proposalError) {
    console.warn('Unable to notify the department HOD about recurring late arrivals.', proposalError);
  }

  return data as unknown as LatecomerRecord;
}

// Record ID card collection.
// A card can only be collected once per record.
export async function markIdCardCollected(
  recordId: string
): Promise<void> {
  if (!recordId) {
    throw new Error('Latecomer record ID is required.');
  }

  const now = new Date().toISOString();

  const { data, error } = await api
    .from('latecomer_records')
    .update({
      id_card_collected_at: now,
      updated_at: now,
    })
    .eq('id', recordId)
    .is('id_card_collected_at', null)
    .is('id_card_returned_at', null)
    .select('id')
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    throw new Error(
      'ID card is already collected or this record is unavailable.'
    );
  }
}

// Record ID card return.
// Collection must happen before return.
export async function markIdCardReturned(
  recordId: string
): Promise<void> {
  if (!recordId) {
    throw new Error('Latecomer record ID is required.');
  }

  const now = new Date().toISOString();

  const { data, error } = await api
    .from('latecomer_records')
    .update({
      id_card_returned_at: now,
      updated_at: now,
    })
    .eq('id', recordId)
    .not('id_card_collected_at', 'is', null)
    .is('id_card_returned_at', null)
    .select('id')
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    throw new Error(
      'ID card must be collected first or has already been returned.'
    );
  }
}

export async function markIdCardReceivedByHod(recordId: string): Promise<void> {
  if (!recordId) throw new Error('Latecomer record ID is required.');
  const { data, error } = await api
    .from('latecomer_records')
    .update({ id_card_received_by_hod_at: new Date().toISOString() })
    .eq('id', recordId)
    .not('id_card_collected_at', 'is', null)
    .is('id_card_received_by_hod_at', null)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This ID card is already received or is not ready for handover.');
}

// Calculate repeat latecomers from the records visible to the user.
export async function getRepeatLatecomers(
  filters: LatecomerFilters = {},
  minimumCount = 3
): Promise<RepeatLatecomer[]> {
  const records = await getLatecomerRecords(filters);

  const studentCounts = new Map<string, RepeatLatecomer>();

  for (const record of records) {
    const existing = studentCounts.get(record.student_id);

    if (existing) {
      existing.count += 1;
    } else {
      studentCounts.set(record.student_id, {
        studentId: record.student_id,
        studentName: record.student?.full_name ?? 'Unknown student',
        departmentName: record.department?.name ?? 'Unassigned',
        count: 1,
      });
    }
  }

  return Array.from(studentCounts.values())
    .filter((student) => student.count >= minimumCount)
    .sort((a, b) => b.count - a.count);
}

// Calculate dashboard summary from permitted records.
export async function getLatecomerSummary(
  filters: LatecomerFilters = {}
): Promise<LatecomerSummary> {
  const records = await getLatecomerRecords(filters);

  const studentCounts = new Map<string, number>();

  let pendingIdCards = 0;
  let returnedIdCards = 0;

  for (const record of records) {
    studentCounts.set(
      record.student_id,
      (studentCounts.get(record.student_id) ?? 0) + 1
    );

    if (
      record.id_card_collected_at &&
      !record.id_card_returned_at
    ) {
      pendingIdCards += 1;
    }

    if (record.id_card_returned_at) {
      returnedIdCards += 1;
    }
  }

  return {
    totalRecords: records.length,
    pendingIdCards,
    returnedIdCards,
    repeatStudents: Array.from(studentCounts.values()).filter(
      (count) => count >= 3
    ).length,
  };
}
