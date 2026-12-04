import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, FilterChips, PageHeader, Pagination, SearchInput, TableSkeleton } from "@/components/common/misc";
import { NotificationIcon } from "@/components/common/NotificationIcon";
import { rpc, supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { cn, fmtDate, timeAgo } from "@/lib/utils";
import type { AppNotification } from "@/types/database";

export default function NotificationsPage({ base }: { base: string }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"all" | "unread">("all");
  const q = useQuery(async () => unwrap(await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(500)) as AppNotification[]);
  const filter = useMemo(() => (n: AppNotification) => (tab === "unread" ? !n.is_read : true), [tab]);
  const t = useTable(q.data, { searchKeys: [(n) => n.title, (n) => n.message], filter, pageSize: 15 });
  const unread = (q.data ?? []).filter((n) => !n.is_read).length;

  const open = async (n: AppNotification) => {
    if (!n.is_read) {
      await supabase.from("notifications").update({ is_read: true }).eq("id", n.id);
      q.setData((d) => d?.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
    }
    if (n.link) navigate(n.link);
  };
  const markAll = async () => {
    await rpc("mark_all_notifications_read");
    toast.success("All notifications marked as read");
    void q.reload();
  };

  return (
    <div>
      <PageHeader title="Notifications" description="Updates about registrations, reviews and approvals."
        crumbs={[{ label: "Dashboard", to: base }, { label: "Notifications" }]}
        actions={unread > 0 && <Button variant="outline" onClick={markAll}><CheckCheck /> Mark all as read</Button>} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterChips value={tab} onChange={(v) => { setTab(v); t.resetPage(); }} options={[{ value: "all", label: "All", count: q.data?.length }, { value: "unread", label: "Unread", count: unread }]} />
        <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search notifications…" />
      </div>
      {q.loading ? <Card><TableSkeleton /></Card> : q.error ? <ErrorState message={q.error} onRetry={q.reload} /> : t.total === 0 ? (
        <EmptyState icon={Bell} title={tab === "unread" ? "No unread notifications" : "No notifications yet"} />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {t.rows.map((n) => (
              <li key={n.id}>
                <button onClick={() => open(n)} className={cn("flex w-full gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50", !n.is_read && "bg-royal-50/40")}>
                  <NotificationIcon type={n.type} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-800">{n.title}</span>
                      {!n.is_read && <span className="rounded-full bg-royal px-2 py-0.5 text-[10px] font-bold text-white">NEW</span>}
                    </span>
                    <span className="mt-0.5 block text-sm text-slate-600">{n.message}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-slate-400">{timeAgo(n.created_at)}<br />{fmtDate(n.created_at, "dd MMM, hh:mm a")}</span>
                </button>
              </li>
            ))}
          </ul>
          <Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} />
        </Card>
      )}
    </div>
  );
}
