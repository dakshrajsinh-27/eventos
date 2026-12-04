import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { ClipboardList, Info, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, FieldError, InfoRow, LoadingScreen, PageHeader, StatusBadge } from "@/components/common/misc";
import { StudentFields } from "@/components/common/StudentFields";
import { useMyTeam } from "@/hooks/useMyTeam";
import { rpc } from "@/lib/supabase";
import { emptyStudent, findDuplicates, studentSchema } from "@/lib/validation";
import { errorMessage, fmtDate } from "@/lib/utils";

const schema = z.object({
  reason: z.string().trim().min(20, "Explain the reason in at least 20 characters").max(2000),
  members: z.array(studentSchema).min(1, "Add at least one proposed member").max(5, "You can request up to 5 members at once"),
}).superRefine((v, ctx) => findDuplicates(v.members).forEach((d) => ctx.addIssue({ code: "custom", message: d.message, path: ["members", d.index, d.field] })));
type Form = z.infer<typeof schema>;

export default function MemberRequestPage() {
  const q = useMyTeam();
  const { register, control, handleSubmit, reset, getValues, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema), defaultValues: { reason: "", members: [{ ...emptyStudent }] },
  });
  const members = useFieldArray({ control, name: "members" });

  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  const team = q.data?.team;
  if (!team) return <EmptyState title="No team found" />;
  const count = team.members?.length ?? 0;
  const requests = q.data!.requests;
  const pending = requests.find((r) => r.status === "PENDING");
  const closed = team.registration_status === "REJECTED" || ["FINAL_APPROVED", "REJECTED"].includes(team.project_status);
  const atLimit = count >= team.max_members;

  const onSubmit = handleSubmit(async (v) => {
    try {
      await rpc("leader_submit_member_request", { p_count: v.members.length, p_reason: v.reason, p_members: v.members });
      toast.success("Request submitted to the TPO");
      reset({ reason: "", members: [{ ...emptyStudent }] });
      void q.reload();
    } catch (e) { toast.error(errorMessage(e)); }
  });

  return (
    <div className="max-w-4xl">
      <PageHeader title="Additional Member Request" description="Teams may have up to 5 members by default. Ask the TPO to approve more."
        crumbs={[{ label: "Dashboard", to: "/team" }, { label: "Additional Member Request" }]} />

      {!closed && !pending && !atLimit && (
        <Card className="mb-6 flex gap-3 bg-royal-50 p-4 text-sm text-royal-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Your team has {count} of {team.max_members} members, so you can still add {team.max_members - count} without approval. <Link to="/team/members" className="font-semibold underline">Add members</Link>. The request button becomes available once the team is full.</p>
        </Card>
      )}
      {pending && (
        <Card className="mb-6 flex gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>Your request for {pending.requested_count} additional member(s) is pending TPO review. You'll be notified when a decision is made.</p>
        </Card>
      )}

      {!closed && !pending && atLimit && (
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Request Additional Members</CardTitle>
            <CardDescription>Provide the full details of each proposed student and explain why your team needs them.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} noValidate className="space-y-6">
              <dl className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
                <InfoRow label="Team Name" value={team.name} />
                <InfoRow label="Current Member Count" value={`${count} / ${team.max_members}`} />
                <div><Label htmlFor="req-count" className="text-xs uppercase text-slate-400">Additional Members Requested</Label><Input id="req-count" readOnly value={members.fields.length} className="mt-1 h-9 w-24" /></div>
              </dl>
              <div className="space-y-4">
                {members.fields.map((f, i) => (
                  <div key={f.id} className="rounded-xl border p-5">
                    <div className="mb-4 flex items-center justify-between">
                      <p className="font-semibold text-navy">Proposed member {i + 1}</p>
                      {members.fields.length > 1 && <Button type="button" size="sm" variant="ghost" className="text-red-600" onClick={() => members.remove(i)}><Trash2 /> Remove</Button>}
                    </div>
                    <StudentFields register={register} errors={errors} prefix={`members.${i}`} getValues={getValues} />
                  </div>
                ))}
                {members.fields.length < 5 && <Button type="button" variant="outline" className="w-full border-dashed" onClick={() => members.append({ ...emptyStudent })}><Plus /> Add another proposed member</Button>}
              </div>
              <div>
                <Label htmlFor="reason">Reason for Request *</Label>
                <Textarea id="reason" rows={4} {...register("reason")} aria-invalid={!!errors.reason} className="mt-1.5" placeholder="e.g. Our project needs a hardware specialist to build the sensor prototype." />
                <FieldError message={errors.reason?.message} />
              </div>
              <div className="flex justify-end"><Button type="submit" loading={isSubmitting}><Send /> Submit request</Button></div>
            </form>
          </CardContent>
        </Card>
      )}

      <h2 className="mb-3 font-semibold text-navy">Request history</h2>
      {requests.length === 0 ? <EmptyState icon={ClipboardList} title="No requests yet" /> : (
        <div className="space-y-3">
          {requests.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-navy">+{r.requested_count} member(s)</p>
                <StatusBadge status={r.status} />
              </div>
              <p className="mt-1 text-sm text-slate-600">{r.reason}</p>
              <p className="mt-2 text-xs text-slate-500">Proposed: {r.proposed_members.map((m) => m.full_name).join(", ")}</p>
              <p className="mt-1 text-xs text-slate-400">Submitted {fmtDate(r.created_at)}{r.decided_at && ` · Decided ${fmtDate(r.decided_at)}`}</p>
              {r.decision_note && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm text-slate-600"><b>TPO note:</b> {r.decision_note}</p>}
              {r.status === "APPROVED" && <Button asChild size="sm" variant="teal" className="mt-3"><Link to="/team/members"><Plus /> Add approved members</Link></Button>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
