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
import { EventBg3D } from "@/components/common/EventBg3D";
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
  registered_idea_ids?: string[];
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
      {/* 3D ANIMATED HERO (Deep Navy #101D46 + Navy #172B65 + Orange #F47735 + Light Orange #FFB36B) */}
      <section className="hero-grid animate-grid-drift relative overflow-hidden bg-[#101D46] text-white">
        <EventBg3D variant="dark" />

        <div className="container relative z-10 grid items-center gap-12 py-16 lg:grid-cols-[1.1fr_.9fr] lg:py-24">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#FFB36B]/35 bg-[#172B65]/80 px-3.5 py-1.5 text-xs font-bold tracking-wide text-[#F5D9CC] backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-[#F47735]" /> {COLLEGE_NAME} · Annual Science &amp; Tech Fest
            </span>

            <h1 className="font-display mt-6 text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              <span className="block text-white drop-shadow-[0_4px_18px_rgba(16,29,70,0.65)]">TechManjari</span>
              <span
                className="inline-block bg-gradient-to-r from-[#F47735] via-[#FFB36B] to-[#F5D9CC] bg-clip-text text-transparent"
                style={{ filter: "drop-shadow(0 6px 20px rgba(244,119,53,0.45))" }}
              >
                2k27
              </span>
            </h1>

            <p className="mt-4 text-lg font-semibold text-[#F5D9CC] sm:text-xl">
              Where Engineering Minds Prototype, Exhibit &amp; Compete.
            </p>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-200/90">
              Explore real-world project ideas, build with your team under faculty mentorship, exhibit across our 4-day showcase, and welcome industry &amp; school visitors with instant QR e-IDs.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                variant="orange"
                className="shadow-lg shadow-[#F47735]/30 transition-transform hover:-translate-y-0.5"
              >
                <Link to="/ideas"><Compass /> Explore Ideas</Link>
              </Button>
              <Button asChild size="lg" variant="white" className="shadow-lg transition-transform hover:-translate-y-0.5">
                <Link to="/register"><Users /> Register Your Team</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-[#FFB36B]/50 bg-[#172B65]/75 text-white hover:border-[#FFB36B] hover:bg-[#F47735] hover:text-white transition-transform hover:-translate-y-0.5"
              >
                <Link to="/visitor-register"><QrCode /> Get Visitor e-ID</Link>
              </Button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3 text-xs font-medium text-[#F5D9CC]">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#172B65]/80 px-3 py-1.5">
                <Cpu className="h-3.5 w-3.5 text-[#F47735]" /> 4 Tracks · 8 Venue Blocks
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#172B65]/80 px-3 py-1.5">
                <CalendarCheck className="h-3.5 w-3.5 text-[#FFB36B]" /> 4-Day Live Showcase
              </span>
            </div>
          </div>

          {/* Interactive 3D Logo Stage */}
          <div className="perspective-stage relative mx-auto flex w-full max-w-md items-center justify-center py-6">
            {/* 3D Orbital Rings */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-72 w-72 rounded-full border border-[#F47735]/45 shadow-[0_0_40px_rgba(244,119,53,0.22)] animate-orbit-spin sm:h-[22rem] sm:w-[22rem]" />
            </div>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-80 w-80 rounded-full border border-dashed border-[#FFB36B]/45 animate-orbit-spin-rev sm:h-96 sm:w-96" />
            </div>

            <Tilt3DCard maxTilt={14} className="w-full">
              <div className="relative rounded-3xl border border-white/15 bg-gradient-to-br from-[#172B65]/90 via-[#101D46]/85 to-[#172B65]/95 p-6 shadow-2xl backdrop-blur-xl">
                {/* Floating top badge */}
                <div
                  style={{ transform: "translateZ(36px)" }}
                  className="mb-4 flex items-center justify-between text-xs font-bold uppercase tracking-wider"
                >
                  <span className="rounded-full bg-white/10 px-3 py-1 text-[#F5D9CC] ring-1 ring-white/20">
                    GMIU Flagship Expo
                  </span>
                  <span className="rounded-full bg-[#F47735] px-3 py-1 text-white shadow-sm">
                    Edition 2k27
                  </span>
                </div>

                {/* Official TechManjari Logo floating forward in Z-space */}
                <div
                  style={{ transform: "translateZ(56px)" }}
                  className="mx-auto flex items-center justify-center rounded-2xl bg-white p-5 shadow-[0_24px_45px_-12px_rgba(244,119,53,0.4)] animate-float-slow"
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
                      className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#101D46]/85 px-3 py-2 text-xs transition-all hover:border-[#FFB36B] hover:bg-[#172B65]"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F47735] text-white">
                        <c.icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{c.short}</p>
                        <p className="text-[10px] text-[#FFB36B]">{countFor(c.slug)} ideas</p>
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
      <section className="container -mt-10 relative z-20">
        <Card className="grid grid-cols-2 divide-[#E9E8EF] border-[#E9E8EF] bg-white p-2 shadow-lift md:grid-cols-4 md:divide-x">
          {[
            { label: "Published Ideas", value: stats.data?.ideas, icon: Lightbulb },
            { label: "Registered Teams", value: stats.data?.teams, icon: Users },
            { label: "Student Innovators", value: stats.data?.students, icon: GraduationCap },
            { label: "Faculty Mentors", value: stats.data?.mentors, icon: Award },
          ].map((s) => (
            <div key={s.label} className="group flex items-center gap-4 p-5 transition-transform duration-200 hover:-translate-y-0.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5D9CC] text-[#172B65] transition-all group-hover:scale-110 group-hover:bg-[#F47735] group-hover:text-white">
                <s.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-2xl font-bold text-[#172B65]">{stats.loading ? "…" : s.value ?? 0}</p>
                <p className="text-xs font-medium text-[#172B65]/70">{s.label}</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      {/* WARM PEACH DOME-INSPIRED 4-DAY SHOWCASE SECTION */}
      <section className="relative mt-16 overflow-hidden pt-16 pb-16">
        {/* Dome arch silhouette in Warm Peach #F5D9CC */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-full rounded-t-[48px] sm:rounded-t-[120px] dome-arch border-t border-[#FFB36B]/40"
        />
        <EventBg3D variant="peach" />

        <div className="container relative z-10">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#F47735] shadow-sm">
              <Sparkles className="h-3.5 w-3.5" /> 4-Day Campus Showcase
            </span>
            <h2 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#172B65] sm:text-4xl">
              Four days of live innovation under the dome
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEST_HIGHLIGHTS.map((item, idx) => (
              <Tilt3DCard key={item.day} maxTilt={8}>
                <Card className="h-full border-[#E9E8EF] bg-white p-5 shadow-card transition-all hover:border-[#FFB36B] hover:shadow-lift">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[#172B65] px-3 py-0.5 text-xs font-bold text-white">
                      {item.day}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#F47735]">0{idx + 1}</span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-[#172B65]">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#172B65]/75">{item.detail}</p>
                </Card>
              </Tilt3DCard>
            ))}
          </div>
        </div>
      </section>

      {/* ABOUT TECHMANJARI 2K27 */}
      <section id="about" className="container scroll-mt-20 py-20">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-[#F47735]">About TechManjari 2k27</p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172B65] sm:text-4xl">
              From raw idea to live 4-day engineering showcase
            </h2>
            <p className="mt-4 leading-relaxed text-[#172B65]/80">
              TechManjari 2k27 is {COLLEGE_NAME}&apos;s flagship multi-day project exhibition and competition. It connects students, faculty mentors, TPO coordinators, industry &amp; school visitors, and expert judges inside one unified portal.
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                { icon: ShieldCheck, t: "Role-based portals", d: "Dedicated dashboards for TPO, Teams, Mentors & Judges." },
                { icon: MessageSquareText, t: "Daily Day 1–4 logs", d: "Upload build photos straight to your mentor & TPO feed." },
                { icon: Layers, t: "Interactive floor blocks", d: "Exact slot/booth codes across all 4 innovation tracks." },
                { icon: BadgeCheck, t: "Instant QR visitor e-IDs", d: "Downloadable PNG & PDF passes for experts & guests." },
              ].map((f) => (
                <div key={f.t} className="flex gap-3 rounded-xl border border-[#E9E8EF] bg-white p-3.5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#FFB36B]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5D9CC] text-[#172B65]">
                    <f.icon className="h-4 w-4 text-[#F47735]" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#172B65]">{f.t}</p>
                    <p className="text-xs text-[#172B65]/70">{f.d}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Tilt3DCard maxTilt={6}>
            <Card className="border-[#E9E8EF] bg-[#E9E8EF]/45 p-6 shadow-lift sm:p-8">
              <p className="mb-5 text-sm font-bold uppercase tracking-wider text-[#F47735]">How TechManjari 2k27 Works</p>
              <ol className="space-y-5">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-4">
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#172B65] text-white shadow-sm">
                      <s.icon className="h-4 w-4 text-[#FFB36B]" />
                      {i < STEPS.length - 1 && <span className="absolute top-10 h-5 w-px bg-[#172B65]/20" />}
                    </span>
                    <div>
                      <p className="font-semibold text-[#172B65]">{i + 1}. {s.title}</p>
                      <p className="text-sm text-[#172B65]/75">{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </Tilt3DCard>
        </div>
      </section>

      {/* 3D INTERACTIVE CATEGORIES (Light Lavender Grey #E9E8EF section + White #FFFFFF cards) */}
      <section id="categories" className="scroll-mt-20 bg-[#E9E8EF] py-20">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-[#F47735]">Project Categories</p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172B65] sm:text-4xl">
              Four tracks of innovation
            </h2>
            <p className="mt-2 text-sm text-[#172B65]/75">
              Pick your engineering track and explore problem statements ready for TechManjari 2k27.
            </p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((c) => (
              <Link key={c.slug} to={`/ideas/category/${c.slug}`} className="group block">
                <Tilt3DCard maxTilt={11} className="h-full">
                  <Card className="h-full border-white bg-white p-6 transition-all group-hover:border-[#FFB36B] group-hover:shadow-lift">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#172B65] text-white shadow-md transition-colors group-hover:bg-[#F47735]">
                      <c.icon className="h-6 w-6" />
                    </span>
                    <h3 className="mt-5 text-lg font-bold text-[#172B65]">{c.name}</h3>
                    <p className="mt-1.5 text-sm text-[#172B65]/75">{c.description}</p>
                    <p className="mt-5 flex items-center gap-1 text-sm font-semibold text-[#F47735]">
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
            <p className="text-sm font-bold uppercase tracking-wider text-[#F47735]">Featured Ideas</p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172B65]">Start building for 2k27</h2>
          </div>
          <Button asChild variant="outline"><Link to="/ideas">View all ideas <ArrowRight /></Link></Button>
        </div>
        {featured.loading ? <CardGridSkeleton /> : featured.data?.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.data.map((i) => (
              <IdeaCard key={i.id} idea={i} registered={stats.data?.registered_idea_ids?.includes(i.id)} />
            ))}
          </div>
        ) : (
          <EmptyState icon={Lightbulb} title="No published ideas yet" description="The TPO will publish project ideas soon. Check back shortly." />
        )}
      </section>

      {/* 3D CTA */}
      <section className="container pb-20">
        <Tilt3DCard maxTilt={4}>
          <div className="hero-grid animate-grid-drift relative overflow-hidden rounded-3xl bg-[#101D46] px-8 py-14 text-center text-white shadow-2xl sm:px-16">
            <EventBg3D variant="dark" />
            <div className="relative z-10">
              <p className="text-xs font-bold uppercase tracking-widest text-[#FFB36B]">Gyanmanjari Innovative University</p>
              <h2 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                Ready to exhibit at <span className="text-[#F47735]">TechManjari 2k27</span>?
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-slate-200/90">
                Pick an idea, register your team, or claim your instant QR Visitor e-ID card in seconds.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Button asChild size="lg" variant="orange"><Link to="/register">Register Your Team</Link></Button>
                <Button asChild size="lg" variant="white"><Link to="/visitor-register"><QrCode /> Visitor e-ID Pass</Link></Button>
                <Button asChild size="lg" variant="outline" className="border-[#FFB36B]/50 bg-[#172B65]/80 text-white hover:bg-[#F47735] hover:text-white">
                  <Link to="/ideas">Browse Ideas</Link>
                </Button>
              </div>
            </div>
          </div>
        </Tilt3DCard>
      </section>
    </>
  );
}
