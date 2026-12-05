import { Component, lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import {
  Award, BadgeCheck, CalendarClock, Camera, ClipboardList, FolderKanban, Gavel, GraduationCap, History, LayoutDashboard, Lightbulb, Mail,
  MapPin, MessageSquarePlus, MessageSquareText, Bell, Ticket, Trophy, UserCircle, UserCog, Users, UserPlus, FileText,
} from "lucide-react";
import { AuthProvider } from "@/contexts/AuthContext";
import { EditionProvider } from "@/contexts/EditionContext";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { PortalLayout, type NavItem } from "@/components/layout/PortalLayout";
import { RequireRole } from "@/components/layout/RequireRole";
import { LoadingScreen } from "@/components/common/misc";

/** Auto-reloads once on stale Vite chunk errors after a fresh deployment so routes never render blank. */
function lazyRetry<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      if (typeof window !== "undefined") {
        const key = "tm_chunk_reload_at";
        const last = Number(window.sessionStorage.getItem(key) || 0);
        if (Date.now() - last > 10_000) {
          window.sessionStorage.setItem(key, String(Date.now()));
          window.location.reload();
          return new Promise<never>(() => {});
        }
      }
      throw err;
    }
  });
}

class RouteErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F7F5] p-6 text-center text-[#172B65]">
          <h1 className="font-display text-2xl font-bold">Page updated or failed to load</h1>
          <p className="mt-2 max-w-md text-sm text-slate-600">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-[#F47735] px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-[#172B65]"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// public
const HomePage = lazyRetry(() => import("@/pages/public/HomePage"));
const ExploreIdeasPage = lazyRetry(() => import("@/pages/public/ExploreIdeasPage"));
const IdeaDetailsPage = lazyRetry(() => import("@/pages/public/IdeaDetailsPage"));
const TeamRegistrationPage = lazyRetry(() => import("@/pages/public/TeamRegistrationPage"));
const RegistrationSuccessPage = lazyRetry(() => import("@/pages/public/RegistrationSuccessPage"));
const VisitorRegistrationPage = lazyRetry(() => import("@/pages/public/VisitorRegistrationPage"));
const VerifyPassPage = lazyRetry(() => import("@/pages/public/VerifyPassPage"));
// auth
const PortalLoginPage = lazyRetry(() => import("@/pages/auth/PortalLoginPage"));
const SetPasswordPage = lazyRetry(() => import("@/pages/auth/SetPasswordPage"));
// shared
const NotificationsPage = lazyRetry(() => import("@/pages/shared/NotificationsPage"));
const ProfilePage = lazyRetry(() => import("@/pages/shared/ProfilePage"));
const NotFoundPage = lazyRetry(() => import("@/pages/shared/NotFoundPage"));
// tpo
const TpoDashboard = lazyRetry(() => import("@/pages/tpo/TpoDashboard"));
const ManageIdeasPage = lazyRetry(() => import("@/pages/tpo/ManageIdeasPage"));
const IdeaFormPage = lazyRetry(() => import("@/pages/tpo/IdeaFormPage"));
const RegisteredTeamsPage = lazyRetry(() => import("@/pages/tpo/RegisteredTeamsPage"));
const TeamDetailsPage = lazyRetry(() => import("@/pages/tpo/TeamDetailsPage"));
const MemberRequestsPage = lazyRetry(() => import("@/pages/tpo/MemberRequestsPage"));
const MentorsPage = lazyRetry(() => import("@/pages/tpo/MentorsPage"));
const MentorFormPage = lazyRetry(() => import("@/pages/tpo/MentorFormPage"));
const AssignMentorsPage = lazyRetry(() => import("@/pages/tpo/AssignMentorsPage"));
const FinalApprovalsPage = lazyRetry(() => import("@/pages/tpo/FinalApprovalsPage"));
const EmailLogPage = lazyRetry(() => import("@/pages/tpo/EmailLogPage"));
const VenueFloorPlanPage = lazyRetry(() => import("@/pages/tpo/VenueFloorPlanPage"));
const TpoDailyUploadsPage = lazyRetry(() => import("@/pages/tpo/TpoDailyUploadsPage"));
const TpoVisitorsPage = lazyRetry(() => import("@/pages/tpo/TpoVisitorsPage"));
const TpoJudgesPage = lazyRetry(() => import("@/pages/tpo/TpoJudgesPage"));
const TpoMarksheetPage = lazyRetry(() => import("@/pages/tpo/TpoMarksheetPage"));
// team
const TeamDashboard = lazyRetry(() => import("@/pages/team/TeamDashboard"));
const MyTeamPage = lazyRetry(() => import("@/pages/team/MyTeamPage"));
const MyProjectPage = lazyRetry(() => import("@/pages/team/MyProjectPage"));
const MentorDetailsPage = lazyRetry(() => import("@/pages/team/MentorDetailsPage"));
const ProjectUpdatesPage = lazyRetry(() => import("@/pages/team/ProjectUpdatesPage"));
const ReviewSchedulePage = lazyRetry(() => import("@/pages/team/ReviewSchedulePage"));
const MemberRequestPage = lazyRetry(() => import("@/pages/team/MemberRequestPage"));
const TeamDailyUploadsPage = lazyRetry(() => import("@/pages/team/TeamDailyUploadsPage"));
// mentor
const MentorDashboard = lazyRetry(() => import("@/pages/mentor/MentorDashboard"));
const AssignedProjectsPage = lazyRetry(() => import("@/pages/mentor/AssignedProjectsPage"));
const MentorProjectDetailsPage = lazyRetry(() => import("@/pages/mentor/MentorProjectDetailsPage"));
const GiveSuggestionsPage = lazyRetry(() => import("@/pages/mentor/GiveSuggestionsPage"));
const ScheduleReviewsPage = lazyRetry(() => import("@/pages/mentor/ScheduleReviewsPage"));
const ReviewHistoryPage = lazyRetry(() => import("@/pages/mentor/ReviewHistoryPage"));
const MentorDailyUploadsPage = lazyRetry(() => import("@/pages/mentor/MentorDailyUploadsPage"));
// judge
const JudgeDashboard = lazyRetry(() => import("@/pages/judge/JudgeDashboard"));

const TPO_NAV: NavItem[] = [
  { to: "/tpo", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/tpo/ideas", label: "Project Ideas", icon: Lightbulb },
  { to: "/tpo/teams", label: "Registered Teams", icon: Users },
  { to: "/tpo/member-requests", label: "Member Requests", icon: ClipboardList },
  { to: "/tpo/mentors", label: "Mentors", icon: GraduationCap },
  { to: "/tpo/assign-mentors", label: "Assign Mentors", icon: UserCog },
  { to: "/tpo/venue", label: "Venue Floor Plan", icon: MapPin },
  { to: "/tpo/daily-uploads", label: "Daily Uploads", icon: Camera },
  { to: "/tpo/final-approvals", label: "Final Approval", icon: BadgeCheck },
  { to: "/tpo/judges", label: "Judges", icon: Gavel },
  { to: "/tpo/marksheet", label: "Marksheet Portal", icon: Trophy },
  { to: "/tpo/visitors", label: "Visitors & e-IDs", icon: Ticket },
  { to: "/tpo/email-log", label: "Email Log", icon: Mail },
  { to: "/tpo/notifications", label: "Notifications", icon: Bell },
  { to: "/tpo/profile", label: "Profile", icon: UserCircle },
];

const TEAM_NAV: NavItem[] = [
  { to: "/team", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/team/project", label: "My Project", icon: Lightbulb },
  { to: "/team/members", label: "My Team", icon: Users },
  { to: "/team/member-request", label: "Additional Member Request", icon: UserPlus },
  { to: "/team/mentor", label: "Mentor Details", icon: GraduationCap },
  { to: "/team/daily-uploads", label: "Daily Uploads (Day 1–4)", icon: Camera },
  { to: "/team/updates", label: "Project Updates", icon: FileText },
  { to: "/team/schedule", label: "Review Schedule", icon: CalendarClock },
  { to: "/team/feedback", label: "Suggestions & Feedback", icon: MessageSquareText },
  { to: "/team/notifications", label: "Notifications", icon: Bell },
  { to: "/team/profile", label: "Profile", icon: UserCircle },
];

const MENTOR_NAV: NavItem[] = [
  { to: "/mentor", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/mentor/projects", label: "Assigned Projects", icon: FolderKanban },
  { to: "/mentor/teams", label: "Assigned Teams", icon: Users },
  { to: "/mentor/daily-uploads", label: "Daily Uploads", icon: Camera },
  { to: "/mentor/suggestions", label: "Give Suggestions", icon: MessageSquarePlus },
  { to: "/mentor/schedule", label: "Schedule Reviews", icon: CalendarClock },
  { to: "/mentor/history", label: "Review History", icon: History },
  { to: "/mentor/notifications", label: "Notifications", icon: Bell },
  { to: "/mentor/profile", label: "Profile", icon: UserCircle },
];

const JUDGE_NAV: NavItem[] = [
  { to: "/judge", label: "Assigned Teams & Scoring", icon: Award, end: true },
  { to: "/judge/notifications", label: "Notifications", icon: Bell },
  { to: "/judge/profile", label: "Profile", icon: UserCircle },
];

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <EditionProvider>
          <RouteErrorBoundary>
            <Suspense fallback={<LoadingScreen />}>
              <Routes>
              {/* PUBLIC IDEA DISCOVERY & VISITOR PORTAL – no authentication */}
              <Route element={<PublicLayout />}>
                <Route index element={<HomePage />} />
                <Route path="ideas" element={<ExploreIdeasPage />} />
                <Route path="ideas/category/:slug" element={<ExploreIdeasPage />} />
                <Route path="ideas/startup" element={<Navigate to="/ideas/category/startup" replace />} />
                <Route path="ideas/research" element={<Navigate to="/ideas/category/research" replace />} />
                <Route path="ideas/ai" element={<Navigate to="/ideas/category/ai" replace />} />
                <Route path="ideas/social-impact" element={<Navigate to="/ideas/category/social-impact" replace />} />
                <Route path="ideas/:id" element={<IdeaDetailsPage />} />
                <Route path="register" element={<TeamRegistrationPage />} />
                <Route path="register/success" element={<RegistrationSuccessPage />} />
                <Route path="visitor-register" element={<VisitorRegistrationPage />} />
                <Route path="verify-pass" element={<VerifyPassPage />} />
                <Route path="verify-pass/:code" element={<VerifyPassPage />} />
              </Route>

              {/* SHARED AUTH & PASSWORD MANAGEMENT */}
              <Route path="login" element={<PortalLoginPage />} />
              <Route path="tpo/login" element={<PortalLoginPage role="tpo" />} />
              <Route path="team/login" element={<PortalLoginPage role="team_leader" />} />
              <Route path="mentor/login" element={<PortalLoginPage role="mentor" />} />
              <Route path="judge/login" element={<PortalLoginPage role="judge" />} />
              <Route path="activate" element={<SetPasswordPage mode="activate" />} />
              <Route path="reset-password" element={<SetPasswordPage mode="reset" />} />
              <Route path="change-password" element={<SetPasswordPage mode="first-login" />} />

              {/* TPO ADMIN PORTAL */}
              <Route path="tpo" element={<RequireRole role="tpo" loginPath="/login" />}>
                <Route element={<PortalLayout base="/tpo" title="TPO Admin Portal" nav={TPO_NAV} />}>
                  <Route index element={<TpoDashboard />} />
                  <Route path="venue" element={<VenueFloorPlanPage />} />
                  <Route path="daily-uploads" element={<TpoDailyUploadsPage />} />
                  <Route path="judges" element={<TpoJudgesPage />} />
                  <Route path="marksheet" element={<TpoMarksheetPage />} />
                  <Route path="visitors" element={<TpoVisitorsPage />} />
                  <Route path="ideas" element={<ManageIdeasPage />} />
                  <Route path="ideas/new" element={<IdeaFormPage />} />
                  <Route path="ideas/:id/edit" element={<IdeaFormPage />} />
                  <Route path="teams" element={<RegisteredTeamsPage />} />
                  <Route path="teams/:id" element={<TeamDetailsPage />} />
                  <Route path="member-requests" element={<MemberRequestsPage />} />
                  <Route path="mentors" element={<MentorsPage />} />
                  <Route path="mentors/new" element={<MentorFormPage />} />
                  <Route path="mentors/:id/edit" element={<MentorFormPage />} />
                  <Route path="assign-mentors" element={<AssignMentorsPage />} />
                  <Route path="final-approvals" element={<FinalApprovalsPage />} />
                  <Route path="email-log" element={<EmailLogPage />} />
                  <Route path="notifications" element={<NotificationsPage base="/tpo" />} />
                  <Route path="profile" element={<ProfilePage base="/tpo" />} />
                </Route>
              </Route>

              {/* STUDENT TEAM PORTAL */}
              <Route path="team" element={<RequireRole role="team_leader" loginPath="/login" />}>
                <Route element={<PortalLayout base="/team" title="Student Team Portal" nav={TEAM_NAV} accent="teal" />}>
                  <Route index element={<TeamDashboard />} />
                  <Route path="daily-uploads" element={<TeamDailyUploadsPage />} />
                  <Route path="members" element={<MyTeamPage />} />
                  <Route path="project" element={<MyProjectPage />} />
                  <Route path="mentor" element={<MentorDetailsPage />} />
                  <Route path="updates" element={<ProjectUpdatesPage mode="updates" />} />
                  <Route path="schedule" element={<ReviewSchedulePage />} />
                  <Route path="feedback" element={<ProjectUpdatesPage mode="feedback" />} />
                  <Route path="member-request" element={<MemberRequestPage />} />
                  <Route path="notifications" element={<NotificationsPage base="/team" />} />
                  <Route path="profile" element={<ProfilePage base="/team" />} />
                </Route>
              </Route>

              {/* MENTOR PORTAL */}
              <Route path="mentor" element={<RequireRole role="mentor" loginPath="/login" />}>
                <Route element={<PortalLayout base="/mentor" title="Mentor Portal" nav={MENTOR_NAV} accent="violet" />}>
                  <Route index element={<MentorDashboard />} />
                  <Route path="daily-uploads" element={<MentorDailyUploadsPage />} />
                  <Route path="projects" element={<AssignedProjectsPage mode="projects" />} />
                  <Route path="projects/:id" element={<MentorProjectDetailsPage />} />
                  <Route path="teams" element={<AssignedProjectsPage mode="teams" />} />
                  <Route path="suggestions" element={<GiveSuggestionsPage />} />
                  <Route path="schedule" element={<ScheduleReviewsPage />} />
                  <Route path="history" element={<ReviewHistoryPage />} />
                  <Route path="notifications" element={<NotificationsPage base="/mentor" />} />
                  <Route path="profile" element={<ProfilePage base="/mentor" />} />
                </Route>
              </Route>

              {/* JUDGE PORTAL */}
              <Route path="judge" element={<RequireRole role="judge" loginPath="/login" />}>
                <Route element={<PortalLayout base="/judge" title="Judge Scoring Portal" nav={JUDGE_NAV} accent="amber" />}>
                  <Route index element={<JudgeDashboard />} />
                  <Route path="notifications" element={<NotificationsPage base="/judge" />} />
                  <Route path="profile" element={<ProfilePage base="/judge" />} />
                </Route>
              </Route>

              <Route element={<PublicLayout />}><Route path="*" element={<NotFoundPage />} /></Route>
            </Routes>
          </Suspense>
          </RouteErrorBoundary>
          <Toaster position="top-right" richColors closeButton />
        </EditionProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
