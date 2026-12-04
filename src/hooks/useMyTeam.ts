import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { TEAM_SELECT, fetchTeamActivity } from "@/lib/queries";
import { unwrap, useQuery } from "@/hooks/useQuery";
import type { MemberRequest, Team } from "@/types/database";

/** Loads the signed-in leader's team (RLS guarantees only their own). */
export function useMyTeam(withActivity = false) {
  const { profile } = useAuth();
  return useQuery(async () => {
    const team = unwrap(await supabase.from("teams").select(TEAM_SELECT).eq("leader_user_id", profile!.id).maybeSingle()) as Team | null;
    if (!team) return { team: null, activity: null, requests: [] as MemberRequest[] };
    const [activity, requests] = await Promise.all([
      withActivity ? fetchTeamActivity(team.id) : Promise.resolve(null),
      supabase.from("additional_member_requests").select("*").eq("team_id", team.id).order("created_at", { ascending: false }).then(unwrap),
    ]);
    return { team, activity, requests: requests as MemberRequest[] };
  }, [profile?.id]);
}
