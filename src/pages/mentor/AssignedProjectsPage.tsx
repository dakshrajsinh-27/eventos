import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FolderKanban, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CardGridSkeleton, CategoryBadge, EmptyState, ErrorState, FilterChips, LocationBadge, PageHeader, Pagination, SearchInput, StatusBadge } from "@/components/common/misc";
import { fetchTeams, leaderOf } from "@/lib/queries";
import { useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { fmtDate } from "@/lib/utils";
import type { Team } from "@/types/database";

type F = "all" | "open" | "accepted";

/** mode="projects": project cards. mode="teams": team table. */
export default function AssignedProjectsPage({ mode }: { mode: "projects" | "teams" }) {
  const [f, setF] = useState<F>("all");
  const q = useQuery(fetchTeams);
  const filter = useMemo(() => (t: Team) => f === "all" || (f === "open" ? ["NOT_STARTED", "UNDER_REVIEW", "MODIFICATIONS_REQUESTED"].includes(t.project_status) : ["MENTOR_APPROVED", "FINAL_APPROVED"].includes(t.project_status)), [f]);
  const t = useTable(q.data, {
    searchKeys: [(x) => x.name, (x) => x.project?.title, (x) => leaderOf(x)?.student.full_name, (x) => x.registration_id],
    sorters: { name: (x) => x.name }, defaultSort: "name", defaultDir: "asc", filter, pageSize: mode === "projects" ? 9 : 10,
  });
  const title = mode === "projects" ? "Assigned Projects" : "Assigned Teams";

  return (
    <div>
      <PageHeader title={title} description="Only teams assigned to you are visible." crumbs={[{ label: "Dashboard", to: "/mentor" }, { label: title }]} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterChips value={f} onChange={(v) => { setF(v); t.resetPage(); }} options={[{ value: "all", label: "All" }, { value: "open", label: "In review" }, { value: "accepted", label: "Accepted" }]} />
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Team, project, leader…" />
      </div>
      {q.loading ? <CardGridSkeleton /> : q.error ? <ErrorState message={q.error} onRetry={q.reload} /> : t.total === 0 ? (
        <EmptyState icon={mode === "projects" ? FolderKanban : Users} title="Nothing here yet" description="When the TPO assigns teams to you they appear here." />
      ) : mode === "projects" ? (
        <>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {t.rows.map((team) => {
              const l = leaderOf(team)?.student;
              return (
                <Card key={team.id} className="flex flex-col p-5 transition-all hover:shadow-lift">
                  <div className="flex items-center justify-between gap-2">{team.project && <CategoryBadge categoryId={team.project.category_id} />}<StatusBadge status={team.project_status} /></div>
                  <h3 className="mt-3 font-bold text-navy">{team.project?.title}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-500">{team.project?.abstract}</p>
                  <p className="mt-2 line-clamp-2 text-xs text-teal-700"><b>Uniqueness:</b> {team.project?.uniqueness}</p>
                  <dl className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                    <div><dt className="text-slate-400">Team</dt><dd className="font-semibold text-slate-700">{team.name}</dd></div>
                    <div><dt className="text-slate-400">Venue Slot</dt><dd><LocationBadge location={team.slot_position?.location_code} /></dd></div>
                    <div><dt className="text-slate-400">Leader</dt><dd className="font-semibold text-slate-700">{l?.full_name}</dd></div>
                    <div><dt className="text-slate-400">Members</dt><dd className="font-semibold text-slate-700">{team.members?.length}</dd></div>
                  </dl>
                  <Button asChild className="mt-4"><Link to={`/mentor/projects/${team.id}`}>Open project <ArrowRight /></Link></Button>
                </Card>
              );
            })}
          </div>
          <div className="mt-6 rounded-xl border bg-white"><Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} /></div>
        </>
      ) : (
        <Card>
          <Table>
            <THead><TR><TH>Team Name</TH><TH>Team Leader</TH><TH>Leader Contact</TH><TH>Members</TH><TH>Department</TH><TH>Registered</TH><TH>Project Status</TH><TH /></TR></THead>
            <TBody>
              {t.rows.map((team) => {
                const l = leaderOf(team)?.student;
                return (
                  <TR key={team.id}>
                    <TD><p className="font-semibold text-slate-900">{team.name}</p><div className="mt-0.5 flex items-center gap-1.5"><span className="font-mono text-[11px] text-slate-400">{team.registration_id}</span><LocationBadge location={team.slot_position?.location_code} /></div></TD>
                    <TD>{l?.full_name}</TD>
                    <TD><p>{l?.email}</p><p className="text-xs text-slate-500">{l?.contact_number}</p></TD>
                    <TD>{team.members?.map((m) => m.student.full_name).join(", ")}</TD>
                    <TD>{l?.department}</TD>
                    <TD className="whitespace-nowrap">{fmtDate(team.submitted_at)}</TD>
                    <TD><StatusBadge status={team.project_status} /></TD>
                    <TD><Button asChild size="sm" variant="outline"><Link to={`/mentor/projects/${team.id}`}>Details</Link></Button></TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
          <Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} />
        </Card>
      )}
    </div>
  );
}
