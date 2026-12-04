import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { UserCog, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, FilterChips, PageHeader, Pagination, SearchInput, SortTH, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { AssignMentorDialog } from "./AssignMentorDialog";
import { activeAssignment, activeMentor, fetchTeams, leaderOf } from "@/lib/queries";
import { useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { fmtDate } from "@/lib/utils";
import type { Team } from "@/types/database";

type F = "unassigned" | "assigned" | "all";

export default function AssignMentorsPage() {
  const [f, setF] = useState<F>("unassigned");
  const [target, setTarget] = useState<Team | null>(null);
  const q = useQuery(async () => (await fetchTeams()).filter((t) => t.registration_status === "APPROVED"));
  const filter = useMemo(() => (t: Team) => f === "all" || (f === "assigned" ? !!activeMentor(t) : !activeMentor(t)), [f]);
  const t = useTable(q.data, {
    searchKeys: [(x) => x.name, (x) => x.project?.title, (x) => activeMentor(x)?.full_name, (x) => leaderOf(x)?.student.department],
    sorters: { name: (x) => x.name, mentor: (x) => activeMentor(x)?.full_name, date: (x) => activeAssignment(x)?.assigned_at ?? "" },
    defaultSort: "name", defaultDir: "asc", filter,
  });
  const count = (v: F) => (q.data ?? []).filter((x) => v === "all" || (v === "assigned" ? !!activeMentor(x) : !activeMentor(x))).length;

  return (
    <div>
      <PageHeader title="Assign Mentors" description="Assign one mentor to each approved team. New mentors receive an activation email."
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Assign Mentors" }]} />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterChips value={f} onChange={(v) => { setF(v); t.resetPage(); }} options={[
            { value: "unassigned", label: "Needs mentor", count: count("unassigned") },
            { value: "assigned", label: "Assigned", count: count("assigned") },
            { value: "all", label: "All approved", count: count("all") },
          ]} />
          <SearchInput value={t.search} onChange={t.setSearch} placeholder="Team, project, mentor…" />
        </div>
        {q.loading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : t.total === 0 ? (
          <div className="p-5"><EmptyState icon={Users} title={f === "unassigned" ? "Every approved team has a mentor" : "No teams here"} description="Only teams with an approved registration can be assigned a mentor." /></div>
        ) : (
          <>
            <Table>
              <THead><TR>
                <SortTH label="Team Name" k="name" {...t} onSort={t.toggleSort} />
                <TH>Project Title</TH><TH>Department</TH>
                <SortTH label="Assigned Mentor" k="mentor" {...t} onSort={t.toggleSort} />
                <SortTH label="Assignment Date" k="date" {...t} onSort={t.toggleSort} />
                <TH>Assignment Status</TH><TH className="text-right">Action</TH>
              </TR></THead>
              <TBody>
                {t.rows.map((team) => {
                  const m = activeMentor(team);
                  const closed = ["FINAL_APPROVED", "REJECTED"].includes(team.project_status);
                  return (
                    <TR key={team.id}>
                      <TD><Link to={`/tpo/teams/${team.id}`} className="font-semibold text-slate-900 hover:text-royal">{team.name}</Link></TD>
                      <TD className="max-w-[240px]"><p className="line-clamp-2">{team.project?.title}</p></TD>
                      <TD>{leaderOf(team)?.student.department}</TD>
                      <TD>{m ? <><p className="font-medium">{m.full_name}</p><p className="text-xs text-slate-500">{m.specialization}</p></> : <span className="text-slate-400">Not assigned</span>}</TD>
                      <TD className="whitespace-nowrap">{fmtDate(activeAssignment(team)?.assigned_at)}</TD>
                      <TD>{m ? <StatusBadge status={m.account_status === "ACTIVE" ? "ACTIVE" : "INVITED"} /> : <StatusBadge status="PENDING" />}</TD>
                      <TD className="text-right">
                        <Button size="sm" variant={m ? "outline" : "default"} disabled={closed} onClick={() => setTarget(team)}><UserCog /> {m ? "Reassign" : "Assign"}</Button>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
            <Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} />
          </>
        )}
      </Card>
      <AssignMentorDialog team={target} onClose={() => setTarget(null)} onDone={() => void q.reload()} />
    </div>
  );
}
