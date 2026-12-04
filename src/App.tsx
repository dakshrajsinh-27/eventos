import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import {
  BadgeCheck, CalendarClock, ClipboardList, FolderKanban, GraduationCap, History, LayoutDashboard, Lightbulb, Mail,
  MessageSquarePlus, MessageSquareText, Bell, UserCircle, UserCog, Users, UserPlus, FileText,
} from "lucide-react";
import { AuthProvider } from "@/contexts/AuthContext";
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
// auth
const LoginChooserPage = lazy(() => import("@/pages/auth/LoginChooserPage"));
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
// team
const TeamDashboard = lazy(() => import("@/pages/team/TeamDashboard"));
const MyTeamPage = lazy(() => import("@/pages/team/MyTeamPage"));
const MyProjectPage = lazy(() => import("@/pages/team/MyProjectPage"));
const MentorDetailsPage = lazy(() => import("@/pages/team/MentorDetailsPage"));
const ProjectUpdatesPage = lazy(() => import("@/pages/team/ProjectUpdatesPage"));
const ReviewSchedulePage = lazy(() => import("@/pages/team/ReviewSchedulePage"));
const MemberRequestPage = lazy(() => import("@/pages/team/MemberRequestPage"));
// mentor
const MentorDashboard = lazy(() => import("@/pages/mentor/MentorDashboard"));
const AssignedProjectsPage = lazy(() => import("@/pages/mentor/AssignedProjectsPage"));
const MentorProjectDetailsPage = lazy(() => import("@/pages/mentor/MentorProjectDetailsPage"));
const GiveSuggestionsPage = lazy(() => import("@/pages/mentor/GiveSuggestionsPage"));
const ScheduleReviewsPage = lazy(() => import("@/pages/mentor/ScheduleReviewsPage"));
const ReviewHistoryPage = lazy(() => import("@/pages/mentor/ReviewHistoryPage"));

const TPO_NAV: NavItem[] = [
  { to: "/tpo", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/tpo/ideas", label: "Project Ideas", icon: Lightbulb },
  { to: "/tpo/teams", label: "Registered Teams", icon: Users },
  { to: "/tpo/member-requests", label: "Member Requests", icon: ClipboardList },
  { to: "/tpo/mentors", label: "Mentors", icon: GraduationCap },
  { to: "/tpo/assign-mentors", label: "Assign Mentors", icon: UserCog },
  { to: "/tpo/final-approvals", label: "Final Approval", icon: BadgeCheck },
  { to: "/tpo/email-log", label: "Email Log", icon: Mail },
  { to: "/tpo/notifications", label: "Notifications", icon: Bell },
  { to: "/tpo/profile", label: "Profile", icon: UserCircle },
];

const TEAM_NAV: NavItem[] = [
  { to: "/team", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/team/members", label: "My Team", icon: Users },
  { to: "/team/project", label: "My Project", icon: Lightbulb },
  { to: "/team/mentor", label: "Mentor Details", icon: GraduationCap },
  { to: "/team/updates", label: "Project Updates", icon: FileText },
  { to: "/team/schedule", label: "Review Schedule", icon: CalendarClock },
  { to: "/team/feedback", label: "Suggestions & Feedback", icon: MessageSquareText },
  { to: "/team/member-request", label: "Additional Member Request", icon: UserPlus },
  { to: "/team/notifications", label: "Notifications", icon: Bell },
  { to: "/team/profile", label: "Profile", icon: UserCircle },
];

const MENTOR_NAV: NavItem[] = [
  { to: "/mentor", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/mentor/projects", label: "Assigned Projects", icon: FolderKanban },
  { to: "/mentor/teams", label: "Assigned Teams", icon: Users },
  { to: "/mentor/suggestions", label: "Give Suggestions", icon: MessageSquarePlus },
  { to: "/mentor/schedule", label: "Schedule Reviews", icon: CalendarClock },
  { to: "/mentor/history", label: "Review History", icon: History },
  { to: "/mentor/notifications", label: "Notifications", icon: Bell },
  { to: "/mentor/profile", label: "Profile", icon: UserCircle },
];

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<LoadingScreen />}>
          <Routes>
            {/* PUBLIC IDEA DISCOVERY PORTAL – no authentication */}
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
              <Route path="login" element={<LoginChooserPage />} />
            </Route>

            {/* AUTH */}
            <Route path="tpo/login" element={<PortalLoginPage role="tpo" />} />
            <Route path="team/login" element={<PortalLoginPage role="team_leader" />} />
            <Route path="mentor/login" element={<PortalLoginPage role="mentor" />} />
            <Route path="activate" element={<SetPasswordPage mode="activate" />} />
            <Route path="reset-password" element={<SetPasswordPage mode="reset" />} />

            {/* TPO ADMIN PORTAL */}
            <Route path="tpo" element={<RequireRole role="tpo" loginPath="/tpo/login" />}>
              <Route element={<PortalLayout base="/tpo" title="TPO Admin Portal" nav={TPO_NAV} />}>
                <Route index element={<TpoDashboard />} />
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
            <Route path="team" element={<RequireRole role="team_leader" loginPath="/team/login" />}>
              <Route element={<PortalLayout base="/team" title="Student Team Portal" nav={TEAM_NAV} accent="teal" />}>
                <Route index element={<TeamDashboard />} />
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
            <Route path="mentor" element={<RequireRole role="mentor" loginPath="/mentor/login" />}>
              <Route element={<PortalLayout base="/mentor" title="Mentor Portal" nav={MENTOR_NAV} accent="violet" />}>
                <Route index element={<MentorDashboard />} />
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

            <Route element={<PublicLayout />}><Route path="*" element={<NotFoundPage />} /></Route>
          </Routes>
        </Suspense>
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </BrowserRouter>
  );
}
