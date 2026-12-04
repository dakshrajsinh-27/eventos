import { useMemo, useState } from "react";
import { Camera, CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { EmptyState, ErrorState, FilterChips, LoadingScreen, LocationBadge, PageHeader, Pagination } from "@/components/common/misc";
import { FEST_DAYS } from "@/lib/constants";
import { rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { fmtDate } from "@/lib/utils";
import type { DailyUpload } from "@/types/database";

interface BoardTeam {
  id: string;
  name: string;
  registration_id: string;
  project_title: string;
  location_code: string | null;
}

interface CellCount {
  team_id: string;
  day_number: number;
  count: number;
}

interface BoardData {
  uploads: DailyUpload[];
  teams: BoardTeam[];
  cell_counts?: CellCount[];
  total_uploads?: number;
  page?: number;
  pages?: number;
}

export default function MentorDailyUploadsPage() {
  const [dayFilter, setDayFilter] = useState<string>("all");
  const [teamFilter, setTeamFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [lightbox, setLightbox] = useState<DailyUpload | null>(null);

  const q = useQuery(
    () =>
      rpc<BoardData>("get_daily_uploads_board", {
        p_edition: 2027,
        p_page: page,
        p_page_size: 24,
        p_day: dayFilter,
        p_team: teamFilter,
      }),
    [page, dayFilter, teamFilter],
  );

  const teams = q.data?.teams ?? [];
  const uploads = q.data?.uploads ?? [];
  const totalUploads = q.data?.total_uploads ?? uploads.length;
  const pages = q.data?.pages ?? 1;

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

  const dayCounts = useMemo(() => {
    const m = new Map<number, number>();
    (q.data?.cell_counts ?? []).forEach((c) => m.set(c.day_number, (m.get(c.day_number) ?? 0) + c.count));
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    return { m, total };
  }, [q.data?.cell_counts]);

  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;

  return (
    <div>
      <PageHeader
        title="Team Daily Uploads"
        description="Day-wise project images uploaded by your assigned teams."
        crumbs={[{ label: "Dashboard", to: "/mentor" }, { label: "Daily Uploads" }]}
      />

      {teams.length > 0 && (
        <Card className="mb-6">
          <CardHeader><CardTitle className="text-base">Assigned Teams · Day 1 to Day 4 Checklist</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Team</th>
                  <th className="py-2 pr-4">Location</th>
                  {FEST_DAYS.map((d) => <th key={d.day} className="px-3 py-2 text-center">{d.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {teams.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-4 font-semibold text-navy">{t.name}</td>
                    <td className="py-2.5 pr-4"><LocationBadge location={t.location_code} /></td>
                    {FEST_DAYS.map((d) => {
                      const cnt = countMap.get(`${t.id}-${d.day}`) ?? 0;
                      return (
                        <td key={d.day} className="px-3 py-2.5 text-center">
                          {cnt > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> {cnt}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                              <Clock className="h-3 w-3" /> Pending
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterChips
          value={dayFilter}
          onChange={(v) => { setDayFilter(v); setPage(1); }}
          options={[
            { value: "all", label: "All Days", count: dayCounts.total },
            ...FEST_DAYS.map((d) => ({ value: String(d.day), label: d.label, count: dayCounts.m.get(d.day) ?? 0 })),
          ]}
        />
        <Select value={teamFilter} onChange={(e) => { setTeamFilter(e.target.value); setPage(1); }} className="sm:w-56" aria-label="Filter by team">
          <option value="all">All assigned teams</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name} {t.location_code ? `(${t.location_code})` : ""}</option>)}
        </Select>
      </div>

      {uploads.length === 0 ? (
        <EmptyState icon={Camera} title="No daily images yet" description="When your assigned teams upload Day 1–4 photos they appear here." />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {uploads.map((u) => (
              <Card key={u.id} className="overflow-hidden">
                <button type="button" onClick={() => setLightbox(u)} className="block w-full bg-slate-100">
                  <img src={u.image_data} alt={u.caption ?? u.team_name} loading="lazy" className="h-48 w-full object-cover transition-transform hover:scale-[1.02]" />
                </button>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-royal-50 px-2.5 py-0.5 text-xs font-bold text-royal">Day {u.day_number}</span>
                    <LocationBadge location={u.location_code} />
                  </div>
                  <p className="mt-2 font-bold text-navy">{u.team_name}</p>
                  <p className="mt-1 text-sm text-slate-600">{u.caption || "No caption provided"}</p>
                  <p className="mt-2 text-xs text-slate-400">{fmtDate(u.created_at, "dd MMM yyyy, hh:mm a")}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          {pages > 1 && (
            <div className="mt-4 rounded-xl border bg-white">
              <Pagination page={page} pages={pages} total={totalUploads} onPage={setPage} />
            </div>
          )}
        </>
      )}

      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{lightbox?.team_name} · Day {lightbox?.day_number}</DialogTitle>
          </DialogHeader>
          {lightbox && (
            <div>
              <img src={lightbox.image_data} alt={lightbox.caption ?? "Upload"} className="max-h-[70vh] w-full rounded-lg bg-slate-950 object-contain" />
              <p className="mt-3 text-sm text-slate-700">{lightbox.caption || "No caption"}</p>
              <p className="mt-1 text-xs text-slate-400">{fmtDate(lightbox.created_at, "dd MMM yyyy, hh:mm a")}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
