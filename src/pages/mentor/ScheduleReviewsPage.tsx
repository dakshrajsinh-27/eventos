import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorState, LoadingScreen, PageHeader } from "@/components/common/misc";
import { ScheduleList } from "@/components/common/TeamWidgets";
import { MiniCalendar } from "@/components/common/MiniCalendar";
import { ScheduleForm } from "./MentorForms";
import { scheduleActions } from "./MentorProjectDetailsPage";
import { fetchTeams } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import type { ReviewSchedule } from "@/types/database";

export default function ScheduleReviewsPage() {
  const teams = useQuery(fetchTeams);
  const sched = useQuery(async () => unwrap(await supabase.from("review_schedules").select("*, team:teams(name, registration_id)").order("review_date")) as ReviewSchedule[]);
  if (teams.loading) return <LoadingScreen />;
  if (teams.error) return <ErrorState message={teams.error} onRetry={teams.reload} />;
  const today = new Date().toISOString().slice(0, 10);
  const all = sched.data ?? [];
  const upcoming = all.filter((s) => s.status === "SCHEDULED" && s.review_date >= today);
  const past = all.filter((s) => !(s.status === "SCHEDULED" && s.review_date >= today)).reverse();
  const actions = scheduleActions(() => void sched.reload());

  return (
    <div>
      <PageHeader title="Schedule Reviews" description="Team leaders are notified in the Team Portal and by email." crumbs={[{ label: "Dashboard", to: "/mentor" }, { label: "Schedule Reviews" }]} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Schedule a review</CardTitle><CardDescription>Pick a team, date, time and review type.</CardDescription></CardHeader>
            <CardContent><ScheduleForm teams={teams.data ?? []} onDone={() => void sched.reload()} /></CardContent>
          </Card>
          <Tabs defaultValue="upcoming">
            <TabsList><TabsTrigger value="upcoming">Upcoming ({upcoming.length})</TabsTrigger><TabsTrigger value="past">Past & cancelled ({past.length})</TabsTrigger></TabsList>
            <TabsContent value="upcoming"><ScheduleList items={upcoming} actions={actions} /></TabsContent>
            <TabsContent value="past"><ScheduleList items={past} actions={actions} /></TabsContent>
          </Tabs>
        </div>
        <Card className="h-fit"><CardContent className="pt-5"><MiniCalendar items={all} /></CardContent></Card>
      </div>
    </div>
  );
}
