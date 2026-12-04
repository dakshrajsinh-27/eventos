import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingScreen, PageHeader, StatusBadge } from "@/components/common/misc";
import { ReviewTimeline, SuggestionList } from "@/components/common/TeamWidgets";
import { useMyTeam } from "@/hooks/useMyTeam";
import { rpc } from "@/lib/supabase";
import { errorMessage } from "@/lib/utils";

export default function ProjectUpdatesPage({ mode }: { mode: "updates" | "feedback" }) {
  const q = useMyTeam(true);
  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  const team = q.data?.team;
  if (!team) return <EmptyState title="No team found" />;
  const a = q.data!.activity!;

  const markAddressed = async (id: string) => {
    try {
      await rpc("leader_mark_improvement", { p_review: id });
      toast.success("Marked as addressed – your mentor has been notified");
      void q.reload();
    } catch (e) { toast.error(errorMessage(e)); }
  };

  if (mode === "feedback") {
    return (
      <div className="max-w-4xl">
        <PageHeader title="Suggestions & Feedback" description="Suggestions shared by your mentor." crumbs={[{ label: "Dashboard", to: "/team" }, { label: "Suggestions & Feedback" }]} />
        <SuggestionList items={a.suggestions} />
      </div>
    );
  }

  const pending = a.reviews.filter((r) => r.improvement_status === "PENDING").length;
  return (
    <div>
      <PageHeader title="Project Updates" description="Mentor reviews, required improvements and acceptance status." crumbs={[{ label: "Dashboard", to: "/team" }, { label: "Project Updates" }]} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="p-5"><p className="text-xs font-medium text-slate-500">Project acceptance status</p><div className="mt-2"><StatusBadge status={team.project_status} /></div></Card>
        <Card className="p-5"><p className="text-xs font-medium text-slate-500">Reviews received</p><p className="mt-1 text-2xl font-bold text-navy">{a.reviews.length}</p></Card>
        <Card className="p-5"><p className="text-xs font-medium text-slate-500">Improvements pending</p><p className="mt-1 text-2xl font-bold text-amber-600">{pending}</p></Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div><h2 className="mb-3 font-semibold text-navy">Review comments</h2><ReviewTimeline items={a.reviews} onMarkAddressed={markAddressed} /></div>
        <Card>
          <CardHeader><CardTitle>Latest suggestions</CardTitle></CardHeader>
          <CardContent><SuggestionList items={a.suggestions.slice(0, 3)} /></CardContent>
        </Card>
      </div>
    </div>
  );
}
