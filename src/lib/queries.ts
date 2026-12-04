import { supabase } from "@/lib/supabase";
import { unwrap } from "@/hooks/useQuery";
import type { MentorProfile, ProjectApproval, ProjectReview, ReviewSchedule, Suggestion, Team, TeamMember } from "@/types/database";

export const TEAM_SELECT = `*,
  project:project_ideas(*),
  members:team_members(*, student:student_profiles(*)),
  assignments:mentor_assignments(*, mentor:mentor_profiles(*))`;

export async function fetchTeams(editionYear?: number): Promise<Team[]> {
  let q = supabase.from("teams").select(TEAM_SELECT);
  if (editionYear) q = q.eq("edition_year", editionYear);
  return unwrap(await q.order("submitted_at", { ascending: false })) as Team[];
}

export async function fetchTeam(id: string): Promise<Team | null> {
  return unwrap(await supabase.from("teams").select(TEAM_SELECT).eq("id", id).maybeSingle()) as Team | null;
}

export async function fetchTeamActivity(teamId: string) {
  const [s, r, sc, a] = await Promise.all([
    supabase.from("project_suggestions").select("*, mentor:mentor_profiles(full_name)").eq("team_id", teamId).order("created_at", { ascending: false }),
    supabase.from("project_reviews").select("*, mentor:mentor_profiles(full_name)").eq("team_id", teamId).order("created_at", { ascending: false }),
    supabase.from("review_schedules").select("*").eq("team_id", teamId).order("review_date", { ascending: true }),
    supabase.from("project_approvals").select("*").eq("team_id", teamId).order("created_at", { ascending: false }),
  ]);
  return {
    suggestions: unwrap(s) as Suggestion[],
    reviews: unwrap(r) as ProjectReview[],
    schedules: unwrap(sc) as ReviewSchedule[],
    approvals: unwrap(a) as ProjectApproval[],
  };
}
export type TeamActivity = Awaited<ReturnType<typeof fetchTeamActivity>>;

export const leaderOf = (t?: Team | null): TeamMember | undefined => t?.members?.find((m) => m.is_leader);
export const sortedMembers = (t?: Team | null) => [...(t?.members ?? [])].sort((a, b) => Number(b.is_leader) - Number(a.is_leader) || a.joined_at.localeCompare(b.joined_at));
export const activeMentor = (t?: Team | null): MentorProfile | undefined => t?.assignments?.find((a) => a.status === "ACTIVE")?.mentor;
export const activeAssignment = (t?: Team | null) => t?.assignments?.find((a) => a.status === "ACTIVE");
