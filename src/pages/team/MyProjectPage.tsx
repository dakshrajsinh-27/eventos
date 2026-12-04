import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, ErrorState, InfoRow, LoadingScreen, PageHeader, StatusBadge } from "@/components/common/misc";
import { ApprovalTrail, ProjectCard, WorkflowProgress } from "@/components/common/TeamWidgets";
import { useMyTeam } from "@/hooks/useMyTeam";
import { activeMentor } from "@/lib/queries";
import { categoryById } from "@/lib/constants";
import { fmtDate } from "@/lib/utils";

export default function MyProjectPage() {
  const q = useMyTeam(true);
  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  const team = q.data?.team;
  if (!team) return <EmptyState title="No team found" />;
  const mentor = activeMentor(team);
  const status = team.project_status;
  const explain: Record<string, string> = {
    NOT_STARTED: "Waiting for TPO approval and mentor assignment.",
    UNDER_REVIEW: "Your mentor is reviewing the project.",
    MODIFICATIONS_REQUESTED: "Changes were requested. See Project Updates for details.",
    MENTOR_APPROVED: "Your mentor accepted the project. It is pending final approval from the TPO.",
    FINAL_APPROVED: "Congratulations! Your project received final approval.",
    REJECTED: "The project was rejected by the TPO.",
  };

  return (
    <div>
      <PageHeader title="My Project" crumbs={[{ label: "Dashboard", to: "/team" }, { label: "My Project" }]} />
      <Card className="mb-6 p-5"><WorkflowProgress team={team} hasMentor={!!mentor} /></Card>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <ProjectCard team={team} />
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Status</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <StatusBadge status={status} className="text-sm" />
              <p className="text-sm text-slate-600">{explain[status]}</p>
              <dl className="grid gap-3 border-t pt-4">
                <InfoRow label="Project Title" value={team.project?.title} />
                <InfoRow label="Category" value={categoryById(team.project?.category_id).name} />
                <InfoRow label="Mentor" value={mentor?.full_name ?? "Not assigned"} />
                <InfoRow label="Submission Date" value={fmtDate(team.submitted_at)} />
                {team.final_decided_at && <InfoRow label="Final decision" value={fmtDate(team.final_decided_at)} />}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Approval trail</CardTitle></CardHeader>
            <CardContent><ApprovalTrail items={q.data!.activity!.approvals} /></CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
