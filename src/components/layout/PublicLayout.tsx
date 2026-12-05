import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Mail, MapPin, Menu, X } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { Button } from "@/components/ui/button";
import { CATEGORIES, COLLEGE_ADDRESS, COLLEGE_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useAuth, ROLE_HOME } from "@/contexts/AuthContext";

const links = [
  { to: "/", label: "Home", end: true },
  { to: "/ideas", label: "Explore Ideas" },
  { to: "/visitor-register", label: "Visitor Pass" },
  { to: "/#about", label: "About" },
  { to: "/#categories", label: "Categories" },
];

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { profile } = useAuth();
  const location = useLocation();
  useEffect(() => {
    setOpen(false);
    if (location.hash) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "smooth" });
    } else window.scrollTo({ top: 0 });
  }, [location.pathname, location.hash]);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F8F7F5] text-[#172B65]">
      <header className="sticky top-0 z-40 border-b border-[#E9E8EF] bg-white/95 backdrop-blur-lg">
        <div className="container flex h-16 items-center justify-between gap-2 sm:gap-4">
          <Logo className="shrink-0" />
          <nav className="hidden items-center gap-0.5 lg:flex">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end}
                className={({ isActive }) => cn("whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-semibold text-[#172B65]/80 transition-colors hover:bg-[#F5D9CC]/50 hover:text-[#172B65]",
                  isActive && !l.to.includes("#") && "bg-[#E9E8EF] text-[#172B65]")}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            {profile ? (
              <Button asChild variant="navy" size="sm"><Link to={ROLE_HOME[profile.role]}>Dashboard</Link></Button>
            ) : (
              <Button asChild variant="ghost" size="sm"><Link to="/login">Login</Link></Button>
            )}
            <Button asChild variant="outline" size="sm"><Link to="/visitor-register">Visitor e-ID</Link></Button>
            <Button asChild variant="orange" size="sm"><Link to="/register">Register Team</Link></Button>
          </div>
          <Button variant="ghost" size="icon" className="lg:hidden shrink-0" onClick={() => setOpen(!open)} aria-label="Toggle menu">
            {open ? <X /> : <Menu />}
          </Button>
        </div>
        {open && (
          <div className="border-t border-[#E9E8EF] bg-white px-5 py-4 lg:hidden">
            <nav className="flex flex-col gap-1.5">
              {links.map((l) => <Link key={l.to} to={l.to} className="rounded-lg px-3 py-2 text-sm font-semibold text-[#172B65] hover:bg-[#F5D9CC]/40">{l.label}</Link>)}
              <div className="mt-2 grid gap-2 border-t border-[#E9E8EF] pt-3 sm:grid-cols-3">
                {profile ? (
                  <Button asChild variant="navy"><Link to={ROLE_HOME[profile.role]}>Go to Dashboard</Link></Button>
                ) : (
                  <Button asChild variant="outline"><Link to="/login">Portal Login</Link></Button>
                )}
                <Button asChild variant="outline"><Link to="/visitor-register">Visitor e-ID</Link></Button>
                <Button asChild variant="orange"><Link to="/register">Register Team</Link></Button>
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1"><Outlet /></main>

      <footer className="bg-[#101D46] text-slate-300">
        <div className="container grid gap-10 py-14 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo light subtitle="Science & Tech Fest · GMIU" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-300/80">
              The official TechManjari 2k27 portal of {COLLEGE_NAME}. Discover project ideas, form teams, get mentored, exhibit across 4 days and earn judge rankings.
            </p>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">Categories</p>
            <ul className="space-y-2 text-sm">
              {CATEGORIES.map((c) => <li key={c.slug}><Link to={`/ideas/category/${c.slug}`} className="transition-colors hover:text-[#FFB36B]">{c.name}</Link></li>)}
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">{COLLEGE_NAME}</p>
            <ul className="space-y-2 text-sm">
              <li className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F47735]" />{COLLEGE_ADDRESS}</li>
              <li className="flex gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#F47735]" />Training &amp; Placement Office</li>
              <li><Link to="/login" className="transition-colors hover:text-[#FFB36B]">Portal Login</Link></li>
              <li><Link to="/visitor-register" className="transition-colors hover:text-[#FFB36B]">Visitor Registration &amp; e-ID</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="container flex flex-col gap-2 py-5 text-xs text-slate-400 sm:flex-row sm:justify-between">
            <span>© {new Date().getFullYear()} {COLLEGE_NAME}. All rights reserved.</span>
            <span className="text-[#FFB36B]">TechManjari 2k27 · Gyanmanjari Innovative University</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
