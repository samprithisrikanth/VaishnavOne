
import { api } from './api';

export interface AdminDepartment {
  id: string;
  name: string;
}

export interface AdminStaff {
  id: string;
  name: string;
  departmentId: string;
}

export async function getAdminAssignmentOptions(): Promise<{
  departments: AdminDepartment[];
  staff: AdminStaff[];
}> {
  const [departmentResult, staffResult] = await Promise.all([
    api
      .from('departments')
      .select('id, name')
      .order('name'),

    api
      .from('profiles')
      .select('id, full_name, department_id')
      .eq('role', 'maintenance')
      .eq('is_active', true)
      .not('department_id', 'is', null)
      .order('full_name'),
  ]);

  if (departmentResult.error) {
    throw new Error(
      departmentResult.error.message || 'Unable to load departments.'
    );
  }

  if (staffResult.error) {
    throw new Error(
      staffResult.error.message || 'Unable to load staff members.'
    );
  }

  return {
    departments: (departmentResult.data ?? []).map((department: { id: string; name: string }) => ({
      id: department.id,
      name: department.name,
    })),

    staff: (staffResult.data ?? []).map((member: { id: string; full_name: string; department_id: string | null }) => ({
      id: member.id,
      name: member.full_name,
      departmentId: member.department_id!,
    })),
  };
}

export async function assignComplaintToStaff(
  complaintId: string,
  departmentId: string,
  staffId: string
): Promise<void> {
  const { error } = await api.rpc('assign_complaint_to_staff', {
    p_complaint_id: complaintId,
    p_department_id: departmentId,
    p_staff_id: staffId,
  });

  if (error) {
    throw new Error(
      error.message || 'Unable to assign complaint to staff.'
    );
  }
}
