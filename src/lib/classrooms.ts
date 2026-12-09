
import { api } from '@/lib/api';
import type {
  AvailabilityStatus,
  Classroom,
  ClassroomInput,
} from '@/modules/classrooms/classroom.types';

export async function getClassrooms(): Promise<Classroom[]> {
  const { data, error } = await api
    .from('classrooms')
    .select('*')
    .order('building')
    .order('room_code');

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as Classroom[];
}

export async function createClassroom(
  input: ClassroomInput
): Promise<Classroom> {
  const { data, error } = await api
    .from('classrooms')
    .insert(input)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Classroom;
}

export async function updateClassroom(
  id: string,
  input: ClassroomInput
): Promise<Classroom> {
  const { data, error } = await api
    .from('classrooms')
    .update({
      ...input,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Classroom;
}

export async function updateAvailability(
  id: string,
  status: AvailabilityStatus,
  note?: string
): Promise<void> {
  const { error } = await api
    .from('classrooms')
    .update({
      availability_status: status,
      availability_note: note ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteClassroom(id: string): Promise<void> {
  const { error } = await api
    .from('classrooms')
    .delete()
    .eq('id', id);

  if (error) {
    throw new Error(error.message);
  }
}
