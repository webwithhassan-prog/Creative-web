import type { LucideIcon } from "lucide-react";
import clsx from "clsx";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: "neutral" | "good" | "bad";
}) {
  return (
    <div className="ledger-sheet min-w-0 rounded-md p-4 sm:p-5 sm:pl-6">
      <div className="flex items-start justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
          {label}
        </p>
        <Icon size={18} className="shrink-0 text-gold" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <p
        className={clsx(
          "tabular mt-2 font-serif text-base font-bold [overflow-wrap:anywhere] min-[400px]:text-lg sm:text-xl 2xl:text-2xl",
          tone === "good" && "text-forest",
          tone === "bad" && "text-maroon",
          tone === "neutral" && "text-ink"
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}
