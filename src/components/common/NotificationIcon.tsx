import { AlertTriangle, Bell, CalendarClock, CheckCircle2, ClipboardList, Info, UserPlus, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const MAP: Record<string, { icon: typeof Bell; cls: string }> = {
  success: { icon: CheckCircle2, cls: "bg-emerald-50 text-emerald-600" },
  error: { icon: XCircle, cls: "bg-red-50 text-red-600" },
  warning: { icon: AlertTriangle, cls: "bg-amber-50 text-amber-600" },
  review: { icon: CalendarClock, cls: "bg-violet-50 text-violet-600" },
  registration: { icon: UserPlus, cls: "bg-royal-50 text-royal" },
  request: { icon: ClipboardList, cls: "bg-teal-50 text-teal-600" },
  approval: { icon: CheckCircle2, cls: "bg-violet-50 text-violet-600" },
  info: { icon: Info, cls: "bg-slate-100 text-slate-600" },
};

export function NotificationIcon({ type, className }: { type: string; className?: string }) {
  const m = MAP[type] ?? MAP.info;
  const Icon = m.icon;
  return (
    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", m.cls, className)}>
      <Icon className="h-4 w-4" />
    </span>
  );
}
