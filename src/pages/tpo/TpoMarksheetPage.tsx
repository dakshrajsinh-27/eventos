import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Award, Download, Lock, Medal, Printer, Trophy, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CategoryBadge, EmptyState, ErrorState, LoadingScreen, LocationBadge, PageHeader, SearchInput } from "@/components/common/misc";
import { useEdition } from "@/contexts/EditionContext";
import { CATEGORIES, CATEGORY_FLOOR_ORDER, EDITIONS, SCORE_CRITERIA, categoryById } from "@/lib/constants";
import { exportCsv } from "@/lib/eidCard";
import { leaderOf } from "@/lib/queries";
import { rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { cn, errorMessage } from "@/lib/utils";
import type { EditionYear, JudgeAllocation, JudgeProfile, Score, Slot, Team } from "@/types/database";

interface MarksheetPayload {
  edition_year: EditionYear;
  teams: Team[];
  slots: Slot[];
  judges: Pick<JudgeProfile, "id" | "full_name" | "category_id" | "organization" | "designation">[];
  allocations: JudgeAllocation[];
  scores: (Score & { judge_name: string })[];
}

interface RankedTeamRow {
  team: Team;
  categoryId: number;
  department: string;
  slotCode: string | null;
  locationCode: string | null;
  submittedScores: (Score & { judge_name: string })[];
  allScores: (Score & { judge_name: string })[];
  looksAvg: number;
  techAvg: number;
  commAvg: number;
  innovAvg: number;
  impactAvg: number;
  totalAvg: number;
  rank: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export default function TpoMarksheetPage() {
  const { edition, setEdition } = useEdition();
  const q = useQuery(() => rpc<MarksheetPayload>("tpo_marksheet_data", { p_edition: edition }), [edition]);

  const [viewTab, setViewTab] = useState<"category" | "department" | "overall">("overall");
  const [catFilter, setCatFilter] = useState("all");
  const [slotFilter, setSlotFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [inspectTeam, setInspectTeam] = useState<RankedTeamRow | null>(null);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);

  const data = q.data;

  const baseRows = useMemo<RankedTeamRow[]>(() => {
    if (!data) return [];
    const scoresByTeam = new Map<string, (Score & { judge_name: string })[]>();
    data.scores.forEach((s) => {
      const arr = scoresByTeam.get(s.team_id) ?? [];
      arr.push(s);
      scoresByTeam.set(s.team_id, arr);
    });

    const rows = data.teams.map((team) => {
      const allScores = scoresByTeam.get(team.id) ?? [];
      const submittedScores = allScores.filter((s) => s.status === "SUBMITTED");
      const cnt = submittedScores.length;
      const avg = (fn: (s: Score) => number) => (cnt > 0 ? round1(submittedScores.reduce((a, b) => a + Number(fn(b)), 0) / cnt) : 0);

      const looksAvg = avg((s) => s.looks_score);
      const techAvg = avg((s) => s.technical_score);
      const commAvg = avg((s) => s.communication_score);
      const innovAvg = avg((s) => s.innovation_score);
      const impactAvg = avg((s) => s.impact_score);
      const totalAvg = avg((s) => s.total_score);

      return {
        team,
        categoryId: team.project?.category_id ?? 1,
        department: leaderOf(team)?.student.department ?? "General",
        slotCode: team.slot_position?.slot_code ?? null,
        locationCode: team.slot_position?.location_code ?? null,
        submittedScores,
        allScores,
        looksAvg,
        techAvg,
        commAvg,
        innovAvg,
        impactAvg,
        totalAvg,
        rank: 0,
      };
    });

    return rows;
  }, [data]);

  const departments = useMemo(() => {
    return [...new Set(baseRows.map((r) => r.department))].sort();
  }, [baseRows]);

  const filteredRows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return baseRows
      .filter((r) => {
        if (catFilter !== "all" && r.categoryId !== Number(catFilter)) return false;
        if (slotFilter !== "all" && (r.slotCode ?? "UNASSIGNED") !== slotFilter) return false;
        if (deptFilter !== "all" && r.department !== deptFilter) return false;
        if (s && !`${r.team.name} ${r.team.registration_id} ${r.locationCode ?? ""} ${r.department} ${r.team.project?.title ?? ""}`.toLowerCase().includes(s)) return false;
        return true;
      })
      .sort((a, b) => b.totalAvg - a.totalAvg || b.submittedScores.length - a.submittedScores.length || a.team.name.localeCompare(b.team.name))
      .map((r, i) => ({ ...r, rank: i + 1 }));
  }, [baseRows, catFilter, slotFilter, deptFilter, search]);

  // Judging progress per slot & overall
  const slotProgress = useMemo(() => {
    if (!data) return [];
    const submittedByTeam = new Set(data.scores.filter((s) => s.status === "SUBMITTED").map((s) => s.team_id));
    return data.slots
      .map((slot) => {
        const inSlot = baseRows.filter((r) => r.slotCode === slot.code);
        const judged = inSlot.filter((r) => submittedByTeam.has(r.team.id)).length;
        return { code: slot.code, categoryId: slot.category_id, total: inSlot.length, judged };
      })
      .filter((s) => s.total > 0);
  }, [data, baseRows]);

  const overallJudged = useMemo(() => {
    return baseRows.filter((r) => r.submittedScores.length > 0).length;
  }, [baseRows]);

  // By Category (ranked separately inside each category)
  const categorySections = useMemo(() => {
    return CATEGORY_FLOOR_ORDER.map((catId) => {
      const list = filteredRows
        .filter((r) => r.categoryId === catId)
        .sort((a, b) => b.totalAvg - a.totalAvg || a.team.name.localeCompare(b.team.name))
        .map((r, i) => ({ ...r, rank: i + 1 }));
      return { category: categoryById(catId), rows: list };
    }).filter((sec) => catFilter === "all" || sec.category.id === Number(catFilter));
  }, [filteredRows, catFilter]);

  // By Department (grouped & ranked with department average)
  const departmentSections = useMemo(() => {
    const map = new Map<string, RankedTeamRow[]>();
    filteredRows.forEach((r) => {
      const arr = map.get(r.department) ?? [];
      arr.push(r);
      map.set(r.department, arr);
    });
    return [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([dept, list]) => {
        const ranked = [...list]
          .sort((a, b) => b.totalAvg - a.totalAvg || a.team.name.localeCompare(b.team.name))
          .map((r, i) => ({ ...r, rank: i + 1 }));
        const scored = ranked.filter((r) => r.submittedScores.length > 0);
        const deptAvg = scored.length > 0 ? round1(scored.reduce((s, r) => s + r.totalAvg, 0) / scored.length) : 0;
        return { department: dept, rows: ranked, avg: deptAvg, topper: scored[0] ?? null };
      });
  }, [filteredRows]);

  const handleUnlock = async (scoreId: string) => {
    setUnlockingId(scoreId);
    try {
      await rpc("tpo_unlock_score", { p_score_id: scoreId });
      toast.success("Score unlocked — judge can now edit and re-submit");
      setInspectTeam(null);
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUnlockingId(null);
    }
  };

  const handleExportCsv = () => {
    const rowsToExport = filteredRows;
    exportCsv(
      `techmanjari-${edition}-marksheet-${viewTab}.csv`,
      ["Rank", "Team", "Reg ID", "Location", "Category", "Department", "Judges", "Looks /10", "Tech Depth /10", "Communication /10", "Innovation /10", "Impact /10", "Total /50"],
      rowsToExport.map((r) => [
        r.rank,
        r.team.name,
        r.team.registration_id,
        r.locationCode ?? "Unassigned",
        categoryById(r.categoryId).short,
        r.department,
        r.submittedScores.length,
        r.looksAvg,
        r.techAvg,
        r.commAvg,
        r.innovAvg,
        r.impactAvg,
        r.totalAvg,
      ]),
    );
  };

  if (q.loading) return <LoadingScreen label="Calculating TechManjari marksheet…" />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title="Marksheet Portal"
          description={`TechManjari ${edition} · Ranked scores by category, department, and overall (averaged across submitted judges).`}
          crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Marksheet" }]}
          actions={
            <>
              <Button variant="outline" onClick={handleExportCsv} disabled={filteredRows.length === 0}>
                <Download /> Export Excel / CSV
              </Button>
              <Button variant="outline" onClick={() => window.print()} disabled={filteredRows.length === 0}>
                <Printer /> Export PDF
              </Button>
            </>
          }
        />

        {/* Overall + Per-Slot Judging Progress */}
        <Card className="mb-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold text-navy">Judging Progress · TechManjari {edition}</p>
              <p className="text-xs text-slate-500">
                Overall: <b>{overallJudged} of {baseRows.length}</b> teams have submitted judge scores
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {slotProgress.map((sp) => (
                <span
                  key={sp.code}
                  className={cn(
                    "rounded-full border px-2.5 py-1 font-mono text-xs font-semibold",
                    sp.judged === sp.total ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-700",
                  )}
                >
                  {sp.code}: {sp.judged} of {sp.total} judged
                </span>
              ))}
            </div>
          </div>
        </Card>

        {/* Filters */}
        <Card className="mb-6 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SearchInput value={search} onChange={setSearch} placeholder="Team, location, department…" className="sm:w-full" />
            <Select value={String(edition)} onChange={(e) => setEdition(Number(e.target.value) as EditionYear)} aria-label="Edition">
              {EDITIONS.map((yr) => <option key={yr} value={yr}>Edition {yr}</option>)}
            </Select>
            <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Category filter">
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select value={slotFilter} onChange={(e) => setSlotFilter(e.target.value)} aria-label="Slot filter">
              <option value="all">All Slots</option>
              {(data?.slots ?? []).map((s) => <option key={s.id} value={s.code}>{s.code}</option>)}
              <option value="UNASSIGNED">Unassigned</option>
            </Select>
            <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} aria-label="Department filter">
              <option value="all">All Departments</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
          </div>
        </Card>
      </div>

      {/* Print Header */}
      <div className="hidden print:block mb-4 border-b pb-3">
        <h1 className="text-2xl font-extrabold text-navy">TechManjari {edition} · Official Marksheet ({viewTab.toUpperCase()})</h1>
        <p className="text-xs text-slate-600">{filteredRows.length} teams · Generated on {new Date().toLocaleDateString()}</p>
      </div>

      <Tabs value={viewTab} onValueChange={(v) => setViewTab(v as "category" | "department" | "overall")}>
        <TabsList className="mb-4 print:hidden">
          <TabsTrigger value="overall"><Trophy className="h-4 w-4" /> Overall Ranking</TabsTrigger>
          <TabsTrigger value="category"><Award className="h-4 w-4" /> By Category</TabsTrigger>
          <TabsTrigger value="department"><Medal className="h-4 w-4" /> By Department</TabsTrigger>
        </TabsList>

        <TabsContent value="overall">
          {/* Top 3 Podium Cards */}
          {filteredRows.some((r) => r.submittedScores.length > 0) && (
            <div className="mb-6 grid gap-4 md:grid-cols-3">
              {filteredRows.slice(0, 3).map((r, i) => (
                <Card
                  key={r.team.id}
                  className={cn(
                    "p-5 border-2",
                    i === 0 ? "border-amber-400 bg-amber-50/40" : i === 1 ? "border-slate-300 bg-slate-50/60" : "border-orange-300 bg-orange-50/40",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className={cn("rounded-full px-3 py-0.5 text-xs font-extrabold", i === 0 ? "bg-amber-400 text-amber-950" : i === 1 ? "bg-slate-300 text-slate-800" : "bg-orange-300 text-orange-950")}>
                      #{i + 1} OVERALL
                    </span>
                    <LocationBadge location={r.locationCode} />
                  </div>
                  <p className="mt-3 text-lg font-extrabold text-navy">{r.team.name}</p>
                  <p className="text-xs text-slate-500">{categoryById(r.categoryId).short} · {r.department}</p>
                  <p className="mt-3 font-mono text-2xl font-extrabold text-royal">{r.totalAvg} <span className="text-sm font-normal text-slate-500">/ 50</span></p>
                </Card>
              ))}
            </div>
          )}
          <Card>
            <MarksheetTable rows={filteredRows} highlightTop3 onInspect={setInspectTeam} />
          </Card>
        </TabsContent>

        <TabsContent value="category" className="space-y-6">
          {categorySections.map((sec) => (
            <Card key={sec.category.id}>
              <CardHeader className="flex-row items-center justify-between space-y-0 border-b pb-3">
                <div className="flex items-center gap-2">
                  <CategoryBadge categoryId={sec.category.id} />
                  <CardTitle className="text-lg">{sec.category.name} Ranking ({sec.rows.length})</CardTitle>
                </div>
              </CardHeader>
              <MarksheetTable rows={sec.rows} onInspect={setInspectTeam} />
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="department" className="space-y-6">
          {departmentSections.length === 0 ? (
            <EmptyState icon={Award} title="No teams match filters" />
          ) : (
            departmentSections.map((sec) => (
              <Card key={sec.department}>
                <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b pb-3">
                  <div>
                    <CardTitle className="text-lg">{sec.department}</CardTitle>
                    <CardDescription>
                      {sec.rows.length} team(s) · Department Average: <b>{sec.avg}/50</b>
                      {sec.topper && <> · Topper: <b>{sec.topper.team.name}</b> ({sec.topper.totalAvg}/50)</>}
                    </CardDescription>
                  </div>
                </CardHeader>
                <MarksheetTable rows={sec.rows} onInspect={setInspectTeam} />
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Inspect & Unlock Scores Dialog */}
      <Dialog open={!!inspectTeam} onOpenChange={(o) => !o && setInspectTeam(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {inspectTeam?.team.name}
              <LocationBadge location={inspectTeam?.locationCode} />
            </DialogTitle>
            <DialogDescription>
              Judge breakdown ({inspectTeam?.allScores.length ?? 0} judge score record(s)). Unlock a submitted score to allow revisions.
            </DialogDescription>
          </DialogHeader>

          {inspectTeam && inspectTeam.allScores.length === 0 ? (
            <EmptyState icon={Award} title="No judge scores recorded yet" />
          ) : (
            <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1 scrollbar-thin">
              {inspectTeam?.allScores.map((s) => (
                <div key={s.id} className="rounded-xl border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-navy">{s.judge_name}</p>
                      <p className="text-xs text-slate-500">
                        Status: <b>{s.status}</b> {s.is_locked ? "(Locked)" : "(Unlocked / Draft)"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-extrabold text-royal">{Number(s.total_score)} / 50</span>
                      {s.is_locked && (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={unlockingId === s.id}
                          onClick={() => void handleUnlock(s.id)}
                        >
                          <Unlock className="h-3.5 w-3.5" /> Unlock
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-5">
                    {SCORE_CRITERIA.map((c) => (
                      <div key={c.key} className="rounded-lg bg-slate-50 p-2">
                        <p className="text-[10px] text-slate-500">{c.short}</p>
                        <p className="font-mono font-bold text-navy">{Number(s[c.key])}</p>
                      </div>
                    ))}
                  </div>
                  {s.remarks && <p className="mt-2 text-xs text-slate-600"><b>Remarks:</b> {s.remarks}</p>}
                </div>
              ))}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectTeam(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MarksheetTable({
  rows,
  highlightTop3 = false,
  onInspect,
}: {
  rows: RankedTeamRow[];
  highlightTop3?: boolean;
  onInspect: (r: RankedTeamRow) => void;
}) {
  if (rows.length === 0) {
    return <div className="p-6"><EmptyState icon={Award} title="No teams in this view" /></div>;
  }
  return (
    <Table>
      <THead>
        <TR>
          <TH>Rank</TH>
          <TH>Team</TH>
          <TH>Location</TH>
          <TH>Department</TH>
          <TH className="text-center">Looks</TH>
          <TH className="text-center">Tech</TH>
          <TH className="text-center">Comm</TH>
          <TH className="text-center">Innov</TH>
          <TH className="text-center">Impact</TH>
          <TH className="text-right">Total / 50</TH>
          <TH className="text-right print:hidden">Judges</TH>
        </TR>
      </THead>
      <TBody>
        {rows.map((r) => {
          const top = highlightTop3 && r.submittedScores.length > 0 && r.rank <= 3;
          return (
            <TR key={r.team.id} className={top ? "bg-amber-50/50" : undefined}>
              <TD className="font-mono font-bold text-navy">#{r.rank}</TD>
              <TD>
                <p className="font-semibold text-navy">{r.team.name}</p>
                <p className="text-xs text-slate-500">{categoryById(r.categoryId).short} · {r.team.registration_id}</p>
              </TD>
              <TD><LocationBadge location={r.locationCode} /></TD>
              <TD className="text-xs">{r.department}</TD>
              <TD className="text-center font-mono text-xs">{r.submittedScores.length ? r.looksAvg : "—"}</TD>
              <TD className="text-center font-mono text-xs">{r.submittedScores.length ? r.techAvg : "—"}</TD>
              <TD className="text-center font-mono text-xs">{r.submittedScores.length ? r.commAvg : "—"}</TD>
              <TD className="text-center font-mono text-xs">{r.submittedScores.length ? r.innovAvg : "—"}</TD>
              <TD className="text-center font-mono text-xs">{r.submittedScores.length ? r.impactAvg : "—"}</TD>
              <TD className="text-right font-mono font-extrabold text-royal">
                {r.submittedScores.length ? r.totalAvg : "—"}
              </TD>
              <TD className="text-right print:hidden">
                <Button size="sm" variant="outline" onClick={() => onInspect(r)}>
                  <Lock className="h-3.5 w-3.5" /> {r.allScores.length}
                </Button>
              </TD>
            </TR>
          );
        })}
      </TBody>
    </Table>
  );
}
