"use client";

import { useActionState, useState } from "react";
import { inputClass, labelClass, btnPrimary } from "@/lib/ui";
import type { AdjustState } from "@/app/(dashboard)/products/actions";

const REASONS = ["Physical stock count", "Damaged / expired", "Sample given", "Opening stock correction"];

export function StockAdjustForm({
  action,
  currentStock,
  unit,
}: {
  action: (state: AdjustState, formData: FormData) => Promise<AdjustState>;
  currentStock: number;
  unit: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [mode, setMode] = useState<"SET" | "CHANGE">("SET");

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="mode" value={mode} />
      <div className="flex rounded-sm border border-rule-strong bg-paper p-1" role="group" aria-label="Adjustment type">
        {(
          [
            ["SET", "Set counted stock"],
            ["CHANGE", "Add / remove"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            aria-pressed={mode === value}
            className={`flex-1 rounded-sm px-3 py-1.5 text-sm font-semibold transition ${
              mode === value ? "bg-forest text-paper" : "text-ink-soft hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        <label className={labelClass} htmlFor="adjust-value">
          {mode === "SET" ? `Counted stock (${unit})` : `Quantity to add (${unit}) — use minus to remove`}
        </label>
        <input
          id="adjust-value"
          name="value"
          type="number"
          inputMode="decimal"
          step="0.001"
          required
          defaultValue={mode === "SET" ? currentStock : undefined}
          key={mode}
          placeholder={mode === "CHANGE" ? "e.g. -5" : undefined}
          className={`${inputClass} tabular`}
        />
      </div>

      <div>
        <label className={labelClass} htmlFor="adjust-reason">
          Reason
        </label>
        <input id="adjust-reason" name="reason" required list="adjust-reasons" className={inputClass} />
        <datalist id="adjust-reasons">
          {REASONS.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
      </div>

      <div>
        <label className={labelClass} htmlFor="adjust-date">
          Date
        </label>
        <input
          id="adjust-date"
          name="date"
          type="date"
          required
          defaultValue={new Date().toISOString().slice(0, 10)}
          className={inputClass}
        />
      </div>

      {state.error && (
        <p role="alert" className="rounded-sm border border-maroon/30 bg-maroon/5 px-3 py-2 text-sm text-maroon">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="rounded-sm border border-forest/30 bg-forest/5 px-3 py-2 text-sm text-forest-dark">
          {state.success}
        </p>
      )}

      <button type="submit" disabled={pending} className={`${btnPrimary} w-full`}>
        {pending ? "Saving…" : "Save adjustment"}
      </button>
    </form>
  );
}
