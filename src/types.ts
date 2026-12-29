// ─── Roles ────────────────────────────────────────────────────────────────────
// Eight roles as per spec:
// super_admin     → Overall application and user management
// campus_admin    → Monitor campus operations and approve requests
// hod             → Department-level monitoring and approvals
// staff           → Submit requests, manage events and raise complaints
// student         → Apply for gate passes, on-duty and event registration
// security        → Gate pass verification and entry/exit tracking
// maintenance     → Handle and resolve assigned complaints
// event_coordinator → Manage events, registrations and attendance

export type Role =
  | 'super_admin'
  | 'campus_admin'
  | 'hod'
  | 'staff'
  | 'student'
  | 'security'
  | 'maintenance'
  | 'event_coordinator'
  | 'apollo_caretaker'
  | 'librarian'
  | 'canteen_staff';

export type ComplaintCategory =
  | 'Classroom'
  | 'Laboratory'
  | 'Wi-Fi'
  | 'Drinking Water'
  | 'Washroom'
  | 'Infrastructure'
  | 'Electricity'
  | 'Transport'
  | 'Other';

export type ComplaintStatus =
  | 'Pending'
  | 'Under Review'
  | 'Verified'
  | 'Rejected'
  | 'Assigned'
  | 'In Progress'
  | 'Pending Verification'
  | 'Resolved';

export type Priority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface NotificationPreferences {
  in_app_enabled?: boolean;
  email_enabled?: boolean;
  work_assignment_enabled?: boolean;
  new_order_enabled?: boolean;
  book_return_enabled?: boolean;
  overdue_enabled?: boolean;
  gate_pass_enabled?: boolean;
  latecomer_enabled?: boolean;
  authorization_enabled?: boolean;
}

export type SimilarityStatus =
  | 'unreviewed'
  | 'suggested'
  | 'approved'
  | 'rejected';

export interface User {
  id: string;
  name: string;
  role: Role;
  email: string;
  avatarColor: string;
  department?: string;
  academicDepartmentId?: string;
  registerNumber?: string;
  academicYear?: string;
  academicProgram?: string;
  section?: string;
  shift?: 'shift_1' | 'shift_2';
  canteenOutletId?: string;
  employeeId?: string;
  personalEmail?: string;
  phoneNumber?: string;
  designation?: string;
  createdAt?: string;
  isActive?: boolean;
  notificationPreferences?: NotificationPreferences;
  lastLoginAt?: string;
  loginHistory?: { logged_in_at?: string; user_agent?: string }[];
  securityActivityHistory?: { action?: string; created_at?: string }[];
}

export interface ComplaintHistoryEntry {
  id: string;
  date: string;
  actor: string;
  action: string;
  remark?: string;
}

export interface Complaint {
  id: string;
  code: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  location: string;
  priority: Priority;
  status: ComplaintStatus;
  submittedBy: string;
  submittedDate: string;

  assignedTo?: string;
  departmentId?: string;
  resolvedAt?: string;
  resolutionSummary?: string;

  aiSummary?: string;
  aiPriorityReason?: string;
  aiPriority?: Priority;

  hasImage: boolean;
  verified?: boolean;

  similarityGroup?: string;
  similarityStatus?: SimilarityStatus;
  similarityReason?: string;

  history: ComplaintHistoryEntry[];
  upvotes: number;
}

export interface CategoryMeta {
  label: ComplaintCategory;
  icon: string;
}

// Role display metadata
export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  campus_admin: 'Campus Administrator',
  hod: 'Head of Department',
  staff: 'Faculty / Staff',
  student: 'Student',
  security: 'Security Personnel',
  maintenance: 'Maintenance Staff',
  event_coordinator: 'Event Coordinator',
  apollo_caretaker: 'Apollo Shine Caretaker',
  librarian: 'Librarian',
  canteen_staff: 'Canteen Billing Staff',
};
