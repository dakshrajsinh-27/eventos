import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 shadow-sm ring-1 ring-slate-200/80", className)}>
      <img src="/techmanjari-logo.png" alt="TechManjari 2k27" className="h-full w-full object-contain" />
    </span>
  );
}

export function Logo({ to = "/", light, className, subtitle }: { to?: string; light?: boolean; className?: string; subtitle?: string }) {
  return (
    <Link to={to} className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="leading-tight">
        <span className={cn("font-display block text-[15px] font-bold tracking-tight", light ? "text-white" : "text-[#172B65]")}>
          TECHMANJARI <span className={cn("font-extrabold", light ? "text-[#FFB36B]" : "text-[#F47735]")}>2k27</span>
        </span>
        {subtitle && <span className={cn("block text-[11px] font-medium", light ? "text-slate-300" : "text-[#172B65]/70")}>{subtitle}</span>}
      </span>
    </Link>
  );
}
