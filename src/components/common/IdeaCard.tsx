import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CategoryBadge } from "@/components/common/misc";
import { categoryById } from "@/lib/constants";
import type { ProjectIdea } from "@/types/database";
import { cn } from "@/lib/utils";

export function IdeaCard({ idea, registered = false, className }: { idea: ProjectIdea; registered?: boolean; className?: string }) {
  const cat = categoryById(idea.category_id);
  return (
    <Card className={cn("group flex flex-col overflow-hidden transition-all hover:-translate-y-1 hover:shadow-lift", className)}>
      <div className={cn("h-1.5 bg-gradient-to-r", cat.gradient)} />
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <CategoryBadge categoryId={idea.category_id} />
          <div className="flex items-center gap-2">
            {registered && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> Registered
              </span>
            )}
            {idea.is_featured && <span className="flex items-center gap-1 text-xs font-semibold text-amber-600"><Sparkles className="h-3.5 w-3.5" /> Featured</span>}
          </div>
        </div>
        <h3 className="text-lg font-bold leading-snug text-navy group-hover:text-royal">
          <Link to={`/ideas/${idea.id}`}>{idea.title}</Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">{idea.abstract}</p>
        <div className="mt-4 rounded-lg bg-slate-50 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-600">What makes it unique</p>
          <p className="mt-1 line-clamp-2 text-sm text-slate-700">{idea.uniqueness}</p>
        </div>
        <div className="mt-auto flex gap-2 pt-5">
          <Button asChild variant="outline" className="flex-1"><Link to={`/ideas/${idea.id}`}>View Details</Link></Button>
          {registered ? (
            <Button type="button" variant="secondary" disabled className="flex-1 cursor-not-allowed opacity-85">
              <CheckCircle2 className="text-emerald-600" /> Registered
            </Button>
          ) : (
            <Button asChild className="flex-1"><Link to={`/register?idea=${idea.id}`}>Register <ArrowRight /></Link></Button>
          )}
        </div>
      </div>
    </Card>
  );
}
