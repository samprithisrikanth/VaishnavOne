
export type ClassroomType =
  | 'classroom'
  | 'laboratory'
  | 'seminar_hall'
  | 'other';

export type AvailabilityStatus =
  | 'available'
  | 'occupied'
  | 'maintenance';

export interface Classroom {
  id: string;
  room_code: string;
  name: string;
  building: string;
  department_id?: string | null;
  floor: number;
  capacity: number;
  room_type: ClassroomType;
  facilities: string[];
  description: string | null;
  is_active: boolean;
  isBookable: boolean;
  availability_status: AvailabilityStatus;
  availability_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClassroomInput {
  room_code: string;
  name: string;
  building: string;
  department_id: string;
  floor: number;
  capacity: number;
  room_type: ClassroomType;
  facilities: string[];
  description: string;
  is_active: boolean;
  isBookable: boolean;
  availability_status: AvailabilityStatus;
  availability_note: string;
}
