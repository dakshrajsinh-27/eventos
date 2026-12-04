import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/common/misc";
import { activeMentor } from "@/lib/queries";
import { callFunction, supabase } from "@/lib/supabase";
import { errorMessage } from "@/lib/utils";
import type { MentorProfile, Team } from "@/types/database";

export function AssignMentorDialog({ team, onClose, onDone }: { team: Team | null; onClose: () => void; onDone: () => void }) {
  const [mentors, setMentors] = useState<(MentorProfile & { load: number })[]>([]);
  const [mentorId, setMentorId] = useState("");
  const [busy, setBusy] = useState(false);
  const current = activeMentor(team);

  useEffect(() => {
    if (!team) return;
    setMentorId("");
    (async () => {
      const [{ data: m }, { data: a }] = await Promise.all([
        supabase.from("mentor_profiles").select("*").eq("is_active", true).order("full_name"),
        supabase.from("mentor_assignments").select("mentor_id").eq("status", "ACTIVE"),
      ]);
      const load = new Map<string, number>();
      (a ?? []).forEach((x) => load.set(x.mentor_id, (load.get(x.mentor_id) ?? 0) + 1));
      setMentors(((m as MentorProfile[]) ?? []).map((x) => ({ ...x, load: load.get(x.id) ?? 0 })));
    })();
  }, [team]);

  const selected = mentors.find((m) => m.id === mentorId);

  const assign = async () => {
    if (!team || !mentorId) return;
    setBusy(true);
    try {
      const res = await callFunction<{ invited: boolean }>("mentor-admin", { action: "assign", team_id: team.id, mentor_id: mentorId });
      toast.success(res.invited ? "Mentor assigned and activation email sent" : "Mentor assigned and notified");
      onDone();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!team} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{current ? "Change mentor" : "Assign mentor"}</DialogTitle>
          <DialogDescription>{team?.name} · {team?.project?.title}</DialogDescription>
        </DialogHeader>
        {current && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Currently assigned: <b>{current.full_name}</b>. Reassigning keeps the review history.</p>}
        <div>
          <Label htmlFor="mentor">Mentor</Label>
          <Select id="mentor" value={mentorId} onChange={(e) => setMentorId(e.target.value)} className="mt-1.5">
            <option value="">Select a mentor…</option>
            {mentors.filter((m) => m.id !== current?.id).map((m) => (
              <option key={m.id} value={m.id}>{m.full_name} — {m.specialization} ({m.load} team{m.load === 1 ? "" : "s"})</option>
            ))}
          </Select>
          {mentors.length === 0 && <p className="mt-2 text-xs text-amber-700">No active mentors. Add a mentor first.</p>}
        </div>
        {selected && (
          <div className="rounded-lg border p-3 text-sm">
            <p className="font-semibold text-navy">{selected.full_name}</p>
            <p className="text-slate-500">{selected.designation} · {selected.department}</p>
            <div className="mt-2 flex items-center gap-2"><StatusBadge status={selected.account_status} />
              {selected.account_status !== "ACTIVE" && <span className="text-xs text-slate-500">A secure activation link will be emailed.</span>}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={assign} loading={busy} disabled={!mentorId}>Assign mentor</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
