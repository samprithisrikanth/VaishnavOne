
export interface LatecomerRecord {
  id: string;
  student_id: string;
  department_id: string | null;
  arrival_at: string;
  reason: string | null;
  id_card_collected_at: string | null;
  id_card_received_by_hod_at: string | null;
  id_card_returned_at: string | null;
  recorded_by: string;
  notes: string | null;
  created_at: string;
  updated_at: string;

  // Related profile and department information
  student?: {
    full_name: string;
    register_number?: string | null;
  } | null;

  department?: {
    name: string;
  } | null;
}

export interface CreateLatecomerInput {
  studentId: string;
  reason?: string;
  notes?: string;
}

export interface LatecomerFilters {
  departmentId?: string;
  from?: string;
  to?: string;
}

export interface RepeatLatecomer {
  studentId: string;
  studentName: string;
  departmentName: string;
  count: number;
}

export interface LatecomerSummary {
  totalRecords: number;
  pendingIdCards: number;
  returnedIdCards: number;
  repeatStudents: number;
}
