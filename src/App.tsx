import { lazy, Suspense } from "react";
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

// public
const HomePage = lazy(() => import("@/pages/public/HomePage"));
const ExploreIdeasPage = lazy(() => import("@/pages/public/ExploreIdeasPage"));
const IdeaDetailsPage = lazy(() => import("@/pages/public/IdeaDetailsPage"));
const TeamRegistrationPage = lazy(() => import("@/pages/public/TeamRegistrationPage"));
const RegistrationSuccessPage = lazy(() => import("@/pages/public/RegistrationSuccessPage"));
const VisitorRegistrationPage = lazy(() => import("@/pages/public/VisitorRegistrationPage"));
const VerifyPassPage = lazy(() => import("@/pages/public/VerifyPassPage"));
// auth
const PortalLoginPage = lazy(() => import("@/pages/auth/PortalLoginPage"));
const SetPasswordPage = lazy(() => import("@/pages/auth/SetPasswordPage"));
// shared
const NotificationsPage = lazy(() => import("@/pages/shared/NotificationsPage"));
const ProfilePage = lazy(() => import("@/pages/shared/ProfilePage"));
const NotFoundPage = lazy(() => import("@/pages/shared/NotFoundPage"));
// tpo
const TpoDashboard = lazy(() => import("@/pages/tpo/TpoDashboard"));
const ManageIdeasPage = lazy(() => import("@/pages/tpo/ManageIdeasPage"));
const IdeaFormPage = lazy(() => import("@/pages/tpo/IdeaFormPage"));
const RegisteredTeamsPage = lazy(() => import("@/pages/tpo/RegisteredTeamsPage"));
const TeamDetailsPage = lazy(() => import("@/pages/tpo/TeamDetailsPage"));
const MemberRequestsPage = lazy(() => import("@/pages/tpo/MemberRequestsPage"));
const MentorsPage = lazy(() => import("@/pages/tpo/MentorsPage"));
const MentorFormPage = lazy(() => import("@/pages/tpo/MentorFormPage"));
const AssignMentorsPage = lazy(() => import("@/pages/tpo/AssignMentorsPage"));
const FinalApprovalsPage = lazy(() => import("@/pages/tpo/FinalApprovalsPage"));
const EmailLogPage = lazy(() => import("@/pages/tpo/EmailLogPage"));
const VenueFloorPlanPage = lazy(() => import("@/pages/tpo/VenueFloorPlanPage"));
const TpoDailyUploadsPage = lazy(() => import("@/pages/tpo/TpoDailyUploadsPage"));
const TpoVisitorsPage = lazy(() => import("@/pages/tpo/TpoVisitorsPage"));
const TpoJudgesPage = lazy(() => import("@/pages/tpo/TpoJudgesPage"));
const TpoMarksheetPage = lazy(() => import("@/pages/tpo/TpoMarksheetPage"));
// team
const TeamDashboard = lazy(() => import("@/pages/team/TeamDashboard"));
const MyTeamPage = lazy(() => import("@/pages/team/MyTeamPage"));
const MyProjectPage = lazy(() => import("@/pages/team/MyProjectPage"));
const MentorDetailsPage = lazy(() => import("@/pages/team/MentorDetailsPage"));
const ProjectUpdatesPage = lazy(() => import("@/pages/team/ProjectUpdatesPage"));
const ReviewSchedulePage = lazy(() => import("@/pages/team/ReviewSchedulePage"));
const MemberRequestPage = lazy(() => import("@/pages/team/MemberRequestPage"));
const TeamDailyUploadsPage = lazy(() => import("@/pages/team/TeamDailyUploadsPage"));
// mentor
const MentorDashboard = lazy(() => import("@/pages/mentor/MentorDashboard"));
const AssignedProjectsPage = lazy(() => import("@/pages/mentor/AssignedProjectsPage"));
const MentorProjectDetailsPage = lazy(() => import("@/pages/mentor/MentorProjectDetailsPage"));
const GiveSuggestionsPage = lazy(() => import("@/pages/mentor/GiveSuggestionsPage"));
const ScheduleReviewsPage = lazy(() => import("@/pages/mentor/ScheduleReviewsPage"));
const ReviewHistoryPage = lazy(() => import("@/pages/mentor/ReviewHistoryPage"));
const MentorDailyUploadsPage = lazy(() => import("@/pages/mentor/MentorDailyUploadsPage"));
// judge
const JudgeDashboard = lazy(() => import("@/pages/judge/JudgeDashboard"));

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
          <Toaster position="top-right" richColors closeButton />
        </EditionProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
