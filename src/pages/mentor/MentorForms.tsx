import { useEffect, useState } from "react";
import { ConfirmDialog, type ConfirmOptions } from "@/components/common/ConfirmDialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { CheckCircle2, FilePen, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, InfoRow } from "@/components/common/misc";
import { REVIEW_TYPES } from "@/lib/constants";
import { flushEmails, rpc } from "@/lib/supabase";
import { cn, errorMessage, fmtDate, fmtTime } from "@/lib/utils";
import type { ReviewSchedule, Team } from "@/types/database";

const today = () => new Date().toISOString().slice(0, 10);
const reviewable = (t: Team) => t.registration_status === "APPROVED" && ["NOT_STARTED", "UNDER_REVIEW", "MODIFICATIONS_REQUESTED"].includes(t.project_status);

function TeamPicker({ teams, value, onChange, error, filter }: { teams: Team[]; value: string; onChange: (v: string) => void; error?: string; filter?: (t: Team) => boolean }) {
  const list = filter ? teams.filter(filter) : teams;
  return (
    <div>
      <Label htmlFor="team">Team *</Label>
      <Select id="team" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} className="mt-1.5">
        <option value="">Select a team…</option>
        {list.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.project?.title}</option>)}
      </Select>
      <FieldError message={error} />
    </div>
  );
}

/* ------------------------------------------------------------ Suggestions */
const suggestionSchema = z.object({
  team_id: z.string().uuid("Select a team"),
  title: z.string().trim().min(3, "At least 3 characters").max(160),
  details: z.string().trim().min(10, "At least 10 characters").max(5000),
  improvements: z.string().trim().max(3000).optional(),
});

export function SuggestionForm({ teams, fixedTeam, onDone }: { teams: Team[]; fixedTeam?: Team; onDone: () => void }) {
  const { register, handleSubmit, watch, setValue, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof suggestionSchema>>({
    resolver: zodResolver(suggestionSchema), defaultValues: { team_id: fixedTeam?.id ?? "", title: "", details: "", improvements: "" },
  });
  const team = teams.find((t) => t.id === watch("team_id")) ?? fixedTeam;
  const submit = handleSubmit(async (v) => {
    try {
      await rpc("mentor_add_suggestion", { p_team: v.team_id, p_title: v.title, p_details: v.details, p_improvements: v.improvements || null });
      flushEmails();
      toast.success("Suggestion shared with the team");
      reset({ team_id: fixedTeam?.id ?? "", title: "", details: "", improvements: "" });
      onDone();
    } catch (e) { toast.error(errorMessage(e)); }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {!fixedTeam && <TeamPicker teams={teams} value={watch("team_id")} onChange={(v) => setValue("team_id", v, { shouldValidate: true })} error={errors.team_id?.message} filter={(t) => t.project_status !== "FINAL_APPROVED" && t.project_status !== "REJECTED"} />}
      {team && (
        <dl className="grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3">
          <InfoRow label="Project Name" value={team.project?.title} className="col-span-2" />
          <InfoRow label="Team Name" value={team.name} />
        </dl>
      )}
      <div><Label htmlFor="s-title">Suggestion Title *</Label><Input id="s-title" {...register("title")} aria-invalid={!!errors.title} className="mt-1.5" placeholder="e.g. Add a system architecture diagram" /><FieldError message={errors.title?.message} /></div>
      <div><Label htmlFor="s-details">Detailed Suggestions *</Label><Textarea id="s-details" rows={5} {...register("details")} aria-invalid={!!errors.details} className="mt-1.5" /><FieldError message={errors.details?.message} /></div>
      <div><Label htmlFor="s-imp">Required Improvements</Label><Textarea id="s-imp" rows={3} {...register("improvements")} className="mt-1.5" placeholder="Optional – concrete changes the team must make" /></div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-400">Submission date: {fmtDate(new Date().toISOString())}</p>
        <Button type="submit" loading={isSubmitting}>Share suggestion</Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------ Schedule */
const scheduleSchema = z.object({
  team_id: z.string().uuid("Select a team"),
  review_date: z.string().min(1, "Pick a date").refine((d) => d >= today(), "Date cannot be in the past"),
  review_time: z.string().min(1, "Pick a time"),
  review_type: z.string().min(1, "Select a review type"),
  description: z.string().trim().max(2000).optional(),
});

export function ScheduleForm({ teams, fixedTeam, onDone }: { teams: Team[]; fixedTeam?: Team; onDone: () => void }) {
  const { register, handleSubmit, watch, setValue, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof scheduleSchema>>({
    resolver: zodResolver(scheduleSchema), defaultValues: { team_id: fixedTeam?.id ?? "", review_date: "", review_time: "10:00", review_type: "PROGRESS", description: "" },
  });
  const submit = handleSubmit(async (v) => {
    try {
      await rpc("mentor_schedule_review", { p_team: v.team_id, p_date: v.review_date, p_time: v.review_time, p_type: v.review_type, p_description: v.description || null });
      flushEmails();
      toast.success("Review scheduled – the team leader has been notified by portal and email");
      reset({ team_id: fixedTeam?.id ?? "", review_date: "", review_time: "10:00", review_type: "PROGRESS", description: "" });
      onDone();
    } catch (e) { toast.error(errorMessage(e)); }
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {!fixedTeam && <TeamPicker teams={teams} value={watch("team_id")} onChange={(v) => setValue("team_id", v, { shouldValidate: true })} error={errors.team_id?.message} filter={(t) => t.project_status !== "FINAL_APPROVED" && t.project_status !== "REJECTED"} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <div><Label htmlFor="r-date">Review Date *</Label><Input id="r-date" type="date" min={today()} {...register("review_date")} aria-invalid={!!errors.review_date} className="mt-1.5" /><FieldError message={errors.review_date?.message} /></div>
        <div><Label htmlFor="r-time">Review Time *</Label><Input id="r-time" type="time" {...register("review_time")} aria-invalid={!!errors.review_time} className="mt-1.5" /><FieldError message={errors.review_time?.message} /></div>
        <div><Label htmlFor="r-type">Review Type *</Label><Select id="r-type" {...register("review_type")} className="mt-1.5">{REVIEW_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</Select></div>
      </div>
      <div><Label htmlFor="r-desc">Review Description</Label><Textarea id="r-desc" rows={3} {...register("description")} className="mt-1.5" placeholder="Agenda, venue / meeting link, what to prepare…" /></div>
      <div className="flex justify-end"><Button type="submit" loading={isSubmitting}>Schedule review</Button></div>
    </form>
  );
}

/* ------------------------------------------------------------ Review decision */
const DECISIONS = [
  { value: "CONTINUE", label: "Continue Review", icon: RefreshCw, text: "Share feedback; the review continues.", cls: "border-royal bg-royal-50" },
  { value: "MODIFICATIONS_REQUESTED", label: "Request Modifications", icon: FilePen, text: "The team must make listed improvements.", cls: "border-amber-500 bg-amber-50" },
  { value: "ACCEPTED", label: "Accept Project", icon: CheckCircle2, text: "Send to the TPO for final approval.", cls: "border-emerald-500 bg-emerald-50" },
] as const;

const reviewSchema = z.object({
  decision: z.enum(["CONTINUE", "MODIFICATIONS_REQUESTED", "ACCEPTED"]),
  comments: z.string().trim().min(5, "Review comments are required").max(5000),
  improvements: z.string().trim().max(3000).optional(),
  schedule_id: z.string().optional(),
}).refine((v) => v.decision !== "MODIFICATIONS_REQUESTED" || (v.improvements ?? "").length > 0, { path: ["improvements"], message: "List the required improvements" });

export function ReviewForm({ team, schedules, onDone }: { team: Team; schedules: ReviewSchedule[]; onDone: () => void }) {
  const { register, handleSubmit, watch, setValue, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof reviewSchema>>({
    resolver: zodResolver(reviewSchema), defaultValues: { decision: "CONTINUE", comments: "", improvements: "", schedule_id: "" },
  });
  const open = schedules.filter((s) => s.status === "SCHEDULED");
  useEffect(() => { if (open[0]) setValue("schedule_id", open[0].id); }, [open.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const decision = watch("decision");
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);

  if (!reviewable(team)) {
    return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">This project is not open for mentor review ({team.project_status === "MENTOR_APPROVED" ? "already accepted – awaiting TPO" : team.project_status.replace(/_/g, " ").toLowerCase()}).</p>;
  }

  const send = async (v: z.infer<typeof reviewSchema>) => {
    await rpc("mentor_submit_review", { p_team: team.id, p_decision: v.decision, p_comments: v.comments, p_improvements: v.improvements || null, p_schedule: v.schedule_id || null });
    flushEmails();
    reset();
    onDone();
  };
  const submit = handleSubmit(async (v) => {
    if (v.decision === "ACCEPTED") {
      setConfirm({
        title: "Accept this project?", variant: "teal", confirmLabel: "Accept & send to TPO",
        description: "The project will be marked MENTOR APPROVED and sent to the TPO Final Approval queue. You cannot review it again unless the TPO requests modifications.",
        successMessage: "Project accepted and sent to the TPO for final approval",
        onConfirm: () => send(v),
      });
      return;
    }
    try {
      await send(v);
      toast.success("Review submitted");
    } catch (e) { toast.error(errorMessage(e)); }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-3">
        {DECISIONS.map((d) => (
          <button type="button" key={d.value} onClick={() => setValue("decision", d.value)}
            className={cn("rounded-xl border-2 p-3 text-left transition-colors", decision === d.value ? d.cls : "border-slate-200 hover:border-slate-300")}>
            <d.icon className="h-5 w-5 text-navy" />
            <p className="mt-2 text-sm font-semibold text-navy">{d.label}</p>
            <p className="text-xs text-slate-500">{d.text}</p>
          </button>
        ))}
      </div>
      {open.length > 0 && (
        <div>
          <Label htmlFor="rv-sched">Linked scheduled review</Label>
          <Select id="rv-sched" {...register("schedule_id")} className="mt-1.5">
            <option value="">Not linked to a scheduled review</option>
            {open.map((s) => <option key={s.id} value={s.id}>{fmtDate(s.review_date)} · {fmtTime(s.review_time)} · {s.review_type}</option>)}
          </Select>
          <p className="mt-1 text-xs text-slate-400">The linked review will be marked completed.</p>
        </div>
      )}
      <div><Label htmlFor="rv-comments">Review comments *</Label><Textarea id="rv-comments" rows={4} {...register("comments")} aria-invalid={!!errors.comments} className="mt-1.5" /><FieldError message={errors.comments?.message} /></div>
      <div>
        <Label htmlFor="rv-imp">Required improvements {decision === "MODIFICATIONS_REQUESTED" && "*"}</Label>
        <Textarea id="rv-imp" rows={3} {...register("improvements")} aria-invalid={!!errors.improvements} className="mt-1.5" />
        <FieldError message={errors.improvements?.message} />
      </div>
      {decision === "ACCEPTED" && <p className="rounded-lg bg-violet-50 p-3 text-sm text-violet-800">Mentor approval is not final approval. The project moves to <b>Pending TPO Approval</b>.</p>}
      <div className="flex justify-end">
        <Button type="submit" variant={decision === "ACCEPTED" ? "teal" : "default"} loading={isSubmitting}>
          {decision === "ACCEPTED" ? "Accept project" : decision === "MODIFICATIONS_REQUESTED" ? "Request modifications" : "Submit review"}
        </Button>
      </div>
      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </form>
  );
}
