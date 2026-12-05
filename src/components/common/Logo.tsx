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
        <span className={cn("block text-[15px] font-extrabold tracking-tight", light ? "text-white" : "text-navy")}>
          TECHMANJARI <span className={cn("font-black", light ? "text-pink-400" : "text-pink-600")}>2k27</span>
        </span>
        {subtitle && <span className={cn("block text-[11px] font-medium", light ? "text-slate-300" : "text-slate-500")}>{subtitle}</span>}
      </span>
    </Link>
  );
}
