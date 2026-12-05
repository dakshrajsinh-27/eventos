import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  CalendarCheck,
  Compass,
  Cpu,
  GraduationCap,
  Layers,
  Lightbulb,
  MessageSquareText,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IdeaCard } from "@/components/common/IdeaCard";
import { Tilt3DCard } from "@/components/common/Tilt3DCard";
import { CardGridSkeleton, EmptyState } from "@/components/common/misc";
import { CATEGORIES, COLLEGE_NAME } from "@/lib/constants";
import { supabase, rpc } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import type { ProjectIdea } from "@/types/database";

interface PublicStats {
  ideas: number;
  teams: number;
  students: number;
  mentors: number;
  approved: number;
  by_category: { slug: string; count: number }[];
}

const STEPS = [
  { icon: Compass, title: "Discover Ideas", text: "Explore curated problem statements across AI, Startup, Social Impact & Research." },
  { icon: UserPlus, title: "Register Team", text: "Form a squad of up to five innovators and lock your TechManjari 2k27 entry." },
  { icon: GraduationCap, title: "Mentor & Build", text: "Work with assigned faculty mentors across scheduled engineering reviews." },
  { icon: Layers, title: "4-Day Showcase", text: "Exhibit at your allotted floor block with daily live Day 1–Day 4 progress logs." },
  { icon: Trophy, title: "Judging & Marksheet", text: "Get evaluated by expert judges on 5 criteria with live ranked standings." },
];

const FEST_HIGHLIGHTS = [
  { day: "Day 1", title: "Booth Setup & Inauguration", detail: "Team check-in, venue slot setup & Day 1 prototype snapshot." },
  { day: "Day 2", title: "Mentor & Peer Walkthroughs", detail: "Live engineering demos, Day 2 upload verification & faculty feedback." },
  { day: "Day 3", title: "Expert & School Visits", detail: "Industry delegates & school groups explore booths with QR e-ID passes." },
  { day: "Day 4", title: "Final Judging & Valedictory", detail: "50-point judge scoring across all categories & final ranked marksheet." },
];

export default function HomePage() {
  const stats = useQuery(() => rpc<PublicStats>("get_public_stats"));
  const featured = useQuery(async () => {
    const res = await supabase
      .from("project_ideas")
      .select("*")
      .eq("status", "PUBLISHED")
      .order("is_featured", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(6);
    return unwrap(res) as ProjectIdea[];
  });
  const countFor = (slug: string) => stats.data?.by_category.find((c) => c.slug === slug)?.count ?? 0;

  return (
    <>
      {/* 3D ANIMATED HERO */}
      <section className="hero-grid animate-grid-drift relative overflow-hidden bg-navy text-white">
        {/* Ambient floating glow orbs */}
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-sky-500/20 blur-3xl animate-float-slow" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-8 h-96 w-96 rounded-full bg-pink-500/20 blur-3xl animate-float-reverse" />

        <div className="container relative grid items-center gap-12 py-16 lg:grid-cols-[1.1fr_.9fr] lg:py-24">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3.5 py-1.5 text-xs font-bold tracking-wide text-sky-200 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-pink-400" /> {COLLEGE_NAME} · Annual Science &amp; Tech Fest
            </span>

            <h1 className="text-3d-glow mt-6 text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
              <span className="block text-white">TechManjari</span>
              <span className="bg-gradient-to-r from-sky-400 via-teal-300 to-pink-500 bg-clip-text text-transparent">
                2k27
              </span>
            </h1>

            <p className="mt-4 text-lg font-semibold text-sky-100 sm:text-xl">
              Where Engineering Minds Prototype, Exhibit &amp; Compete.
            </p>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-300">
              Explore real-world project ideas, build with your team under faculty mentorship, exhibit across our 4-day showcase, and welcome industry &amp; school visitors with instant QR e-IDs.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" variant="teal" className="shadow-lg shadow-teal/25 transition-transform hover:-translate-y-0.5">
                <Link to="/ideas"><Compass /> Explore Ideas</Link>
              </Button>
              <Button asChild size="lg" variant="white" className="shadow-lg transition-transform hover:-translate-y-0.5">
                <Link to="/register"><Users /> Register Your Team</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-pink-400/40 bg-pink-500/10 text-white hover:bg-pink-500/20 hover:text-white transition-transform hover:-translate-y-0.5"
              >
                <Link to="/visitor-register"><QrCode /> Get Visitor e-ID</Link>
              </Button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5">
                <Cpu className="h-3.5 w-3.5 text-sky-400" /> 4 Tracks · 8 Venue Blocks
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5">
                <CalendarCheck className="h-3.5 w-3.5 text-pink-400" /> 4-Day Live Showcase
              </span>
            </div>
          </div>

          {/* Interactive 3D Logo Stage */}
          <div className="perspective-stage relative mx-auto flex w-full max-w-md items-center justify-center py-6">
            {/* 3D Orbital Rings */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-72 w-72 rounded-full border border-sky-400/35 shadow-[0_0_40px_rgba(14,165,233,0.2)] animate-orbit-spin sm:h-[22rem] sm:w-[22rem]" />
            </div>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-80 w-80 rounded-full border border-dashed border-pink-400/35 animate-orbit-spin-rev sm:h-96 sm:w-96" />
            </div>

            <Tilt3DCard maxTilt={14} className="w-full">
              <div className="relative rounded-3xl border border-white/15 bg-gradient-to-br from-white/15 via-white/5 to-sky-500/10 p-6 shadow-2xl backdrop-blur-xl">
                {/* Floating top badge */}
                <div
                  style={{ transform: "translateZ(36px)" }}
                  className="mb-4 flex items-center justify-between text-xs font-bold uppercase tracking-wider"
                >
                  <span className="rounded-full bg-sky-500/20 px-3 py-1 text-sky-200 ring-1 ring-sky-400/30">
                    GMIU Flagship Expo
                  </span>
                  <span className="rounded-full bg-pink-500/20 px-3 py-1 text-pink-200 ring-1 ring-pink-400/30">
                    Edition 2k27
                  </span>
                </div>

                {/* Official TechManjari Logo floating forward in Z-space */}
                <div
                  style={{ transform: "translateZ(56px)" }}
                  className="mx-auto flex items-center justify-center rounded-2xl bg-white p-5 shadow-[0_24px_45px_-12px_rgba(14,165,233,0.45)] animate-float-slow"
                >
                  <img
                    src="/techmanjari-logo.png"
                    alt="TechManjari 2k27 Official Logo"
                    className="h-56 w-56 object-contain sm:h-64 sm:w-64"
                  />
                </div>

                {/* Floating mini track chips at bottom */}
                <div style={{ transform: "translateZ(30px)" }} className="mt-5 grid grid-cols-2 gap-2.5">
                  {CATEGORIES.map((c) => (
                    <Link
                      key={c.slug}
                      to={`/ideas/category/${c.slug}`}
                      className="flex items-center gap-2 rounded-xl border border-white/10 bg-navy/70 px-3 py-2 text-xs transition-colors hover:border-sky-400/50 hover:bg-navy"
                    >
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${c.gradient}`}>
                        <c.icon className="h-3.5 w-3.5 text-white" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{c.short}</p>
                        <p className="text-[10px] text-slate-300">{countFor(c.slug)} ideas</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </Tilt3DCard>
          </div>
        </div>
      </section>

      {/* FLOATING STATS BAR */}
      <section className="container -mt-10 relative z-10">
        <Card className="grid grid-cols-2 divide-slate-100 border-slate-200/80 bg-white/95 p-2 shadow-lift backdrop-blur md:grid-cols-4 md:divide-x">
          {[
            { label: "Published Ideas", value: stats.data?.ideas, icon: Lightbulb },
            { label: "Registered Teams", value: stats.data?.teams, icon: Users },
            { label: "Student Innovators", value: stats.data?.students, icon: GraduationCap },
            { label: "Faculty Mentors", value: stats.data?.mentors, icon: Award },
          ].map((s) => (
            <div key={s.label} className="group flex items-center gap-4 p-5 transition-transform duration-200 hover:-translate-y-0.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-royal-50 to-sky-100 text-royal transition-transform group-hover:scale-110">
                <s.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-extrabold text-navy">{stats.loading ? "…" : s.value ?? 0}</p>
                <p className="text-xs font-medium text-slate-500">{s.label}</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      {/* 4-DAY TECHMANJARI JOURNEY */}
      <section className="container pt-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEST_HIGHLIGHTS.map((item, idx) => (
            <Tilt3DCard key={item.day} maxTilt={7}>
              <Card className="h-full border-slate-200/80 bg-white p-5 shadow-card transition-shadow hover:shadow-lift">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-gradient-to-r from-navy to-royal px-3 py-0.5 text-xs font-bold text-white">
                    {item.day}
                  </span>
                  <span className="font-mono text-xs font-bold text-pink-600">0{idx + 1}</span>
                </div>
                <h3 className="mt-3 text-base font-bold text-navy">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.detail}</p>
              </Card>
            </Tilt3DCard>
          ))}
        </div>
      </section>

      {/* ABOUT TECHMANJARI 2K27 */}
      <section id="about" className="container scroll-mt-20 py-20">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-pink-600">About TechManjari 2k27</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">
              From raw idea to live 4-day engineering showcase
            </h2>
            <p className="mt-4 leading-relaxed text-slate-600">
              TechManjari 2k27 is {COLLEGE_NAME}&apos;s flagship multi-day project exhibition and competition. It connects students, faculty mentors, TPO coordinators, industry &amp; school visitors, and expert judges inside one unified portal.
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                { icon: ShieldCheck, t: "Role-based portals", d: "Dedicated dashboards for TPO, Teams, Mentors & Judges." },
                { icon: MessageSquareText, t: "Daily Day 1–4 logs", d: "Upload build photos straight to your mentor & TPO feed." },
                { icon: Layers, t: "Interactive floor blocks", d: "Exact slot/booth codes across all 4 innovation tracks." },
                { icon: BadgeCheck, t: "Instant QR visitor e-IDs", d: "Downloadable PNG & PDF passes for experts & guests." },
              ].map((f) => (
                <div key={f.t} className="flex gap-3 rounded-xl border border-slate-100 bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-card">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                    <f.icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-navy">{f.t}</p>
                    <p className="text-xs text-slate-500">{f.d}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Tilt3DCard maxTilt={6}>
            <Card className="border-slate-200/80 bg-white p-6 shadow-lift sm:p-8">
              <p className="mb-5 text-sm font-bold uppercase tracking-wider text-teal-600">How TechManjari 2k27 Works</p>
              <ol className="space-y-5">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-4">
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-navy to-royal text-white shadow-sm">
                      <s.icon className="h-4 w-4" />
                      {i < STEPS.length - 1 && <span className="absolute top-10 h-5 w-px bg-slate-200" />}
                    </span>
                    <div>
                      <p className="font-semibold text-navy">{i + 1}. {s.title}</p>
                      <p className="text-sm text-slate-500">{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </Tilt3DCard>
        </div>
      </section>

      {/* 3D INTERACTIVE CATEGORIES */}
      <section id="categories" className="scroll-mt-20 bg-white py-20">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-teal-600">Project Categories</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">Four tracks of innovation</h2>
            <p className="mt-2 text-sm text-slate-500">Pick your engineering track and explore problem statements ready for TechManjari 2k27.</p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((c) => (
              <Link key={c.slug} to={`/ideas/category/${c.slug}`} className="group block">
                <Tilt3DCard maxTilt={11} className="h-full">
                  <Card className="h-full border-slate-200/80 p-6 transition-all group-hover:border-royal/40 group-hover:shadow-lift">
                    <span className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${c.gradient}`}>
                      <c.icon className="h-6 w-6" />
                    </span>
                    <h3 className="mt-5 text-lg font-bold text-navy">{c.name}</h3>
                    <p className="mt-1.5 text-sm text-slate-500">{c.description}</p>
                    <p className="mt-5 flex items-center gap-1 text-sm font-semibold text-royal">
                      {countFor(c.slug)} ideas <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </p>
                  </Card>
                </Tilt3DCard>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURED IDEAS */}
      <section className="container py-20">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-teal-600">Featured Ideas</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy">Start building for 2k27</h2>
          </div>
          <Button asChild variant="outline"><Link to="/ideas">View all ideas <ArrowRight /></Link></Button>
        </div>
        {featured.loading ? <CardGridSkeleton /> : featured.data?.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.data.map((i) => <IdeaCard key={i.id} idea={i} />)}
          </div>
        ) : (
          <EmptyState icon={Lightbulb} title="No published ideas yet" description="The TPO will publish project ideas soon. Check back shortly." />
        )}
      </section>

      {/* 3D CTA */}
      <section className="container pb-20">
        <Tilt3DCard maxTilt={4}>
          <div className="hero-grid animate-grid-drift relative overflow-hidden rounded-3xl bg-navy px-8 py-14 text-center text-white shadow-2xl sm:px-16">
            <p className="text-xs font-bold uppercase tracking-widest text-sky-300">Gyanmanjari Innovative University</p>
            <h2 className="text-3d-glow mt-2 text-3xl font-black tracking-tight sm:text-4xl">
              Ready to exhibit at TechManjari 2k27?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-slate-300">
              Pick an idea, register your team, or claim your instant QR Visitor e-ID card in seconds.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" variant="teal"><Link to="/register">Register Your Team</Link></Button>
              <Button asChild size="lg" variant="white"><Link to="/visitor-register"><QrCode /> Visitor e-ID Pass</Link></Button>
              <Button asChild size="lg" variant="outline" className="border-white/30 bg-white/5 text-white hover:bg-white/10 hover:text-white">
                <Link to="/ideas">Browse Ideas</Link>
              </Button>
            </div>
          </div>
        </Tilt3DCard>
      </section>
    </>
  );
}
