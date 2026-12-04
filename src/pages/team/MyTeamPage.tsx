import { useState } from "react";
import { Link } from "react-router-dom";
import { Info, Lock, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingScreen, PageHeader } from "@/components/common/misc";
import { ConfirmDialog, type ConfirmOptions } from "@/components/common/ConfirmDialog";
import { MembersTable, TeamSummaryCard } from "@/components/common/TeamWidgets";
import { MemberFormDialog, type MemberDialogState } from "./MemberFormDialog";
import { useMyTeam } from "@/hooks/useMyTeam";
import { rpc } from "@/lib/supabase";
import type { StudentForm } from "@/lib/validation";

export default function MyTeamPage() {
  const q = useMyTeam();
  const [dialog, setDialog] = useState<MemberDialogState>(null);
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  const team = q.data?.team;
  if (!team) return <EmptyState title="No team found" />;

  const count = team.members?.length ?? 0;
  const editable = team.registration_status === "PENDING";
  const closed = team.registration_status === "REJECTED" || ["FINAL_APPROVED", "REJECTED"].includes(team.project_status);
  const canAdd = !closed && count < team.max_members;
  const existing = new Set(team.members?.map((m) => m.student.enrollment_number.toUpperCase()));
  const pendingProposed = q.data!.requests.filter((r) => r.status === "APPROVED")
    .flatMap((r) => r.proposed_members).filter((p) => p.enrollment_number && !existing.has(p.enrollment_number.toUpperCase()));

  const remove = (studentId: string) => {
    const m = team.members?.find((x) => x.student_id === studentId);
    setConfirm({
      title: `Remove ${m?.student.full_name}?`, description: "This member will be removed from the team.", confirmLabel: "Remove", variant: "destructive", successMessage: "Member removed",
      onConfirm: async () => { await rpc("leader_remove_member", { p_student: studentId }); void q.reload(); },
    });
  };

  return (
    <div>
      <PageHeader title="My Team" description={`${count} of ${team.max_members} member slots used`}
        crumbs={[{ label: "Dashboard", to: "/team" }, { label: "My Team" }]}
        actions={canAdd ? <Button onClick={() => setDialog({ mode: "add" })}><Plus /> Add Member</Button>
          : !closed && <Button asChild variant="outline"><Link to="/team/member-request"><UserPlus /> Request Additional Members</Link></Button>} />
      <div className="space-y-6">
        <TeamSummaryCard team={team} />
        <Card className={`flex gap-3 p-4 text-sm ${editable ? "bg-royal-50 text-royal-700" : "bg-slate-50 text-slate-600"}`}>
          {editable ? <Info className="mt-0.5 h-4 w-4 shrink-0" /> : <Lock className="mt-0.5 h-4 w-4 shrink-0" />}
          <p>{editable
            ? "Your registration is pending. You can edit or remove members until the TPO reviews it."
            : "Member details are locked after TPO review. You can still add members within your approved limit; for more, submit an additional member request."}</p>
        </Card>
        {pendingProposed.length > 0 && canAdd && (
          <Card className="border-teal-200 bg-teal-50/50 p-4">
            <p className="text-sm font-semibold text-navy">Approved members ready to add</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {pendingProposed.map((p) => (
                <Button key={p.enrollment_number} size="sm" variant="outline" onClick={() => setDialog({ mode: "add", initial: p as Partial<StudentForm> })}>
                  <Plus /> {p.full_name} ({p.enrollment_number})
                </Button>
              ))}
            </div>
          </Card>
        )}
        <MembersTable team={team} actions={editable ? (sid, isLeader) => (
          <div className="flex justify-end gap-1">
            <Button size="icon" variant="ghost" aria-label="Edit member" onClick={() => {
              const s = team.members!.find((m) => m.student_id === sid)!.student;
              setDialog({ mode: "edit", studentId: sid, isLeader, initial: { full_name: s.full_name, email: s.email, contact_number: s.contact_number, class_name: s.class_name, semester: s.semester, enrollment_number: s.enrollment_number, branch: s.branch, department: s.department } });
            }}><Pencil /></Button>
            {!isLeader && <Button size="icon" variant="ghost" className="text-red-600 hover:bg-red-50" aria-label="Remove member" onClick={() => remove(sid)}><Trash2 /></Button>}
          </div>
        ) : undefined} />
      </div>
      <MemberFormDialog state={dialog} onClose={() => setDialog(null)} onDone={() => void q.reload()} />
      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
