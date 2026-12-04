import { Briefcase, Building2, GraduationCap, IdCard, Mail, Phone, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingScreen, PageHeader } from "@/components/common/misc";
import { useMyTeam } from "@/hooks/useMyTeam";
import { activeAssignment, activeMentor } from "@/lib/queries";
import { Avatar } from "@/components/ui/avatar";
import { fmtDate } from "@/lib/utils";

export default function MentorDetailsPage() {
  const q = useMyTeam();
  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  const team = q.data?.team;
  const mentor = activeMentor(team);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Mentor Details" crumbs={[{ label: "Dashboard", to: "/team" }, { label: "Mentor" }]} />
      {!mentor ? (
        <EmptyState icon={GraduationCap} title="No mentor assigned yet" description={team?.registration_status === "APPROVED" ? "The TPO will assign a mentor shortly. You'll be notified." : "Mentors are assigned after your registration is approved."} />
      ) : (
        <Card className="overflow-hidden">
          <div className="hero-grid flex items-center gap-5 bg-navy p-6 text-white">
            <Avatar name={mentor.full_name} className="h-16 w-16 text-lg" />
            <div><p className="text-xl font-bold">{mentor.full_name}</p><p className="text-slate-300">{mentor.designation}</p></div>
          </div>
          <div className="grid gap-5 p-6 sm:grid-cols-2">
            {[
              { icon: Mail, label: "Official Email", value: <a href={`mailto:${mentor.official_email}`} className="text-royal hover:underline">{mentor.official_email}</a> },
              { icon: Phone, label: "Contact Number", value: <a href={`tel:${mentor.contact_number}`} className="hover:underline">{mentor.contact_number}</a> },
              { icon: Building2, label: "Department", value: mentor.department },
              { icon: Briefcase, label: "Designation", value: mentor.designation },
              { icon: Sparkles, label: "Specialization", value: mentor.specialization },
              { icon: IdCard, label: "Assigned on", value: fmtDate(activeAssignment(team)?.assigned_at) },
            ].map((r) => (
              <div key={r.label} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><r.icon className="h-4 w-4" /></span>
                <div><p className="text-xs font-medium uppercase text-slate-400">{r.label}</p><div className="text-sm font-medium text-slate-800">{r.value}</div></div>
              </div>
            ))}
          </div>
          <div className="border-t p-4"><Button asChild variant="outline"><a href={`mailto:${mentor.official_email}?subject=${encodeURIComponent(`[${team?.registration_id}] ${team?.name}`)}`}><Mail /> Email mentor</a></Button></div>
        </Card>
      )}
    </div>
  );
}
