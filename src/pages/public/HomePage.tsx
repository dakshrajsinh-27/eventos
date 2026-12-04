import { Link } from "react-router-dom";
import { ArrowRight, Award, BadgeCheck, CalendarCheck, Compass, GraduationCap, Lightbulb, MessageSquareText, ShieldCheck, Sparkles, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IdeaCard } from "@/components/common/IdeaCard";
import { CardGridSkeleton, EmptyState } from "@/components/common/misc";
import { CATEGORIES, COLLEGE_NAME } from "@/lib/constants";
import { supabase, rpc } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import type { ProjectIdea } from "@/types/database";

interface PublicStats { ideas: number; teams: number; students: number; mentors: number; approved: number; by_category: { slug: string; count: number }[] }

const STEPS = [
  { icon: Compass, title: "Discover", text: "Browse published ideas across four innovation tracks." },
  { icon: UserPlus, title: "Register", text: "Form a team of up to five and register for an idea." },
  { icon: GraduationCap, title: "Get mentored", text: "A faculty mentor is assigned to guide your team." },
  { icon: CalendarCheck, title: "Review", text: "Receive suggestions and scheduled project reviews." },
  { icon: BadgeCheck, title: "Approval", text: "Mentor acceptance, then final approval by the TPO." },
];

export default function HomePage() {
  const stats = useQuery(() => rpc<PublicStats>("get_public_stats"));
  const featured = useQuery(async () => {
    const res = await supabase.from("project_ideas").select("*").eq("status", "PUBLISHED")
      .order("is_featured", { ascending: false }).order("published_at", { ascending: false }).limit(6);
    return unwrap(res) as ProjectIdea[];
  });
  const countFor = (slug: string) => stats.data?.by_category.find((c) => c.slug === slug)?.count ?? 0;

  return (
    <>
      {/* HERO */}
      <section className="hero-grid relative overflow-hidden bg-navy text-white">
        <div className="container relative grid items-center gap-12 py-20 lg:grid-cols-[1.15fr_.85fr] lg:py-28">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-teal-100">
              <Sparkles className="h-3.5 w-3.5 text-teal" /> {COLLEGE_NAME} · Innovation Platform
            </span>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              Discover Ideas. <span className="bg-gradient-to-r from-royal-500 to-teal bg-clip-text text-transparent">Build Innovation.</span> Create Impact.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">
              Explore innovative project ideas, collaborate with talented minds, and transform your concepts into real-world solutions.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" variant="teal"><Link to="/ideas"><Compass /> Explore Ideas</Link></Button>
              <Button asChild size="lg" variant="white"><Link to="/register"><Users /> Register Your Team</Link></Button>
              <Button asChild size="lg" variant="outline" className="border-white/30 bg-white/5 text-white hover:bg-white/10 hover:text-white"><Link to="/visitor-register"><Award /> Visitor Pass (e-ID)</Link></Button>
            </div>
          </div>
          <div className="relative hidden lg:block">
            <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-br from-royal/30 to-teal/20 blur-2xl" />
            <div className="relative grid grid-cols-2 gap-4">
              {CATEGORIES.map((c, i) => (
                <div key={c.slug} className="rounded-2xl border border-white/10 bg-white/[.06] p-5 backdrop-blur" style={{ animationDelay: `${i * 80}ms` }}>
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${c.gradient}`}><c.icon className="h-5 w-5" /></span>
                  <p className="mt-4 font-semibold">{c.name}</p>
                  <p className="text-sm text-slate-400">{countFor(c.slug)} open ideas</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section className="container -mt-10 relative z-10">
        <Card className="grid grid-cols-2 divide-slate-100 p-2 shadow-lift md:grid-cols-4 md:divide-x">
          {[
            { label: "Published Ideas", value: stats.data?.ideas, icon: Lightbulb },
            { label: "Registered Teams", value: stats.data?.teams, icon: Users },
            { label: "Student Innovators", value: stats.data?.students, icon: GraduationCap },
            { label: "Faculty Mentors", value: stats.data?.mentors, icon: Award },
          ].map((s) => (
            <div key={s.label} className="flex items-center gap-4 p-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-royal-50 text-royal"><s.icon className="h-5 w-5" /></span>
              <div>
                <p className="text-2xl font-extrabold text-navy">{stats.loading ? "…" : s.value ?? 0}</p>
                <p className="text-xs font-medium text-slate-500">{s.label}</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      {/* ABOUT */}
      <section id="about" className="container scroll-mt-20 py-20">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-teal-600">About Innovate Hub</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">One place for every college project, from idea to approval</h2>
            <p className="mt-4 leading-relaxed text-slate-600">
              Innovate Hub connects the Training &amp; Placement Office, students and faculty mentors. The TPO publishes curated project ideas, students register teams, mentors guide and review progress, and the TPO gives the final approval – all tracked transparently.
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                { icon: ShieldCheck, t: "Secure role-based portals", d: "Separate portals for TPO, teams and mentors." },
                { icon: MessageSquareText, t: "Continuous feedback", d: "Mentor suggestions arrive instantly." },
                { icon: CalendarCheck, t: "Scheduled reviews", d: "Review dates with email reminders." },
                { icon: BadgeCheck, t: "Two-stage approval", d: "Mentor acceptance, then TPO sign-off." },
              ].map((f) => (
                <div key={f.t} className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600"><f.icon className="h-4 w-4" /></span>
                  <div><p className="text-sm font-semibold text-navy">{f.t}</p><p className="text-sm text-slate-500">{f.d}</p></div>
                </div>
              ))}
            </div>
          </div>
          <Card className="p-6 sm:p-8">
            <p className="mb-5 text-sm font-semibold text-slate-500">How it works</p>
            <ol className="space-y-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-4">
                  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-white">
                    <s.icon className="h-4 w-4" />
                    {i < STEPS.length - 1 && <span className="absolute top-10 h-5 w-px bg-slate-200" />}
                  </span>
                  <div><p className="font-semibold text-navy">{i + 1}. {s.title}</p><p className="text-sm text-slate-500">{s.text}</p></div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </section>

      {/* CATEGORIES */}
      <section id="categories" className="scroll-mt-20 bg-white py-20">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-teal-600">Project Categories</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">Four tracks of innovation</h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((c) => (
              <Link key={c.slug} to={`/ideas/category/${c.slug}`} className="group">
                <Card className="h-full p-6 transition-all group-hover:-translate-y-1 group-hover:shadow-lift">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-white ${c.gradient}`}><c.icon className="h-6 w-6" /></span>
                  <h3 className="mt-5 text-lg font-bold text-navy">{c.name}</h3>
                  <p className="mt-1.5 text-sm text-slate-500">{c.description}</p>
                  <p className="mt-5 flex items-center gap-1 text-sm font-semibold text-royal">
                    {countFor(c.slug)} ideas <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURED */}
      <section className="container py-20">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-teal-600">Featured Ideas</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy">Start with these</h2>
          </div>
          <Button asChild variant="outline"><Link to="/ideas">View all ideas <ArrowRight /></Link></Button>
        </div>
        {featured.loading ? <CardGridSkeleton /> : featured.data?.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{featured.data.map((i) => <IdeaCard key={i.id} idea={i} />)}</div>
        ) : (
          <EmptyState icon={Lightbulb} title="No published ideas yet" description="The TPO will publish project ideas soon. Check back shortly." />
        )}
      </section>

      {/* CTA */}
      <section className="container pb-20">
        <div className="hero-grid overflow-hidden rounded-3xl bg-navy px-8 py-14 text-center text-white sm:px-16">
          <h2 className="text-3xl font-extrabold tracking-tight">Ready to build something remarkable?</h2>
          <p className="mx-auto mt-3 max-w-xl text-slate-300">Pick an idea, bring your team together and start your innovation journey today.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" variant="teal"><Link to="/register">Register Your Team</Link></Button>
            <Button asChild size="lg" variant="white"><Link to="/ideas">Browse Ideas</Link></Button>
          </div>
        </div>
      </section>
    </>
  );
}
