export type RoleName = "tpo" | "team_leader" | "mentor";

export interface AppUser {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  is_active: boolean;
  activated_at: string | null;
  created_at: string;
  role: RoleName;
}

export interface ProjectIdea {
  id: string;
  title: string;
  category_id: number;
  abstract: string;
  uniqueness: string;
  status: "DRAFT" | "PUBLISHED";
  is_featured: boolean;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  creator?: { full_name: string } | null;
}

export interface StudentProfile {
  id: string;
  user_id: string | null;
  full_name: string;
  email: string;
  contact_number: string;
  class_name: string;
  semester: number;
  enrollment_number: string;
  branch: string;
  department: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  student_id: string;
  is_leader: boolean;
  joined_at: string;
  student: StudentProfile;
}

export interface MentorProfile {
  id: string;
  user_id: string | null;
  full_name: string;
  official_email: string;
  employee_id: string;
  department: string;
  designation: string;
  contact_number: string;
  specialization: string;
  is_active: boolean;
  account_status: "NOT_INVITED" | "INVITED" | "ACTIVE";
  invited_at: string | null;
  created_at: string;
}

export interface MentorAssignment {
  id: string;
  team_id: string;
  mentor_id: string;
  status: "ACTIVE" | "REASSIGNED";
  assigned_at: string;
  mentor?: MentorProfile;
}

export type RegistrationStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ProjectStatus =
  | "NOT_STARTED"
  | "UNDER_REVIEW"
  | "MODIFICATIONS_REQUESTED"
  | "MENTOR_APPROVED"
  | "FINAL_APPROVED"
  | "REJECTED";

export interface Team {
  id: string;
  registration_id: string;
  name: string;
  project_id: string;
  leader_user_id: string | null;
  max_members: number;
  registration_status: RegistrationStatus;
  registration_note: string | null;
  project_status: ProjectStatus;
  submitted_at: string;
  reviewed_at: string | null;
  final_decided_at: string | null;
  updated_at: string;
  project?: ProjectIdea;
  members?: TeamMember[];
  assignments?: MentorAssignment[];
}

export interface MemberRequest {
  id: string;
  team_id: string;
  existing_member_count: number;
  requested_count: number;
  reason: string;
  proposed_members: Partial<StudentProfile>[];
  status: "PENDING" | "APPROVED" | "REJECTED";
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
  team?: Pick<Team, "id" | "name" | "registration_id" | "max_members">;
}

export interface Suggestion {
  id: string;
  team_id: string;
  mentor_id: string;
  title: string;
  details: string;
  required_improvements: string | null;
  created_at: string;
  mentor?: { full_name: string };
}

export interface ReviewSchedule {
  id: string;
  team_id: string;
  mentor_id: string;
  review_date: string;
  review_time: string;
  review_type: string;
  description: string | null;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  created_at: string;
  team?: { name: string; registration_id: string };
}

export interface ProjectReview {
  id: string;
  team_id: string;
  mentor_id: string;
  schedule_id: string | null;
  decision: "CONTINUE" | "MODIFICATIONS_REQUESTED" | "ACCEPTED";
  comments: string;
  required_improvements: string | null;
  improvement_status: "NOT_REQUIRED" | "PENDING" | "ADDRESSED";
  review_date: string;
  created_at: string;
  mentor?: { full_name: string };
  team?: { name: string };
}

export interface ProjectApproval {
  id: string;
  team_id: string;
  stage: "MENTOR" | "TPO";
  decision: "APPROVED" | "REJECTED" | "MODIFICATIONS_REQUESTED";
  comments: string | null;
  created_at: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}
