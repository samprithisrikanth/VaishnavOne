import { getUnionComplaints } from './complaints';
import { api } from './api';
import type { Complaint, Role } from '@/types';

export async function getStaffComplaints(
  staffId: string,
  role: Role = 'staff',
): Promise<Complaint[]> {
  const complaints = await getUnionComplaints();

  // HODs review every open complaint in their department, including reports
  // that have not been assigned yet. Staff and Maintenance only see their own
  // assigned work items.
  if (role === 'hod') {
    return complaints.filter((complaint) => !['Resolved', 'Rejected'].includes(complaint.status));
  }

  return complaints.filter((complaint) => complaint.assignedTo === staffId);
}

export async function updateStaffComplaint(
  complaintId: string,
  newStatus: 'In Progress' | 'Pending Verification',
  remark: string
): Promise<void> {
  const { error } = await api.rpc('update_staff_complaint', {
    p_complaint_id: complaintId,
    p_new_status: newStatus,
    p_remark: remark.trim(),
  });
  if (error) throw new Error(error.message || 'Unable to update complaint.');
}
