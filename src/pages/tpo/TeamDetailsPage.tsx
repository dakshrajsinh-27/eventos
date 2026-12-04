import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Check, GraduationCap, Mail, Phone, UserCog, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, InfoRow, LoadingScreen, PageHeader, StatusBadge } from "@/components/common/misc";
import { ConfirmDialog, type ConfirmOptions } from "@/components/common/ConfirmDialog";
import { ApprovalTrail, MembersTable, ProjectCard, ReviewTimeline, ScheduleList, SuggestionList, TeamSummaryCard, WorkflowProgress } from "@/components/common/TeamWidgets";
import { AssignMentorDialog } from "@/pages/tpo/AssignMentorDialog";
import { activeAssignment, activeMentor, fetchTeam, fetchTeamActivity } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { fmtDate } from "@/lib/utils";
import type { MemberRequest } from "@/types/database";
import { registrationActions } from "./RegisteredTeamsPage";

export default function TeamDetailsPage() {
  const { id } = useParams();
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const q = useQuery(async () => {
    const [team, activity, requests] = await Promise.all([
      fetchTeam(id!),
      fetchTeamActivity(id!),
      supabase.from("additional_member_requests").select("*").eq("team_id", id!).order("created_at", { ascending: false }).then(unwrap),
    ]);
    return { team, activity, requests: requests as MemberRequest[] };
  }, [id]);

  if (q.loading) return <LoadingScreen />;
  const team = q.data?.team;
  if (!team) return <EmptyState title="Team not found" action={<Button asChild><Link to="/tpo/teams">Back to teams</Link></Button>} />;
  const mentor = activeMentor(team);
  const a = registrationActions(team, setConfirm, () => void q.reload());
  const { activity } = q.data!;

  return (
    <div>
      <PageHeader title={team.name} description={`${team.registration_id} · ${team.project?.title}`}
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Registered Teams", to: "/tpo/teams" }, { label: team.name }]}
        actions={<>
          {team.registration_status === "PENDING" && <>
            <Button variant="outline" className="text-red-600" onClick={a.reject}><X /> Reject</Button>
            <Button variant="teal" onClick={a.approve}><Check /> Approve registration</Button>
          </>}
          {team.registration_status === "APPROVED" && !["FINAL_APPROVED", "REJECTED"].includes(team.project_status) && (
            <Button onClick={() => setAssignOpen(true)}><UserCog /> {mentor ? "Change mentor" : "Assign mentor"}</Button>
          )}
        </>} />

      <Card className="mb-6 p-5"><WorkflowProgress team={team} hasMentor={!!mentor} /></Card>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <TeamSummaryCard team={team} />
          <Tabs defaultValue="members">
            <TabsList>
              <TabsTrigger value="members">Members</TabsTrigger>
              <TabsTrigger value="project">Project</TabsTrigger>
              <TabsTrigger value="reviews">Reviews ({activity.reviews.length})</TabsTrigger>
              <TabsTrigger value="suggestions">Suggestions ({activity.suggestions.length})</TabsTrigger>
              <TabsTrigger value="schedule">Schedule ({activity.schedules.length})</TabsTrigger>
              <TabsTrigger value="requests">Requests ({q.data!.requests.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="members"><MembersTable team={team} /></TabsContent>
            <TabsContent value="project"><ProjectCard team={team} /></TabsContent>
            <TabsContent value="reviews"><ReviewTimeline items={activity.reviews} /></TabsContent>
            <TabsContent value="suggestions"><SuggestionList items={activity.suggestions} /></TabsContent>
            <TabsContent value="schedule"><ScheduleList items={activity.schedules} /></TabsContent>
            <TabsContent value="requests">
              {q.data!.requests.length === 0 ? <EmptyState title="No additional member requests" /> : (
                <div className="space-y-3">
                  {q.data!.requests.map((r) => (
                    <Card key={r.id} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-navy">+{r.requested_count} member(s) · had {r.existing_member_count}</p>
                        <StatusBadge status={r.status} />
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{r.reason}</p>
                      <p className="mt-1 text-xs text-slate-400">Requested {fmtDate(r.created_at)}{r.decision_note && ` · Note: ${r.decision_note}`}</p>
                    </Card>
                  ))}
                  <Button asChild variant="outline" size="sm"><Link to="/tpo/member-requests">Open request manager</Link></Button>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Assigned Mentor</CardTitle></CardHeader>
            <CardContent>
              {mentor ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-600"><GraduationCap className="h-5 w-5" /></span>
                    <div><p className="font-semibold text-navy">{mentor.full_name}</p><p className="text-xs text-slate-500">{mentor.designation} · {mentor.department}</p></div>
                  </div>
                  <p className="flex items-center gap-2 text-sm text-slate-600"><Mail className="h-4 w-4" /> {mentor.official_email}</p>
                  <p className="flex items-center gap-2 text-sm text-slate-600"><Phone className="h-4 w-4" /> {mentor.contact_number}</p>
                  <dl className="grid grid-cols-2 gap-3 pt-2">
                    <InfoRow label="Assigned" value={fmtDate(activeAssignment(team)?.assigned_at)} />
                    <InfoRow label="Account" value={<StatusBadge status={mentor.account_status} />} />
                  </dl>
                </div>
              ) : <p className="text-sm text-slate-500">{team.registration_status === "APPROVED" ? "No mentor assigned yet." : "Approve the registration to assign a mentor."}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Approval trail</CardTitle></CardHeader>
            <CardContent><ApprovalTrail items={activity.approvals} /></CardContent>
          </Card>
        </div>
      </div>
      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
      <AssignMentorDialog team={assignOpen ? team : null} onClose={() => setAssignOpen(false)} onDone={() => void q.reload()} />
    </div>
  );
}
