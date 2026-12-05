export type RoleName = "tpo" | "team_leader" | "mentor" | "judge";

export type EditionYear = 2026 | 2027 | 2028;

export interface Edition {
  year: EditionYear;
  name: string;
  is_default: boolean;
}

export interface AppUser {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  is_active: boolean;
  must_change_password?: boolean;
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

export interface Slot {
  id: string;
  edition_year: EditionYear;
  category_id: number;
  slot_number: number;
  code: string;
  capacity: number;
}

export interface SlotPosition {
  id: string;
  edition_year: EditionYear;
  slot_id: string;
  position_number: number;
  team_id: string;
  assigned_by: string | null;
  assigned_at: string;
  slot_code?: string;
  location_code?: string;
  slot?: Slot;
}

export interface Team {
  id: string;
  edition_year: EditionYear;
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
  slot_position?: SlotPosition | null;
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

export interface DailyUpload {
  id: string;
  edition_year: EditionYear;
  team_id: string;
  mentor_id: string | null;
  day_number: 1 | 2 | 3 | 4;
  image_data: string;
  caption: string | null;
  uploaded_by: string | null;
  created_at: string;
  team_name?: string;
  registration_id?: string;
  category_id?: number;
  location_code?: string | null;
  slot_code?: string | null;
  mentor_name?: string | null;
}

export type VisitorType = "EXPERT" | "GENERAL";
export type ExpertSubtype = "TECHNICAL" | "SCHOOL";

export interface Visitor {
  id: string;
  edition_year: EditionYear;
  visitor_code: string;
  visitor_type: VisitorType;
  expert_subtype: ExpertSubtype | null;
  full_name: string;
  organization: string | null;
  student_count: number | null;
  email: string | null;
  mobile: string;
  checked_in_at?: string | null;
  check_in_count?: number;
  created_at: string;
}

export interface JudgeAllocation {
  id: string;
  edition_year: EditionYear;
  judge_id: string;
  allocation_type: "SLOT" | "TEAM";
  slot_id: string | null;
  team_id: string | null;
  slot_code?: string | null;
  team_name?: string | null;
  created_at: string;
}

export interface JudgeProfile {
  id: string;
  user_id: string;
  edition_year: EditionYear;
  full_name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  designation: string | null;
  category_id: number;
  is_active: boolean;
  must_change_password?: boolean;
  created_at: string;
  allocations?: JudgeAllocation[];
  assigned_team_count?: number;
  scored_team_count?: number;
}

export interface Score {
  id: string;
  edition_year: EditionYear;
  judge_id: string;
  team_id: string;
  looks_score: number;
  technical_score: number;
  communication_score: number;
  innovation_score: number;
  impact_score: number;
  total_score: number;
  remarks: string | null;
  status: "DRAFT" | "SUBMITTED";
  is_locked: boolean;
  submitted_at: string | null;
  unlocked_at: string | null;
  updated_at: string;
  judge_name?: string;
  team_name?: string;
  location_code?: string | null;
}
