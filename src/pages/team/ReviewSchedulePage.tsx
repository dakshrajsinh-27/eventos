import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, LoadingScreen, PageHeader } from "@/components/common/misc";
import { ScheduleList } from "@/components/common/TeamWidgets";
import { MiniCalendar } from "@/components/common/MiniCalendar";
import { useMyTeam } from "@/hooks/useMyTeam";

export default function ReviewSchedulePage() {
  const q = useMyTeam(true);
  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data?.team) return <EmptyState title="No team found" />;
  const s = q.data.activity!.schedules;
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = s.filter((x) => x.status === "SCHEDULED" && x.review_date >= today);
  const past = s.filter((x) => !(x.status === "SCHEDULED" && x.review_date >= today)).reverse();

  return (
    <div>
      <PageHeader title="Review Schedule" description="Upcoming and past mentor reviews." crumbs={[{ label: "Dashboard", to: "/team" }, { label: "Review Schedule" }]} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Tabs defaultValue="upcoming">
          <TabsList><TabsTrigger value="upcoming">Upcoming ({upcoming.length})</TabsTrigger><TabsTrigger value="past">Past ({past.length})</TabsTrigger></TabsList>
          <TabsContent value="upcoming"><ScheduleList items={upcoming} /></TabsContent>
          <TabsContent value="past"><ScheduleList items={past} /></TabsContent>
        </Tabs>
        <Card><CardContent className="pt-5"><MiniCalendar items={s} /></CardContent></Card>
      </div>
    </div>
  );
}
