import { Brain, FlaskConical, HeartHandshake, Rocket, type LucideIcon } from "lucide-react";

export const COLLEGE_NAME = (import.meta.env.VITE_COLLEGE_NAME as string) || "Your College of Engineering";
export const COLLEGE_ADDRESS = (import.meta.env.VITE_COLLEGE_ADDRESS as string) || "Campus Road, Your City";

export type CategorySlug = "startup" | "research" | "ai" | "social-impact";

export const CATEGORIES: {
  id: number;
  slug: CategorySlug;
  name: string;
  short: string;
  description: string;
  icon: LucideIcon;
  gradient: string;
  tint: string;
  color: string;
}[] = [
  { id: 1, slug: "startup", name: "Startup", short: "Startup", description: "Business ideas and entrepreneurial solutions.", icon: Rocket, gradient: "from-royal to-indigo-500", tint: "bg-royal-50 text-royal-700", color: "#2563EB" },
  { id: 2, slug: "research", name: "Research", short: "Research", description: "Scientific research and technical exploration.", icon: FlaskConical, gradient: "from-amber-500 to-orange-500", tint: "bg-amber-50 text-amber-700", color: "#D97706" },
  { id: 3, slug: "ai", name: "Artificial Intelligence", short: "AI", description: "AI, machine learning, automation and intelligent systems.", icon: Brain, gradient: "from-teal to-cyan-500", tint: "bg-teal-50 text-teal-600", color: "#0D9488" },
  { id: 4, slug: "social-impact", name: "Social Impact", short: "Social Impact", description: "Projects addressing social and community challenges.", icon: HeartHandshake, gradient: "from-fuchsia-500 to-rose-500", tint: "bg-fuchsia-50 text-fuchsia-700", color: "#C026D3" },
];

export const categoryById = (id?: number | null) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
export const categoryBySlug = (slug?: string | null) => CATEGORIES.find((c) => c.slug === slug);

type Tone = "default" | "success" | "warning" | "danger" | "teal" | "navy" | "muted" | "purple";

export const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  // ideas
  DRAFT: { label: "Draft", tone: "muted" },
  PUBLISHED: { label: "Published", tone: "success" },
  // registration / requests
  PENDING: { label: "Pending", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  REJECTED: { label: "Rejected", tone: "danger" },
  // project
  NOT_STARTED: { label: "Awaiting Mentor", tone: "muted" },
  UNDER_REVIEW: { label: "Under Review", tone: "default" },
  MODIFICATIONS_REQUESTED: { label: "Modifications Requested", tone: "warning" },
  MENTOR_APPROVED: { label: "Pending TPO Approval", tone: "purple" },
  FINAL_APPROVED: { label: "Final Approved", tone: "success" },
  // mentors
  ACTIVE: { label: "Active", tone: "success" },
  INVITED: { label: "Invite Sent", tone: "default" },
  NOT_INVITED: { label: "Not Invited", tone: "muted" },
  REASSIGNED: { label: "Reassigned", tone: "muted" },
  // schedules / reviews
  SCHEDULED: { label: "Scheduled", tone: "default" },
  COMPLETED: { label: "Completed", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "muted" },
  CONTINUE: { label: "Continue Review", tone: "default" },
  ACCEPTED: { label: "Accepted", tone: "success" },
  NOT_REQUIRED: { label: "No action", tone: "muted" },
  ADDRESSED: { label: "Addressed", tone: "success" },
  // email
  QUEUED: { label: "Queued", tone: "muted" },
  SENDING: { label: "Sending", tone: "default" },
  SENT: { label: "Sent", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
  SKIPPED: { label: "Skipped", tone: "muted" },
};

export const REVIEW_TYPES = [
  { value: "PROPOSAL", label: "Proposal Review" },
  { value: "PROGRESS", label: "Progress Review" },
  { value: "MID_TERM", label: "Mid-term Review" },
  { value: "FINAL", label: "Final Review" },
  { value: "OTHER", label: "Other" },
];

export const DEPARTMENTS = [
  "Computer Engineering",
  "Information Technology",
  "Electronics & Communication",
  "Electrical Engineering",
  "Mechanical Engineering",
  "Civil Engineering",
  "Computer Science",
  "Management",
];

export const PAGE_SIZE = 10;
