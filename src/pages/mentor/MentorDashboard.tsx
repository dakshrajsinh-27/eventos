import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, CalendarClock, ClipboardCheck, FolderKanban, Hourglass, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CategoryBadge, ErrorState, LocationBadge, PageHeader, StatCard, StatusBadge } from "@/components/common/misc";
import { ScheduleList } from "@/components/common/TeamWidgets";
import { useAuth } from "@/contexts/AuthContext";
import { fetchTeams, leaderOf } from "@/lib/queries";
import { rpc, supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import type { ReviewSchedule } from "@/types/database";

interface Stats { assigned_teams: number; pending_reviews: number; upcoming_reviews: number; under_review: number; modifications: number; accepted: number; final_approved: number }

export default function MentorDashboard() {
  const { profile } = useAuth();
  const stats = useQuery(() => rpc<Stats>("mentor_dashboard_stats"));
  const teams = useQuery(fetchTeams);
  const upcoming = useQuery(async () => unwrap(await supabase.from("review_schedules").select("*, team:teams(name, registration_id)")
    .eq("status", "SCHEDULED").gte("review_date", new Date().toISOString().slice(0, 10)).order("review_date").limit(4)) as ReviewSchedule[]);
  const s = stats.data;

  return (
    <div>
      <PageHeader title={`Hello, ${profile?.full_name ?? "Mentor"}`} description="Your assigned teams and upcoming reviews."
        actions={<Button asChild><Link to="/mentor/schedule"><CalendarClock /> Schedule review</Link></Button>} />
      {stats.error && <div className="mb-6"><ErrorState message={stats.error} onRetry={stats.reload} /></div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Assigned Teams" value={s?.assigned_teams} icon={Users} tone="royal" to="/mentor/teams" loading={stats.loading} />
        <StatCard label="Pending Reviews" value={s?.pending_reviews} icon={Hourglass} tone="amber" to="/mentor/projects" loading={stats.loading} />
        <StatCard label="Upcoming Reviews" value={s?.upcoming_reviews} icon={CalendarClock} tone="violet" to="/mentor/schedule" loading={stats.loading} />
        <StatCard label="Projects Under Review" value={s?.under_review} hint={`${s?.modifications ?? 0} awaiting modifications`} icon={ClipboardCheck} tone="teal" loading={stats.loading} />
        <StatCard label="Accepted Projects" value={s?.accepted} hint={`${s?.final_approved ?? 0} final approved`} icon={BadgeCheck} tone="emerald" loading={stats.loading} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_400px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0"><CardTitle>Assigned Projects</CardTitle><Button asChild variant="ghost" size="sm"><Link to="/mentor/projects">View all <ArrowRight /></Link></Button></CardHeader>
          <CardContent className="divide-y p-0">
            {!teams.loading && (teams.data ?? []).length === 0 && <p className="p-6 text-center text-sm text-slate-500">No teams assigned yet. The TPO will notify you.</p>}
            {(teams.data ?? []).slice(0, 6).map((t) => (
              <Link key={t.id} to={`/mentor/projects/${t.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                <FolderKanban className="h-5 w-5 text-slate-400" />
                <div className="min-w-0 flex-1"><p className="font-semibold text-slate-800">{t.project?.title}</p><p className="text-sm text-slate-500">{t.name} · {leaderOf(t)?.student.full_name}</p></div>
                {t.project && <CategoryBadge categoryId={t.project.category_id} />}
                <LocationBadge location={t.slot_position?.location_code} />
                <StatusBadge status={t.project_status} />
              </Link>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0"><CardTitle>Upcoming Reviews</CardTitle><Button asChild variant="ghost" size="sm"><Link to="/mentor/schedule">Manage <ArrowRight /></Link></Button></CardHeader>
          <CardContent><ScheduleList items={upcoming.data ?? []} /></CardContent>
        </Card>
      </div>
    </div>
  );
}
