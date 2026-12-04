import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase, rpc } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import type { AppNotification } from "@/types/database";
import { cn, timeAgo } from "@/lib/utils";
import { NotificationIcon } from "@/components/common/NotificationIcon";

export function NotificationBell({ allLink }: { allLink: string }) {
  const { profile } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    if (!profile) return;
    const [{ data }, { count }] = await Promise.all([
      supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(8),
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false),
    ]);
    setItems((data as AppNotification[]) ?? []);
    setUnread(count ?? 0);
  }, [profile]);

  useEffect(() => {
    void load();
    if (!profile) return;
    const channel = supabase
      .channel(`notifications-${profile.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${profile.id}` }, () => void load())
      .subscribe();
    const timer = window.setInterval(load, 60_000);
    return () => {
      void supabase.removeChannel(channel);
      window.clearInterval(timer);
    };
  }, [profile, load]);

  const open = async (n: AppNotification) => {
    if (!n.is_read) await supabase.from("notifications").update({ is_read: true }).eq("id", n.id);
    void load();
    if (n.link) navigate(n.link);
  };

  const markAll = async () => {
    await rpc("mark_all_notifications_read");
    void load();
  };

  return (
    <DropdownMenu onOpenChange={(o) => o && void load()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell className="!h-5 !w-5" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[22rem] p-0">
        <div className="flex items-center justify-between px-4 py-3">
          <p className="font-semibold text-navy">Notifications</p>
          {unread > 0 && (
            <button onClick={markAll} className="flex items-center gap-1 text-xs font-medium text-royal hover:underline">
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator />
        <div className="max-h-96 overflow-y-auto scrollbar-thin">
          {items.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">You're all caught up.</p>}
          {items.map((n) => (
            <button key={n.id} onClick={() => open(n)} className={cn("flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50", !n.is_read && "bg-royal-50/50")}>
              <NotificationIcon type={n.type} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-slate-800">{n.title}</span>
                  {!n.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-royal" />}
                </span>
                <span className="line-clamp-2 text-xs text-slate-500">{n.message}</span>
                <span className="mt-0.5 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
              </span>
            </button>
          ))}
        </div>
        <DropdownMenuSeparator />
        <Link to={allLink} className="block px-4 py-2.5 text-center text-sm font-medium text-royal hover:bg-slate-50">View all notifications</Link>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
