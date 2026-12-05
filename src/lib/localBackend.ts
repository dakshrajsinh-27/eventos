/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Session, User } from "@supabase/supabase-js";
import { CATEGORIES, DEFAULT_EDITION, EDITIONS, SLOT_PREFIX_BY_CATEGORY, formatLocationCode } from "@/lib/constants";
import type {
  AppNotification,
  DailyUpload,
  EditionYear,
  JudgeAllocation,
  JudgeProfile,
  MentorAssignment,
  MentorProfile,
  MemberRequest,
  ProjectApproval,
  ProjectIdea,
  ProjectReview,
  ReviewSchedule,
  RoleName,
  Score,
  Slot,
  SlotPosition,
  StudentProfile,
  Suggestion,
  Team,
  TeamMember,
  Visitor,
} from "@/types/database";

const DB_KEY = "innovate_hub_local_db_v2";
const SESSION_KEY = "innovate_hub_local_session_v1";
export const LOCAL_DEFAULT_PASSWORD = "ChangeMe@2026";

export const LOCAL_DEMO_ACCOUNTS: Record<RoleName, { label: string; email: string; password: string; hint: string }[]> = {
  tpo: [
    { label: "TPO Admin", email: "tpo@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, hint: "Full admin access" },
  ],
  mentor: [
    { label: "Dr. Kavita Mehta", email: "kavita.mehta@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, hint: "Reviewing Code Crusaders" },
    { label: "Prof. Rahul Iyer", email: "rahul.iyer@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, hint: "Accepted Pathfinders" },
  ],
  team_leader: [
    { label: "Aarav Shah (Code Crusaders)", email: "aarav.shah@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, hint: "AI-1/01 · Modifications requested" },
    { label: "Zoya Khan (Pathfinders)", email: "zoya.khan@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, hint: "SI-1/01 · Pending TPO approval" },
    { label: "Harsh Bhatt (Waste Warriors)", email: "harsh.bhatt@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, hint: "ST-1/01 · Final approved" },
  ],
  judge: [
    { label: "Dr. Sameer Kulkarni", email: "judge.ai@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, hint: "AI Judge · Slots AI-1 & AI-2" },
    { label: "Ms. Ritu Deshmukh", email: "judge.startup@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, hint: "Startup Judge · Slot ST-1" },
  ],
};

interface StoredUser {
  id: string;
  email: string;
  password: string;
  full_name: string;
  phone: string | null;
  role_id: 1 | 2 | 3 | 4;
  is_active: boolean;
  must_change_password?: boolean;
  activated_at: string | null;
  created_at: string;
}

interface StoredEmailLog {
  id: string;
  to_email: string;
  subject: string;
  template: string;
  status: "QUEUED" | "SENT" | "FAILED" | "SKIPPED";
  error: string | null;
  attempts: number;
  created_at: string;
  sent_at: string | null;
}

interface StoredNotification extends AppNotification {
  user_id: string;
}

interface StoredTeam extends Omit<Team, "project" | "members" | "assignments" | "slot_position"> {}
interface StoredTeamMember extends Omit<TeamMember, "student"> {}
interface StoredMentorAssignment extends Omit<MentorAssignment, "mentor"> {}
interface StoredMentorProfile extends MentorProfile {
  created_by: string | null;
}

interface LocalDB {
  nextRegSeq: number;
  nextVisitorSeq: number;
  users: StoredUser[];
  project_ideas: ProjectIdea[];
  student_profiles: StudentProfile[];
  teams: StoredTeam[];
  team_members: StoredTeamMember[];
  mentor_profiles: StoredMentorProfile[];
  mentor_assignments: StoredMentorAssignment[];
  additional_member_requests: MemberRequest[];
  project_suggestions: Suggestion[];
  review_schedules: ReviewSchedule[];
  project_reviews: ProjectReview[];
  project_approvals: ProjectApproval[];
  notifications: StoredNotification[];
  email_logs: StoredEmailLog[];
  slots: Slot[];
  slot_positions: SlotPosition[];
  daily_uploads: DailyUpload[];
  visitors: Visitor[];
  judges: JudgeProfile[];
  judge_allocations: JudgeAllocation[];
  scores: Score[];
}

const ROLE_BY_ID: Record<1 | 2 | 3 | 4, RoleName> = { 1: "tpo", 2: "team_leader", 3: "mentor", 4: "judge" };

function parseEdition(v: unknown): EditionYear {
  const n = Number(v);
  return n === 2026 || n === 2027 || n === 2028 ? n : DEFAULT_EDITION;
}

function makeSampleThumb(label: string, color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="${color}"/><rect x="16" y="16" width="288" height="168" rx="12" fill="rgba(255,255,255,0.14)"/><text x="160" y="96" font-family="sans-serif" font-size="18" font-weight="bold" fill="#fff" text-anchor="middle">${label}</text><text x="160" y="124" font-family="sans-serif" font-size="12" fill="rgba(255,255,255,0.85)" text-anchor="middle">TechManjari 2027 Progress</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const uid = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const nowIso = () => new Date().toISOString();
const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const daysAhead = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

function createSeedDB(): LocalDB {
  const tpoId = "10000000-0000-4000-8000-000000000001";
  const m1UserId = "10000000-0000-4000-8000-000000000101";
  const m2UserId = "10000000-0000-4000-8000-000000000102";
  const m3UserId = "10000000-0000-4000-8000-000000000103";
  const l1UserId = "10000000-0000-4000-8000-000000000201";
  const l2UserId = "10000000-0000-4000-8000-000000000202";
  const l3UserId = "10000000-0000-4000-8000-000000000203";
  const l4UserId = "10000000-0000-4000-8000-000000000204";

  const users: StoredUser[] = [
    { id: tpoId, email: "tpo@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Training & Placement Office", phone: "9825010000", role_id: 1, is_active: true, activated_at: daysAgo(60), created_at: daysAgo(60) },
    { id: m1UserId, email: "kavita.mehta@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Dr. Kavita Mehta", phone: "9876501001", role_id: 3, is_active: true, activated_at: daysAgo(45), created_at: daysAgo(45) },
    { id: m2UserId, email: "rahul.iyer@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Prof. Rahul Iyer", phone: "9876501002", role_id: 3, is_active: true, activated_at: daysAgo(44), created_at: daysAgo(44) },
    { id: m3UserId, email: "neha.trivedi@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Dr. Neha Trivedi", phone: "9876501003", role_id: 3, is_active: true, activated_at: daysAgo(43), created_at: daysAgo(43) },
    { id: l1UserId, email: "riya.patel@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Riya Patel", phone: "9825007001", role_id: 2, is_active: true, activated_at: daysAgo(2), created_at: daysAgo(2) },
    { id: l2UserId, email: "aarav.shah@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Aarav Shah", phone: "9825007011", role_id: 2, is_active: true, activated_at: daysAgo(14), created_at: daysAgo(14) },
    { id: l3UserId, email: "zoya.khan@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Zoya Khan", phone: "9825007021", role_id: 2, is_active: true, activated_at: daysAgo(22), created_at: daysAgo(22) },
    { id: l4UserId, email: "harsh.bhatt@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Harsh Bhatt", phone: "9825007031", role_id: 2, is_active: true, activated_at: daysAgo(32), created_at: daysAgo(32) },
  ];

  const ideaSpecs: [string, number, string, string, string, boolean, "PUBLISHED" | "DRAFT", number][] = [
    ["20000000-0000-4000-8000-000000000001", 1, "Campus Food-Waste Marketplace", "A mobile marketplace that lets campus canteens sell surplus meals at a discount in the last hour before closing, reducing food waste and giving students affordable meals. Includes vendor dashboards, payments and pickup scheduling.", "Combines dynamic pricing with pickup slots and waste-reduction analytics reported back to the institute's sustainability cell.", true, "PUBLISHED", 40],
    ["20000000-0000-4000-8000-000000000002", 1, "Peer Tutoring Gig Platform", "A platform where senior students offer paid or credit-based tutoring sessions to juniors, with verified grades, ratings and scheduling integrated with the academic calendar.", "Uses verified academic records for tutor credibility and a time-credit system so students can trade tutoring for other services.", false, "PUBLISHED", 38],
    ["20000000-0000-4000-8000-000000000003", 1, "Rural Artisan D2C Storefront", "A direct-to-consumer e-commerce toolkit for rural artisans around the district, with vernacular onboarding, product photography guidance and logistics integration.", "Voice-first vernacular onboarding designed for first-time smartphone users, with a shared logistics pool to cut shipping costs.", false, "PUBLISHED", 36],
    ["20000000-0000-4000-8000-000000000004", 2, "Low-Cost Air Quality Sensor Network", "Design and calibrate a network of low-cost PM2.5 and NO2 sensors across the campus and nearby areas, and study correlations with traffic and weather data over a semester.", "Field calibration against a reference monitor using machine-learning correction models, published as an open dataset.", true, "PUBLISHED", 34],
    ["20000000-0000-4000-8000-000000000005", 2, "Biodegradable Packaging from Agri Waste", "Investigate the mechanical and degradation properties of packaging films made from groundnut shells and cotton stalk waste abundant in Gujarat.", "Targets locally abundant agricultural residues and benchmarks against commercial PLA films under Indian climate conditions.", false, "PUBLISHED", 32],
    ["20000000-0000-4000-8000-000000000006", 2, "Solar Panel Dust Detection Study", "Measure efficiency loss due to dust accumulation on rooftop solar panels and evaluate cleaning schedules using image analysis and power output logs.", "Combines computer-vision dust scoring with real generation data to recommend an optimal, water-saving cleaning schedule.", false, "PUBLISHED", 30],
    ["20000000-0000-4000-8000-000000000007", 3, "AI Crop Disease Detection for Farmers", "A smartphone app that detects common diseases in cotton and groundnut leaves from photos using a lightweight CNN, and suggests treatments in Gujarati and Hindi.", "On-device inference that works offline in low-connectivity villages, trained on a locally collected leaf dataset.", true, "PUBLISHED", 28],
    ["20000000-0000-4000-8000-000000000008", 3, "Smart Attendance with Face Recognition", "A privacy-aware classroom attendance system using face recognition on an edge device, with consent management and an admin dashboard.", "Processes faces on-device and stores only embeddings, with explicit consent flows and anti-spoofing checks.", false, "PUBLISHED", 26],
    ["20000000-0000-4000-8000-000000000009", 3, "Malware Family Classifier from Sandbox Reports", "Train a model that classifies Windows malware families from dynamic sandbox behaviour reports (API calls, file and registry activity) to assist SOC analysts.", "Uses behaviour sequences rather than static signatures, making it resilient to packing and obfuscation.", false, "PUBLISHED", 24],
    ["20000000-0000-4000-8000-000000000010", 4, "Accessible Campus Navigation for the Visually Impaired", "An indoor navigation aid using BLE beacons and audio guidance to help visually impaired students move independently across campus buildings.", "Low-cost beacon layout with haptic and audio cues co-designed with visually impaired student volunteers.", true, "PUBLISHED", 22],
    ["20000000-0000-4000-8000-000000000011", 4, "Blood Donor Emergency Network", "A verified donor network that matches blood requests from nearby hospitals with eligible donors by blood group, location and last donation date.", "Real-time eligibility checks and hospital verification to prevent misuse and fake requests.", false, "PUBLISHED", 20],
    ["20000000-0000-4000-8000-000000000012", 4, "Digital Literacy Kiosk for Senior Citizens", "A touchscreen kiosk with guided lessons that teaches senior citizens to use UPI payments, government portals and video calls safely.", "Scam-awareness simulations built into every lesson, in local languages with large-type, voice-guided UI.", false, "PUBLISHED", 18],
    ["20000000-0000-4000-8000-000000000013", 3, "Draft: Exam Timetable Optimiser", "Constraint-solver based exam timetable generator that minimises clashes for students with backlogs and elective combinations.", "Handles backlog students explicitly with soft-constraint weighting.", false, "DRAFT", 10],
  ];

  const project_ideas: ProjectIdea[] = ideaSpecs.map(([id, category_id, title, abstract, uniqueness, is_featured, status, age]) => ({
    id,
    title,
    category_id,
    abstract,
    uniqueness,
    status,
    is_featured,
    published_at: status === "PUBLISHED" ? daysAgo(age) : null,
    created_by: tpoId,
    created_at: daysAgo(age + 1),
    updated_at: daysAgo(age),
  }));

  const mentor_profiles: StoredMentorProfile[] = [
    {
      id: "30000000-0000-4000-8000-000000000001",
      user_id: m1UserId,
      full_name: "Dr. Kavita Mehta",
      official_email: "kavita.mehta@innovatehub.edu",
      employee_id: "EMP1001",
      department: "Computer Engineering",
      designation: "Associate Professor",
      contact_number: "9876501001",
      specialization: "Machine Learning, Computer Vision",
      is_active: true,
      account_status: "ACTIVE",
      invited_at: daysAgo(45),
      created_at: daysAgo(45),
      created_by: tpoId,
    },
    {
      id: "30000000-0000-4000-8000-000000000002",
      user_id: m2UserId,
      full_name: "Prof. Rahul Iyer",
      official_email: "rahul.iyer@innovatehub.edu",
      employee_id: "EMP1002",
      department: "Information Technology",
      designation: "Assistant Professor",
      contact_number: "9876501002",
      specialization: "IoT, Embedded Systems",
      is_active: true,
      account_status: "ACTIVE",
      invited_at: daysAgo(44),
      created_at: daysAgo(44),
      created_by: tpoId,
    },
    {
      id: "30000000-0000-4000-8000-000000000003",
      user_id: m3UserId,
      full_name: "Dr. Neha Trivedi",
      official_email: "neha.trivedi@innovatehub.edu",
      employee_id: "EMP1003",
      department: "Electronics & Communication",
      designation: "Professor",
      contact_number: "9876501003",
      specialization: "Entrepreneurship, Product Design",
      is_active: true,
      account_status: "ACTIVE",
      invited_at: daysAgo(43),
      created_at: daysAgo(43),
      created_by: tpoId,
    },
  ];

  const makeStudent = (
    id: string,
    full_name: string,
    email: string,
    enrollment_number: string,
    user_id: string | null = null,
    extra: Partial<StudentProfile> = {},
  ): StudentProfile => ({
    id,
    user_id,
    full_name,
    email,
    contact_number: `98250${enrollment_number.slice(-5)}`,
    class_name: "TY-A",
    semester: 5,
    enrollment_number,
    branch: "Computer Engineering",
    department: "Faculty of Engineering & Technology",
    ...extra,
  });

  const student_profiles: StudentProfile[] = [
    // Team 1: Green Pixels (Pending)
    makeStudent("40000000-0000-4000-8000-000000000001", "Riya Patel", "riya.patel@innovatehub.edu", "220123107001", l1UserId),
    makeStudent("40000000-0000-4000-8000-000000000002", "Karan Joshi", "karan.joshi@innovatehub.edu", "220123107002"),
    makeStudent("40000000-0000-4000-8000-000000000003", "Meera Shah", "meera.shah@innovatehub.edu", "220123107003"),
    // Team 2: Code Crusaders (Modifications requested, 5 members)
    makeStudent("40000000-0000-4000-8000-000000000011", "Aarav Shah", "aarav.shah@innovatehub.edu", "220123107011", l2UserId),
    makeStudent("40000000-0000-4000-8000-000000000012", "Dev Mehta", "dev.mehta@innovatehub.edu", "220123107012"),
    makeStudent("40000000-0000-4000-8000-000000000013", "Isha Rao", "isha.rao@innovatehub.edu", "220123107013"),
    makeStudent("40000000-0000-4000-8000-000000000014", "Nikhil Desai", "nikhil.desai@innovatehub.edu", "220123107014"),
    makeStudent("40000000-0000-4000-8000-000000000015", "Pooja Nair", "pooja.nair@innovatehub.edu", "220123107015"),
    // Team 3: Pathfinders (Mentor approved -> Pending TPO Approval)
    makeStudent("40000000-0000-4000-8000-000000000021", "Zoya Khan", "zoya.khan@innovatehub.edu", "220123107021", l3UserId, { branch: "Information Technology" }),
    makeStudent("40000000-0000-4000-8000-000000000022", "Arjun Verma", "arjun.verma@innovatehub.edu", "220123107022", null, { branch: "Information Technology" }),
    makeStudent("40000000-0000-4000-8000-000000000023", "Sneha Iyer", "sneha.iyer@innovatehub.edu", "220123107023", null, { branch: "Information Technology" }),
    // Team 4: Waste Warriors (Final approved)
    makeStudent("40000000-0000-4000-8000-000000000031", "Harsh Bhatt", "harsh.bhatt@innovatehub.edu", "220123107031", l4UserId, { semester: 7, class_name: "BE-B" }),
    makeStudent("40000000-0000-4000-8000-000000000032", "Kriti Soni", "kriti.soni@innovatehub.edu", "220123107032", null, { semester: 7, class_name: "BE-B" }),
    makeStudent("40000000-0000-4000-8000-000000000033", "Om Pandya", "om.pandya@innovatehub.edu", "220123107033", null, { semester: 7, class_name: "BE-B" }),
  ];

  const teams: StoredTeam[] = [
    {
      id: "50000000-0000-4000-8000-000000000001",
      edition_year: 2027,
      registration_id: "IH-2027-01001",
      name: "Green Pixels",
      project_id: "20000000-0000-4000-8000-000000000004",
      leader_user_id: l1UserId,
      max_members: 5,
      registration_status: "PENDING",
      registration_note: null,
      project_status: "NOT_STARTED",
      submitted_at: daysAgo(2),
      reviewed_at: null,
      final_decided_at: null,
      updated_at: daysAgo(2),
    },
    {
      id: "50000000-0000-4000-8000-000000000002",
      edition_year: 2027,
      registration_id: "IH-2027-01002",
      name: "Code Crusaders",
      project_id: "20000000-0000-4000-8000-000000000007",
      leader_user_id: l2UserId,
      max_members: 5,
      registration_status: "APPROVED",
      registration_note: null,
      project_status: "MODIFICATIONS_REQUESTED",
      submitted_at: daysAgo(14),
      reviewed_at: daysAgo(12),
      final_decided_at: null,
      updated_at: daysAgo(4),
    },
    {
      id: "50000000-0000-4000-8000-000000000003",
      edition_year: 2027,
      registration_id: "IH-2027-01003",
      name: "Pathfinders",
      project_id: "20000000-0000-4000-8000-000000000010",
      leader_user_id: l3UserId,
      max_members: 5,
      registration_status: "APPROVED",
      registration_note: null,
      project_status: "MENTOR_APPROVED",
      submitted_at: daysAgo(22),
      reviewed_at: daysAgo(20),
      final_decided_at: null,
      updated_at: daysAgo(3),
    },
    {
      id: "50000000-0000-4000-8000-000000000004",
      edition_year: 2027,
      registration_id: "IH-2027-01004",
      name: "Waste Warriors",
      project_id: "20000000-0000-4000-8000-000000000001",
      leader_user_id: l4UserId,
      max_members: 5,
      registration_status: "APPROVED",
      registration_note: null,
      project_status: "FINAL_APPROVED",
      submitted_at: daysAgo(32),
      reviewed_at: daysAgo(30),
      final_decided_at: daysAgo(5),
      updated_at: daysAgo(5),
    },
  ];

  const team_members: StoredTeamMember[] = [
    { id: uid(), team_id: teams[0].id, student_id: student_profiles[0].id, is_leader: true, joined_at: daysAgo(2) },
    { id: uid(), team_id: teams[0].id, student_id: student_profiles[1].id, is_leader: false, joined_at: daysAgo(2) },
    { id: uid(), team_id: teams[0].id, student_id: student_profiles[2].id, is_leader: false, joined_at: daysAgo(2) },
    { id: uid(), team_id: teams[1].id, student_id: student_profiles[3].id, is_leader: true, joined_at: daysAgo(14) },
    { id: uid(), team_id: teams[1].id, student_id: student_profiles[4].id, is_leader: false, joined_at: daysAgo(14) },
    { id: uid(), team_id: teams[1].id, student_id: student_profiles[5].id, is_leader: false, joined_at: daysAgo(14) },
    { id: uid(), team_id: teams[1].id, student_id: student_profiles[6].id, is_leader: false, joined_at: daysAgo(14) },
    { id: uid(), team_id: teams[1].id, student_id: student_profiles[7].id, is_leader: false, joined_at: daysAgo(14) },
    { id: uid(), team_id: teams[2].id, student_id: student_profiles[8].id, is_leader: true, joined_at: daysAgo(22) },
    { id: uid(), team_id: teams[2].id, student_id: student_profiles[9].id, is_leader: false, joined_at: daysAgo(22) },
    { id: uid(), team_id: teams[2].id, student_id: student_profiles[10].id, is_leader: false, joined_at: daysAgo(22) },
    { id: uid(), team_id: teams[3].id, student_id: student_profiles[11].id, is_leader: true, joined_at: daysAgo(32) },
    { id: uid(), team_id: teams[3].id, student_id: student_profiles[12].id, is_leader: false, joined_at: daysAgo(32) },
    { id: uid(), team_id: teams[3].id, student_id: student_profiles[13].id, is_leader: false, joined_at: daysAgo(32) },
  ];

  const mentor_assignments: StoredMentorAssignment[] = [
    { id: uid(), team_id: teams[1].id, mentor_id: mentor_profiles[0].id, status: "ACTIVE", assigned_at: daysAgo(11) },
    { id: uid(), team_id: teams[2].id, mentor_id: mentor_profiles[1].id, status: "ACTIVE", assigned_at: daysAgo(19) },
    { id: uid(), team_id: teams[3].id, mentor_id: mentor_profiles[2].id, status: "ACTIVE", assigned_at: daysAgo(28) },
  ];

  const project_suggestions: Suggestion[] = [
    {
      id: uid(),
      team_id: teams[1].id,
      mentor_id: mentor_profiles[0].id,
      title: "Expand the leaf image dataset",
      details: "Collect at least 300 images per disease class from local farms under different lighting conditions before training the final model.",
      required_improvements: "Dataset collection plan with farm visit schedule",
      created_at: daysAgo(8),
    },
    {
      id: uid(),
      team_id: teams[2].id,
      mentor_id: mentor_profiles[1].id,
      title: "Run a usability test",
      details: "Test the navigation prototype with at least five visually impaired volunteers and record task completion times.",
      required_improvements: null,
      created_at: daysAgo(12),
    },
  ];

  const review_schedules: ReviewSchedule[] = [
    {
      id: "60000000-0000-4000-8000-000000000001",
      team_id: teams[1].id,
      mentor_id: mentor_profiles[0].id,
      review_date: daysAhead(5),
      review_time: "10:30",
      review_type: "PROGRESS",
      description: "Show model accuracy on the validation set and the app prototype. Lab 204.",
      status: "SCHEDULED",
      created_at: daysAgo(6),
    },
  ];

  const project_reviews: ProjectReview[] = [
    {
      id: "70000000-0000-4000-8000-000000000001",
      team_id: teams[1].id,
      mentor_id: mentor_profiles[0].id,
      schedule_id: null,
      decision: "MODIFICATIONS_REQUESTED",
      comments: "Good problem framing. The evaluation section needs per-class precision/recall and a confusion matrix.",
      required_improvements: "Add per-class metrics and a confusion matrix",
      improvement_status: "PENDING",
      review_date: daysAgo(4),
      created_at: daysAgo(4),
    },
    {
      id: "70000000-0000-4000-8000-000000000002",
      team_id: teams[2].id,
      mentor_id: mentor_profiles[1].id,
      schedule_id: null,
      decision: "CONTINUE",
      comments: "Beacon placement plan is sound. Proceed to the usability test.",
      required_improvements: null,
      improvement_status: "NOT_REQUIRED",
      review_date: daysAgo(9),
      created_at: daysAgo(9),
    },
    {
      id: "70000000-0000-4000-8000-000000000003",
      team_id: teams[2].id,
      mentor_id: mentor_profiles[1].id,
      schedule_id: null,
      decision: "ACCEPTED",
      comments: "Usability results are strong (92% task completion). Recommended for final approval.",
      required_improvements: null,
      improvement_status: "NOT_REQUIRED",
      review_date: daysAgo(3),
      created_at: daysAgo(3),
    },
    {
      id: "70000000-0000-4000-8000-000000000004",
      team_id: teams[3].id,
      mentor_id: mentor_profiles[2].id,
      schedule_id: null,
      decision: "ACCEPTED",
      comments: "Pilot with two canteens showed 38% less food waste. Excellent business model.",
      required_improvements: null,
      improvement_status: "NOT_REQUIRED",
      review_date: daysAgo(8),
      created_at: daysAgo(8),
    },
  ];

  const project_approvals: ProjectApproval[] = [
    { id: uid(), team_id: teams[2].id, stage: "MENTOR", decision: "APPROVED", comments: "Usability results are strong (92% task completion). Recommended for final approval.", created_at: daysAgo(3) },
    { id: uid(), team_id: teams[3].id, stage: "MENTOR", decision: "APPROVED", comments: "Pilot with two canteens showed 38% less food waste. Excellent business model.", created_at: daysAgo(8) },
    { id: uid(), team_id: teams[3].id, stage: "TPO", decision: "APPROVED", comments: "Outstanding impact. Approved for the innovation showcase.", created_at: daysAgo(5) },
  ];

  const notifications: StoredNotification[] = [
    { id: uid(), user_id: tpoId, title: "New team registered", message: 'Team "Green Pixels" (IH-2026-01001) registered for "Low-Cost Air Quality Sensor Network".', type: "info", link: `/tpo/teams/${teams[0].id}`, is_read: false, created_at: daysAgo(2) },
    { id: uid(), user_id: tpoId, title: "Project ready for final approval", message: 'Mentor accepted "Accessible Campus Navigation for the Visually Impaired" by Pathfinders.', type: "success", link: "/tpo/final-approvals", is_read: false, created_at: daysAgo(3) },
    { id: uid(), user_id: l2UserId, title: "Modifications requested", message: "Dr. Kavita Mehta requested modifications on your project review.", type: "warning", link: "/team/updates", is_read: false, created_at: daysAgo(4) },
    { id: uid(), user_id: l2UserId, title: "Review scheduled", message: `PROGRESS review scheduled on ${daysAhead(5)} at 10:30.`, type: "info", link: "/team/schedule", is_read: false, created_at: daysAgo(6) },
    { id: uid(), user_id: m1UserId, title: "New team assigned", message: 'You have been assigned to mentor "Code Crusaders" – AI Crop Disease Detection for Farmers.', type: "info", link: `/mentor/projects/${teams[1].id}`, is_read: true, created_at: daysAgo(11) },
    { id: uid(), user_id: l3UserId, title: "Mentor accepted project", message: "Prof. Rahul Iyer accepted your project and forwarded it for TPO final approval.", type: "success", link: "/team", is_read: false, created_at: daysAgo(3) },
    { id: uid(), user_id: l4UserId, title: "Final approval granted", message: 'Your project "Campus Food-Waste Marketplace" is FINAL APPROVED!', type: "success", link: "/team", is_read: false, created_at: daysAgo(5) },
  ];

  const email_logs: StoredEmailLog[] = [
    { id: uid(), to_email: "harsh.bhatt@innovatehub.edu", subject: "Project Final Approved – Waste Warriors", template: "tpo_final_decision", status: "SENT", error: null, attempts: 1, created_at: daysAgo(5), sent_at: daysAgo(5) },
    { id: uid(), to_email: "zoya.khan@innovatehub.edu", subject: "Mentor Accepted Project – Pathfinders", template: "mentor_review", status: "SENT", error: null, attempts: 1, created_at: daysAgo(3), sent_at: daysAgo(3) },
    { id: uid(), to_email: "aarav.shah@innovatehub.edu", subject: "Review Scheduled – Code Crusaders", template: "review_scheduled", status: "SENT", error: null, attempts: 1, created_at: daysAgo(6), sent_at: daysAgo(6) },
  ];

  // Phase 2: Generate 8 blocks per edition (2 per category × 4 categories, capacity 10 each)
  const slots: Slot[] = [];
  for (const ed of EDITIONS) {
    for (const catId of [3, 1, 4, 2]) {
      const prefix = SLOT_PREFIX_BY_CATEGORY[catId];
      for (let num = 1; num <= 2; num++) {
        slots.push({
          id: `80000000-${ed}-4000-800${catId}-00000000000${num}`,
          edition_year: ed,
          category_id: catId,
          slot_number: num,
          code: `${prefix}-${num}`,
          capacity: 10,
        });
      }
    }
  }
  const findSlot = (ed: EditionYear, code: string) => slots.find((s) => s.edition_year === ed && s.code === code)!;

  // Phase 2: Add 20 more teams for 2027 (total = 24 teams, including AI-1 full at 10/10)
  const slot_positions: SlotPosition[] = [
    { id: uid(), edition_year: 2027, slot_id: findSlot(2027, "AI-1").id, position_number: 1, team_id: teams[1].id, assigned_by: tpoId, assigned_at: daysAgo(10) },
    { id: uid(), edition_year: 2027, slot_id: findSlot(2027, "ST-1").id, position_number: 1, team_id: teams[3].id, assigned_by: tpoId, assigned_at: daysAgo(10) },
    { id: uid(), edition_year: 2027, slot_id: findSlot(2027, "SI-1").id, position_number: 1, team_id: teams[2].id, assigned_by: tpoId, assigned_at: daysAgo(10) },
    { id: uid(), edition_year: 2027, slot_id: findSlot(2027, "RS-1").id, position_number: 1, team_id: teams[0].id, assigned_by: tpoId, assigned_at: daysAgo(2) },
  ];

  const extraSpecs: [number, string, string, string, string | null, number | null][] = [
    [3, "Neural Ninjas", "Vikram Desai", "Computer Engineering", "AI-1", 2],
    [3, "Visionary Bots", "Ananya Kulkarni", "Computer Engineering", "AI-1", 3],
    [3, "DeepMind Builders", "Rohan Parmar", "Information Technology", "AI-1", 4],
    [3, "Tensor Titans", "Priya Jadeja", "Computer Science", "AI-1", 5],
    [3, "Prompt Pioneers", "Siddharth Joshi", "Computer Engineering", "AI-1", 6],
    [3, "EdgeAI Spark", "Kavya Trivedi", "Electronics & Communication", "AI-1", 7],
    [3, "AgriSense AI", "Manan Gohil", "Information Technology", "AI-1", 8],
    [3, "MedScan Labs", "Diya Rathod", "Computer Science", "AI-1", 9],
    [3, "VoiceBridge AI", "Yash Chauhan", "Computer Engineering", "AI-1", 10],
    [3, "Sentinels AI", "Neha Solanki", "Information Technology", "AI-2", 1],
    [3, "AutoGrade ML", "Kunal Dave", "Computer Science", "AI-2", 2],
    [1, "FinFlow Campus", "Tanvi Mehta", "Management", "ST-1", 2],
    [1, "SkillSwap Hub", "Aditya Bhatt", "Information Technology", "ST-1", 3],
    [1, "LocalKart D2C", "Nandini Vyas", "Management", "ST-1", 4],
    [4, "EduSign Connect", "Aryan Patel", "Computer Engineering", "SI-1", 2],
    [4, "CleanWater Mesh", "Shruti Pandya", "Civil Engineering", "SI-1", 3],
    [2, "NanoFilter Lab", "Devanshi Shah", "Mechanical Engineering", "RS-1", 2],
    [2, "SolarTrack Research", "Jayesh Parmar", "Electrical Engineering", "RS-1", 3],
    [1, "CampusPrint Express", "Maitri Shukla", "Information Technology", null, null],
    [4, "SafeRoute Women", "Hinal Barot", "Computer Science", null, null],
  ];

  let seq = 1005;
  extraSpecs.forEach(([catId, teamName, leaderName, dept, slotCode, posNum], i) => {
    const uId = `10000000-0000-4000-8000-0000000003${String(i + 1).padStart(2, "0")}`;
    const tId = `50000000-0000-4000-8000-0000000001${String(i + 1).padStart(2, "0")}`;
    const sId = `40000000-0000-4000-8000-0000000001${String(i + 1).padStart(2, "0")}`;
    const email = `${leaderName.toLowerCase().replace(/\s+/g, ".")}@innovatehub.edu`;
    const enr = `230123107${String(100 + i)}`;
    const catIdeas = project_ideas.filter((p) => p.category_id === catId && p.status === "PUBLISHED");
    const chosenIdea = catIdeas[i % catIdeas.length] ?? project_ideas[0];

    users.push({
      id: uId,
      email,
      password: LOCAL_DEFAULT_PASSWORD,
      full_name: leaderName,
      phone: `982510${String(1000 + i)}`,
      role_id: 2,
      is_active: true,
      activated_at: daysAgo(15),
      created_at: daysAgo(15),
    });

    student_profiles.push(
      makeStudent(sId, leaderName, email, enr, uId, { branch: dept, department: dept, semester: 6 }),
    );

    teams.push({
      id: tId,
      edition_year: 2027,
      registration_id: `IH-2027-0${seq++}`,
      name: teamName,
      project_id: chosenIdea.id,
      leader_user_id: uId,
      max_members: 5,
      registration_status: "APPROVED",
      registration_note: null,
      project_status: i % 3 === 0 ? "FINAL_APPROVED" : "UNDER_REVIEW",
      submitted_at: daysAgo(15 - (i % 10)),
      reviewed_at: daysAgo(10),
      final_decided_at: i % 3 === 0 ? daysAgo(4) : null,
      updated_at: daysAgo(3),
    });

    team_members.push({ id: uid(), team_id: tId, student_id: sId, is_leader: true, joined_at: daysAgo(15) });
    mentor_assignments.push({
      id: uid(),
      team_id: tId,
      mentor_id: mentor_profiles[i % mentor_profiles.length].id,
      status: "ACTIVE",
      assigned_at: daysAgo(9),
    });

    if (slotCode && posNum) {
      slot_positions.push({
        id: uid(),
        edition_year: 2027,
        slot_id: findSlot(2027, slotCode).id,
        position_number: posNum,
        team_id: tId,
        assigned_by: tpoId,
        assigned_at: daysAgo(8),
      });
    }
  });

  // Phase 2: Seed 2 Judges + Allocations + Sample Scores
  const j1UserId = "10000000-0000-4000-8000-000000000401";
  const j2UserId = "10000000-0000-4000-8000-000000000402";
  users.push(
    { id: j1UserId, email: "judge.ai@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Dr. Sameer Kulkarni", phone: "9898011101", role_id: 4, is_active: true, must_change_password: false, activated_at: daysAgo(10), created_at: daysAgo(10) },
    { id: j2UserId, email: "judge.startup@innovatehub.edu", password: LOCAL_DEFAULT_PASSWORD, full_name: "Ms. Ritu Deshmukh", phone: "9898011102", role_id: 4, is_active: true, must_change_password: false, activated_at: daysAgo(10), created_at: daysAgo(10) },
  );

  const judges: JudgeProfile[] = [
    { id: "90000000-0000-4000-8000-000000000001", user_id: j1UserId, edition_year: 2027, full_name: "Dr. Sameer Kulkarni", email: "judge.ai@innovatehub.edu", phone: "9898011101", organization: "TCS Research", designation: "Principal AI Scientist", category_id: 3, is_active: true, created_at: daysAgo(10) },
    { id: "90000000-0000-4000-8000-000000000002", user_id: j2UserId, edition_year: 2027, full_name: "Ms. Ritu Deshmukh", email: "judge.startup@innovatehub.edu", phone: "9898011102", organization: "iCreate Gujarat", designation: "Venture Partner", category_id: 1, is_active: true, created_at: daysAgo(10) },
  ];

  const judge_allocations: JudgeAllocation[] = [
    { id: uid(), edition_year: 2027, judge_id: judges[0].id, allocation_type: "SLOT", slot_id: findSlot(2027, "AI-1").id, team_id: null, created_at: daysAgo(9) },
    { id: uid(), edition_year: 2027, judge_id: judges[0].id, allocation_type: "SLOT", slot_id: findSlot(2027, "AI-2").id, team_id: null, created_at: daysAgo(9) },
    { id: uid(), edition_year: 2027, judge_id: judges[1].id, allocation_type: "SLOT", slot_id: findSlot(2027, "ST-1").id, team_id: null, created_at: daysAgo(9) },
  ];

  const ai1Teams = slot_positions.filter((p) => p.slot_id === findSlot(2027, "AI-1").id).map((p) => p.team_id);
  const st1Teams = slot_positions.filter((p) => p.slot_id === findSlot(2027, "ST-1").id).map((p) => p.team_id);
  const scores: Score[] = [
    ...ai1Teams.slice(0, 6).map((tid, idx) => ({
      id: uid(),
      edition_year: 2027 as EditionYear,
      judge_id: judges[0].id,
      team_id: tid,
      looks_score: 8 + (idx % 2),
      technical_score: 8 + ((idx + 1) % 3),
      communication_score: 7 + (idx % 3),
      innovation_score: 8 + (idx % 3),
      impact_score: 8 + ((idx + 1) % 2),
      total_score: 39 + (idx % 7),
      remarks: "Strong technical execution and live demo.",
      status: "SUBMITTED" as const,
      is_locked: true,
      submitted_at: daysAgo(1),
      unlocked_at: null,
      updated_at: daysAgo(1),
    })),
    ...st1Teams.slice(0, 2).map((tid, idx) => ({
      id: uid(),
      edition_year: 2027 as EditionYear,
      judge_id: judges[1].id,
      team_id: tid,
      looks_score: 9,
      technical_score: 8,
      communication_score: 9 - idx,
      innovation_score: 8,
      impact_score: 9,
      total_score: 43 - idx,
      remarks: "Clear market viability and pilot traction.",
      status: "SUBMITTED" as const,
      is_locked: true,
      submitted_at: daysAgo(1),
      unlocked_at: null,
      updated_at: daysAgo(1),
    })),
  ];

  // Phase 2: Seed 3 Visitors
  const visitors: Visitor[] = [
    { id: uid(), edition_year: 2027, visitor_code: "TM27-EXP-1001", visitor_type: "EXPERT", expert_subtype: "TECHNICAL", full_name: "Arvind Patel", organization: "eInfochips (Arrow Electronics)", student_count: null, email: "arvind.patel@example.com", mobile: "9825099001", created_at: daysAgo(2) },
    { id: uid(), edition_year: 2027, visitor_code: "TM27-EXP-1002", visitor_type: "EXPERT", expert_subtype: "SCHOOL", full_name: "Meenakshi Joshi", organization: "Shree Swaminarayan Gurukul School", student_count: 35, email: "meenakshi.joshi@example.com", mobile: "9825099002", created_at: daysAgo(1) },
    { id: uid(), edition_year: 2027, visitor_code: "TM27-VIS-1003", visitor_type: "GENERAL", expert_subtype: null, full_name: "Kishan Dave", organization: null, student_count: null, email: null, mobile: "9825099003", created_at: daysAgo(1) },
  ];

  // Phase 2: Sample Daily Uploads (Days 1-2)
  const daily_uploads: DailyUpload[] = [
    { id: uid(), edition_year: 2027, team_id: teams[1].id, mentor_id: mentor_profiles[0].id, day_number: 1, image_data: makeSampleThumb("Code Crusaders · Day 1", "#14213D"), caption: "Booth setup & CNN leaf dataset validation chart", uploaded_by: l2UserId, created_at: daysAgo(2) },
    { id: uid(), edition_year: 2027, team_id: teams[1].id, mentor_id: mentor_profiles[0].id, day_number: 2, image_data: makeSampleThumb("Code Crusaders · Day 2", "#0D9488"), caption: "Live mobile prototype running offline inference", uploaded_by: l2UserId, created_at: daysAgo(1) },
    { id: uid(), edition_year: 2027, team_id: teams[3].id, mentor_id: mentor_profiles[2].id, day_number: 1, image_data: makeSampleThumb("Waste Warriors · Day 1", "#2563EB"), caption: "Canteen vendor dashboard demo", uploaded_by: l4UserId, created_at: daysAgo(2) },
  ];

  return {
    nextRegSeq: seq,
    nextVisitorSeq: 1004,
    users,
    project_ideas,
    student_profiles,
    teams,
    team_members,
    mentor_profiles,
    mentor_assignments,
    additional_member_requests: [],
    project_suggestions,
    review_schedules,
    project_reviews,
    project_approvals,
    notifications,
    email_logs,
    slots,
    slot_positions,
    daily_uploads,
    visitors,
    judges,
    judge_allocations,
    scores,
  };
}

let memoryFallbackDB: LocalDB | null = null;
let memoryFallbackSession: Session | null = null;
let readyPromise: Promise<void> | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function hasHttpOrigin(): boolean {
  return typeof window !== "undefined" && typeof fetch === "function" && window.location?.protocol?.startsWith("http") === true;
}

async function postDbToDisk(db: LocalDB): Promise<void> {
  if (!hasHttpOrigin()) return;
  try {
    await fetch("/api/local-db", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ db }),
    });
  } catch { /* ignore when static preview has no middleware */ }
}

async function ensureReady(): Promise<void> {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    if (hasHttpOrigin()) {
      try {
        const res = await fetch("/api/local-db");
        if (res.ok) {
          const parsed = (await res.json()) as { db?: LocalDB | null };
          if (parsed.db && Array.isArray(parsed.db.slots) && parsed.db.slots.length > 0) {
            memoryFallbackDB = parsed.db;
            try { window.localStorage.setItem(DB_KEY, JSON.stringify(parsed.db)); } catch { /* ignore */ }
            return;
          }
        }
      } catch { /* fall back to localStorage */ }
    }
    let initial: LocalDB | null = null;
    try {
      const raw = window.localStorage.getItem(DB_KEY);
      if (raw) initial = JSON.parse(raw) as LocalDB;
    } catch { /* ignore */ }
    if (!initial) initial = memoryFallbackDB ?? createSeedDB();
    memoryFallbackDB = initial;
    try { window.localStorage.setItem(DB_KEY, JSON.stringify(initial)); } catch { /* ignore */ }
    await postDbToDisk(initial);
  })();
  return readyPromise;
}

function readDB(): LocalDB {
  if (memoryFallbackDB) return memoryFallbackDB;
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (raw) {
      memoryFallbackDB = JSON.parse(raw) as LocalDB;
      return memoryFallbackDB;
    }
  } catch { /* ignore storage restrictions */ }
  const seed = createSeedDB();
  memoryFallbackDB = seed;
  try { window.localStorage.setItem(DB_KEY, JSON.stringify(seed)); } catch { /* ignore */ }
  return seed;
}

function writeDB(db: LocalDB): Promise<void> {
  memoryFallbackDB = db;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch { /* ignore storage restrictions */ }
  writeQueue = writeQueue.then(() => postDbToDisk(db));
  return writeQueue;
}

function makeSession(userRow: StoredUser): Session {
  const user: User = {
    id: userRow.id,
    app_metadata: { role: ROLE_BY_ID[userRow.role_id] },
    user_metadata: { full_name: userRow.full_name },
    aud: "authenticated",
    created_at: userRow.created_at,
    email: userRow.email,
  };
  return {
    access_token: `local-token-${userRow.id}`,
    refresh_token: `local-refresh-${userRow.id}`,
    expires_in: 3600 * 24,
    expires_at: Math.floor(Date.now() / 1000) + 3600 * 24,
    token_type: "bearer",
    user,
  };
}

function readSession(): Session | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw) as Session;
  } catch { /* ignore */ }
  return memoryFallbackSession;
}

function writeSession(s: Session | null) {
  memoryFallbackSession = s;
  try {
    if (s) window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else window.localStorage.removeItem(SESSION_KEY);
  } catch { /* ignore */ }
}

export async function resetLocalDemoData() {
  writeSession(null);
  const seed = createSeedDB();
  readyPromise = Promise.resolve();
  if (hasHttpOrigin()) {
    try { await fetch("/api/local-db", { method: "DELETE" }); } catch { /* ignore */ }
  }
  await writeDB(seed);
  emitAuth("SIGNED_OUT", null);
  emitNotifications();
}

type AuthListener = (event: string, session: Session | null) => void;
const authListeners = new Set<AuthListener>();
const notifListeners = new Set<() => void>();

function emitAuth(event: string, session: Session | null) {
  authListeners.forEach((cb) => {
    try { cb(event, session); } catch { /* ignore */ }
  });
}

function emitNotifications() {
  notifListeners.forEach((cb) => {
    try { cb(); } catch { /* ignore */ }
  });
}

function getCurrentUser(db: LocalDB): StoredUser | null {
  const s = readSession();
  if (!s) return null;
  return db.users.find((u) => u.id === s.user.id) ?? null;
}

function currentRole(db: LocalDB): RoleName | null {
  const u = getCurrentUser(db);
  return u ? ROLE_BY_ID[u.role_id] : null;
}

function notifyUser(db: LocalDB, userId: string | null | undefined, title: string, message: string, type = "info", link: string | null = null) {
  if (!userId) return;
  db.notifications.unshift({ id: uid(), user_id: userId, title, message, type, link, is_read: false, created_at: nowIso() });
}

function notifyTpos(db: LocalDB, title: string, message: string, type = "info", link: string | null = null) {
  db.users.filter((u) => u.role_id === 1 && u.is_active).forEach((u) => notifyUser(db, u.id, title, message, type, link));
}

interface QueuedEmailMeta {
  logId: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

const pendingEmailPayloads = new Map<string, QueuedEmailMeta>();

function buildEmailHtml(subject: string, lines: string[], cta?: { label: string; url: string }) {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  const body = lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.65;color:#172B65">${esc(l)}</p>`).join("");
  const button = cta
    ? `<p style="margin:20px 0"><a href="${esc(cta.url)}" style="background:#F47735;color:#FFFFFF;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:700;display:inline-block">${esc(cta.label)} &rarr;</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;padding:24px 12px;background:#F8F7F5;font-family:'Plus Jakarta Sans',Segoe UI,Arial,sans-serif;color:#172B65"><div style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E9E8EF;border-radius:18px;overflow:hidden"><div style="height:5px;background:#F47735"></div><div style="background:#101D46;padding:22px 26px"><span style="font-size:22px;font-weight:800;color:#FFFFFF;vertical-align:middle">TECHMANJARI</span><span style="display:inline-block;margin-left:8px;padding:3px 11px;background:#F47735;color:#FFFFFF;border-radius:999px;font-family:monospace;font-size:13px;font-weight:800;vertical-align:middle">2027</span><div style="margin-top:6px;font-size:12px;color:#F5D9CC">Gyanmanjari Innovative University &middot; Annual Science &amp; Tech Fest</div></div><div style="background:#F5D9CC;padding:14px 26px;border-bottom:1px solid #E9E8EF"><h2 style="margin:0;font-size:18px;font-weight:800;color:#172B65">${esc(subject)}</h2></div><div style="padding:26px">${body}${button}</div><div style="padding:16px 26px;background:#E9E8EF;font-size:12px;color:#172B65"><strong>TechManjari 2027</strong> &middot; Gyanmanjari Innovative University</div></div></body></html>`;
  const text = `TECHMANJARI 2027\n${subject}\n\n${lines.join("\n")}${cta ? `\n\n${cta.label}: ${cta.url}` : ""}`;
  return { html, text };
}

function queueEmail(db: LocalDB, to_email: string, subject: string, template: string, lines: string[] = [], cta?: { label: string; url: string }) {
  const id = uid();
  const rendered = buildEmailHtml(subject, lines.length ? lines : [subject], cta);
  db.email_logs.unshift({
    id,
    to_email,
    subject,
    template,
    status: "QUEUED",
    error: null,
    attempts: 0,
    created_at: nowIso(),
    sent_at: null,
  });
  pendingEmailPayloads.set(id, { logId: id, to: to_email, subject, ...rendered });
}

async function flushQueuedEmails(db: LocalDB): Promise<{ sent: number; failed: number; skipped: number }> {
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  const queued = db.email_logs.filter((e) => e.status === "QUEUED");
  for (const row of queued) {
    row.attempts += 1;
    const meta = pendingEmailPayloads.get(row.id) ?? {
      logId: row.id,
      to: row.to_email,
      subject: row.subject,
      ...buildEmailHtml(row.subject, [row.subject]),
    };
    pendingEmailPayloads.delete(row.id);

    if (!hasHttpOrigin()) {
      row.status = "SKIPPED";
      row.error = "Local Mode: set RESEND_API_KEY in .env to deliver real emails";
      skipped++;
      continue;
    }

    try {
      const resp = await fetch("/api/local-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: meta.to, subject: meta.subject, html: meta.html, text: meta.text }),
      });
      const result = (await resp.json().catch(() => ({}))) as { sent?: boolean; skipped?: boolean; reason?: string; error?: string };
      if (result.sent) {
        row.status = "SENT";
        row.sent_at = nowIso();
        row.error = null;
        sent++;
      } else if (result.skipped) {
        row.status = "SKIPPED";
        row.error = result.reason ?? "RESEND_API_KEY not configured";
        skipped++;
      } else {
        row.status = "FAILED";
        row.error = result.error ?? "Email delivery failed";
        failed++;
      }
    } catch (e) {
      row.status = "FAILED";
      row.error = e instanceof Error ? e.message : String(e);
      failed++;
    }
  }
  return { sent, failed, skipped };
}

function mentorTeamIds(db: LocalDB, userId: string): Set<string> {
  const mp = db.mentor_profiles.find((m) => m.user_id === userId && m.is_active);
  if (!mp) return new Set();
  return new Set(db.mentor_assignments.filter((a) => a.mentor_id === mp.id && a.status === "ACTIVE").map((a) => a.team_id));
}

function leaderTeamIds(db: LocalDB, userId: string): Set<string> {
  return new Set(db.teams.filter((t) => t.leader_user_id === userId).map((t) => t.id));
}

function judgeContextLocal(db: LocalDB, userId: string): { judge: JudgeProfile | null; teamIds: Set<string> } {
  const judge = db.judges.find((j) => j.user_id === userId && j.is_active) ?? null;
  if (!judge) return { judge: null, teamIds: new Set() };
  const teamIds = new Set<string>();
  const allocs = db.judge_allocations.filter((a) => a.judge_id === judge.id);
  for (const a of allocs) {
    if (a.allocation_type === "TEAM" && a.team_id) teamIds.add(a.team_id);
    if (a.allocation_type === "SLOT" && a.slot_id) {
      db.slot_positions.filter((p) => p.slot_id === a.slot_id).forEach((p) => teamIds.add(p.team_id));
    }
  }
  return { judge, teamIds };
}

function hydrateTeamFull(db: LocalDB, row: StoredTeam): Team {
  const pos = db.slot_positions.find((p) => p.team_id === row.id && p.edition_year === row.edition_year);
  const slot = pos ? db.slots.find((s) => s.id === pos.slot_id) : undefined;
  return {
    ...row,
    project: db.project_ideas.find((p) => p.id === row.project_id) ?? undefined,
    members: db.team_members
      .filter((tm) => tm.team_id === row.id)
      .map((tm) => ({ ...tm, student: db.student_profiles.find((s) => s.id === tm.student_id)! }))
      .filter((tm) => Boolean(tm.student)),
    assignments: db.mentor_assignments
      .filter((a) => a.team_id === row.id)
      .map((a) => ({ ...a, mentor: db.mentor_profiles.find((m) => m.id === a.mentor_id) })),
    slot_position: pos && slot ? { ...pos, slot_code: slot.code, location_code: formatLocationCode(slot.code, pos.position_number), slot } : null,
  };
}

function hydrateRow(db: LocalDB, table: string, row: any, selectSpec: string): any {
  const out = { ...row };
  if (table === "users") {
    if (selectSpec.includes("roles(")) {
      const r = ROLE_BY_ID[row.role_id as 1 | 2 | 3 | 4];
      out.roles = r ? { name: r } : null;
    }
  } else if (table === "project_ideas") {
    if (selectSpec.includes("creator:")) {
      const u = db.users.find((x) => x.id === row.created_by);
      out.creator = u ? { full_name: u.full_name } : null;
    }
  } else if (table === "teams") {
    const pos = db.slot_positions.find((p) => p.team_id === row.id && p.edition_year === row.edition_year);
    const slot = pos ? db.slots.find((s) => s.id === pos.slot_id) : undefined;
    out.slot_position = pos && slot ? { ...pos, slot_code: slot.code, location_code: formatLocationCode(slot.code, pos.position_number), slot } : null;
    if (selectSpec.includes("project:project_ideas")) {
      out.project = db.project_ideas.find((p) => p.id === row.project_id) ?? undefined;
    }
    if (selectSpec.includes("members:team_members")) {
      out.members = db.team_members
        .filter((tm) => tm.team_id === row.id)
        .map((tm) => ({
          ...tm,
          student: db.student_profiles.find((s) => s.id === tm.student_id)!,
        }))
        .filter((tm) => Boolean(tm.student));
    }
    if (selectSpec.includes("assignments:mentor_assignments")) {
      out.assignments = db.mentor_assignments
        .filter((a) => a.team_id === row.id)
        .map((a) => ({
          ...a,
          mentor: db.mentor_profiles.find((m) => m.id === a.mentor_id),
        }));
    }
  } else if (table === "project_suggestions") {
    if (selectSpec.includes("mentor:mentor_profiles")) {
      const m = db.mentor_profiles.find((x) => x.id === row.mentor_id);
      out.mentor = m ? { full_name: m.full_name } : undefined;
    }
    if (selectSpec.includes("team:teams")) {
      const t = db.teams.find((x) => x.id === row.team_id);
      out.team = t ? { name: t.name } : undefined;
    }
  } else if (table === "project_reviews") {
    if (selectSpec.includes("mentor:mentor_profiles")) {
      const m = db.mentor_profiles.find((x) => x.id === row.mentor_id);
      out.mentor = m ? { full_name: m.full_name } : undefined;
    }
    if (selectSpec.includes("team:teams")) {
      const t = db.teams.find((x) => x.id === row.team_id);
      const p = t ? db.project_ideas.find((x) => x.id === t.project_id) : undefined;
      out.team = t ? { name: t.name, project: p ? { title: p.title } : undefined } : undefined;
    }
  } else if (table === "review_schedules") {
    if (selectSpec.includes("team:teams")) {
      const t = db.teams.find((x) => x.id === row.team_id);
      out.team = t ? { name: t.name, registration_id: t.registration_id } : undefined;
    }
  } else if (table === "additional_member_requests") {
    if (selectSpec.includes("team:teams")) {
      const t = db.teams.find((x) => x.id === row.team_id);
      out.team = t ? { id: t.id, name: t.name, registration_id: t.registration_id, max_members: t.max_members } : undefined;
    }
  }
  return out;
}

function scopeRows(db: LocalDB, table: string): any[] {
  const user = getCurrentUser(db);
  const role = user ? ROLE_BY_ID[user.role_id] : null;
  switch (table) {
    case "users":
      return user ? (role === "tpo" ? db.users : db.users.filter((u) => u.id === user.id)) : [];
    case "project_ideas":
      return role === "tpo" ? db.project_ideas : db.project_ideas.filter((i) => i.status === "PUBLISHED");
    case "teams":
      if (role === "tpo") return db.teams;
      if (role === "team_leader" && user) return db.teams.filter((t) => t.leader_user_id === user.id);
      if (role === "mentor" && user) {
        const ids = mentorTeamIds(db, user.id);
        return db.teams.filter((t) => ids.has(t.id));
      }
      if (role === "judge" && user) {
        const { teamIds } = judgeContextLocal(db, user.id);
        return db.teams.filter((t) => teamIds.has(t.id));
      }
      return [];
    case "mentor_profiles":
      return role === "tpo" ? db.mentor_profiles : [];
    case "mentor_assignments":
      return role === "tpo" ? db.mentor_assignments : [];
    case "visitors":
      return role === "tpo" ? db.visitors : [];
    case "judges":
      if (role === "tpo") return db.judges;
      if (role === "judge" && user) return db.judges.filter((j) => j.user_id === user.id);
      return [];
    case "judge_allocations":
    case "scores": {
      if (role === "tpo") return db[table];
      if (role === "judge" && user) {
        const { judge } = judgeContextLocal(db, user.id);
        return judge ? db[table].filter((r: any) => r.judge_id === judge.id) : [];
      }
      return [];
    }
    case "daily_uploads": {
      if (role === "tpo") return db.daily_uploads;
      if (role === "team_leader" && user) {
        const ids = leaderTeamIds(db, user.id);
        return db.daily_uploads.filter((d) => ids.has(d.team_id));
      }
      if (role === "mentor" && user) {
        const ids = mentorTeamIds(db, user.id);
        return db.daily_uploads.filter((d) => ids.has(d.team_id));
      }
      if (role === "judge" && user) {
        const { teamIds } = judgeContextLocal(db, user.id);
        return db.daily_uploads.filter((d) => teamIds.has(d.team_id));
      }
      return [];
    }
    case "notifications":
      return user ? db.notifications.filter((n) => n.user_id === user.id) : [];
    case "email_logs":
      return role === "tpo" ? db.email_logs : [];
    case "additional_member_requests":
      if (role === "tpo") return db.additional_member_requests;
      if (role === "team_leader" && user) {
        const ids = leaderTeamIds(db, user.id);
        return db.additional_member_requests.filter((r) => ids.has(r.team_id));
      }
      return [];
    case "project_suggestions":
    case "project_reviews":
    case "review_schedules":
    case "project_approvals": {
      if (role === "tpo") return db[table];
      if (role === "team_leader" && user) {
        const ids = leaderTeamIds(db, user.id);
        return db[table].filter((r: any) => ids.has(r.team_id));
      }
      if (role === "mentor" && user) {
        const ids = mentorTeamIds(db, user.id);
        return db[table].filter((r: any) => ids.has(r.team_id));
      }
      return [];
    }
    default:
      return (db as any)[table] ?? [];
  }
}

class LocalQueryBuilder {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private selectSpec = "*";
  private selectOpts: { count?: string; head?: boolean } = {};
  private payload: any = null;
  private filters: ((r: any) => boolean)[] = [];
  private orders: { col: string; ascending: boolean }[] = [];
  private limitVal: number | null = null;
  private singleMode: "none" | "maybeSingle" = "none";

  constructor(private table: string) {}

  select(columns = "*", opts: { count?: string; head?: boolean } = {}) {
    if (this.op === "select") {
      this.selectSpec = columns;
      this.selectOpts = opts;
    } else {
      this.selectSpec = columns;
    }
    return this;
  }

  insert(values: any) {
    this.op = "insert";
    this.payload = values;
    return this;
  }

  update(values: any) {
    this.op = "update";
    this.payload = values;
    return this;
  }

  delete() {
    this.op = "delete";
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push((r) => r[col] === val);
    return this;
  }

  neq(col: string, val: any) {
    this.filters.push((r) => r[col] !== val);
    return this;
  }

  gte(col: string, val: any) {
    this.filters.push((r) => String(r[col] ?? "") >= String(val ?? ""));
    return this;
  }

  order(col: string, opts: { ascending?: boolean } = {}) {
    this.orders.push({ col, ascending: opts.ascending ?? true });
    return this;
  }

  limit(n: number) {
    this.limitVal = n;
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybeSingle";
    return this;
  }

  private async execute(): Promise<{ data: any; error: any; count?: number | null }> {
    await ensureReady();
    const db = readDB();
    const role = currentRole(db);

    if (this.op === "select") {
      let rows = scopeRows(db, this.table).filter((r) => this.filters.every((f) => f(r)));
      if (this.orders.length > 0) {
        rows = [...rows].sort((a, b) => {
          for (const o of this.orders) {
            const av = a[o.col];
            const bv = b[o.col];
            if (av === bv) continue;
            if (av == null) return o.ascending ? 1 : -1;
            if (bv == null) return o.ascending ? -1 : 1;
            const cmp = typeof av === "boolean"
              ? Number(av) - Number(bv)
              : String(av).localeCompare(String(bv));
            if (cmp !== 0) return o.ascending ? cmp : -cmp;
          }
          return 0;
        });
      }
      const totalCount = rows.length;
      if (this.limitVal !== null) rows = rows.slice(0, this.limitVal);
      if (this.selectOpts.head) {
        return { data: null, error: null, count: totalCount };
      }
      const hydrated = rows.map((r) => hydrateRow(db, this.table, r, this.selectSpec));
      if (this.singleMode === "maybeSingle") {
        return { data: hydrated[0] ?? null, error: null };
      }
      return { data: hydrated, error: null, count: this.selectOpts.count === "exact" ? totalCount : undefined };
    }

    if (this.op === "insert") {
      if (this.table === "project_ideas") {
        if (role !== "tpo") return { data: null, error: { message: "Only the TPO can create ideas" } };
        const items = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((p: any) => {
          const ts = nowIso();
          return {
            id: uid(),
            title: String(p.title ?? "").trim(),
            category_id: Number(p.category_id),
            abstract: String(p.abstract ?? "").trim(),
            uniqueness: String(p.uniqueness ?? "").trim(),
            status: p.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
            is_featured: Boolean(p.is_featured),
            published_at: p.status === "PUBLISHED" ? ts : null,
            created_by: p.created_by ?? getCurrentUser(db)?.id ?? null,
            created_at: ts,
            updated_at: ts,
          } satisfies ProjectIdea;
        });
        db.project_ideas.unshift(...items);
        await writeDB(db);
        return { data: Array.isArray(this.payload) ? items : items[0], error: null };
      }

      if (this.table === "mentor_profiles") {
        if (role !== "tpo") return { data: null, error: { message: "Only the TPO can add mentors" } };
        const p = this.payload;
        const email = String(p.official_email ?? "").trim().toLowerCase();
        const empId = String(p.employee_id ?? "").trim();
        if (db.mentor_profiles.some((m) => m.official_email.toLowerCase() === email)) {
          return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint official_email" } };
        }
        if (db.mentor_profiles.some((m) => m.employee_id.toLowerCase() === empId.toLowerCase())) {
          return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint employee_id" } };
        }
        const row: StoredMentorProfile = {
          id: uid(),
          user_id: null,
          full_name: String(p.full_name ?? "").trim(),
          official_email: email,
          employee_id: empId,
          department: String(p.department ?? "").trim(),
          designation: String(p.designation ?? "").trim(),
          contact_number: String(p.contact_number ?? "").trim(),
          specialization: String(p.specialization ?? "").trim(),
          is_active: true,
          account_status: "NOT_INVITED",
          invited_at: null,
          created_at: nowIso(),
          created_by: p.created_by ?? getCurrentUser(db)?.id ?? null,
        };
        db.mentor_profiles.unshift(row);
        await writeDB(db);
        return { data: row, error: null };
      }
    }

    if (this.op === "update") {
      if (this.table === "notifications") {
        const user = getCurrentUser(db);
        if (!user) return { data: null, error: { message: "Not authenticated" } };
        const matched = db.notifications.filter((n) => n.user_id === user.id && this.filters.every((f) => f(n)));
        matched.forEach((n) => Object.assign(n, this.payload));
        await writeDB(db);
        emitNotifications();
        return { data: matched, error: null };
      }

      if (this.table === "project_ideas") {
        if (role !== "tpo") return { data: null, error: { message: "Only the TPO can update ideas" } };
        const matched = db.project_ideas.filter((i) => this.filters.every((f) => f(i)));
        const ts = nowIso();
        matched.forEach((i) => {
          const nextStatus = this.payload.status ?? i.status;
          Object.assign(i, this.payload, {
            updated_at: ts,
            published_at: nextStatus === "PUBLISHED" ? (i.published_at ?? ts) : null,
          });
        });
        await writeDB(db);
        return { data: matched, error: null };
      }

      if (this.table === "mentor_profiles") {
        if (role !== "tpo") return { data: null, error: { message: "Only the TPO can update mentors" } };
        const matched = db.mentor_profiles.filter((m) => this.filters.every((f) => f(m)));
        for (const m of matched) {
          if (this.payload.employee_id && db.mentor_profiles.some((x) => x.id !== m.id && x.employee_id.toLowerCase() === String(this.payload.employee_id).toLowerCase())) {
            return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint employee_id" } };
          }
          Object.assign(m, this.payload);
        }
        await writeDB(db);
        return { data: matched, error: null };
      }
    }

    if (this.op === "delete") {
      if (this.table === "project_ideas") {
        if (role !== "tpo") return { data: null, error: { message: "Only the TPO can delete ideas" } };
        const toDelete = db.project_ideas.filter((i) => this.filters.every((f) => f(i)));
        for (const idea of toDelete) {
          if (db.teams.some((t) => t.project_id === idea.id)) {
            return { data: null, error: { code: "23503", message: "Teams are registered for this idea. Unpublish it instead." } };
          }
        }
        const ids = new Set(toDelete.map((i) => i.id));
        db.project_ideas = db.project_ideas.filter((i) => !ids.has(i.id));
        await writeDB(db);
        return { data: toDelete, error: null };
      }
    }

    return { data: null, error: { message: `Unsupported operation ${this.op} on ${this.table}` } };
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

function validateStudentInput(db: LocalDB, s: any, ignoreStudentId?: string) {
  const enr = String(s.enrollment_number ?? "").trim().toUpperCase();
  const email = String(s.email ?? "").trim().toLowerCase();
  if (db.student_profiles.some((x) => x.id !== ignoreStudentId && x.enrollment_number.toUpperCase() === enr)) {
    throw new Error(`Enrollment number ${enr} is already registered in a team`);
  }
  if (db.student_profiles.some((x) => x.id !== ignoreStudentId && x.email.toLowerCase() === email)) {
    throw new Error(`Email ${email} is already registered in a team`);
  }
}

export async function localRpc<T = unknown>(fn: string, args: Record<string, any> = {}): Promise<T> {
  await ensureReady();
  const db = readDB();
  const user = getCurrentUser(db);
  const role = user ? ROLE_BY_ID[user.role_id] : null;

  switch (fn) {
    case "get_public_stats": {
      const ed = parseEdition(args.p_edition);
      const pubIdeas = db.project_ideas.filter((i) => i.status === "PUBLISHED");
      const regIds = Array.from(
        new Set(db.teams.filter((t) => t.edition_year === ed && t.registration_status !== "REJECTED").map((t) => t.project_id)),
      );
      return {
        ideas: pubIdeas.length,
        teams: db.teams.length,
        students: db.student_profiles.length,
        mentors: db.mentor_profiles.filter((m) => m.is_active).length,
        approved: db.teams.filter((t) => t.project_status === "FINAL_APPROVED").length,
        by_category: CATEGORIES.map((c) => ({
          slug: c.slug,
          count: pubIdeas.filter((i) => i.category_id === c.id).length,
        })),
        registered_idea_ids: regIds,
      } as T;
    }

    case "get_registered_idea_ids": {
      const ed = parseEdition(args.p_edition);
      return Array.from(
        new Set(db.teams.filter((t) => t.edition_year === ed && t.registration_status !== "REJECTED").map((t) => t.project_id)),
      ) as T;
    }

    case "check_enrollment_available": {
      const enr = String(args.p_enrollment ?? "").trim().toUpperCase();
      return (!db.student_profiles.some((s) => s.enrollment_number.toUpperCase() === enr)) as T;
    }

    case "check_team_name_available": {
      const name = String(args.p_name ?? "").trim().toLowerCase();
      return (!db.teams.some((t) => t.name.toLowerCase() === name)) as T;
    }

    case "mark_account_activated": {
      if (!user) throw new Error("Not authenticated");
      user.activated_at = user.activated_at ?? nowIso();
      user.must_change_password = false;
      if (user.role_id === 3) {
        const m = db.mentor_profiles.find((x) => x.user_id === user.id);
        if (m) m.account_status = "ACTIVE";
      }
      await writeDB(db);
      return undefined as T;
    }

    case "update_my_profile": {
      if (!user) throw new Error("Not authenticated");
      user.full_name = String(args.p_full_name ?? user.full_name).trim();
      user.phone = args.p_phone ? String(args.p_phone).trim() : null;
      await writeDB(db);
      return undefined as T;
    }

    case "mark_all_notifications_read": {
      if (!user) throw new Error("Not authenticated");
      db.notifications.filter((n) => n.user_id === user.id).forEach((n) => { n.is_read = true; });
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "tpo_dashboard_stats": {
      if (role !== "tpo") throw new Error("Only the TPO can view dashboard stats");
      const ed = parseEdition(args.p_edition);
      const edTeams = db.teams.filter((t) => (t.edition_year ?? 2027) === ed);
      const edTeamIds = new Set(edTeams.map((t) => t.id));
      const activeMentors = db.mentor_profiles.filter((m) => m.is_active);
      const assignedMentorIds = new Set(db.mentor_assignments.filter((a) => a.status === "ACTIVE" && edTeamIds.has(a.team_id)).map((a) => a.mentor_id));
      const approvedTeams = edTeams.filter((t) => t.registration_status === "APPROVED");
      const assignedTeamIds = new Set(db.mentor_assignments.filter((a) => a.status === "ACTIVE" && edTeamIds.has(a.team_id)).map((a) => a.team_id));
      const studentIdsInEd = new Set(db.team_members.filter((tm) => edTeamIds.has(tm.team_id)).map((tm) => tm.student_id));
      const months: { month: string; teams: number }[] = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = d.toLocaleString("en-US", { month: "short" });
        const count = edTeams.filter((t) => {
          const sd = new Date(t.submitted_at);
          return sd.getFullYear() === d.getFullYear() && sd.getMonth() === d.getMonth();
        }).length;
        months.push({ month: label, teams: count });
      }
      return {
        total_ideas: db.project_ideas.length,
        published_ideas: db.project_ideas.filter((i) => i.status === "PUBLISHED").length,
        total_teams: edTeams.length,
        total_students: studentIdsInEd.size,
        assigned_mentors: assignedMentorIds.size,
        total_mentors: activeMentors.length,
        pending_registrations: edTeams.filter((t) => t.registration_status === "PENDING").length,
        pending_member_requests: db.additional_member_requests.filter((r) => r.status === "PENDING" && edTeamIds.has(r.team_id)).length,
        pending_mentor_reviews: edTeams.filter((t) => ["NOT_STARTED", "UNDER_REVIEW", "MODIFICATIONS_REQUESTED"].includes(t.project_status) && t.registration_status === "APPROVED").length,
        awaiting_final: edTeams.filter((t) => t.project_status === "MENTOR_APPROVED").length,
        approved_projects: edTeams.filter((t) => t.project_status === "FINAL_APPROVED").length,
        unassigned_teams: approvedTeams.filter((t) => !assignedTeamIds.has(t.id)).length,
        placed_teams: db.slot_positions.filter((p) => p.edition_year === ed).length,
        total_visitor_passes: db.visitors.filter((v) => v.edition_year === ed).length,
        school_students: db.visitors.filter((v) => v.edition_year === ed && v.visitor_type === "EXPERT" && v.expert_subtype === "SCHOOL").reduce((s, v) => s + (v.student_count ?? 0), 0),
        total_visitors:
          db.visitors.filter((v) => v.edition_year === ed).length +
          db.visitors.filter((v) => v.edition_year === ed && v.visitor_type === "EXPERT" && v.expert_subtype === "SCHOOL").reduce((s, v) => s + (v.student_count ?? 0), 0),
        total_judges: db.judges.filter((j) => j.edition_year === ed && j.is_active).length,
        by_category: CATEGORIES.map((c) => ({
          name: c.name,
          slug: c.slug,
          ideas: db.project_ideas.filter((i) => i.category_id === c.id).length,
          teams: edTeams.filter((t) => db.project_ideas.find((i) => i.id === t.project_id)?.category_id === c.id).length,
        })),
        registration_stats: ["PENDING", "APPROVED", "REJECTED"].map((status) => ({
          status,
          count: edTeams.filter((t) => t.registration_status === status).length,
        })),
        approval_stats: ["NOT_STARTED", "UNDER_REVIEW", "MODIFICATIONS_REQUESTED", "MENTOR_APPROVED", "FINAL_APPROVED", "REJECTED"].map((status) => ({
          status,
          count: edTeams.filter((t) => t.project_status === status).length,
        })),
        monthly_registrations: months,
      } as T;
    }

    case "tpo_set_registration_status": {
      if (role !== "tpo") throw new Error("Only the TPO can review registrations");
      const team = db.teams.find((t) => t.id === args.p_team);
      if (!team) throw new Error("Team not found");
      if (team.registration_status !== "PENDING") throw new Error("Registration was already decided");
      team.registration_status = args.p_status;
      team.registration_note = args.p_note ?? null;
      team.reviewed_at = nowIso();
      team.updated_at = nowIso();
      if (args.p_status === "REJECTED") team.project_status = "REJECTED";
      const leader = db.users.find((u) => u.id === team.leader_user_id);
      notifyUser(
        db,
        team.leader_user_id,
        args.p_status === "APPROVED" ? "Team registration approved" : "Team registration rejected",
        args.p_status === "APPROVED"
          ? `Your team "${team.name}" (${team.registration_id}) has been approved. A mentor will be assigned shortly.`
          : `Your registration for "${team.name}" was rejected: ${args.p_note || "See TPO note."}`,
        args.p_status === "APPROVED" ? "success" : "error",
        "/team",
      );
      if (leader) queueEmail(db, leader.email, `Registration ${args.p_status} – ${team.name}`, "registration_decision");
      await flushQueuedEmails(db);
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "tpo_decide_member_request": {
      if (role !== "tpo") throw new Error("Only the TPO can decide member requests");
      const req = db.additional_member_requests.find((r) => r.id === args.p_request);
      if (!req || req.status !== "PENDING") throw new Error("Request not found or already decided");
      const team = db.teams.find((t) => t.id === req.team_id);
      if (!team) throw new Error("Team not found");
      req.status = args.p_approve ? "APPROVED" : "REJECTED";
      req.decision_note = args.p_note ?? null;
      req.decided_at = nowIso();
      if (args.p_approve) {
        team.max_members += req.requested_count;
        team.updated_at = nowIso();
      }
      const leader = db.users.find((u) => u.id === team.leader_user_id);
      notifyUser(
        db,
        team.leader_user_id,
        args.p_approve ? "Additional member request approved" : "Additional member request rejected",
        args.p_approve
          ? `Your limit is now ${team.max_members} members. You can add them in My Team.`
          : `Your request for additional members was rejected${args.p_note ? `: ${args.p_note}` : "."}`,
        args.p_approve ? "success" : "error",
        "/team/members",
      );
      if (leader) queueEmail(db, leader.email, `Member Request ${req.status} – ${team.name}`, "member_request_decision");
      await flushQueuedEmails(db);
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "tpo_final_decision": {
      if (role !== "tpo") throw new Error("Only the TPO can grant final approval");
      const team = db.teams.find((t) => t.id === args.p_team);
      if (!team) throw new Error("Team not found");
      if (team.project_status !== "MENTOR_APPROVED") throw new Error("Project must be mentor-approved first");
      const decision = args.p_decision as "APPROVED" | "REJECTED" | "MODIFICATIONS_REQUESTED";
      const ts = nowIso();
      team.project_status = decision === "APPROVED" ? "FINAL_APPROVED" : decision === "REJECTED" ? "REJECTED" : "MODIFICATIONS_REQUESTED";
      team.updated_at = ts;
      if (decision !== "MODIFICATIONS_REQUESTED") team.final_decided_at = ts;
      db.project_approvals.unshift({
        id: uid(),
        team_id: team.id,
        stage: "TPO",
        decision,
        comments: args.p_comments ?? null,
        created_at: ts,
      });
      const assign = db.mentor_assignments.find((a) => a.team_id === team.id && a.status === "ACTIVE");
      const mentor = assign ? db.mentor_profiles.find((m) => m.id === assign.mentor_id) : undefined;
      const leader = db.users.find((u) => u.id === team.leader_user_id);
      const idea = db.project_ideas.find((i) => i.id === team.project_id);
      const title = decision === "APPROVED" ? "Final approval granted" : decision === "REJECTED" ? "Project rejected by TPO" : "TPO requested modifications";
      const msg = decision === "APPROVED"
        ? `"${idea?.title ?? team.name}" is now FINAL APPROVED.`
        : `"${idea?.title ?? team.name}": ${args.p_comments || "Check TPO feedback."}`;
      const nType = decision === "APPROVED" ? "success" : decision === "REJECTED" ? "error" : "warning";
      notifyUser(db, team.leader_user_id, title, msg, nType, "/team");
      notifyUser(db, mentor?.user_id, title, msg, nType, `/mentor/projects/${team.id}`);
      if (leader) queueEmail(db, leader.email, `${title} – ${team.name}`, "tpo_final_decision");
      if (mentor) queueEmail(db, mentor.official_email, `${title} – ${team.name}`, "tpo_final_decision");
      await flushQueuedEmails(db);
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "leader_add_member": {
      if (role !== "team_leader" || !user) throw new Error("Only team leaders can add members");
      const team = db.teams.find((t) => t.leader_user_id === user.id);
      if (!team) throw new Error("Team not found");
      const members = db.team_members.filter((m) => m.team_id === team.id);
      if (members.length >= team.max_members) throw new Error("Team is already at its maximum member limit");
      validateStudentInput(db, args.p);
      const st: StudentProfile = {
        id: uid(),
        user_id: null,
        full_name: String(args.p.full_name).trim(),
        email: String(args.p.email).trim().toLowerCase(),
        contact_number: String(args.p.contact_number).trim(),
        class_name: String(args.p.class_name).trim(),
        semester: Number(args.p.semester),
        enrollment_number: String(args.p.enrollment_number).trim().toUpperCase(),
        branch: String(args.p.branch).trim(),
        department: String(args.p.department).trim(),
      };
      db.student_profiles.push(st);
      db.team_members.push({ id: uid(), team_id: team.id, student_id: st.id, is_leader: false, joined_at: nowIso() });
      team.updated_at = nowIso();
      await writeDB(db);
      return undefined as T;
    }

    case "leader_update_member": {
      if (role !== "team_leader" || !user) throw new Error("Only team leaders can update members");
      const team = db.teams.find((t) => t.leader_user_id === user.id);
      if (!team) throw new Error("Team not found");
      const tm = db.team_members.find((m) => m.team_id === team.id && m.student_id === args.p_student);
      if (!tm) throw new Error("Member not found in your team");
      const st = db.student_profiles.find((s) => s.id === args.p_student);
      if (!st) throw new Error("Student profile not found");
      validateStudentInput(db, args.p, st.id);
      Object.assign(st, {
        full_name: String(args.p.full_name).trim(),
        email: tm.is_leader ? st.email : String(args.p.email).trim().toLowerCase(),
        contact_number: String(args.p.contact_number).trim(),
        class_name: String(args.p.class_name).trim(),
        semester: Number(args.p.semester),
        enrollment_number: String(args.p.enrollment_number).trim().toUpperCase(),
        branch: String(args.p.branch).trim(),
        department: String(args.p.department).trim(),
      });
      team.updated_at = nowIso();
      await writeDB(db);
      return undefined as T;
    }

    case "leader_remove_member": {
      if (role !== "team_leader" || !user) throw new Error("Only team leaders can remove members");
      const team = db.teams.find((t) => t.leader_user_id === user.id);
      if (!team) throw new Error("Team not found");
      const tm = db.team_members.find((m) => m.team_id === team.id && m.student_id === args.p_student);
      if (!tm) throw new Error("Member not found");
      if (tm.is_leader) throw new Error("The team leader cannot be removed");
      db.team_members = db.team_members.filter((m) => m.id !== tm.id);
      db.student_profiles = db.student_profiles.filter((s) => s.id !== args.p_student);
      team.updated_at = nowIso();
      await writeDB(db);
      return undefined as T;
    }

    case "leader_submit_member_request": {
      if (role !== "team_leader" || !user) throw new Error("Only team leaders can request additional members");
      const team = db.teams.find((t) => t.leader_user_id === user.id);
      if (!team) throw new Error("Team not found");
      if (db.additional_member_requests.some((r) => r.team_id === team.id && r.status === "PENDING")) {
        throw new Error("You already have a pending request");
      }
      const existingCount = db.team_members.filter((m) => m.team_id === team.id).length;
      const req: MemberRequest = {
        id: uid(),
        team_id: team.id,
        existing_member_count: existingCount,
        requested_count: Number(args.p_count),
        reason: String(args.p_reason).trim(),
        proposed_members: args.p_members ?? [],
        status: "PENDING",
        decision_note: null,
        decided_at: null,
        created_at: nowIso(),
      };
      db.additional_member_requests.unshift(req);
      notifyTpos(db, "Additional member request", `Team "${team.name}" requested +${req.requested_count} member(s).`, "info", "/tpo/member-requests");
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "leader_mark_improvement": {
      if (role !== "team_leader" || !user) throw new Error("Only team leaders can mark improvements addressed");
      const team = db.teams.find((t) => t.leader_user_id === user.id);
      if (!team) throw new Error("Team not found");
      const rev = db.project_reviews.find((r) => r.id === args.p_review && r.team_id === team.id);
      if (!rev) throw new Error("Review not found");
      rev.improvement_status = "ADDRESSED";
      const assign = db.mentor_assignments.find((a) => a.team_id === team.id && a.status === "ACTIVE");
      const mentor = assign ? db.mentor_profiles.find((m) => m.id === assign.mentor_id) : undefined;
      notifyUser(db, mentor?.user_id, "Improvements addressed", `Team "${team.name}" marked your requested improvements as addressed.`, "info", `/mentor/projects/${team.id}`);
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "mentor_dashboard_stats": {
      if (role !== "mentor" || !user) throw new Error("Only mentors can view mentor stats");
      const ids = mentorTeamIds(db, user.id);
      const teams = db.teams.filter((t) => ids.has(t.id));
      const todayStr = nowIso().slice(0, 10);
      const mp = db.mentor_profiles.find((m) => m.user_id === user.id);
      return {
        assigned_teams: teams.length,
        pending_reviews: teams.filter((t) => ["NOT_STARTED", "UNDER_REVIEW", "MODIFICATIONS_REQUESTED"].includes(t.project_status)).length,
        upcoming_reviews: db.review_schedules.filter((s) => s.mentor_id === mp?.id && s.status === "SCHEDULED" && s.review_date >= todayStr).length,
        under_review: teams.filter((t) => t.project_status === "UNDER_REVIEW").length,
        modifications: teams.filter((t) => t.project_status === "MODIFICATIONS_REQUESTED").length,
        accepted: teams.filter((t) => ["MENTOR_APPROVED", "FINAL_APPROVED"].includes(t.project_status)).length,
        final_approved: teams.filter((t) => t.project_status === "FINAL_APPROVED").length,
      } as T;
    }

    case "mentor_add_suggestion": {
      if (role !== "mentor" || !user) throw new Error("Only mentors can add suggestions");
      const mp = db.mentor_profiles.find((m) => m.user_id === user.id && m.is_active);
      if (!mp || !mentorTeamIds(db, user.id).has(args.p_team)) throw new Error("You are not assigned to this team");
      const team = db.teams.find((t) => t.id === args.p_team)!;
      db.project_suggestions.unshift({
        id: uid(),
        team_id: team.id,
        mentor_id: mp.id,
        title: String(args.p_title).trim(),
        details: String(args.p_details).trim(),
        required_improvements: args.p_improvements ? String(args.p_improvements).trim() : null,
        created_at: nowIso(),
      });
      if (team.project_status === "NOT_STARTED") team.project_status = "UNDER_REVIEW";
      team.updated_at = nowIso();
      const leader = db.users.find((u) => u.id === team.leader_user_id);
      notifyUser(db, team.leader_user_id, "New mentor suggestion", `${mp.full_name}: ${args.p_title}`, "info", "/team/updates");
      if (leader) queueEmail(db, leader.email, `New Mentor Suggestion – ${team.name}`, "mentor_suggestion");
      await flushQueuedEmails(db);
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "mentor_schedule_review": {
      if (role !== "mentor" || !user) throw new Error("Only mentors can schedule reviews");
      const mp = db.mentor_profiles.find((m) => m.user_id === user.id && m.is_active);
      if (!mp || !mentorTeamIds(db, user.id).has(args.p_team)) throw new Error("You are not assigned to this team");
      const team = db.teams.find((t) => t.id === args.p_team)!;
      db.review_schedules.unshift({
        id: uid(),
        team_id: team.id,
        mentor_id: mp.id,
        review_date: args.p_date,
        review_time: args.p_time,
        review_type: args.p_type,
        description: args.p_description ? String(args.p_description).trim() : null,
        status: "SCHEDULED",
        created_at: nowIso(),
      });
      if (team.project_status === "NOT_STARTED") team.project_status = "UNDER_REVIEW";
      team.updated_at = nowIso();
      const leader = db.users.find((u) => u.id === team.leader_user_id);
      notifyUser(db, team.leader_user_id, "Review scheduled", `${args.p_type} review scheduled on ${args.p_date} at ${args.p_time}.`, "info", "/team/schedule");
      if (leader) queueEmail(db, leader.email, `Review Scheduled – ${team.name}`, "review_scheduled");
      await flushQueuedEmails(db);
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "mentor_update_schedule": {
      if (role !== "mentor" || !user) throw new Error("Only mentors can update schedules");
      const mp = db.mentor_profiles.find((m) => m.user_id === user.id && m.is_active);
      const sched = db.review_schedules.find((s) => s.id === args.p_schedule && s.mentor_id === mp?.id);
      if (!sched) throw new Error("Schedule not found");
      sched.status = args.p_status;
      if (args.p_status === "CANCELLED") {
        const team = db.teams.find((t) => t.id === sched.team_id);
        notifyUser(db, team?.leader_user_id, "Review cancelled", `Review on ${sched.review_date} was cancelled by your mentor.`, "warning", "/team/schedule");
      }
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    case "mentor_submit_review": {
      if (role !== "mentor" || !user) throw new Error("Only mentors can submit reviews");
      const mp = db.mentor_profiles.find((m) => m.user_id === user.id && m.is_active);
      if (!mp || !mentorTeamIds(db, user.id).has(args.p_team)) throw new Error("You are not assigned to this team");
      const team = db.teams.find((t) => t.id === args.p_team)!;
      const decision = args.p_decision as "CONTINUE" | "MODIFICATIONS_REQUESTED" | "ACCEPTED";
      const ts = nowIso();
      db.project_reviews.unshift({
        id: uid(),
        team_id: team.id,
        mentor_id: mp.id,
        schedule_id: args.p_schedule || null,
        decision,
        comments: String(args.p_comments).trim(),
        required_improvements: args.p_improvements ? String(args.p_improvements).trim() : null,
        improvement_status: decision === "MODIFICATIONS_REQUESTED" ? "PENDING" : "NOT_REQUIRED",
        review_date: ts,
        created_at: ts,
      });
      if (args.p_schedule) {
        const sc = db.review_schedules.find((s) => s.id === args.p_schedule);
        if (sc) sc.status = "COMPLETED";
      }
      team.project_status = decision === "CONTINUE" ? "UNDER_REVIEW" : decision === "MODIFICATIONS_REQUESTED" ? "MODIFICATIONS_REQUESTED" : "MENTOR_APPROVED";
      team.updated_at = ts;
      const leader = db.users.find((u) => u.id === team.leader_user_id);
      const idea = db.project_ideas.find((i) => i.id === team.project_id);
      if (decision === "ACCEPTED") {
        db.project_approvals.unshift({ id: uid(), team_id: team.id, stage: "MENTOR", decision: "APPROVED", comments: String(args.p_comments).trim(), created_at: ts });
        notifyTpos(db, "Project ready for final approval", `Mentor accepted "${idea?.title ?? team.name}" by ${team.name}.`, "success", "/tpo/final-approvals");
        notifyUser(db, team.leader_user_id, "Mentor accepted project", `${mp.full_name} accepted your project and forwarded it to the TPO.`, "success", "/team");
      } else {
        notifyUser(
          db,
          team.leader_user_id,
          decision === "MODIFICATIONS_REQUESTED" ? "Modifications requested" : "New review feedback",
          `${mp.full_name}: ${String(args.p_comments).slice(0, 120)}`,
          decision === "MODIFICATIONS_REQUESTED" ? "warning" : "info",
          "/team/updates",
        );
      }
      if (leader) queueEmail(db, leader.email, `Project Review (${decision}) – ${team.name}`, "mentor_review");
      await flushQueuedEmails(db);
      await writeDB(db);
      emitNotifications();
      return undefined as T;
    }

    // =========================================================================
    // TECHMANJARI PHASE 2 RPCs
    // =========================================================================

    case "tpo_venue_overview": {
      if (role !== "tpo") throw new Error("Only the TPO can manage venue allocations");
      const ed = parseEdition(args.p_edition);
      const slots = db.slots.filter((s) => s.edition_year === ed).sort((a, b) => a.category_id - b.category_id || a.slot_number - b.slot_number);
      const edTeams = db.teams.filter((t) => (t.edition_year ?? 2027) === ed).map((t) => hydrateTeamFull(db, t));
      const placedIds = new Set(db.slot_positions.filter((p) => p.edition_year === ed).map((p) => p.team_id));
      const unassigned_teams = edTeams.filter((t) => t.registration_status !== "REJECTED" && !placedIds.has(t.id));
      const positions = db.slot_positions
        .filter((p) => p.edition_year === ed)
        .map((p) => {
          const s = slots.find((sl) => sl.id === p.slot_id);
          return {
            ...p,
            slot_code: s?.code ?? "",
            location_code: s ? formatLocationCode(s.code, p.position_number) : "",
            team: edTeams.find((t) => t.id === p.team_id) ?? null,
          };
        });
      return { edition_year: ed, slots, positions, unassigned_teams } as T;
    }

    case "tpo_assign_slot_position": {
      if (role !== "tpo" || !user) throw new Error("Only the TPO can allocate venue positions");
      const ed = parseEdition(args.p_edition);
      const slotId = String(args.p_slot_id ?? "");
      const teamId = String(args.p_team_id ?? "");
      let targetPos = args.p_position != null ? Number(args.p_position) : null;

      const slot = db.slots.find((s) => s.id === slotId);
      if (!slot) throw new Error("Target slot not found");
      if (slot.edition_year !== ed) throw new Error("Slot belongs to a different edition");

      const team = db.teams.find((t) => t.id === teamId);
      if (!team) throw new Error("Team not found");
      if ((team.edition_year ?? 2027) !== ed) throw new Error("Team belongs to a different edition");
      if (team.registration_status === "REJECTED") throw new Error("Rejected teams cannot be allocated a venue position");
      const idea = db.project_ideas.find((i) => i.id === team.project_id);
      if (!idea || idea.category_id !== slot.category_id) {
        const teamCat = CATEGORIES.find((c) => c.id === idea?.category_id)?.name ?? "different";
        const slotCat = CATEGORIES.find((c) => c.id === slot.category_id)?.name ?? "other";
        throw new Error(`Category mismatch: ${teamCat} team "${team.name}" cannot be placed in ${slot.code} (${slotCat}).`);
      }

      const inSlot = db.slot_positions.filter((p) => p.slot_id === slot.id);
      const alreadyInSameSlot = inSlot.some((p) => p.team_id === teamId);
      if (!alreadyInSameSlot && inSlot.length >= slot.capacity) {
        throw new Error(`Slot ${slot.code} is full (10/10). Choose another slot or move a team first.`);
      }

      if (targetPos === null) {
        const taken = new Set(inSlot.map((p) => p.position_number));
        for (let p = 1; p <= 10; p++) {
          if (!taken.has(p)) { targetPos = p; break; }
        }
        if (targetPos === null) throw new Error(`Slot ${slot.code} is full (10/10).`);
      }
      if (targetPos < 1 || targetPos > 10 || !Number.isInteger(targetPos)) throw new Error("Position must be between 1 and 10");

      const occ = inSlot.find((p) => p.position_number === targetPos);
      if (occ) {
        if (occ.team_id === teamId) return { location_code: formatLocationCode(slot.code, targetPos) } as T;
        throw new Error(`Position ${formatLocationCode(slot.code, targetPos)} is already occupied.`);
      }

      db.slot_positions = db.slot_positions.filter((p) => !(p.edition_year === ed && p.team_id === teamId));
      db.slot_positions.push({
        id: uid(),
        edition_year: ed,
        slot_id: slot.id,
        position_number: targetPos,
        team_id: teamId,
        assigned_by: user.id,
        assigned_at: nowIso(),
      });
      await writeDB(db);
      return { location_code: formatLocationCode(slot.code, targetPos) } as T;
    }

    case "tpo_swap_slot_positions": {
      if (role !== "tpo") throw new Error("Only the TPO can swap positions");
      const ed = parseEdition(args.p_edition);
      const a = db.slot_positions.find((p) => p.id === args.p_pos_a_id && p.edition_year === ed);
      const b = db.slot_positions.find((p) => p.id === args.p_pos_b_id && p.edition_year === ed);
      if (!a || !b) throw new Error("Both positions must be occupied to swap");
      if (a.id === b.id) throw new Error("Choose two different positions to swap");
      const sa = db.slots.find((s) => s.id === a.slot_id);
      const sb = db.slots.find((s) => s.id === b.slot_id);
      if (!sa || !sb || sa.category_id !== sb.category_id) throw new Error("Teams can only be swapped within the same category");
      const tmp = a.team_id;
      a.team_id = b.team_id;
      b.team_id = tmp;
      await writeDB(db);
      return { ok: true } as T;
    }

    case "tpo_clear_slot_position": {
      if (role !== "tpo") throw new Error("Only the TPO can clear positions");
      db.slot_positions = db.slot_positions.filter((p) => p.id !== args.p_position_id);
      await writeDB(db);
      return { ok: true } as T;
    }

    case "tpo_auto_assign_slots": {
      if (role !== "tpo" || !user) throw new Error("Only the TPO can auto-assign teams");
      const ed = parseEdition(args.p_edition);
      const edSlots = db.slots.filter((s) => s.edition_year === ed).sort((a, b) => a.category_id - b.category_id || a.slot_number - b.slot_number);
      const placedIds = new Set(db.slot_positions.filter((p) => p.edition_year === ed).map((p) => p.team_id));
      const candidates = db.teams
        .filter((t) => (t.edition_year ?? 2027) === ed && t.registration_status !== "REJECTED" && !placedIds.has(t.id))
        .sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));

      let assigned = 0;
      let skipped = 0;
      for (const team of candidates) {
        const idea = db.project_ideas.find((i) => i.id === team.project_id);
        if (!idea) { skipped++; continue; }
        const catSlots = edSlots.filter((s) => s.category_id === idea.category_id);
        let placed = false;
        for (const slot of catSlots) {
          const inSlot = db.slot_positions.filter((p) => p.slot_id === slot.id);
          if (inSlot.length >= slot.capacity) continue;
          const taken = new Set(inSlot.map((p) => p.position_number));
          for (let pos = 1; pos <= 10; pos++) {
            if (!taken.has(pos)) {
              db.slot_positions.push({
                id: uid(),
                edition_year: ed,
                slot_id: slot.id,
                position_number: pos,
                team_id: team.id,
                assigned_by: user.id,
                assigned_at: nowIso(),
              });
              assigned++;
              placed = true;
              break;
            }
          }
          if (placed) break;
        }
        if (!placed) skipped++;
      }
      await writeDB(db);
      return { assigned, skipped } as T;
    }

    case "get_daily_upload_url": {
      if (role !== "team_leader" || !user) throw new Error("Only team leaders can upload daily images");
      return { r2_enabled: false } as T;
    }

    case "team_upload_daily_image": {
      if (role !== "team_leader" || !user) throw new Error("Only team leaders can upload daily project images");
      const day = Number(args.p_day) as 1 | 2 | 3 | 4;
      if (![1, 2, 3, 4].includes(day)) throw new Error("Day must be between 1 and 4");
      const imageRef = String(args.p_image_url || args.p_image_data || "");
      if (!imageRef.startsWith("data:image/") && !/^https?:\/\//i.test(imageRef)) {
        throw new Error("Please select a valid image file");
      }
      const team = db.teams.find((t) => t.leader_user_id === user.id);
      if (!team) throw new Error("No team linked to your account");

      const hydrated = hydrateTeamFull(db, team);
      const assign = db.mentor_assignments.find((a) => a.team_id === team.id && a.status === "ACTIVE");
      const mentor = assign ? db.mentor_profiles.find((m) => m.id === assign.mentor_id) : undefined;
      const upload: DailyUpload = {
        id: uid(),
        edition_year: team.edition_year ?? 2027,
        team_id: team.id,
        mentor_id: mentor?.id ?? null,
        day_number: day,
        image_data: imageRef,
        caption: args.p_caption ? String(args.p_caption).trim() : null,
        uploaded_by: user.id,
        created_at: nowIso(),
      };
      db.daily_uploads.unshift(upload);
      const loc = hydrated.slot_position?.location_code ? ` (${hydrated.slot_position.location_code})` : "";
      const mentorPhrase = mentor ? ` to Mentor ${mentor.full_name}` : "";
      const msg = `Team ${team.name}${loc} uploaded Day ${day} image${mentorPhrase}.`;
      notifyTpos(db, `Day ${day} upload received`, msg, "info", "/tpo/daily-uploads");
      if (mentor?.user_id) notifyUser(db, mentor.user_id, `Day ${day} image uploaded`, msg, "info", "/mentor/daily-uploads");
      await writeDB(db);
      emitNotifications();
      return upload as T;
    }

    case "team_delete_daily_upload": {
      if (role !== "team_leader" || !user) throw new Error("Only team leaders can delete their uploads");
      const team = db.teams.find((t) => t.leader_user_id === user.id);
      if (!team) throw new Error("No team found");
      db.daily_uploads = db.daily_uploads.filter((d) => !(d.id === args.p_upload_id && d.team_id === team.id));
      await writeDB(db);
      return { ok: true } as T;
    }

    case "get_daily_uploads_board": {
      if (!user) throw new Error("Not authenticated");
      const ed = parseEdition(args.p_edition);
      const page = Math.max(1, Number(args.p_page || 1));
      const pageSize = Math.min(100, Math.max(1, Number(args.p_page_size || (role === "team_leader" ? 50 : 24))));
      const dayFilter = args.p_day && args.p_day !== "all" ? Number(args.p_day) : null;
      const catFilter = args.p_category && args.p_category !== "all" ? Number(args.p_category) : null;
      const slotFilter = args.p_slot && args.p_slot !== "all" ? String(args.p_slot) : null;
      const teamFilter = args.p_team && args.p_team !== "all" ? String(args.p_team) : null;
      const searchFilter = args.p_search ? String(args.p_search).trim().toLowerCase() : "";

      let filteredTeams = db.teams.filter((t) => (t.edition_year ?? 2027) === ed && t.registration_status !== "REJECTED");
      if (role === "team_leader") filteredTeams = db.teams.filter((t) => t.leader_user_id === user.id);
      else if (role === "mentor") {
        const ids = mentorTeamIds(db, user.id);
        filteredTeams = filteredTeams.filter((t) => ids.has(t.id));
      } else if (role !== "tpo") {
        throw new Error("Unauthorized");
      }

      const teams = filteredTeams.map((t) => {
        const h = hydrateTeamFull(db, t);
        const mentor = h.assignments?.find((a) => a.status === "ACTIVE")?.mentor;
        return {
          id: t.id,
          name: t.name,
          registration_id: t.registration_id,
          edition_year: t.edition_year ?? 2027,
          registration_status: t.registration_status,
          project_title: h.project?.title ?? "",
          category_id: h.project?.category_id ?? 1,
          slot_id: h.slot_position?.slot_id ?? null,
          slot_code: h.slot_position?.slot_code ?? null,
          position_number: h.slot_position?.position_number ?? null,
          location_code: h.slot_position?.location_code ?? null,
          mentor_name: mentor?.full_name ?? null,
        };
      });
      const teamMap = new Map(teams.map((t) => [t.id, t]));

      // Lightweight cell_counts
      const countByKey = new Map<string, number>();
      db.daily_uploads.forEach((u) => {
        if (!teamMap.has(u.team_id)) return;
        const k = `${u.team_id}::${u.day_number}`;
        countByKey.set(k, (countByKey.get(k) ?? 0) + 1);
      });
      const cell_counts = [...countByKey.entries()].map(([k, count]) => {
        const [team_id, dayStr] = k.split("::");
        return { team_id, day_number: Number(dayStr), count };
      });

      const allUploads = db.daily_uploads
        .filter((u) => {
          const t = teamMap.get(u.team_id);
          if (!t) return false;
          if (dayFilter && u.day_number !== dayFilter) return false;
          if (catFilter && t.category_id !== catFilter) return false;
          if (slotFilter) {
            if (slotFilter === "UNASSIGNED" && t.slot_code) return false;
            if (slotFilter !== "UNASSIGNED" && t.slot_code !== slotFilter) return false;
          }
          if (teamFilter && t.id !== teamFilter) return false;
          const m = u.mentor_id ? db.mentor_profiles.find((mp) => mp.id === u.mentor_id) : undefined;
          const mentorName = m?.full_name ?? t.mentor_name ?? "";
          if (searchFilter && !`${t.name} ${t.location_code ?? ""} ${mentorName} ${u.caption ?? ""}`.toLowerCase().includes(searchFilter)) {
            return false;
          }
          return true;
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((u) => {
          const t = teamMap.get(u.team_id)!;
          const m = u.mentor_id ? db.mentor_profiles.find((mp) => mp.id === u.mentor_id) : undefined;
          return {
            ...u,
            team_name: t.name,
            registration_id: t.registration_id,
            category_id: t.category_id,
            slot_code: t.slot_code,
            location_code: t.location_code,
            mentor_name: m?.full_name ?? t.mentor_name ?? null,
          };
        });

      const total_uploads = allUploads.length;
      const pages = Math.max(1, Math.ceil(total_uploads / pageSize));
      const uploads = allUploads.slice((page - 1) * pageSize, page * pageSize);

      return { teams, cell_counts, uploads, total_uploads, page, pages } as T;
    }

    case "register_visitor": {
      const ed = parseEdition(args.edition_year);
      const visitorType = args.visitor_type === "EXPERT" ? "EXPERT" : "GENERAL";
      const subtype = visitorType === "EXPERT" ? (args.expert_subtype === "SCHOOL" ? "SCHOOL" : "TECHNICAL") : null;
      const fullName = String(args.full_name ?? "").trim();
      const mobile = String(args.mobile ?? "").trim();
      const organization = visitorType === "EXPERT" ? String(args.organization ?? "").trim() : null;
      const email = visitorType === "EXPERT" ? String(args.email ?? "").trim().toLowerCase() : null;
      const studentCount = visitorType === "EXPERT" && subtype === "SCHOOL" ? Number(args.student_count ?? 1) : null;
      if (fullName.length < 2) throw new Error("Full name is required");

      const prefix = visitorType === "EXPERT" ? "EXP" : "VIS";
      const code = `TM${String(ed).slice(-2)}-${prefix}-${String(db.nextVisitorSeq++).padStart(4, "0")}`;
      const visitor: Visitor = {
        id: uid(),
        edition_year: ed,
        visitor_code: code,
        visitor_type: visitorType,
        expert_subtype: subtype,
        full_name: fullName,
        organization,
        student_count: studentCount,
        email,
        mobile,
        created_at: nowIso(),
      };
      db.visitors.unshift(visitor);
      await writeDB(db);
      return visitor as T;
    }

    case "tpo_list_visitors": {
      if (role !== "tpo") throw new Error("Only the TPO can view visitors");
      const ed = parseEdition(args.p_edition);
      return db.visitors.filter((v) => v.edition_year === ed).sort((a, b) => b.created_at.localeCompare(a.created_at)) as T;
    }

    case "tpo_visitors_query": {
      if (role !== "tpo") throw new Error("Only the TPO can view visitors");
      const ed = parseEdition(args.p_edition);
      const page = Math.max(1, Number(args.p_page || 1));
      const pageSize = Math.min(200, Math.max(1, Number(args.p_page_size || 25)));
      const typeFilter = String(args.p_type || "all");
      const search = String(args.p_search || "").trim().toLowerCase();

      const edRows = db.visitors.filter((v) => v.edition_year === ed).sort((a, b) => b.created_at.localeCompare(a.created_at));
      const school_students = edRows.reduce((s, v) => s + (v.visitor_type === "EXPERT" && v.expert_subtype === "SCHOOL" ? (v.student_count ?? 0) : 0), 0);
      const stats = {
        total: edRows.length,
        tech_count: edRows.filter((v) => v.visitor_type === "EXPERT" && v.expert_subtype === "TECHNICAL").length,
        school_count: edRows.filter((v) => v.visitor_type === "EXPERT" && v.expert_subtype === "SCHOOL").length,
        school_students,
        general_count: edRows.filter((v) => v.visitor_type === "GENERAL").length,
        total_with_students: edRows.length + school_students,
        checked_in_count: edRows.filter((v) => Boolean(v.checked_in_at)).length,
      };
      const filtered = edRows.filter((v) => {
        if (typeFilter === "EXPERT_TECH" && !(v.visitor_type === "EXPERT" && v.expert_subtype === "TECHNICAL")) return false;
        if (typeFilter === "EXPERT_SCHOOL" && !(v.visitor_type === "EXPERT" && v.expert_subtype === "SCHOOL")) return false;
        if (typeFilter === "GENERAL" && v.visitor_type !== "GENERAL") return false;
        if (search && !`${v.full_name} ${v.visitor_code} ${v.organization ?? ""} ${v.mobile} ${v.email ?? ""}`.toLowerCase().includes(search)) return false;
        return true;
      });
      const total = filtered.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      const rows = filtered.slice((page - 1) * pageSize, page * pageSize);
      return { rows, total, page, pages, stats } as T;
    }

    case "verify_visitor_pass": {
      const raw = String(args.p_code ?? "").trim();
      const match = raw.match(/TM\d{2}-(?:EXP|VIS)-\d+/i);
      const code = (match ? match[0] : raw.split("|")[0].split("/").pop() || "").trim().toUpperCase();
      const v = code ? db.visitors.find((x) => x.visitor_code.toUpperCase() === code) : undefined;
      if (!v) return { valid: false } as T;
      return {
        valid: true,
        visitor: {
          ...v,
          ...(role === "tpo" ? {} : { email: null, mobile: "" }),
        },
      } as T;
    }

    case "tpo_checkin_visitor": {
      if (role !== "tpo") throw new Error("Only the TPO / Gate staff can mark gate check-in");
      const raw = String(args.p_code ?? "").trim();
      const match = raw.match(/TM\d{2}-(?:EXP|VIS)-\d+/i);
      const code = (match ? match[0] : raw.split("|")[0].split("/").pop() || "").trim().toUpperCase();
      const v = code ? db.visitors.find((x) => x.visitor_code.toUpperCase() === code) : undefined;
      if (!v) throw new Error(`Pass "${code || raw}" not found in registry`);
      v.checked_in_at = v.checked_in_at || nowIso();
      v.check_in_count = (v.check_in_count ?? 0) + 1;
      await writeDB(db);
      return v as T;
    }

    case "tpo_visitors_export_chunk": {
      if (role !== "tpo") throw new Error("Only the TPO can export visitors");
      const ed = parseEdition(args.p_edition);
      const offset = Math.max(0, Number(args.p_offset || 0));
      const limit = Math.min(2000, Math.max(1, Number(args.p_limit || 2000)));
      const typeFilter = String(args.p_type || "all");
      const search = String(args.p_search || "").trim().toLowerCase();
      const filtered = db.visitors
        .filter((v) => v.edition_year === ed)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .filter((v) => {
          if (typeFilter === "EXPERT_TECH" && !(v.visitor_type === "EXPERT" && v.expert_subtype === "TECHNICAL")) return false;
          if (typeFilter === "EXPERT_SCHOOL" && !(v.visitor_type === "EXPERT" && v.expert_subtype === "SCHOOL")) return false;
          if (typeFilter === "GENERAL" && v.visitor_type !== "GENERAL") return false;
          if (search && !`${v.full_name} ${v.visitor_code} ${v.organization ?? ""} ${v.mobile} ${v.email ?? ""}`.toLowerCase().includes(search)) return false;
          return true;
        });
      return filtered.slice(offset, offset + limit) as T;
    }

    case "tpo_create_judge": {
      if (role !== "tpo") throw new Error("Only the TPO can create judges");
      const ed = parseEdition(args.p_edition);
      const fullName = String(args.p_full_name ?? "").trim();
      const email = String(args.p_email ?? "").trim().toLowerCase();
      const categoryId = Number(args.p_category_id);
      if (fullName.length < 2) throw new Error("Judge name is required");
      if (db.users.some((u) => u.email.toLowerCase() === email)) throw new Error(`An account with email ${email} already exists`);

      const tempPassword = `TM-${Math.random().toString(36).slice(2, 8).toUpperCase()}!9`;
      const uId = uid();
      const ts = nowIso();
      db.users.push({
        id: uId,
        email,
        password: tempPassword,
        full_name: fullName,
        phone: args.p_phone ? String(args.p_phone).trim() : null,
        role_id: 4,
        is_active: true,
        must_change_password: true,
        activated_at: ts,
        created_at: ts,
      });
      const judge: JudgeProfile = {
        id: uid(),
        user_id: uId,
        edition_year: ed,
        full_name: fullName,
        email,
        phone: args.p_phone ? String(args.p_phone).trim() : null,
        organization: args.p_organization ? String(args.p_organization).trim() : null,
        designation: args.p_designation ? String(args.p_designation).trim() : null,
        category_id: categoryId,
        is_active: true,
        must_change_password: true,
        created_at: ts,
      };
      db.judges.unshift(judge);
      queueEmail(
        db,
        email,
        `TechManjari ${ed} Judge Login Credentials`,
        "judge_credentials",
        [`Hello ${fullName},`, `Email: ${email}`, `Temporary Password: ${tempPassword}`, "You must change your password on first login."],
      );
      const emailRes = await flushQueuedEmails(db);
      await writeDB(db);
      return { judge, temp_password: tempPassword, email_sent: emailRes.sent > 0 } as T;
    }

    case "tpo_set_judge_allocations": {
      if (role !== "tpo") throw new Error("Only the TPO can allocate judges");
      const judge = db.judges.find((j) => j.id === args.p_judge_id);
      if (!judge) throw new Error("Judge not found");
      const slotIds: string[] = Array.isArray(args.p_slot_ids) ? args.p_slot_ids : [];
      const teamIds: string[] = Array.isArray(args.p_team_ids) ? args.p_team_ids : [];
      for (const sid of slotIds) {
        const s = db.slots.find((x) => x.id === sid);
        if (!s || s.edition_year !== judge.edition_year || s.category_id !== judge.category_id) {
          throw new Error("All allocated slots must belong to the judge's edition and category");
        }
      }
      for (const tid of teamIds) {
        const t = db.teams.find((x) => x.id === tid);
        const idea = t ? db.project_ideas.find((i) => i.id === t.project_id) : undefined;
        if (!t || (t.edition_year ?? 2027) !== judge.edition_year || idea?.category_id !== judge.category_id) {
          throw new Error("All allocated teams must belong to the judge's edition and category");
        }
      }
      db.judge_allocations = db.judge_allocations.filter((a) => a.judge_id !== judge.id);
      for (const sid of [...new Set(slotIds)]) {
        db.judge_allocations.push({ id: uid(), edition_year: judge.edition_year, judge_id: judge.id, allocation_type: "SLOT", slot_id: sid, team_id: null, created_at: nowIso() });
      }
      for (const tid of [...new Set(teamIds)]) {
        db.judge_allocations.push({ id: uid(), edition_year: judge.edition_year, judge_id: judge.id, allocation_type: "TEAM", slot_id: null, team_id: tid, created_at: nowIso() });
      }
      await writeDB(db);
      return { ok: true } as T;
    }

    case "tpo_list_judges": {
      if (role !== "tpo") throw new Error("Only the TPO can manage judges");
      const ed = parseEdition(args.p_edition);
      return db.judges
        .filter((j) => j.edition_year === ed)
        .map((j) => {
          const u = db.users.find((x) => x.id === j.user_id);
          const allocs = db.judge_allocations
            .filter((a) => a.judge_id === j.id)
            .map((a) => ({
              ...a,
              slot_code: a.slot_id ? db.slots.find((s) => s.id === a.slot_id)?.code ?? null : null,
              team_name: a.team_id ? db.teams.find((t) => t.id === a.team_id)?.name ?? null : null,
            }));
          const assignedTeams = new Set<string>();
          for (const a of allocs) {
            if (a.allocation_type === "TEAM" && a.team_id) assignedTeams.add(a.team_id);
            if (a.allocation_type === "SLOT" && a.slot_id) {
              db.slot_positions.filter((p) => p.slot_id === a.slot_id).forEach((p) => assignedTeams.add(p.team_id));
            }
          }
          const scored = db.scores.filter((s) => s.judge_id === j.id && s.status === "SUBMITTED" && assignedTeams.has(s.team_id)).length;
          return { ...j, must_change_password: Boolean(u?.must_change_password), allocations: allocs, assigned_team_count: assignedTeams.size, scored_team_count: scored };
        }) as T;
    }

    case "tpo_toggle_judge_active": {
      if (role !== "tpo") throw new Error("Only the TPO can update judges");
      const j = db.judges.find((x) => x.id === args.p_judge_id);
      if (j) {
        j.is_active = Boolean(args.p_active);
        const u = db.users.find((x) => x.id === j.user_id);
        if (u) u.is_active = j.is_active;
        await writeDB(db);
      }
      return { ok: true } as T;
    }

    case "judge_dashboard_data": {
      if (role !== "judge" || !user) throw new Error("Only judges can access the Judge Portal");
      const ctx = judgeContextLocal(db, user.id);
      if (!ctx.judge) throw new Error("Judge profile not found or inactive");
      const allocs = db.judge_allocations
        .filter((a) => a.judge_id === ctx.judge!.id)
        .map((a) => {
          const sl = a.slot_id ? db.slots.find((s) => s.id === a.slot_id) : undefined;
          return { ...a, slot_code: sl?.code ?? null, slot_number: sl?.slot_number ?? null };
        });
      const teams = db.teams.filter((t) => ctx.teamIds.has(t.id)).map((t) => hydrateTeamFull(db, t));
      const scores = db.scores.filter((s) => s.judge_id === ctx.judge!.id);
      return { judge: ctx.judge, allocations: allocs, teams, scores } as T;
    }

    case "judge_save_score": {
      if (role !== "judge" || !user) throw new Error("Only judges can submit scores");
      const ctx = judgeContextLocal(db, user.id);
      if (!ctx.judge) throw new Error("Judge profile not found or inactive");
      const teamId = String(args.p_team_id ?? "");
      if (!ctx.teamIds.has(teamId)) throw new Error("This team is not allocated to you");
      const existing = db.scores.find((s) => s.judge_id === ctx.judge!.id && s.team_id === teamId);
      if (existing?.is_locked) throw new Error("Scores are locked after submission. Ask the TPO to unlock them if a revision is needed.");

      const nums = [args.p_looks, args.p_technical, args.p_communication, args.p_innovation, args.p_impact].map(Number);
      if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 10)) throw new Error("Each criterion score must be between 0 and 10");
      const submit = Boolean(args.p_submit);
      const total = nums.reduce((a, b) => a + b, 0);
      const ts = nowIso();

      let saved: Score;
      if (existing) {
        Object.assign(existing, {
          looks_score: nums[0],
          technical_score: nums[1],
          communication_score: nums[2],
          innovation_score: nums[3],
          impact_score: nums[4],
          total_score: total,
          remarks: args.p_remarks ? String(args.p_remarks).trim() : null,
          status: submit ? "SUBMITTED" : "DRAFT",
          is_locked: submit,
          submitted_at: submit ? ts : null,
          updated_at: ts,
        });
        saved = existing;
      } else {
        saved = {
          id: uid(),
          edition_year: ctx.judge.edition_year,
          judge_id: ctx.judge.id,
          team_id: teamId,
          looks_score: nums[0],
          technical_score: nums[1],
          communication_score: nums[2],
          innovation_score: nums[3],
          impact_score: nums[4],
          total_score: total,
          remarks: args.p_remarks ? String(args.p_remarks).trim() : null,
          status: submit ? "SUBMITTED" : "DRAFT",
          is_locked: submit,
          submitted_at: submit ? ts : null,
          unlocked_at: null,
          updated_at: ts,
        };
        db.scores.push(saved);
      }
      if (submit) {
        const t = db.teams.find((x) => x.id === teamId);
        notifyTpos(db, "Judge score submitted", `${ctx.judge.full_name} submitted final score (${total}/50) for ${t?.name ?? "Team"}.`, "success", "/tpo/marksheet");
      }
      await writeDB(db);
      emitNotifications();
      return saved as T;
    }

    case "tpo_unlock_score": {
      if (role !== "tpo") throw new Error("Only the TPO can unlock submitted scores");
      const s = db.scores.find((x) => x.id === args.p_score_id);
      if (!s) throw new Error("Score record not found");
      s.is_locked = false;
      s.status = "DRAFT";
      s.unlocked_at = nowIso();
      s.updated_at = nowIso();
      await writeDB(db);
      return s as T;
    }

    case "tpo_marksheet_data": {
      if (role !== "tpo") throw new Error("Only the TPO can view the Marksheet Portal");
      const ed = parseEdition(args.p_edition);
      const teams = db.teams.filter((t) => (t.edition_year ?? 2027) === ed && t.registration_status !== "REJECTED").map((t) => hydrateTeamFull(db, t));
      const slots = db.slots.filter((s) => s.edition_year === ed).sort((a, b) => a.category_id - b.category_id || a.slot_number - b.slot_number);
      const judges = db.judges.filter((j) => j.edition_year === ed);
      const allocations = db.judge_allocations.filter((a) => a.edition_year === ed);
      const scores = db.scores
        .filter((s) => s.edition_year === ed)
        .map((s) => ({ ...s, judge_name: judges.find((j) => j.id === s.judge_id)?.full_name ?? "Judge" }));
      return { edition_year: ed, teams, slots, judges, allocations, scores } as T;
    }

    default:
      throw new Error(`Unknown RPC: ${fn}`);
  }
}

export async function localCallFunction<T = unknown>(name: string, body: Record<string, any>): Promise<T> {
  await ensureReady();
  const db = readDB();
  const user = getCurrentUser(db);
  const role = user ? ROLE_BY_ID[user.role_id] : null;

  if (name === "register-team") {
    const teamName = String(body.team_name ?? "").trim();
    if (teamName.length < 3) throw new Error("Team name must be at least 3 characters");
    if (db.teams.some((t) => t.name.toLowerCase() === teamName.toLowerCase())) {
      throw new Error("This team name is already taken");
    }
    const editionYear = parseEdition(body.edition_year);
    const idea = db.project_ideas.find((i) => i.id === body.project_id && i.status === "PUBLISHED");
    if (!idea) throw new Error("Selected project idea is not available");
    if (db.teams.some((t) => t.project_id === idea.id && t.edition_year === editionYear && t.registration_status !== "REJECTED")) {
      throw new Error("This project idea is already registered by another team for this edition");
    }
    const members = Array.isArray(body.members) ? body.members : [];
    if (members.length > 4) throw new Error("A team can have at most 5 members including the leader");

    const allStudents = [body.leader, ...members];
    const seenEnr = new Set<string>();
    const seenEmail = new Set<string>();
    for (const s of allStudents) {
      const enr = String(s.enrollment_number ?? "").trim().toUpperCase();
      const email = String(s.email ?? "").trim().toLowerCase();
      if (seenEnr.has(enr)) throw new Error(`Duplicate enrollment number ${enr} in submission`);
      if (seenEmail.has(email)) throw new Error(`Duplicate email ${email} in submission`);
      seenEnr.add(enr);
      seenEmail.add(email);
      validateStudentInput(db, s);
    }
    const leaderEmail = String(body.leader.email).trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === leaderEmail)) {
      throw new Error(`An account with email ${leaderEmail} already exists`);
    }

    const ts = nowIso();
    const leaderUserId = uid();
    db.users.push({
      id: leaderUserId,
      email: leaderEmail,
      password: LOCAL_DEFAULT_PASSWORD,
      full_name: String(body.leader.full_name).trim(),
      phone: String(body.leader.contact_number).trim(),
      role_id: 2,
      is_active: true,
      must_change_password: true,
      activated_at: ts,
      created_at: ts,
    });

    const teamId = uid();
    const regId = `IH-${editionYear}-0${db.nextRegSeq++}`;
    db.teams.unshift({
      id: teamId,
      edition_year: editionYear,
      registration_id: regId,
      name: teamName,
      project_id: idea.id,
      leader_user_id: leaderUserId,
      max_members: 5,
      registration_status: "PENDING",
      registration_note: null,
      project_status: "NOT_STARTED",
      submitted_at: ts,
      reviewed_at: null,
      final_decided_at: null,
      updated_at: ts,
    });

    allStudents.forEach((s, idx) => {
      const stId = uid();
      db.student_profiles.push({
        id: stId,
        user_id: idx === 0 ? leaderUserId : null,
        full_name: String(s.full_name).trim(),
        email: String(s.email).trim().toLowerCase(),
        contact_number: String(s.contact_number).trim(),
        class_name: String(s.class_name).trim(),
        semester: Number(s.semester),
        enrollment_number: String(s.enrollment_number).trim().toUpperCase(),
        branch: String(s.branch).trim(),
        department: String(s.department).trim(),
      });
      db.team_members.push({ id: uid(), team_id: teamId, student_id: stId, is_leader: idx === 0, joined_at: ts });
    });

    const loginUrl = typeof window !== "undefined" && window.location?.origin ? `${window.location.origin}/team/login` : "http://localhost:5173/team/login";
    notifyTpos(db, "New team registered", `Team "${teamName}" (${regId}) registered for "${idea.title}".`, "info", `/tpo/teams/${teamId}`);
    notifyUser(db, leaderUserId, "Registration received", `Team "${teamName}" (${regId}) is pending TPO review.`, "info", "/team");
    queueEmail(
      db,
      leaderEmail,
      `Registration Submitted (${regId}) – ${teamName}`,
      "team_registered",
      [
        `Hello ${body.leader.full_name},`,
        `Your team "${teamName}" (${regId}) has been registered for "${idea.title}".`,
        `Sign in to the Team Portal using your email (${leaderEmail}) and password: ${LOCAL_DEFAULT_PASSWORD}`,
      ],
      { label: "Open Team Login", url: loginUrl },
    );
    await flushQueuedEmails(db);
    await writeDB(db);
    emitNotifications();
    return { team_id: teamId, registration_id: regId, team_name: teamName } as T;
  }

  if (name === "mentor-admin") {
    if (role !== "tpo") throw new Error("Only the TPO can manage mentors");
    const action = body.action as "assign" | "resend_invite" | "set_active";

    if (action === "assign") {
      const team = db.teams.find((t) => t.id === body.team_id);
      const mentor = db.mentor_profiles.find((m) => m.id === body.mentor_id);
      if (!team || !mentor) throw new Error("Team or mentor not found");
      if (team.registration_status !== "APPROVED") throw new Error("Approve the team registration before assigning a mentor");
      if (!mentor.is_active) throw new Error("Cannot assign an inactive mentor");

      db.mentor_assignments.filter((a) => a.team_id === team.id && a.status === "ACTIVE").forEach((a) => { a.status = "REASSIGNED"; });
      db.mentor_assignments.unshift({ id: uid(), team_id: team.id, mentor_id: mentor.id, status: "ACTIVE", assigned_at: nowIso() });
      team.updated_at = nowIso();

      let invited = false;
      if (!mentor.user_id) {
        const existingUser = db.users.find((u) => u.email.toLowerCase() === mentor.official_email.toLowerCase());
        const mUserId = existingUser?.id ?? uid();
        if (!existingUser) {
          db.users.push({
            id: mUserId,
            email: mentor.official_email.toLowerCase(),
            password: LOCAL_DEFAULT_PASSWORD,
            full_name: mentor.full_name,
            phone: mentor.contact_number,
            role_id: 3,
            is_active: true,
            activated_at: nowIso(),
            created_at: nowIso(),
          });
        }
        mentor.user_id = mUserId;
        mentor.account_status = "ACTIVE";
        mentor.invited_at = nowIso();
        invited = true;
      }
      const idea = db.project_ideas.find((i) => i.id === team.project_id);
      const mentorLoginUrl = typeof window !== "undefined" && window.location?.origin ? `${window.location.origin}/mentor/login` : "http://localhost:5173/mentor/login";
      notifyUser(db, mentor.user_id, "New team assigned", `You have been assigned to mentor "${team.name}" – ${idea?.title ?? ""}.`, "info", `/mentor/projects/${team.id}`);
      notifyUser(db, team.leader_user_id, "Mentor assigned", `${mentor.full_name} has been assigned as your team mentor.`, "success", "/team/mentor");
      queueEmail(
        db,
        mentor.official_email,
        `Team Assigned – ${team.name}`,
        "mentor_assigned",
        [
          `Hello ${mentor.full_name},`,
          `You have been assigned to mentor team "${team.name}" on "${idea?.title ?? ""}".`,
          `Sign in at Mentor Portal with your email (${mentor.official_email}) and password: ${LOCAL_DEFAULT_PASSWORD}`,
        ],
        { label: "Open Mentor Login", url: mentorLoginUrl },
      );
      const emailResult = await flushQueuedEmails(db);
      await writeDB(db);
      emitNotifications();
      return { ok: true, invited, email_sent: emailResult.sent > 0 } as T;
    }

    const mentor = db.mentor_profiles.find((m) => m.id === body.mentor_id);
    if (!mentor) throw new Error("Mentor not found");

    if (action === "resend_invite") {
      if (mentor.account_status === "ACTIVE") throw new Error("This mentor has already activated their account");
      if (!mentor.is_active) throw new Error("Activate the mentor first");
      if (!mentor.user_id) {
        const mUserId = uid();
        db.users.push({
          id: mUserId,
          email: mentor.official_email.toLowerCase(),
          password: LOCAL_DEFAULT_PASSWORD,
          full_name: mentor.full_name,
          phone: mentor.contact_number,
          role_id: 3,
          is_active: true,
          must_change_password: true,
          activated_at: nowIso(),
          created_at: nowIso(),
        });
        mentor.user_id = mUserId;
      }
      mentor.account_status = "INVITED";
      mentor.invited_at = nowIso();
      const mentorLoginUrl = typeof window !== "undefined" && window.location?.origin ? `${window.location.origin}/mentor/login` : "http://localhost:5173/mentor/login";
      queueEmail(
        db,
        mentor.official_email,
        "TechManjari 2027 – Mentor Portal Setup",
        "mentor_invite",
        [
          `Hello ${mentor.full_name},`,
          "You have been added as a faculty mentor for TechManjari 2027.",
          `Sign in with your email (${mentor.official_email}) and default password: ${LOCAL_DEFAULT_PASSWORD}`,
        ],
        { label: "Open Mentor Login", url: mentorLoginUrl },
      );
      const emailResult = await flushQueuedEmails(db);
      await writeDB(db);
      return { ok: true, email_sent: emailResult.sent > 0 } as T;
    }

    if (action === "set_active") {
      mentor.is_active = Boolean(body.active);
      if (mentor.user_id) {
        const u = db.users.find((x) => x.id === mentor.user_id);
        if (u) u.is_active = mentor.is_active;
      }
      await writeDB(db);
      return { ok: true } as T;
    }
  }

  if (name === "process-email-queue") {
    const res = await flushQueuedEmails(db);
    await writeDB(db);
    return res as T;
  }

  throw new Error(`Unknown function: ${name}`);
}

export function createLocalSupabaseClient() {
  return {
    auth: {
      async getSession() {
        await ensureReady();
        return { data: { session: readSession() }, error: null };
      },
      onAuthStateChange(callback: AuthListener) {
        authListeners.add(callback);
        return { data: { subscription: { unsubscribe: () => authListeners.delete(callback) } } };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        await ensureReady();
        const db = readDB();
        const u = db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
        if (!u || u.password !== password) {
          return { data: { user: null, session: null }, error: { message: "Invalid login credentials" } };
        }
        const session = makeSession(u);
        writeSession(session);
        emitAuth("SIGNED_IN", session);
        return { data: { user: session.user, session }, error: null };
      },
      async signOut() {
        writeSession(null);
        emitAuth("SIGNED_OUT", null);
        return { error: null };
      },
      async updateUser({ password }: { password?: string }) {
        await ensureReady();
        const db = readDB();
        const u = getCurrentUser(db);
        if (!u) return { data: { user: null }, error: { message: "Not authenticated" } };
        if (password) {
          u.password = password;
          u.must_change_password = false;
        }
        await writeDB(db);
        const session = makeSession(u);
        writeSession(session);
        return { data: { user: session.user }, error: null };
      },
      async resetPasswordForEmail(email: string) {
        await ensureReady();
        const db = readDB();
        queueEmail(db, email.trim().toLowerCase(), "TechManjari 2027 – Password Reset", "password_reset");
        await flushQueuedEmails(db);
        await writeDB(db);
        return { data: {}, error: null };
      },
    },
    from(table: string) {
      return new LocalQueryBuilder(table);
    },
    async rpc<T = unknown>(fn: string, args?: Record<string, unknown>) {
      try {
        const data = await localRpc<T>(fn, args);
        return { data, error: null };
      } catch (e) {
        return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
      }
    },
    functions: {
      async invoke(name: string, opts?: { body?: Record<string, any> }) {
        try {
          const data = await localCallFunction(name, opts?.body ?? {});
          return { data, error: null };
        } catch (e) {
          return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
        }
      },
    },
    channel(_name: string) {
      let cbRef: (() => void) | null = null;
      const ch = {
        on(_type: string, _filter: any, cb: () => void) {
          cbRef = cb;
          notifListeners.add(cb);
          return ch;
        },
        subscribe() {
          return ch;
        },
        _unsubscribe() {
          if (cbRef) notifListeners.delete(cbRef);
        },
      };
      return ch;
    },
    async removeChannel(ch: any) {
      ch?._unsubscribe?.();
      return "ok";
    },
  };
}
