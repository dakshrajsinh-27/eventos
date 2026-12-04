import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, MessageSquarePlus, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, LoadingScreen, PageHeader } from "@/components/common/misc";
import { ApprovalTrail, MembersTable, ProjectCard, ReviewTimeline, ScheduleList, SuggestionList, TeamSummaryCard, WorkflowProgress } from "@/components/common/TeamWidgets";
import { ReviewForm, ScheduleForm, SuggestionForm } from "./MentorForms";
import { fetchTeam, fetchTeamActivity } from "@/lib/queries";
import { rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { errorMessage } from "@/lib/utils";
import type { ReviewSchedule } from "@/types/database";

export function scheduleActions(reload: () => void) {
  const update = async (s: ReviewSchedule, status: "COMPLETED" | "CANCELLED") => {
    try {
      await rpc("mentor_update_schedule", { p_schedule: s.id, p_status: status });
      toast.success(status === "COMPLETED" ? "Marked completed" : "Review cancelled – team notified");
      reload();
    } catch (e) { toast.error(errorMessage(e)); }
  };
  // eslint-disable-next-line react/display-name
  return (s: ReviewSchedule) => s.status === "SCHEDULED" ? (
    <>
      <Button size="sm" variant="outline" onClick={() => update(s, "COMPLETED")}><CheckCircle2 /> Done</Button>
      <Button size="sm" variant="ghost" className="text-red-600" onClick={() => update(s, "CANCELLED")}><XCircle /> Cancel</Button>
    </>
  ) : null;
}

export default function MentorProjectDetailsPage() {
  const { id } = useParams();
  const q = useQuery(async () => {
    const [team, activity] = await Promise.all([fetchTeam(id!), fetchTeamActivity(id!)]);
    return { team, activity };
  }, [id]);

  if (q.loading) return <LoadingScreen />;
  const team = q.data?.team;
  if (!team) return <EmptyState title="Project not found" description="It may not be assigned to you." action={<Button asChild><Link to="/mentor/projects">Back</Link></Button>} />;
  const a = q.data!.activity;
  const reload = () => void q.reload();

  return (
    <div>
      <PageHeader title={team.project?.title ?? team.name} description={`${team.name} · ${team.registration_id}`}
        crumbs={[{ label: "Dashboard", to: "/mentor" }, { label: "Assigned Projects", to: "/mentor/projects" }, { label: team.name }]} />
      <Card className="mb-6 p-5"><WorkflowProgress team={team} hasMentor /></Card>
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="min-w-0 space-y-6">
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="team">Team Members</TabsTrigger>
              <TabsTrigger value="history">Reviews ({a.reviews.length})</TabsTrigger>
              <TabsTrigger value="suggestions">Suggestions ({a.suggestions.length})</TabsTrigger>
              <TabsTrigger value="schedule">Schedule ({a.schedules.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="space-y-6"><ProjectCard team={team} /><TeamSummaryCard team={team} /></TabsContent>
            <TabsContent value="team"><MembersTable team={team} /></TabsContent>
            <TabsContent value="history"><ReviewTimeline items={a.reviews} /></TabsContent>
            <TabsContent value="suggestions"><SuggestionList items={a.suggestions} /></TabsContent>
            <TabsContent value="schedule"><ScheduleList items={a.schedules} actions={scheduleActions(reload)} /></TabsContent>
          </Tabs>
          <Card><CardHeader><CardTitle>Approval trail</CardTitle></CardHeader><CardContent><ApprovalTrail items={a.approvals} /></CardContent></Card>
        </div>
        <Card className="h-fit">
          <Tabs defaultValue="review" className="p-5">
            <TabsList className="w-full">
              <TabsTrigger value="review" className="flex-1"><ShieldCheck className="h-4 w-4" /> Review</TabsTrigger>
              <TabsTrigger value="suggest" className="flex-1"><MessageSquarePlus className="h-4 w-4" /> Suggest</TabsTrigger>
              <TabsTrigger value="schedule" className="flex-1"><CalendarClock className="h-4 w-4" /> Schedule</TabsTrigger>
            </TabsList>
            <TabsContent value="review"><ReviewForm team={team} schedules={a.schedules} onDone={reload} /></TabsContent>
            <TabsContent value="suggest"><SuggestionForm teams={[team]} fixedTeam={team} onDone={reload} /></TabsContent>
            <TabsContent value="schedule"><ScheduleForm teams={[team]} fixedTeam={team} onDone={reload} /></TabsContent>
          </Tabs>
        </Card>
      </div>
    </div>
  );
}
