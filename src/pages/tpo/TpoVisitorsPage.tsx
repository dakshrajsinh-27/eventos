import { useState } from "react";
import { toast } from "sonner";
import { Building2, Download, FileDown, GraduationCap, Ticket, User, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, PageHeader, Pagination, SearchInput, StatCard, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { useEdition } from "@/contexts/EditionContext";
import { downloadEidPdf, downloadEidPng, exportCsv } from "@/lib/eidCard";
import { rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { errorMessage, fmtDate } from "@/lib/utils";
import type { Visitor } from "@/types/database";

interface VisitorsQueryPayload {
  rows: Visitor[];
  total: number;
  page: number;
  pages: number;
  stats: {
    total: number;
    tech_count: number;
    school_count: number;
    school_students: number;
    general_count: number;
    total_with_students?: number;
  };
}

export default function TpoVisitorsPage() {
  const { edition } = useEdition();
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const q = useQuery(
    () =>
      rpc<VisitorsQueryPayload>("tpo_visitors_query", {
        p_edition: edition,
        p_page: page,
        p_page_size: 25,
        p_type: typeFilter,
        p_search: search,
      }),
    [edition, page, typeFilter, search],
  );

  const rows = q.data?.rows ?? [];
  const total = q.data?.total ?? 0;
  const pages = q.data?.pages ?? 1;
  const stats = q.data?.stats;

  const handleExport = async () => {
    setExporting(true);
    try {
      const allRows: Visitor[] = [];
      const chunkSize = 2000;
      for (let offset = 0; ; offset += chunkSize) {
        const chunk = await rpc<Visitor[]>("tpo_visitors_export_chunk", {
          p_edition: edition,
          p_offset: offset,
          p_limit: chunkSize,
          p_type: typeFilter,
          p_search: search,
        });
        allRows.push(...chunk);
        if (chunk.length < chunkSize) break;
      }

      exportCsv(
        `techmanjari-${edition}-visitors.csv`,
        ["Visitor ID", "Edition", "Type", "Sub-Type", "Name", "Organization / School", "Students", "Email", "Mobile", "Registered"],
        allRows.map((v) => [
          v.visitor_code,
          v.edition_year,
          v.visitor_type,
          v.expert_subtype ?? "",
          v.full_name,
          v.organization ?? "",
          v.student_count ?? "",
          v.email ?? "",
          v.mobile,
          fmtDate(v.created_at),
        ]),
      );
      toast.success(`Exported ${allRows.length} visitor record(s)`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Visitor Registry & e-IDs"
        description={`TechManjari ${edition} · View, search and export registered Expert and General visitors (server-paginated for 20k+ scale).`}
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Visitors" }]}
        actions={
          <Button variant="outline" loading={exporting} onClick={() => void handleExport()} disabled={total === 0}>
            <Download /> Export CSV / Excel ({total})
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Visitors (incl. Students)" value={stats?.total_with_students ?? stats?.total} hint={`${stats?.total ?? 0} passes · ${stats?.school_students ?? 0} students`} icon={Ticket} tone="royal" loading={q.loading && !q.data} />
        <StatCard label="Technical Experts" value={stats?.tech_count} icon={Building2} tone="violet" loading={q.loading && !q.data} />
        <StatCard label="School Experts" value={stats?.school_count} hint={`${stats?.school_students ?? 0} accompanying students`} icon={GraduationCap} tone="amber" loading={q.loading && !q.data} />
        <StatCard label="General Visitors" value={stats?.general_count} icon={Users} tone="teal" loading={q.loading && !q.data} />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Visitor ID, name, org, mobile…" />
          <Select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="sm:w-56" aria-label="Filter by visitor type">
            <option value="all">All Visitor Types</option>
            <option value="EXPERT_TECH">Technical Experts</option>
            <option value="EXPERT_SCHOOL">School Experts</option>
            <option value="GENERAL">General Visitors</option>
          </Select>
        </div>

        {q.loading && !q.data ? <TableSkeleton cols={7} /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : total === 0 ? (
          <div className="p-5"><EmptyState icon={User} title="No visitors found" description="Visitors can register on /visitor-register without logging in." /></div>
        ) : (
          <>
            <Table>
              <THead>
                <TR>
                  <TH>Visitor ID</TH>
                  <TH>Name</TH>
                  <TH>Badge</TH>
                  <TH>Organization / School</TH>
                  <TH>Students</TH>
                  <TH>Contact</TH>
                  <TH>Registered</TH>
                  <TH className="text-right">e-ID Card</TH>
                </TR>
              </THead>
              <TBody>
                {rows.map((v) => (
                  <TR key={v.id}>
                    <TD className="font-mono text-xs font-bold text-navy">{v.visitor_code}</TD>
                    <TD className="font-semibold text-slate-900">{v.full_name}</TD>
                    <TD>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={v.visitor_type} />
                        {v.expert_subtype && <span className="text-[11px] text-slate-500">{v.expert_subtype}</span>}
                      </div>
                    </TD>
                    <TD>{v.organization || "—"}</TD>
                    <TD>{v.student_count ?? "—"}</TD>
                    <TD>
                      <p>{v.mobile}</p>
                      {v.email && <p className="text-xs text-slate-500">{v.email}</p>}
                    </TD>
                    <TD className="whitespace-nowrap text-xs">{fmtDate(v.created_at)}</TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => void downloadEidPng(v)}><Download /> PNG</Button>
                        <Button size="sm" variant="outline" onClick={() => void downloadEidPdf(v)}><FileDown /> PDF</Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={page} pages={pages} total={total} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
