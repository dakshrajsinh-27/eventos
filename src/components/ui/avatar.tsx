import { cn, initials } from "@/lib/utils";

export function Avatar({ name, className }: { name?: string | null; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-royal to-teal text-xs font-bold text-white",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
