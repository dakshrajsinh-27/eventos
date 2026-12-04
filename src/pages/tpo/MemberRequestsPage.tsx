import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ClipboardList, Eye, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, FilterChips, InfoRow, PageHeader, Pagination, SearchInput, SortTH, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { ConfirmDialog, type ConfirmOptions } from "@/components/common/ConfirmDialog";
import { flushEmails, rpc, supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { fmtDate } from "@/lib/utils";
import type { MemberRequest } from "@/types/database";

type F = "PENDING" | "APPROVED" | "REJECTED" | "ALL";

export default function MemberRequestsPage() {
  const [status, setStatus] = useState<F>("PENDING");
  const [view, setView] = useState<MemberRequest | null>(null);
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const q = useQuery(async () => unwrap(await supabase.from("additional_member_requests")
    .select("*, team:teams(id, name, registration_id, max_members)").order("created_at", { ascending: false })) as MemberRequest[]);
  const filter = useMemo(() => (r: MemberRequest) => status === "ALL" || r.status === status, [status]);
  const t = useTable(q.data, {
    searchKeys: [(r) => r.team?.name, (r) => r.team?.registration_id, (r) => r.reason],
    sorters: { team: (r) => r.team?.name, date: (r) => r.created_at, count: (r) => r.requested_count },
    defaultSort: "date", filter,
  });

  const decide = (r: MemberRequest, approve: boolean) => setConfirm({
    title: approve ? `Approve ${r.requested_count} additional member(s)?` : "Reject request?",
    description: approve
      ? `${r.team?.name} will be allowed up to ${(r.team?.max_members ?? 5) + r.requested_count} members. The team leader adds them from the Team Portal.`
      : "The team leader will be notified with your reason.",
    confirmLabel: approve ? "Approve" : "Reject", variant: approve ? "teal" : "destructive",
    note: { label: approve ? "Note (optional)" : "Reason for rejection", required: !approve },
    successMessage: approve ? "Request approved" : "Request rejected",
    onConfirm: async (note) => {
      await rpc("tpo_decide_member_request", { p_request: r.id, p_approve: approve, p_note: note || null });
      flushEmails();
      setView(null);
      void q.reload();
    },
  });
  const count = (s: F) => (q.data ?? []).filter((r) => s === "ALL" || r.status === s).length;

  return (
    <div>
      <PageHeader title="Additional Member Requests" description="Teams that need more than the default five members."
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Member Requests" }]} />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterChips value={status} onChange={(v) => { setStatus(v); t.resetPage(); }}
            options={(["PENDING", "APPROVED", "REJECTED", "ALL"] as F[]).map((s) => ({ value: s, label: s === "ALL" ? "All" : s[0] + s.slice(1).toLowerCase(), count: count(s) }))} />
          <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search team or reason…" />
        </div>
        {q.loading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : t.total === 0 ? (
          <div className="p-5"><EmptyState icon={ClipboardList} title="No requests" description="Requests from teams at the size limit will appear here." /></div>
        ) : (
          <>
            <Table>
              <THead><TR>
                <SortTH label="Team Name" k="team" {...t} onSort={t.toggleSort} />
                <TH>Existing Members</TH>
                <SortTH label="Requested" k="count" {...t} onSort={t.toggleSort} />
                <TH>Reason</TH>
                <SortTH label="Request Date" k="date" {...t} onSort={t.toggleSort} />
                <TH>Status</TH><TH className="text-right">Actions</TH>
              </TR></THead>
              <TBody>
                {t.rows.map((r) => (
                  <TR key={r.id}>
                    <TD><Link to={`/tpo/teams/${r.team_id}`} className="font-semibold text-slate-900 hover:text-royal">{r.team?.name}</Link><p className="font-mono text-[11px] text-slate-400">{r.team?.registration_id}</p></TD>
                    <TD>{r.existing_member_count}</TD>
                    <TD className="font-semibold">+{r.requested_count}</TD>
                    <TD className="max-w-xs"><p className="line-clamp-2">{r.reason}</p></TD>
                    <TD className="whitespace-nowrap">{fmtDate(r.created_at)}</TD>
                    <TD><StatusBadge status={r.status} /></TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        {r.status === "PENDING" && <>
                          <Button size="icon" variant="ghost" className="text-emerald-600 hover:bg-emerald-50" onClick={() => decide(r, true)} aria-label="Approve"><Check /></Button>
                          <Button size="icon" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => decide(r, false)} aria-label="Reject"><X /></Button>
                        </>}
                        <Button size="sm" variant="outline" onClick={() => setView(r)}><Eye /> Details</Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} />
          </>
        )}
      </Card>

      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent wide>
          <DialogHeader>
            <DialogTitle>Request from {view?.team?.name}</DialogTitle>
            <DialogDescription>Submitted {fmtDate(view?.created_at)}</DialogDescription>
          </DialogHeader>
          {view && (
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-4">
                <InfoRow label="Current members" value={view.existing_member_count} />
                <InfoRow label="Requested" value={`+${view.requested_count}`} />
                <InfoRow label="Status" value={<StatusBadge status={view.status} />} />
                <InfoRow label="Decided" value={fmtDate(view.decided_at)} />
              </dl>
              <div><p className="text-xs font-semibold uppercase text-slate-400">Reason</p><p className="mt-1 text-sm text-slate-700">{view.reason}</p></div>
              {view.decision_note && <p className="text-sm text-slate-600"><b>Decision note:</b> {view.decision_note}</p>}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-slate-400">Proposed students</p>
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="p-2">Name</th><th className="p-2">Enrollment</th><th className="p-2">Email</th><th className="p-2">Contact</th><th className="p-2">Class/Sem</th><th className="p-2">Branch</th></tr></thead>
                    <tbody>
                      {view.proposed_members.map((m, i) => (
                        <tr key={i} className="border-t"><td className="p-2 font-medium">{m.full_name}</td><td className="p-2 font-mono text-xs">{m.enrollment_number}</td><td className="p-2">{m.email}</td><td className="p-2">{m.contact_number}</td><td className="p-2">{m.class_name}/{m.semester}</td><td className="p-2">{m.branch}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          {view?.status === "PENDING" && (
            <DialogFooter>
              <Button variant="outline" className="text-red-600" onClick={() => decide(view, false)}><X /> Reject</Button>
              <Button variant="teal" onClick={() => decide(view, true)}><Check /> Approve</Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
