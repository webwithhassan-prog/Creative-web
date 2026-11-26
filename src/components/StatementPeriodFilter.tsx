import Link from "next/link";
import clsx from "clsx";
import { inputClass, labelClass, btnSecondary } from "@/lib/ui";

const iso = (d: Date) => d.toISOString().slice(0, 10);

function presets(today: Date) {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  // Pakistan's financial year runs 1 July – 30 June.
  const fyStartYear = m >= 6 ? y : y - 1;
  return [
    { label: "This month", from: iso(new Date(Date.UTC(y, m, 1))), to: undefined },
    { label: "Last 3 months", from: iso(new Date(Date.UTC(y, m - 2, 1))), to: undefined },
    { label: "This financial year", from: `${fyStartYear}-07-01`, to: undefined },
    { label: "Last financial year", from: `${fyStartYear - 1}-07-01`, to: `${fyStartYear}-06-30` },
  ];
}

export function StatementPeriodFilter({ partyId, from, to }: { partyId: string; from?: string; to?: string }) {
  const base = `/parties/${partyId}`;
  const hrefFor = (f?: string, t?: string) => {
    const q = new URLSearchParams({ ...(f ? { from: f } : {}), ...(t ? { to: t } : {}) }).toString();
    return q ? `${base}?${q}` : base;
  };
  const items = presets(new Date());

  return (
    <div className="no-print mb-4 space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Statement period">
        <Link
          href={base}
          className={clsx(
            "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
            !from && !to ? "border-forest bg-forest text-paper" : "border-rule-strong bg-paper text-ink-soft hover:text-ink"
          )}
        >
          All time
        </Link>
        {items.map((p) => (
          <Link
            key={p.label}
            href={hrefFor(p.from, p.to)}
            className={clsx(
              "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
              from === p.from && to === p.to
                ? "border-forest bg-forest text-paper"
                : "border-rule-strong bg-paper text-ink-soft hover:text-ink"
            )}
          >
            {p.label}
          </Link>
        ))}
      </div>
      <form action={base} className="flex flex-wrap items-end gap-3">
        <div>
          <label className={labelClass} htmlFor="from">
            From
          </label>
          <input id="from" name="from" type="date" defaultValue={from} className={inputClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="to">
            To
          </label>
          <input id="to" name="to" type="date" defaultValue={to} className={inputClass} />
        </div>
        <button type="submit" className={btnSecondary}>
          Show period
        </button>
      </form>
    </div>
  );
}
