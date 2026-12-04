import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, CalendarClock, ClipboardList, GraduationCap, Hash, Lightbulb, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingScreen, LocationBadge, PageHeader, StatusBadge } from "@/components/common/misc";
import { NotificationIcon } from "@/components/common/NotificationIcon";
import { WorkflowProgress, reviewTypeLabel } from "@/components/common/TeamWidgets";
import { useMyTeam } from "@/hooks/useMyTeam";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { activeMentor } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { fmtDate, fmtTime, timeAgo } from "@/lib/utils";
import type { AppNotification } from "@/types/database";

export default function TeamDashboard() {
  const q = useMyTeam(true);
  const notes = useQuery(async () => unwrap(await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(5)) as AppNotification[]);
  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  const team = q.data?.team;
  if (!team) return <EmptyState icon={Users} title="No team linked to this account" description="Contact the TPO office if you believe this is a mistake." />;
  const mentor = activeMentor(team);
  const today = new Date().toISOString().slice(0, 10);
  const next = q.data!.activity!.schedules.find((s) => s.status === "SCHEDULED" && s.review_date >= today);

  const tiles = [
    { label: "Team Name", value: team.name, icon: Users, tone: "bg-royal-50 text-royal" },
    { label: "Venue Location", value: <LocationBadge location={team.slot_position?.location_code} />, icon: Hash, tone: "bg-indigo-50 text-indigo-600" },
    { label: "Registration Status", value: <StatusBadge status={team.registration_status} />, icon: ClipboardList, tone: "bg-amber-50 text-amber-600" },
    { label: "Project Approval", value: <StatusBadge status={team.project_status} />, icon: BadgeCheck, tone: "bg-emerald-50 text-emerald-600" },
  ];

  return (
    <div>
      <PageHeader
        title="Team Dashboard"
        description={`TechManjari ${team.edition_year ?? 2027} · ${team.registration_id} · Everything about your team and project in one place.`}
        actions={<Button asChild variant="teal"><Link to="/team/daily-uploads">Upload Daily Progress</Link></Button>}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="flex items-center gap-4 p-5">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${t.tone}`}><t.icon className="h-5 w-5" /></span>
            <div className="min-w-0"><p className="text-xs font-medium text-slate-500">{t.label}</p><div className="mt-1 truncate font-bold text-navy">{t.value}</div></div>
          </Card>
        ))}
      </div>

      <Card className="mt-6 p-5"><p className="mb-4 text-sm font-semibold text-slate-500">Project journey</p><WorkflowProgress team={team} hasMentor={!!mentor} /></Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center gap-2 space-y-0"><Lightbulb className="h-4 w-4 text-royal" /><CardTitle>Project</CardTitle></CardHeader>
          <CardContent>
            <p className="font-semibold text-navy">{team.project?.title}</p>
            <p className="mt-1 line-clamp-3 text-sm text-slate-500">{team.project?.abstract}</p>
            <Button asChild variant="link" className="mt-2 h-auto p-0"><Link to="/team/project">Open project <ArrowRight /></Link></Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center gap-2 space-y-0"><GraduationCap className="h-4 w-4 text-teal-600" /><CardTitle>Assigned Mentor</CardTitle></CardHeader>
          <CardContent>
            {mentor ? <>
              <p className="font-semibold text-navy">{mentor.full_name}</p>
              <p className="text-sm text-slate-500">{mentor.designation} · {mentor.department}</p>
              <Button asChild variant="link" className="mt-2 h-auto p-0"><Link to="/team/mentor">Contact details <ArrowRight /></Link></Button>
            </> : <p className="text-sm text-slate-500">{team.registration_status === "APPROVED" ? "A mentor will be assigned soon." : "A mentor is assigned after the TPO approves your registration."}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center gap-2 space-y-0"><CalendarClock className="h-4 w-4 text-violet-600" /><CardTitle>Upcoming Review</CardTitle></CardHeader>
          <CardContent>
            {next ? <>
              <p className="text-2xl font-extrabold text-navy">{fmtDate(next.review_date, "dd MMM")}</p>
              <p className="text-sm text-slate-500">{reviewTypeLabel(next.review_type)} · {fmtTime(next.review_time)}</p>
              <Button asChild variant="link" className="mt-2 h-auto p-0"><Link to="/team/schedule">View schedule <ArrowRight /></Link></Button>
            </> : <p className="text-sm text-slate-500">No upcoming reviews.</p>}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Recent Notifications</CardTitle>
          <Button asChild variant="ghost" size="sm"><Link to="/team/notifications">View all <ArrowRight /></Link></Button>
        </CardHeader>
        <CardContent className="divide-y p-0">
          {(notes.data ?? []).length === 0 && <p className="p-6 text-center text-sm text-slate-500">No notifications yet.</p>}
          {(notes.data ?? []).map((n) => (
            <Link key={n.id} to={n.link ?? "/team/notifications"} className="flex gap-3 px-5 py-3 hover:bg-slate-50">
              <NotificationIcon type={n.type} />
              <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">{n.title}</p><p className="truncate text-sm text-slate-500">{n.message}</p></div>
              <span className="shrink-0 text-xs text-slate-400">{timeAgo(n.created_at)}</span>
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
