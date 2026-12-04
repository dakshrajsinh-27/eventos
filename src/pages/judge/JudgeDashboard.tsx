import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Award, CheckCircle2, ClipboardCheck, Lock, Save, Send, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CategoryBadge, EmptyState, ErrorState, FieldError, LoadingScreen, LocationBadge, PageHeader } from "@/components/common/misc";
import { SCORE_CRITERIA } from "@/lib/constants";
import { leaderOf } from "@/lib/queries";
import { rpc } from "@/lib/supabase";
import { scoreSchema, type ScoreForm } from "@/lib/validation";
import { useQuery } from "@/hooks/useQuery";
import { cn, errorMessage } from "@/lib/utils";
import type { JudgeAllocation, JudgeProfile, Score, Team } from "@/types/database";

interface JudgeDashData {
  judge: JudgeProfile;
  allocations: (JudgeAllocation & { slot_code?: string | null; slot_number?: number | null })[];
  teams: Team[];
  scores: Score[];
}

export default function JudgeDashboard() {
  const q = useQuery(() => rpc<JudgeDashData>("judge_dashboard_data"));
  const [scoringTeam, setScoringTeam] = useState<Team | null>(null);
  const [busyMode, setBusyMode] = useState<"draft" | "submit" | null>(null);

  const form = useForm<ScoreForm>({
    resolver: zodResolver(scoreSchema),
    defaultValues: { looks_score: 0, technical_score: 0, communication_score: 0, innovation_score: 0, impact_score: 0, remarks: "" },
  });

  const scoreByTeam = useMemo(() => {
    const m = new Map<string, Score>();
    (q.data?.scores ?? []).forEach((s) => m.set(s.team_id, s));
    return m;
  }, [q.data?.scores]);

  const activeScore = scoringTeam ? scoreByTeam.get(scoringTeam.id) : undefined;
  const isLocked = Boolean(activeScore?.is_locked);

  useEffect(() => {
    if (!scoringTeam) return;
    const s = scoreByTeam.get(scoringTeam.id);
    form.reset({
      looks_score: s ? Number(s.looks_score) : 0,
      technical_score: s ? Number(s.technical_score) : 0,
      communication_score: s ? Number(s.communication_score) : 0,
      innovation_score: s ? Number(s.innovation_score) : 0,
      impact_score: s ? Number(s.impact_score) : 0,
      remarks: s?.remarks ?? "",
    });
  }, [scoringTeam, scoreByTeam, form]);

  const watched = form.watch();
  const liveTotal =
    (Number(watched.looks_score) || 0) +
    (Number(watched.technical_score) || 0) +
    (Number(watched.communication_score) || 0) +
    (Number(watched.innovation_score) || 0) +
    (Number(watched.impact_score) || 0);

  const submitScore = async (submitFinal: boolean) => {
    if (!scoringTeam) return;
    const valid = await form.trigger();
    if (!valid) return toast.error("Check criterion scores (must be 0 to 10)");
    const v = form.getValues();
    setBusyMode(submitFinal ? "submit" : "draft");
    try {
      await rpc("judge_save_score", {
        p_team_id: scoringTeam.id,
        p_looks: Number(v.looks_score),
        p_technical: Number(v.technical_score),
        p_communication: Number(v.communication_score),
        p_innovation: Number(v.innovation_score),
        p_impact: Number(v.impact_score),
        p_remarks: v.remarks || null,
        p_submit: submitFinal,
      });
      toast.success(submitFinal ? `Final score submitted & locked for ${scoringTeam.name}` : "Draft score saved");
      setScoringTeam(null);
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyMode(null);
    }
  };

  if (q.loading) return <LoadingScreen label="Loading your allocated teams…" />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;

  const teams = q.data?.teams ?? [];
  const judge = q.data?.judge;
  const judgedCount = teams.filter((t) => scoreByTeam.get(t.id)?.status === "SUBMITTED").length;
  const progressPct = teams.length > 0 ? Math.round((judgedCount / teams.length) * 100) : 0;

  // Group teams by slot
  const grouped = new Map<string, Team[]>();
  teams.forEach((t) => {
    const slotKey = t.slot_position?.slot_code ?? "Individually Assigned";
    const arr = grouped.get(slotKey) ?? [];
    arr.push(t);
    grouped.set(slotKey, arr);
  });
  const sortedGroups = [...grouped.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([slot, list]) => ({
    slot,
    teams: [...list].sort((x, y) => (x.slot_position?.position_number ?? 99) - (y.slot_position?.position_number ?? 99)),
  }));

  return (
    <div>
      <PageHeader
        title={`Judge Portal · ${judge?.full_name ?? "Judge"}`}
        description={`TechManjari ${judge?.edition_year ?? 2027}${judge?.organization ? ` · ${judge.organization}` : ""}`}
        actions={judge && <CategoryBadge categoryId={judge.category_id} className="px-3 py-1 text-sm" />}
      />

      {/* Judging Progress Bar */}
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-navy">Evaluation Progress</p>
            <p className="text-xs text-slate-500">Scores lock automatically on submission. Only the TPO can unlock a submitted score.</p>
          </div>
          <p className="font-mono text-lg font-extrabold text-navy">
            {judgedCount} of {teams.length} judged ({progressPct}%)
          </p>
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gradient-to-r from-royal to-teal transition-all" style={{ width: `${progressPct}%` }} />
        </div>
      </Card>

      {teams.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No teams allocated yet"
          description="Once the TPO assigns slots or teams to you, they will appear grouped by slot here."
        />
      ) : (
        <div className="space-y-6">
          {sortedGroups.map((g) => (
            <Card key={g.slot}>
              <CardHeader className="border-b pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 font-mono text-lg">
                    <span className="rounded-lg bg-navy px-2.5 py-1 text-sm text-white">{g.slot}</span>
                    <span className="font-sans text-sm font-medium text-slate-500">
                      {g.teams.filter((t) => scoreByTeam.get(t.id)?.status === "SUBMITTED").length} / {g.teams.length} judged
                    </span>
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
                {g.teams.map((team) => {
                  const sc = scoreByTeam.get(team.id);
                  const leader = leaderOf(team)?.student;
                  return (
                    <div key={team.id} className={cn("flex flex-col justify-between rounded-xl border p-4 transition-all", sc?.is_locked ? "border-emerald-200 bg-emerald-50/30" : "bg-white hover:shadow-sm")}>
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <LocationBadge location={team.slot_position?.location_code} />
                          {sc?.is_locked ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                              <Lock className="h-3 w-3" /> {Number(sc.total_score)}/50
                            </span>
                          ) : sc ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                              Draft ({Number(sc.total_score)}/50)
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">Not judged</span>
                          )}
                        </div>
                        <h3 className="mt-3 font-bold text-navy">{team.name}</h3>
                        <p className="text-sm font-medium text-slate-700">{team.project?.title}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{team.project?.abstract}</p>
                        <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                          <Users className="h-3.5 w-3.5" /> {leader?.department} · {team.members?.length ?? 0} members
                        </p>
                      </div>

                      <Button
                        className="mt-4 w-full"
                        variant={sc?.is_locked ? "outline" : sc ? "teal" : "default"}
                        onClick={() => setScoringTeam(team)}
                      >
                        {sc?.is_locked ? (
                          <><CheckCircle2 /> View Locked Score</>
                        ) : sc ? (
                          <><ClipboardCheck /> Resume Draft</>
                        ) : (
                          <><ClipboardCheck /> Score Project</>
                        )}
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Scoring Modal */}
      <Dialog open={!!scoringTeam} onOpenChange={(o) => !o && setScoringTeam(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span>{scoringTeam?.name}</span>
              <LocationBadge location={scoringTeam?.slot_position?.location_code} />
            </DialogTitle>
            <DialogDescription>{scoringTeam?.project?.title}</DialogDescription>
          </DialogHeader>

          {isLocked && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <Lock className="h-4 w-4 shrink-0" />
              This score was submitted and locked. Only the TPO can unlock it for edits.
            </div>
          )}

          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1 scrollbar-thin">
            {SCORE_CRITERIA.map((c) => {
              const err = form.formState.errors[c.key]?.message;
              const val = Number(watched[c.key]) || 0;
              return (
                <div key={c.key} className="rounded-xl border bg-slate-50/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`sc-${c.key}`} className="font-semibold text-navy">{c.label}</Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        id={`sc-${c.key}`}
                        type="number"
                        min={0}
                        max={10}
                        step={0.5}
                        disabled={isLocked}
                        {...form.register(c.key)}
                        className="h-8 w-20 text-center font-mono font-bold"
                      />
                      <span className="text-xs font-semibold text-slate-500">/ {c.max}</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    disabled={isLocked}
                    value={val}
                    onChange={(e) => form.setValue(c.key, Number(e.target.value), { shouldValidate: true })}
                    className="mt-2 w-full accent-royal"
                    aria-label={`${c.label} slider`}
                  />
                  <FieldError message={err} />
                </div>
              );
            })}

            <div>
              <Label htmlFor="sc-remarks">Remarks (optional)</Label>
              <Textarea
                id="sc-remarks"
                rows={3}
                disabled={isLocked}
                {...form.register("remarks")}
                placeholder="Strengths, feedback, or areas to improve…"
                className="mt-1"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-navy px-4 py-3 text-white">
            <span className="text-sm font-medium">Total Score</span>
            <span className="font-mono text-2xl font-extrabold">{liveTotal.toFixed(1).replace(/\.0$/, "")} / 50</span>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setScoringTeam(null)}>Close</Button>
            {!isLocked && (
              <>
                <Button variant="outline" loading={busyMode === "draft"} disabled={busyMode !== null} onClick={() => void submitScore(false)}>
                  <Save /> Save Draft
                </Button>
                <Button variant="teal" loading={busyMode === "submit"} disabled={busyMode !== null} onClick={() => void submitScore(true)}>
                  <Send /> Submit &amp; Lock
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
