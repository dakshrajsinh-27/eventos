import { useMemo, useState } from "react";
import { AlertTriangle, BellRing, Camera, CheckCircle2, Clock, Layers } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CategoryBadge, EmptyState, ErrorState, LoadingScreen, LocationBadge, PageHeader, Pagination, SearchInput } from "@/components/common/misc";
import { useEdition } from "@/contexts/EditionContext";
import { CATEGORIES, FEST_DAYS } from "@/lib/constants";
import { rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { cn, fmtDate, timeAgo } from "@/lib/utils";
import type { DailyUpload } from "@/types/database";

interface BoardTeam {
  id: string;
  name: string;
  registration_id: string;
  project_title: string;
  category_id: number;
  slot_code: string | null;
  location_code: string | null;
  mentor_name: string | null;
}

interface CellCount {
  team_id: string;
  day_number: number;
  count: number;
}

interface BoardData {
  teams: BoardTeam[];
  cell_counts?: CellCount[];
  uploads: DailyUpload[];
  total_uploads?: number;
  page?: number;
  pages?: number;
}

export default function TpoDailyUploadsPage() {
  const { edition } = useEdition();

  // Filters & Server Pagination
  const [dayFilter, setDayFilter] = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [slotFilter, setSlotFilter] = useState("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [feedPage, setFeedPage] = useState(1);

  // Grid controls
  const [activeFestDay, setActiveFestDay] = useState<number>(2);
  const [groupBySlot, setGroupBySlot] = useState<boolean>(false);
  const [lightbox, setLightbox] = useState<DailyUpload | null>(null);

  const q = useQuery(
    () =>
      rpc<BoardData>("get_daily_uploads_board", {
        p_edition: edition,
        p_page: feedPage,
        p_page_size: 24,
        p_day: dayFilter,
        p_category: catFilter,
        p_slot: slotFilter,
        p_team: teamFilter,
        p_search: search,
      }),
    [edition, feedPage, dayFilter, catFilter, slotFilter, teamFilter, search],
  );

  const teams = q.data?.teams ?? [];
  const uploads = q.data?.uploads ?? [];
  const totalUploads = q.data?.total_uploads ?? uploads.length;
  const pages = q.data?.pages ?? 1;

  const uniqueSlots = useMemo(() => {
    const s = new Set<string>();
    teams.forEach((t) => { if (t.slot_code) s.add(t.slot_code); });
    return [...s].sort();
  }, [teams]);

  const countMap = useMemo(() => {
    const m = new Map<string, number>();
    if (q.data?.cell_counts) {
      q.data.cell_counts.forEach((c) => m.set(`${c.team_id}-${c.day_number}`, c.count));
    } else {
      uploads.forEach((u) => {
        const k = `${u.team_id}-${u.day_number}`;
        m.set(k, (m.get(k) ?? 0) + 1);
      });
    }
    return m;
  }, [q.data?.cell_counts, uploads]);

  const filteredTeams = useMemo(() => {
    const s = search.trim().toLowerCase();
    return teams.filter((t) => {
      if (catFilter !== "all" && t.category_id !== Number(catFilter)) return false;
      if (slotFilter !== "all" && (t.slot_code ?? "UNASSIGNED") !== slotFilter) return false;
      if (teamFilter !== "all" && t.id !== teamFilter) return false;
      if (s && !`${t.name} ${t.registration_id} ${t.location_code ?? ""} ${t.mentor_name ?? ""}`.toLowerCase().includes(s)) return false;
      return true;
    });
  }, [teams, catFilter, slotFilter, teamFilter, search]);

  const missedTeamsCount = useMemo(() => {
    return filteredTeams.filter((t) =>
      FEST_DAYS.some((d) => d.day <= activeFestDay && (countMap.get(`${t.id}-${d.day}`) ?? 0) === 0),
    ).length;
  }, [filteredTeams, activeFestDay, countMap]);

  const groupedTeams = useMemo(() => {
    const map = new Map<string, BoardTeam[]>();
    filteredTeams.forEach((t) => {
      const key = t.slot_code ?? "Unassigned";
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredTeams]);

  if (q.loading && !q.data) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;

  return (
    <div>
      <PageHeader
        title="Daily Progress & Upload Monitor"
        description={`TechManjari ${edition} · Live team-to-mentor image feed (paginated) and Day 1–4 completion grid across all teams.`}
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Daily Uploads" }]}
      />

      {/* Shared Filters */}
      <Card className="mb-6 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setFeedPage(1); }} placeholder="Search team, slot, mentor…" className="sm:w-full" />
          <Select value={dayFilter} onChange={(e) => { setDayFilter(e.target.value); setFeedPage(1); }} aria-label="Filter by day">
            <option value="all">All Days (Day 1–4)</option>
            {FEST_DAYS.map((d) => <option key={d.day} value={d.day}>{d.full}</option>)}
          </Select>
          <Select value={catFilter} onChange={(e) => { setCatFilter(e.target.value); setFeedPage(1); }} aria-label="Filter by category">
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={slotFilter} onChange={(e) => { setSlotFilter(e.target.value); setFeedPage(1); }} aria-label="Filter by slot">
            <option value="all">All Slots</option>
            {uniqueSlots.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
            <option value="UNASSIGNED">Unassigned</option>
          </Select>
          <Select value={teamFilter} onChange={(e) => { setTeamFilter(e.target.value); setFeedPage(1); }} aria-label="Filter by team">
            <option value="all">All Teams</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </div>
      </Card>

      <Tabs defaultValue="grid">
        <TabsList className="mb-4">
          <TabsTrigger value="grid"><Layers className="h-4 w-4" /> Day × Team Status Grid ({filteredTeams.length})</TabsTrigger>
          <TabsTrigger value="feed"><BellRing className="h-4 w-4" /> Live Upload Feed ({totalUploads})</TabsTrigger>
        </TabsList>

        <TabsContent value="grid">
          <Card>
            <CardHeader className="flex flex-col gap-3 border-b sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Day × Team Completion Matrix</CardTitle>
                <CardDescription>
                  {missedTeamsCount > 0 ? (
                    <span className="font-medium text-red-600">
                      <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                      {missedTeamsCount} team(s) missed at least one upload up to Day {activeFestDay}.
                    </span>
                  ) : "All visible teams are up to date."}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-medium text-slate-500" htmlFor="fest-day-chk">Check missed up to:</label>
                <Select id="fest-day-chk" value={String(activeFestDay)} onChange={(e) => setActiveFestDay(Number(e.target.value))} className="w-28">
                  {FEST_DAYS.map((d) => <option key={d.day} value={d.day}>{d.label}</option>)}
                </Select>
                <button
                  type="button"
                  onClick={() => setGroupBySlot((v) => !v)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
                    groupBySlot ? "border-navy bg-navy text-white" : "bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  {groupBySlot ? "Grouped by Slot ✓" : "Group by Slot"}
                </button>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              {filteredTeams.length === 0 ? (
                <div className="p-6"><EmptyState icon={Camera} title="No teams match filters" /></div>
              ) : groupBySlot ? (
                <div className="divide-y">
                  {groupedTeams.map(([slotCode, slotTeams]) => {
                    const slotMissed = slotTeams.filter((t) =>
                      FEST_DAYS.some((d) => d.day <= activeFestDay && (countMap.get(`${t.id}-${d.day}`) ?? 0) === 0),
                    ).length;
                    return (
                      <div key={slotCode} className="p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="rounded-lg bg-navy px-2.5 py-1 font-mono text-xs font-bold text-white">{slotCode}</span>
                            <span className="text-xs text-slate-500">{slotTeams.length} team(s)</span>
                          </div>
                          {slotMissed > 0 && (
                            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                              {slotMissed} pending/missed
                            </span>
                          )}
                        </div>
                        <TeamGridTable teams={slotTeams} countMap={countMap} activeFestDay={activeFestDay} />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <TeamGridTable teams={filteredTeams} countMap={countMap} activeFestDay={activeFestDay} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="feed">
          <Card>
            <CardHeader>
              <CardTitle>Live Upload Notifications</CardTitle>
              <CardDescription>Real-time paginated stream of daily project uploads from teams to their mentors.</CardDescription>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {uploads.length === 0 ? (
                <div className="p-6"><EmptyState icon={Camera} title="No uploads match your filters" /></div>
              ) : (
                uploads.map((u) => (
                  <div key={u.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                    <button type="button" onClick={() => setLightbox(u)} className="shrink-0 overflow-hidden rounded-lg border bg-slate-100">
                      <img src={u.image_data} alt={u.caption ?? u.team_name} loading="lazy" className="h-20 w-32 object-cover" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-royal-50 px-2 py-0.5 text-xs font-bold text-royal">Day {u.day_number}</span>
                        {u.category_id && <CategoryBadge categoryId={u.category_id} />}
                        <LocationBadge location={u.location_code} />
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-navy">
                        Team {u.team_name} {u.location_code ? `(${u.location_code})` : ""} uploaded Day {u.day_number} image
                        {u.mentor_name ? ` to Mentor ${u.mentor_name}` : ""}
                      </p>
                      {u.caption && <p className="mt-0.5 text-xs text-slate-600">{u.caption}</p>}
                    </div>
                    <div className="shrink-0 text-right text-xs text-slate-400">
                      <p>{fmtDate(u.created_at, "dd MMM, hh:mm a")}</p>
                      <p>{timeAgo(u.created_at)}</p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
            {totalUploads > 0 && <Pagination page={feedPage} pages={pages} total={totalUploads} onPage={setFeedPage} />}
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{lightbox?.team_name} ({lightbox?.location_code ?? "Unassigned"}) · Day {lightbox?.day_number}</DialogTitle>
          </DialogHeader>
          {lightbox && (
            <div>
              <img src={lightbox.image_data} alt={lightbox.caption ?? "Upload"} className="max-h-[70vh] w-full rounded-lg bg-slate-950 object-contain" />
              {lightbox.caption && <p className="mt-3 text-sm text-slate-700">{lightbox.caption}</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TeamGridTable({ teams, countMap, activeFestDay }: { teams: BoardTeam[]; countMap: Map<string, number>; activeFestDay: number }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b bg-slate-50/70 text-left text-xs uppercase text-slate-500">
          <th className="px-4 py-2.5">Team</th>
          <th className="px-3 py-2.5">Location</th>
          <th className="px-3 py-2.5">Category</th>
          <th className="px-3 py-2.5">Mentor</th>
          {FEST_DAYS.map((d) => <th key={d.day} className="px-3 py-2.5 text-center">{d.label}</th>)}
        </tr>
      </thead>
      <tbody className="divide-y">
        {teams.map((t) => {
          const missedAny = FEST_DAYS.some((d) => d.day <= activeFestDay && (countMap.get(`${t.id}-${d.day}`) ?? 0) === 0);
          return (
            <tr key={t.id} className={missedAny ? "bg-red-50/40" : ""}>
              <td className="px-4 py-2.5">
                <p className="font-semibold text-navy">{t.name}</p>
                <p className="font-mono text-[11px] text-slate-400">{t.registration_id}</p>
              </td>
              <td className="px-3 py-2.5"><LocationBadge location={t.location_code} /></td>
              <td className="px-3 py-2.5"><CategoryBadge categoryId={t.category_id} /></td>
              <td className="px-3 py-2.5 text-xs text-slate-600">{t.mentor_name ?? "—"}</td>
              {FEST_DAYS.map((d) => {
                const cnt = countMap.get(`${t.id}-${d.day}`) ?? 0;
                const missed = cnt === 0 && d.day <= activeFestDay;
                return (
                  <td key={d.day} className="px-3 py-2.5 text-center">
                    {cnt > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> Uploaded ({cnt})
                      </span>
                    ) : missed ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                        <AlertTriangle className="h-3 w-3" /> Missed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-500">
                        <Clock className="h-3 w-3" /> Pending
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
