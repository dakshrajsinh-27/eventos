import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isToday, startOfMonth, startOfWeek } from "date-fns";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ReviewSchedule } from "@/types/database";

/** Month calendar that highlights review dates. */
export function MiniCalendar({ items }: { items: ReviewSchedule[] }) {
  const [month, setMonth] = useState(() => {
    const today = new Date().toISOString().slice(0, 10);
    const next = items.find((i) => i.status === "SCHEDULED" && i.review_date >= today);
    return next ? new Date(next.review_date + "T00:00:00") : new Date();
  });
  const days = useMemo(() => eachDayOfInterval({ start: startOfWeek(startOfMonth(month)), end: endOfWeek(endOfMonth(month)) }), [month]);
  const byDate = useMemo(() => {
    const m = new Map<string, ReviewSchedule[]>();
    items.forEach((i) => m.set(i.review_date, [...(m.get(i.review_date) ?? []), i]));
    return m;
  }, [items]);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="font-semibold text-navy">{format(month, "MMMM yyyy")}</p>
        <div className="flex gap-1">
          <Button size="icon" variant="ghost" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft /></Button>
          <Button size="icon" variant="ghost" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><ChevronRight /></Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-slate-400">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => <span key={d} className="py-1">{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const key = format(d, "yyyy-MM-dd");
          const ev = byDate.get(key);
          const scheduled = ev?.some((e) => e.status === "SCHEDULED");
          return (
            <div key={key} title={ev?.map((e) => `${e.review_type} ${e.review_time.slice(0, 5)}`).join(", ")}
              className={cn("flex aspect-square flex-col items-center justify-center rounded-lg text-sm",
                !isSameMonth(d, month) && "text-slate-300",
                isToday(d) && "ring-1 ring-royal",
                ev && (scheduled ? "bg-royal font-bold text-white" : "bg-slate-200 font-semibold text-slate-600"))}>
              {format(d, "d")}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-royal" /> Scheduled</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-slate-200" /> Completed / cancelled</span>
      </div>
    </div>
  );
}
