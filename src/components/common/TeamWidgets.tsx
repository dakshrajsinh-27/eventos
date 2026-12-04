import { CalendarClock, CheckCircle2, Clock, Crown, MessageSquareText, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { CategoryBadge, EmptyState, InfoRow, LocationBadge, StatusBadge } from "@/components/common/misc";
import { REVIEW_TYPES } from "@/lib/constants";
import { leaderOf, sortedMembers } from "@/lib/queries";
import { cn, fmtDate, fmtTime, titleCase } from "@/lib/utils";
import type { ProjectApproval, ProjectReview, ReviewSchedule, Suggestion, Team } from "@/types/database";

export const reviewTypeLabel = (v: string) => REVIEW_TYPES.find((t) => t.value === v)?.label ?? titleCase(v);

export function TeamSummaryCard({ team, extra }: { team: Team; extra?: ReactNode }) {
  const leader = leaderOf(team)?.student;
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-lg">{team.name}</CardTitle>
          <p className="font-mono text-xs text-slate-500">{team.registration_id}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <LocationBadge location={team.slot_position?.location_code} />
          <StatusBadge status={team.registration_status} />
          <StatusBadge status={team.project_status} />
        </div>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoRow label="Team Leader" value={leader?.full_name} />
          <InfoRow label="Members" value={`${team.members?.length ?? 0} / ${team.max_members}`} />
          <InfoRow label="Branch" value={leader?.branch} />
          <InfoRow label="Department" value={leader?.department} />
          <InfoRow label="Semester" value={leader?.semester} />
          <InfoRow label="Registered" value={fmtDate(team.submitted_at)} />
          <InfoRow label="Reviewed" value={fmtDate(team.reviewed_at)} />
          <InfoRow label="Contact" value={leader?.contact_number} />
        </dl>
        {team.registration_note && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600"><b>TPO note:</b> {team.registration_note}</p>}
        {extra}
      </CardContent>
    </Card>
  );
}

export function ProjectCard({ team }: { team: Team }) {
  const p = team.project;
  if (!p) return null;
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2"><CategoryBadge categoryId={p.category_id} /></div>
        <CardTitle className="text-lg">{p.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Abstract</p><p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{p.abstract}</p></div>
        <div className="rounded-lg bg-teal-50/60 p-3"><p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-teal-600"><Sparkles className="h-3.5 w-3.5" /> Uniqueness</p><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{p.uniqueness}</p></div>
      </CardContent>
    </Card>
  );
}

export function MembersTable({ team, actions }: { team: Team; actions?: (studentId: string, isLeader: boolean) => ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle>Team Members ({team.members?.length ?? 0} / {team.max_members})</CardTitle></CardHeader>
      <Table>
        <THead><TR><TH>Name</TH><TH>Enrollment</TH><TH>Email</TH><TH>Contact</TH><TH>Class</TH><TH>Sem</TH><TH>Branch</TH><TH>Department</TH>{actions && <TH />}</TR></THead>
        <TBody>
          {sortedMembers(team).map((m) => (
            <TR key={m.id}>
              <TD className="font-medium text-slate-900">
                <span className="flex items-center gap-1.5 whitespace-nowrap">{m.student.full_name}{m.is_leader && <Crown className="h-3.5 w-3.5 text-amber-500" aria-label="Team leader" />}</span>
              </TD>
              <TD className="font-mono text-xs">{m.student.enrollment_number}</TD>
              <TD>{m.student.email}</TD>
              <TD className="whitespace-nowrap">{m.student.contact_number}</TD>
              <TD>{m.student.class_name}</TD>
              <TD>{m.student.semester}</TD>
              <TD>{m.student.branch}</TD>
              <TD>{m.student.department}</TD>
              {actions && <TD className="text-right">{actions(m.student_id, m.is_leader)}</TD>}
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  );
}

export function SuggestionList({ items }: { items: Suggestion[] }) {
  if (!items.length) return <EmptyState icon={MessageSquareText} title="No suggestions yet" description="Mentor suggestions will appear here." />;
  return (
    <div className="space-y-3">
      {items.map((s) => (
        <Card key={s.id} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-semibold text-navy">{s.title}</p>
            <span className="text-xs text-slate-400">{fmtDate(s.created_at, "dd MMM yyyy, hh:mm a")}</span>
          </div>
          {s.mentor?.full_name && <p className="text-xs text-slate-500">by {s.mentor.full_name}</p>}
          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{s.details}</p>
          {s.required_improvements && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><b>Required improvements:</b> <span className="whitespace-pre-line">{s.required_improvements}</span></div>
          )}
        </Card>
      ))}
    </div>
  );
}

export function ReviewTimeline({ items, onMarkAddressed }: { items: ProjectReview[]; onMarkAddressed?: (id: string) => void }) {
  if (!items.length) return <EmptyState icon={ShieldCheck} title="No reviews yet" description="Review outcomes and comments will appear here." />;
  return (
    <ol className="relative space-y-4 border-l-2 border-slate-100 pl-6">
      {items.map((r) => (
        <li key={r.id} className="relative">
          <span className={cn("absolute -left-[33px] top-1 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white",
            r.decision === "ACCEPTED" ? "bg-emerald-500" : r.decision === "MODIFICATIONS_REQUESTED" ? "bg-amber-500" : "bg-royal")} />
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={r.decision} />
              <span className="text-xs text-slate-400">Reviewed {fmtDate(r.review_date)}{r.mentor?.full_name && ` · ${r.mentor.full_name}`}</span>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{r.comments}</p>
            {r.required_improvements && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm">
                <p className="text-slate-700"><b>Improvements:</b> <span className="whitespace-pre-line">{r.required_improvements}</span></p>
                <div className="flex items-center gap-2">
                  <StatusBadge status={r.improvement_status === "PENDING" ? "PENDING" : r.improvement_status} />
                  {onMarkAddressed && r.improvement_status === "PENDING" && (
                    <Button size="sm" variant="outline" onClick={() => onMarkAddressed(r.id)}><CheckCircle2 /> Mark addressed</Button>
                  )}
                </div>
              </div>
            )}
          </Card>
        </li>
      ))}
    </ol>
  );
}

export function ScheduleList({ items, actions }: { items: ReviewSchedule[]; actions?: (s: ReviewSchedule) => ReactNode }) {
  if (!items.length) return <EmptyState icon={CalendarClock} title="No reviews scheduled" />;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-3">
      {items.map((s) => {
        const d = new Date(s.review_date + "T00:00:00");
        const upcoming = s.status === "SCHEDULED" && s.review_date >= today;
        return (
          <Card key={s.id} className={cn("flex flex-col gap-4 p-4 sm:flex-row sm:items-center", !upcoming && "opacity-80")}>
            <div className={cn("flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl", upcoming ? "bg-royal text-white" : "bg-slate-100 text-slate-500")}>
              <span className="text-[11px] font-semibold uppercase">{d.toLocaleString("en", { month: "short" })}</span>
              <span className="text-2xl font-extrabold leading-none">{d.getDate()}</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-navy">{reviewTypeLabel(s.review_type)}</p>
                <StatusBadge status={s.status} />
                {s.team && <span className="text-xs text-slate-500">· {s.team.name}</span>}
              </div>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500"><Clock className="h-3.5 w-3.5" /> {fmtDate(s.review_date, "EEEE, dd MMM yyyy")} at {fmtTime(s.review_time)}</p>
              {s.description && <p className="mt-1 text-sm text-slate-600">{s.description}</p>}
            </div>
            {actions && <div className="flex gap-2">{actions(s)}</div>}
          </Card>
        );
      })}
    </div>
  );
}

export function ApprovalTrail({ items }: { items: ProjectApproval[] }) {
  if (!items.length) return <p className="text-sm text-slate-500">No approval decisions yet.</p>;
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id} className="flex gap-3 rounded-lg border bg-white p-3">
          <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold", a.stage === "TPO" ? "bg-navy text-white" : "bg-teal-50 text-teal-600")}>{a.stage === "TPO" ? "TPO" : "M"}</span>
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-slate-800">{a.stage === "TPO" ? "TPO" : "Mentor"} · {titleCase(a.decision)}</p>
            {a.comments && <p className="text-slate-600">{a.comments}</p>}
            <p className="text-xs text-slate-400">{fmtDate(a.created_at, "dd MMM yyyy, hh:mm a")}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

const FLOW = [
  { key: "REG", label: "Registered" },
  { key: "APPROVED", label: "TPO Approved Team" },
  { key: "MENTOR", label: "Mentor Assigned" },
  { key: "REVIEW", label: "Under Review" },
  { key: "MENTOR_APPROVED", label: "Mentor Accepted" },
  { key: "FINAL", label: "Final Approved" },
];

/** Horizontal progress tracker of the full project workflow. */
export function WorkflowProgress({ team, hasMentor }: { team: Team; hasMentor: boolean }) {
  const ps = team.project_status;
  const reached = [
    true,
    team.registration_status === "APPROVED",
    hasMentor,
    ["UNDER_REVIEW", "MODIFICATIONS_REQUESTED", "MENTOR_APPROVED", "FINAL_APPROVED"].includes(ps),
    ["MENTOR_APPROVED", "FINAL_APPROVED"].includes(ps),
    ps === "FINAL_APPROVED",
  ];
  const failed = team.registration_status === "REJECTED" || ps === "REJECTED";
  return (
    <div className="overflow-x-auto">
      <ol className="flex min-w-[560px] items-start">
        {FLOW.map((s, i) => (
          <li key={s.key} className="flex flex-1 flex-col items-center text-center">
            <div className="flex w-full items-center">
              <span className={cn("h-0.5 flex-1", i === 0 ? "bg-transparent" : reached[i] ? "bg-teal" : "bg-slate-200")} />
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                reached[i] ? "bg-teal text-white" : "bg-slate-100 text-slate-400")}>
                {reached[i] ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
              </span>
              <span className={cn("h-0.5 flex-1", i === FLOW.length - 1 ? "bg-transparent" : reached[i + 1] ? "bg-teal" : "bg-slate-200")} />
            </div>
            <span className={cn("mt-2 px-1 text-[11px] font-medium", reached[i] ? "text-navy" : "text-slate-400")}>{s.label}</span>
          </li>
        ))}
      </ol>
      {failed && <p className="mt-3 rounded-lg bg-red-50 p-2 text-center text-sm font-medium text-red-700">{team.registration_status === "REJECTED" ? "Registration was rejected by the TPO." : "Project was rejected by the TPO."}</p>}
    </div>
  );
}
