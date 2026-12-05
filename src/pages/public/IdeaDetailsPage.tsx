import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, Lightbulb, Sparkles, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CategoryBadge, EmptyState, LoadingScreen } from "@/components/common/misc";
import { IdeaCard } from "@/components/common/IdeaCard";
import { categoryById } from "@/lib/constants";
import { supabase, rpc } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { fmtDate } from "@/lib/utils";
import type { ProjectIdea } from "@/types/database";

export default function IdeaDetailsPage() {
  const { id } = useParams();
  const q = useQuery(async () => {
    const [idea, registeredIds] = await Promise.all([
      unwrap(await supabase.from("project_ideas").select("*").eq("id", id!).eq("status", "PUBLISHED").maybeSingle()) as ProjectIdea | null,
      rpc<string[]>("get_registered_idea_ids").catch(() => [] as string[]),
    ]);
    const related = idea
      ? (unwrap(await supabase.from("project_ideas").select("*").eq("status", "PUBLISHED").eq("category_id", idea.category_id).neq("id", idea.id).limit(3)) as ProjectIdea[])
      : [];
    return { idea, related, registeredIds };
  }, [id]);

  if (q.loading) return <LoadingScreen />;
  const idea = q.data?.idea;
  if (!idea) {
    return <div className="container py-20"><EmptyState icon={Lightbulb} title="Idea not found" description="This idea may have been unpublished." action={<Button asChild><Link to="/ideas">Back to ideas</Link></Button>} /></div>;
  }
  const cat = categoryById(idea.category_id);
  const registeredSet = new Set(q.data?.registeredIds ?? []);
  const isRegistered = registeredSet.has(idea.id);

  return (
    <div>
      <section className="hero-grid bg-navy text-white">
        <div className="container py-14">
          <Link to="/ideas" className="mb-6 inline-flex items-center gap-1 text-sm text-slate-300 hover:text-white"><ArrowLeft className="h-4 w-4" /> All ideas</Link>
          <div className="flex flex-wrap items-center gap-3">
            <CategoryBadge categoryId={idea.category_id} className="bg-white/10 text-white" />
            {isRegistered && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/40">
                <CheckCircle2 className="h-3.5 w-3.5" /> Registered
              </span>
            )}
            {idea.is_featured && <span className="flex items-center gap-1 text-xs font-semibold text-amber-300"><Sparkles className="h-3.5 w-3.5" /> Featured</span>}
          </div>
          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight sm:text-4xl">{idea.title}</h1>
          <p className="mt-3 flex items-center gap-2 text-sm text-slate-300"><CalendarDays className="h-4 w-4" /> Published {fmtDate(idea.published_at ?? idea.created_at)} · TPO Office</p>
        </div>
      </section>
      <div className="container grid gap-8 py-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card className="p-6 sm:p-8">
            <h2 className="text-lg font-bold text-navy">Abstract</h2>
            <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-700">{idea.abstract}</p>
          </Card>
          <Card className="border-teal-100 bg-teal-50/40 p-6 sm:p-8">
            <h2 className="flex items-center gap-2 text-lg font-bold text-navy"><Sparkles className="h-5 w-5 text-teal" /> Uniqueness</h2>
            <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-700">{idea.uniqueness}</p>
          </Card>
        </div>
        <aside className="space-y-4">
          <Card className="sticky top-24 p-6">
            <span className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-white ${cat.gradient}`}><cat.icon className="h-6 w-6" /></span>
            <p className="mt-4 font-bold text-navy">{isRegistered ? "Idea already registered" : "Interested in this idea?"}</p>
            <p className="mt-1 text-sm text-slate-500">
              {isRegistered
                ? "A team has already registered for this project idea. Explore other available ideas."
                : "Register a team of up to 5 members. The TPO reviews every registration."}
            </p>
            {isRegistered ? (
              <Button type="button" variant="secondary" disabled className="mt-5 w-full cursor-not-allowed" size="lg">
                <CheckCircle2 className="text-emerald-600" /> Registered
              </Button>
            ) : (
              <Button asChild className="mt-5 w-full" size="lg"><Link to={`/register?idea=${idea.id}`}><Users /> Register for This Idea</Link></Button>
            )}
            <Button asChild variant="outline" className="mt-2 w-full"><Link to={`/ideas/category/${cat.slug}`}>More {cat.short} ideas <ArrowRight /></Link></Button>
          </Card>
        </aside>
      </div>
      {q.data!.related.length > 0 && (
        <div className="container pb-16">
          <h2 className="mb-5 text-xl font-bold text-navy">Related ideas</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{q.data!.related.map((i) => <IdeaCard key={i.id} idea={i} registered={registeredSet.has(i.id)} />)}</div>
        </div>
      )}
    </div>
  );
}
