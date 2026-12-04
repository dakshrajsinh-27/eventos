import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { History } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, FilterChips, PageHeader, Pagination, SearchInput, SortTH, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { fmtDate } from "@/lib/utils";
import type { ProjectReview } from "@/types/database";

type Row = ProjectReview & { team: { name: string; project: { title: string } | null } | null };

export default function ReviewHistoryPage() {
  const [f, setF] = useState("ALL");
  const q = useQuery(async () => unwrap(await supabase.from("project_reviews").select("*, team:teams(name, project:project_ideas(title))").order("created_at", { ascending: false })) as Row[]);
  const filter = useMemo(() => (r: Row) => f === "ALL" || r.decision === f, [f]);
  const t = useTable(q.data, {
    searchKeys: [(r) => r.team?.name, (r) => r.team?.project?.title, (r) => r.comments],
    sorters: { date: (r) => r.created_at, team: (r) => r.team?.name }, defaultSort: "date", filter,
  });
  return (
    <div>
      <PageHeader title="Review History" description="Every review you've submitted, with feedback and improvement status." crumbs={[{ label: "Dashboard", to: "/mentor" }, { label: "Review History" }]} />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterChips value={f} onChange={(v) => { setF(v); t.resetPage(); }} options={[{ value: "ALL", label: "All" }, { value: "CONTINUE", label: "Continue" }, { value: "MODIFICATIONS_REQUESTED", label: "Modifications" }, { value: "ACCEPTED", label: "Accepted" }]} />
          <SearchInput value={t.search} onChange={t.setSearch} placeholder="Team, project, comment…" />
        </div>
        {q.loading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : t.total === 0 ? (
          <div className="p-5"><EmptyState icon={History} title="No reviews yet" /></div>
        ) : (
          <>
            <Table>
              <THead><TR><SortTH label="Date" k="date" {...t} onSort={t.toggleSort} /><SortTH label="Team" k="team" {...t} onSort={t.toggleSort} /><TH>Decision</TH><TH>Feedback</TH><TH>Improvements</TH><TH>Improvement Status</TH></TR></THead>
              <TBody>
                {t.rows.map((r) => (
                  <TR key={r.id}>
                    <TD className="whitespace-nowrap">{fmtDate(r.review_date)}</TD>
                    <TD><Link to={`/mentor/projects/${r.team_id}`} className="font-semibold text-slate-900 hover:text-royal">{r.team?.name}</Link><p className="line-clamp-1 text-xs text-slate-500">{r.team?.project?.title}</p></TD>
                    <TD><StatusBadge status={r.decision} /></TD>
                    <TD className="max-w-xs"><p className="line-clamp-2">{r.comments}</p></TD>
                    <TD className="max-w-xs"><p className="line-clamp-2">{r.required_improvements ?? "—"}</p></TD>
                    <TD><StatusBadge status={r.improvement_status} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
