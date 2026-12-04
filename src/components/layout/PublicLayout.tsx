import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ChevronDown, GraduationCap, Mail, MapPin, Menu, ShieldCheck, Users, X } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CATEGORIES, COLLEGE_ADDRESS, COLLEGE_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useAuth, ROLE_HOME } from "@/contexts/AuthContext";
import { useEffect } from "react";

const links = [
  { to: "/", label: "Home", end: true },
  { to: "/ideas", label: "Explore Ideas" },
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
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-lg">
        <div className="container flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end}
                className={({ isActive }) => cn("rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-navy",
                  isActive && !l.to.includes("#") && "text-navy")}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {profile ? (
              <Button asChild variant="navy"><Link to={ROLE_HOME[profile.role]}>Go to dashboard</Link></Button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost">Login <ChevronDown /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild><Link to="/team/login"><Users /> Team Leader</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/mentor/login"><GraduationCap /> Mentor</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link to="/tpo/login"><ShieldCheck /> TPO Admin</Link></DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button asChild><Link to="/register">Register Your Team</Link></Button>
          </div>
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu">
            {open ? <X /> : <Menu />}
          </Button>
        </div>
        {open && (
          <div className="border-t bg-white px-6 py-4 md:hidden">
            <nav className="flex flex-col gap-1">
              {links.map((l) => <Link key={l.to} to={l.to} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">{l.label}</Link>)}
              <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Login</Link>
              <Button asChild className="mt-2"><Link to="/register">Register Your Team</Link></Button>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1"><Outlet /></main>

      <footer className="bg-navy text-slate-300">
        <div className="container grid gap-10 py-14 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo light subtitle="Ideas · Teams · Mentorship" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              The innovation management platform of {COLLEGE_NAME}. Discover project ideas, form teams, get mentored and take your concepts to final approval.
            </p>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">Categories</p>
            <ul className="space-y-2 text-sm">
              {CATEGORIES.map((c) => <li key={c.slug}><Link to={`/ideas/category/${c.slug}`} className="hover:text-white">{c.name}</Link></li>)}
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-white">{COLLEGE_NAME}</p>
            <ul className="space-y-2 text-sm">
              <li className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal" />{COLLEGE_ADDRESS}</li>
              <li className="flex gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-teal" />Training &amp; Placement Office</li>
              <li><Link to="/tpo/login" className="hover:text-white">TPO Admin Login</Link></li>
              <li><Link to="/mentor/login" className="hover:text-white">Mentor Login</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="container flex flex-col gap-2 py-5 text-xs text-slate-500 sm:flex-row sm:justify-between">
            <span>© {new Date().getFullYear()} {COLLEGE_NAME}. All rights reserved.</span>
            <span>Innovate Hub · Phase 1</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
