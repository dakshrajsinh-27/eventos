import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Eye, FilePen, ThumbsUp, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CategoryBadge, EmptyState, ErrorState, FilterChips, LoadingScreen, PageHeader, Pagination, SearchInput, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { ConfirmDialog, type ConfirmOptions } from "@/components/common/ConfirmDialog";
import { ApprovalTrail, MembersTable, ProjectCard, ReviewTimeline, SuggestionList, TeamSummaryCard } from "@/components/common/TeamWidgets";
import { activeMentor, fetchTeamActivity, fetchTeams, leaderOf, type TeamActivity } from "@/lib/queries";
import { flushEmails, rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { fmtDate } from "@/lib/utils";
import type { Team } from "@/types/database";

type F = "pending" | "decided";

export default function FinalApprovalsPage() {
  const [f, setF] = useState<F>("pending");
  const [view, setView] = useState<Team | null>(null);
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const q = useQuery(async () => (await fetchTeams()).filter((t) => ["MENTOR_APPROVED", "FINAL_APPROVED", "REJECTED"].includes(t.project_status)));
  const activity = useQuery<TeamActivity | null>(async () => (view ? fetchTeamActivity(view.id) : null), [view?.id]);

  const filter = useMemo(() => (t: Team) => (f === "pending" ? t.project_status === "MENTOR_APPROVED" : ["FINAL_APPROVED", "REJECTED"].includes(t.project_status)), [f]);
  const t = useTable(q.data, {
    searchKeys: [(x) => x.name, (x) => x.project?.title, (x) => activeMentor(x)?.full_name],
    sorters: { date: (x) => x.final_decided_at ?? x.updated_at }, defaultSort: "date", filter,
  });
  const count = (v: F) => (q.data ?? []).filter((x) => (v === "pending" ? x.project_status === "MENTOR_APPROVED" : ["FINAL_APPROVED", "REJECTED"].includes(x.project_status))).length;

  const decide = (team: Team, decision: "APPROVED" | "REJECTED" | "MODIFICATIONS_REQUESTED") => setConfirm({
    title: decision === "APPROVED" ? `Give final approval to "${team.project?.title}"?` : decision === "REJECTED" ? "Reject this project?" : "Request modifications?",
    description: decision === "APPROVED" ? "The project status becomes FINAL APPROVED. The team leader and mentor are notified."
      : decision === "REJECTED" ? "The project is closed as rejected. The team leader and mentor are notified."
      : "The project returns to the mentor review stage with your comments.",
    confirmLabel: decision === "APPROVED" ? "Grant final approval" : decision === "REJECTED" ? "Reject project" : "Request modifications",
    variant: decision === "APPROVED" ? "teal" : decision === "REJECTED" ? "destructive" : "navy",
    note: { label: decision === "APPROVED" ? "Comments (optional)" : "Comments for the team and mentor", required: decision !== "APPROVED" },
    successMessage: decision === "APPROVED" ? "Project final approved" : decision === "REJECTED" ? "Project rejected" : "Modifications requested",
    onConfirm: async (note) => {
      await rpc("tpo_final_decision", { p_team: team.id, p_decision: decision, p_comments: note || null });
      flushEmails();
      setView(null);
      void q.reload();
    },
  });

  const mentorAcceptance = activity.data?.approvals.find((a) => a.stage === "MENTOR" && a.decision === "APPROVED");

  return (
    <div>
      <PageHeader title="Final Project Approval" description="Projects accepted by mentors appear here automatically for your decision."
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Final Approval" }]} />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterChips value={f} onChange={(v) => { setF(v); t.resetPage(); }} options={[
            { value: "pending", label: "Pending TPO approval", count: count("pending") },
            { value: "decided", label: "Decided", count: count("decided") },
          ]} />
          <SearchInput value={t.search} onChange={t.setSearch} placeholder="Team, project, mentor…" />
        </div>
        {q.loading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : t.total === 0 ? (
          <div className="p-5"><EmptyState icon={BadgeCheck} title={f === "pending" ? "Nothing awaiting approval" : "No decisions yet"} description="Projects move here once their mentor accepts them." /></div>
        ) : (
          <>
            <Table>
              <THead><TR><TH>Team</TH><TH>Project</TH><TH>Category</TH><TH>Mentor</TH><TH>{f === "pending" ? "Mentor accepted" : "Decided"}</TH><TH>Status</TH><TH className="text-right">Actions</TH></TR></THead>
              <TBody>
                {t.rows.map((team) => (
                  <TR key={team.id}>
                    <TD><Link to={`/tpo/teams/${team.id}`} className="font-semibold text-slate-900 hover:text-royal">{team.name}</Link><p className="text-xs text-slate-500">{leaderOf(team)?.student.full_name}</p></TD>
                    <TD className="max-w-[240px]"><p className="line-clamp-2">{team.project?.title}</p></TD>
                    <TD>{team.project && <CategoryBadge categoryId={team.project.category_id} />}</TD>
                    <TD>{activeMentor(team)?.full_name ?? "—"}</TD>
                    <TD className="whitespace-nowrap">{fmtDate(f === "pending" ? team.updated_at : team.final_decided_at)}</TD>
                    <TD><StatusBadge status={team.project_status} /></TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant={f === "pending" ? "default" : "outline"} onClick={() => setView(team)}><Eye /> {f === "pending" ? "Review" : "View"}</Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} />
          </>
        )}
      </Card>

      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent wide className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>{view?.project?.title}</DialogTitle>
            <DialogDescription>{view?.name} · {view?.registration_id} · Mentor: {activeMentor(view)?.full_name ?? "—"}</DialogDescription>
          </DialogHeader>
          {view && (activity.loading || !activity.data ? <LoadingScreen /> : (
            <div className="space-y-5">
              {mentorAcceptance && (
                <Card className="border-violet-200 bg-violet-50/50">
                  <CardHeader><CardTitle className="text-sm">Mentor comments on acceptance · {fmtDate(mentorAcceptance.created_at)}</CardTitle></CardHeader>
                  <CardContent><p className="whitespace-pre-line text-sm text-slate-700">{mentorAcceptance.comments}</p></CardContent>
                </Card>
              )}
              <Tabs defaultValue="history">
                <TabsList>
                  <TabsTrigger value="history">Review history ({activity.data.reviews.length})</TabsTrigger>
                  <TabsTrigger value="project">Project details</TabsTrigger>
                  <TabsTrigger value="team">Team</TabsTrigger>
                  <TabsTrigger value="suggestions">Suggestions ({activity.data.suggestions.length})</TabsTrigger>
                  <TabsTrigger value="trail">Approval trail</TabsTrigger>
                </TabsList>
                <TabsContent value="history"><ReviewTimeline items={activity.data.reviews} /></TabsContent>
                <TabsContent value="project"><ProjectCard team={view} /></TabsContent>
                <TabsContent value="team" className="space-y-4"><TeamSummaryCard team={view} /><MembersTable team={view} /></TabsContent>
                <TabsContent value="suggestions"><SuggestionList items={activity.data.suggestions} /></TabsContent>
                <TabsContent value="trail"><ApprovalTrail items={activity.data.approvals} /></TabsContent>
              </Tabs>
              {view.project_status === "MENTOR_APPROVED" && (
                <div className="sticky bottom-0 -mx-6 -mb-6 flex flex-col gap-2 border-t bg-white p-4 sm:flex-row sm:justify-end">
                  <Button variant="outline" className="text-red-600" onClick={() => decide(view, "REJECTED")}><XCircle /> Reject</Button>
                  <Button variant="outline" onClick={() => decide(view, "MODIFICATIONS_REQUESTED")}><FilePen /> Request modifications</Button>
                  <Button variant="teal" onClick={() => decide(view, "APPROVED")}><ThumbsUp /> Accept project</Button>
                </div>
              )}
            </div>
          ))}
        </DialogContent>
      </Dialog>
      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
