import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return <img src="/logo.svg" alt="" className={cn("h-9 w-9", className)} />;
}

export function Logo({ to = "/", light, className, subtitle }: { to?: string; light?: boolean; className?: string; subtitle?: string }) {
  return (
    <Link to={to} className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="leading-tight">
        <span className={cn("block text-[15px] font-extrabold tracking-tight", light ? "text-white" : "text-navy")}>
          INNOVATE<span className="text-teal"> HUB</span>
        </span>
        {subtitle && <span className={cn("block text-[11px] font-medium", light ? "text-slate-300" : "text-slate-500")}>{subtitle}</span>}
      </span>
    </Link>
  );
}
