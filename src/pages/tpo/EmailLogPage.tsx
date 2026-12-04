import { useMemo, useState } from "react";
import { Mail, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, PageHeader, Pagination, SearchInput, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { callFunction, supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { errorMessage, fmtDate, titleCase } from "@/lib/utils";

interface EmailLog { id: string; to_email: string; subject: string; template: string; status: string; error: string | null; attempts: number; created_at: string; sent_at: string | null }

export default function EmailLogPage() {
  const [status, setStatus] = useState("all");
  const [busy, setBusy] = useState(false);
  const q = useQuery(async () => unwrap(await supabase.from("email_logs").select("id,to_email,subject,template,status,error,attempts,created_at,sent_at").order("created_at", { ascending: false }).limit(1000)) as EmailLog[]);
  const filter = useMemo(() => (e: EmailLog) => status === "all" || e.status === status, [status]);
  const t = useTable(q.data, { searchKeys: [(e) => e.to_email, (e) => e.subject, (e) => e.template], filter, pageSize: 15 });

  const flush = async () => {
    setBusy(true);
    try {
      const r = await callFunction<{ sent: number; failed: number; skipped: number }>("process-email-queue", {});
      toast.success(`Sent ${r.sent} · failed ${r.failed} · skipped ${r.skipped}`);
      void q.reload();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Email Log" description="Audit trail of every transactional email. Activation links are never stored."
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Email Log" }]}
        actions={<Button variant="outline" onClick={flush} loading={busy}><RefreshCw /> Process queue</Button>} />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row">
          <SearchInput value={t.search} onChange={t.setSearch} placeholder="Recipient or subject…" />
          <Select value={status} onChange={(e) => { setStatus(e.target.value); t.resetPage(); }} className="sm:w-40" aria-label="Status filter">
            {["all", "QUEUED", "SENT", "FAILED", "SKIPPED"].map((s) => <option key={s} value={s}>{s === "all" ? "All statuses" : titleCase(s)}</option>)}
          </Select>
        </div>
        {q.loading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : t.total === 0 ? (
          <div className="p-5"><EmptyState icon={Mail} title="No emails yet" /></div>
        ) : (
          <>
            <Table>
              <THead><TR><TH>Recipient</TH><TH>Subject</TH><TH>Template</TH><TH>Status</TH><TH>Created</TH><TH>Sent</TH></TR></THead>
              <TBody>
                {t.rows.map((e) => (
                  <TR key={e.id}>
                    <TD>{e.to_email}</TD>
                    <TD className="max-w-xs"><p className="line-clamp-1">{e.subject}</p>{e.error && <p className="line-clamp-1 text-xs text-red-500">{e.error}</p>}</TD>
                    <TD className="text-xs text-slate-500">{titleCase(e.template)}</TD>
                    <TD><StatusBadge status={e.status} /></TD>
                    <TD className="whitespace-nowrap text-xs">{fmtDate(e.created_at, "dd MMM, hh:mm a")}</TD>
                    <TD className="whitespace-nowrap text-xs">{e.sent_at ? fmtDate(e.sent_at, "dd MMM, hh:mm a") : "—"}</TD>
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
