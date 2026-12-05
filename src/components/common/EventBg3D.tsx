import { Atom, Bot, Cpu, Lightbulb, Rocket, Settings, Sparkles } from "lucide-react";

/**
 * Lightweight 3D-shaded cute event-themed floating background elements
 * (gears, robot, rocket, atom, bulb, microchip) tinted with the TechManjari palette.
 */
export function EventBg3D({ variant = "dark" }: { variant?: "dark" | "peach" }) {
  const isDark = variant === "dark";
  const cardCls = isDark
    ? "border-white/15 bg-[#172B65]/75 text-[#FFB36B] shadow-[0_18px_35px_-10px_rgba(16,29,70,0.8)]"
    : "border-[#F47735]/25 bg-white/85 text-[#F47735] shadow-[0_18px_35px_-12px_rgba(244,119,53,0.28)]";

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Ambient gradient blobs */}
      <div
        className={
          isDark
            ? "absolute -left-24 top-12 h-80 w-80 rounded-full bg-[#F47735]/20 blur-3xl animate-float-slow"
            : "absolute -left-20 top-6 h-72 w-72 rounded-full bg-[#FFB36B]/30 blur-3xl animate-float-slow"
        }
      />
      <div
        className={
          isDark
            ? "absolute -right-24 bottom-10 h-96 w-96 rounded-full bg-[#FFB36B]/15 blur-3xl animate-float-reverse"
            : "absolute -right-20 bottom-4 h-72 w-72 rounded-full bg-[#F47735]/20 blur-3xl animate-float-reverse"
        }
      />

      {/* Cute 3D floating bot badge (top-left) */}
      <div
        className={`hidden md:flex absolute left-[4%] top-[14%] h-12 w-12 items-center justify-center rounded-2xl border backdrop-blur-md animate-float-cute ${cardCls}`}
      >
        <Bot className="h-6 w-6 text-[#F47735]" />
      </div>

      {/* Spinning 3D gear (top-center) */}
      <div
        className={`hidden lg:flex absolute left-[44%] top-[8%] h-11 w-11 items-center justify-center rounded-2xl border backdrop-blur-md animate-float-reverse ${cardCls}`}
      >
        <Settings className="h-5 w-5 text-[#FFB36B] animate-spin-slow" />
      </div>

      {/* Cute 3D rocket (bottom-left) */}
      <div
        className={`hidden md:flex absolute left-[7%] bottom-[12%] h-11 w-11 items-center justify-center rounded-2xl border backdrop-blur-md animate-float-slow ${cardCls}`}
      >
        <Rocket className="h-5 w-5 text-[#F47735]" />
      </div>

      {/* Cute 3D atom / science ring (right-top) */}
      <div
        className={`hidden lg:flex absolute right-[6%] top-[12%] h-12 w-12 items-center justify-center rounded-2xl border backdrop-blur-md animate-float-cute ${cardCls}`}
      >
        <Atom className="h-6 w-6 text-[#FFB36B] animate-spin-slow" />
      </div>

      {/* Cute 3D lightbulb / innovation spark (right-bottom) */}
      <div
        className={`hidden md:flex absolute right-[5%] bottom-[12%] h-11 w-11 items-center justify-center rounded-2xl border backdrop-blur-md animate-float-reverse ${cardCls}`}
      >
        <Lightbulb className="h-5 w-5 text-[#F47735]" />
      </div>

      {/* Subtle floating CPU chip (mid-left-center) */}
      <div
        className={`hidden xl:flex absolute left-[47%] bottom-[10%] h-10 w-10 items-center justify-center rounded-xl border backdrop-blur-md animate-float-slow ${cardCls}`}
      >
        <Cpu className="h-4 w-4 text-[#FFB36B]" />
      </div>

      {/* Tiny sparkle dot */}
      <div className="hidden lg:block absolute right-[28%] top-[7%] text-[#FFB36B]/70 animate-pulse">
        <Sparkles className="h-5 w-5" />
      </div>
    </div>
  );
}
