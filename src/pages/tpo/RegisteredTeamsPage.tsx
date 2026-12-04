import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Eye, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, FilterChips, LocationBadge, PageHeader, Pagination, SearchInput, SortTH, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { ConfirmDialog, type ConfirmOptions } from "@/components/common/ConfirmDialog";
import { useEdition } from "@/contexts/EditionContext";
import { CATEGORIES } from "@/lib/constants";
import { fetchTeams, leaderOf } from "@/lib/queries";
import { flushEmails, rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { fmtDate } from "@/lib/utils";
import type { Team } from "@/types/database";

type StatusFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED";

export function registrationActions(team: Team, setConfirm: (o: ConfirmOptions) => void, done: () => void) {
  return {
    approve: () => setConfirm({
      title: `Approve ${team.name}?`, description: "The team leader will be notified and the team becomes eligible for mentor assignment.",
      confirmLabel: "Approve registration", variant: "teal", successMessage: "Registration approved",
      onConfirm: async () => { await rpc("tpo_set_registration_status", { p_team: team.id, p_status: "APPROVED", p_note: null }); flushEmails(); done(); },
    }),
    reject: () => setConfirm({
      title: `Reject ${team.name}?`, description: "The team leader will be notified with your reason.",
      confirmLabel: "Reject registration", variant: "destructive", successMessage: "Registration rejected",
      note: { label: "Reason for rejection", required: true, placeholder: "e.g. Incomplete member details" },
      onConfirm: async (note) => { await rpc("tpo_set_registration_status", { p_team: team.id, p_status: "REJECTED", p_note: note }); flushEmails(); done(); },
    }),
  };
}

export default function RegisteredTeamsPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") as StatusFilter) || "ALL";
  const [cat, setCat] = useState("all");
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const { edition } = useEdition();
  const q = useQuery(() => fetchTeams(edition), [edition]);

  const filter = useMemo(() => (t: Team) => (status === "ALL" || t.registration_status === status) && (cat === "all" || t.project?.category_id === Number(cat)), [status, cat]);
  const t = useTable(q.data, {
    searchKeys: [(x) => x.name, (x) => x.registration_id, (x) => x.project?.title, (x) => leaderOf(x)?.student.full_name, (x) => leaderOf(x)?.student.department],
    sorters: { name: (x) => x.name, date: (x) => x.submitted_at, members: (x) => x.members?.length ?? 0, project: (x) => x.project?.title, status: (x) => x.registration_status },
    defaultSort: "date", filter,
  });
  const count = (s: StatusFilter) => (q.data ?? []).filter((x) => s === "ALL" || x.registration_status === s).length;

  return (
    <div>
      <PageHeader title="Registered Teams" description="Review and approve student team registrations." crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Registered Teams" }]} />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 xl:flex-row xl:items-center xl:justify-between">
          <FilterChips value={status} onChange={(v) => { setParams(v === "ALL" ? {} : { status: v }); t.resetPage(); }}
            options={(["ALL", "PENDING", "APPROVED", "REJECTED"] as StatusFilter[]).map((s) => ({ value: s, label: s === "ALL" ? "All" : s[0] + s.slice(1).toLowerCase(), count: count(s) }))} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput value={t.search} onChange={t.setSearch} placeholder="Team, ID, project, leader…" />
            <Select value={cat} onChange={(e) => { setCat(e.target.value); t.resetPage(); }} className="sm:w-44" aria-label="Category filter">
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
        </div>
        {q.loading ? <TableSkeleton cols={7} /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : t.total === 0 ? (
          <div className="p-5"><EmptyState icon={Users} title="No teams found" description="Teams appear here as soon as students register." /></div>
        ) : (
          <>
            <Table>
              <THead><TR>
                <SortTH label="Team Name" k="name" {...t} onSort={t.toggleSort} />
                <SortTH label="Selected Project" k="project" {...t} onSort={t.toggleSort} />
                <TH>Team Leader</TH>
                <SortTH label="Members" k="members" {...t} onSort={t.toggleSort} />
                <TH>Branch</TH><TH>Department</TH><TH>Sem</TH>
                <SortTH label="Registered" k="date" {...t} onSort={t.toggleSort} />
                <SortTH label="Status" k="status" {...t} onSort={t.toggleSort} />
                <TH className="text-right">Actions</TH>
              </TR></THead>
              <TBody>
                {t.rows.map((team) => {
                  const l = leaderOf(team)?.student;
                  const a = registrationActions(team, setConfirm, () => void q.reload());
                  return (
                    <TR key={team.id}>
                      <TD><Link to={`/tpo/teams/${team.id}`} className="font-semibold text-slate-900 hover:text-royal">{team.name}</Link><div className="mt-0.5 flex items-center gap-1.5"><span className="font-mono text-[11px] text-slate-400">{team.registration_id}</span><LocationBadge location={team.slot_position?.location_code} /></div></TD>
                      <TD className="max-w-[220px]"><p className="line-clamp-2">{team.project?.title}</p></TD>
                      <TD className="whitespace-nowrap">{l?.full_name}</TD>
                      <TD>{team.members?.length}/{team.max_members}</TD>
                      <TD>{l?.branch}</TD>
                      <TD>{l?.department}</TD>
                      <TD>{l?.semester}</TD>
                      <TD className="whitespace-nowrap">{fmtDate(team.submitted_at)}</TD>
                      <TD><StatusBadge status={team.registration_status} /></TD>
                      <TD>
                        <div className="flex justify-end gap-1">
                          {team.registration_status === "PENDING" && (
                            <>
                              <Button size="icon" variant="ghost" className="text-emerald-600 hover:bg-emerald-50" onClick={a.approve} aria-label="Approve"><Check /></Button>
                              <Button size="icon" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={a.reject} aria-label="Reject"><X /></Button>
                            </>
                          )}
                          <Button asChild size="sm" variant="outline"><Link to={`/tpo/teams/${team.id}`}><Eye /> View</Link></Button>
                        </div>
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
      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
