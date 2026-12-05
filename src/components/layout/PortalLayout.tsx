import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Calendar, ChevronDown, Globe, KeyRound, LogOut, Menu, UserCircle, X, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { NotificationBell } from "@/components/common/NotificationBell";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ROLE_LABEL, useAuth } from "@/contexts/AuthContext";
import { useEdition } from "@/contexts/EditionContext";
import { EDITIONS, EVENT_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { EditionYear } from "@/types/database";

export interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: number }

export function PortalLayout({ base, title, nav, accent = "royal" }: { base: string; title: string; nav: NavItem[]; accent?: "royal" | "teal" | "violet" | "amber" }) {
  const { profile, signOut } = useAuth();
  const { edition, setEdition } = useEdition();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => setOpen(false), [location.pathname]);

  const logout = async () => {
    await signOut();
    navigate("/login", { replace: true });
  };

  const accentCls = { royal: "bg-[#F47735]", teal: "bg-[#F47735]", violet: "bg-[#FFB36B]", amber: "bg-[#F47735]" }[accent];

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Logo to={base} light subtitle={title} />
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4 scrollbar-thin">
        {nav.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end}
            className={({ isActive }) => cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              isActive ? "bg-[#172B65] text-white shadow-sm" : "text-slate-300 hover:bg-white/5 hover:text-[#FFB36B]")}>
            {({ isActive }) => (
              <>
                <span className={cn("h-5 w-1 rounded-full transition-colors", isActive ? accentCls : "bg-transparent")} />
                <item.icon className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {!!item.badge && <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{item.badge}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white">
          <span className="w-1" /><LogOut className="h-[18px] w-[18px]" /> Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F8F7F5]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-[#101D46] lg:block print:hidden">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#101D46]/70" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-[#101D46] shadow-xl">
            <button className="absolute right-3 top-4 text-slate-300" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="min-w-0 lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[#E9E8EF] bg-white/95 px-4 backdrop-blur sm:px-6 print:hidden">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></Button>
          <p className="hidden text-sm font-semibold text-slate-500 sm:block">{title}</p>
          {base === "/tpo" && (
            <div className="flex items-center gap-1.5 rounded-lg border bg-slate-50 px-2 py-1">
              <Calendar className="h-3.5 w-3.5 text-royal" />
              <span className="hidden text-xs font-medium text-slate-500 sm:inline">{EVENT_NAME}</span>
              <select
                aria-label="Select TechManjari Edition"
                value={edition}
                onChange={(e) => setEdition(Number(e.target.value) as EditionYear)}
                className="bg-transparent text-xs font-bold text-navy focus:outline-none"
              >
                {EDITIONS.map((yr) => <option key={yr} value={yr}>{yr}</option>)}
              </select>
            </div>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link to="/ideas"><Globe /> Public portal</Link></Button>
            <NotificationBell allLink={`${base}/notifications`} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-slate-100">
                  <Avatar name={profile?.full_name} className="h-8 w-8" />
                  <span className="hidden text-left md:block">
                    <span className="block max-w-[10rem] truncate text-sm font-semibold text-slate-800">{profile?.full_name}</span>
                    <span className="block text-[11px] text-slate-500">{profile && ROLE_LABEL[profile.role]}</span>
                  </span>
                  <ChevronDown className="hidden h-4 w-4 text-slate-400 md:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  <p className="font-semibold text-slate-800">{profile?.full_name}</p>
                  <p className="truncate text-xs text-slate-500">{profile?.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate(`${base}/profile`)}><UserCircle /> Profile</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate("/change-password")}><KeyRound /> Change Password</DropdownMenuItem>
                <DropdownMenuItem onSelect={logout} className="text-red-600 focus:bg-red-50"><LogOut /> Logout</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="page-enter p-4 sm:p-6 lg:p-8 print:p-0"><Outlet /></main>
      </div>
    </div>
  );
}
