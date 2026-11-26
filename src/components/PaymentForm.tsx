"use client";

import { useActionState, useRef, useState } from "react";
import { PartyBalanceHint } from "@/components/PartyBalanceHint";
import Link from "next/link";
import { inputClass, labelClass, btnPrimary, btnSecondary } from "@/lib/ui";
import type { FormState } from "@/app/(dashboard)/payments/actions";

type Party = { id: string; name: string; type: "SUPPLIER" | "CUSTOMER" };
type Defaults = {
  partyId?: string;
  direction?: "IN" | "OUT";
  date?: string;
  amount?: number;
  method?: string;
  reference?: string | null;
  notes?: string | null;
};

export function PaymentForm({
  parties,
  defaultPartyId,
  balances,
  linkedInvoice,
  defaults,
  submitLabel,
  action,
}: {
  parties: Party[];
  defaultPartyId?: string;
  balances?: Record<string, number>;
  /** Sale invoice this payment is being received against. */
  linkedInvoice?: { id: string; invoiceNo: string; isReturn: boolean; balanceDue: number };
  defaults?: Defaults;
  submitLabel?: string;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const initialPartyId = defaults?.partyId ?? defaultPartyId;
  const defaultParty = parties.find((p) => p.id === initialPartyId);
  const [direction, setDirection] = useState<"IN" | "OUT">(
    defaults?.direction ??
      (linkedInvoice ? (linkedInvoice.isReturn ? "OUT" : "IN") : defaultParty?.type === "CUSTOMER" ? "IN" : "OUT")
  );
  const [partyId, setPartyId] = useState(initialPartyId ?? "");
  const amountRef = useRef<HTMLInputElement>(null);
  const balance = balances && partyId ? balances[partyId] : undefined;

  return (
    <form action={formAction} className="space-y-5">
      {linkedInvoice && (
        <>
          <input type="hidden" name="saleInvoiceId" value={linkedInvoice.id} />
          <p className="rounded-sm border border-forest/30 bg-forest/5 px-3 py-2 text-sm text-forest-dark">
            {linkedInvoice.isReturn ? "Refund against sale return" : "Receiving against invoice"}{" "}
            <span className="font-semibold">{linkedInvoice.invoiceNo}</span> — it will show as{" "}
            {linkedInvoice.isReturn ? "paid" : "received"} on that document.
          </p>
        </>
      )}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="partyId">
            Account
          </label>
          <select
            id="partyId"
            name="partyId"
            required
            defaultValue={initialPartyId ?? ""}
            onChange={(e) => {
              setPartyId(e.target.value);
              const party = parties.find((p) => p.id === e.target.value);
              if (party) setDirection(party.type === "CUSTOMER" ? "IN" : "OUT");
            }}
            className={inputClass}
          >
            <option value="" disabled>
              Select account…
            </option>
            <optgroup label="Suppliers">
              {parties
                .filter((p) => p.type === "SUPPLIER")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Customers">
              {parties
                .filter((p) => p.type === "CUSTOMER")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </optgroup>
          </select>
          {balance !== undefined && (
            <PartyBalanceHint
              balance={balance}
              action={
                !defaults && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!amountRef.current) return;
                      amountRef.current.value = Math.abs(balance).toFixed(2);
                      setDirection(balance < 0 ? "OUT" : "IN");
                      amountRef.current.focus();
                    }}
                    className="font-semibold text-forest underline-offset-2 hover:underline"
                  >
                    {balance < 0 ? "Pay full balance" : "Receive full balance"}
                  </button>
                )
              }
            />
          )}
        </div>

        <div className="sm:col-span-2">
          <label className={labelClass}>Direction</label>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="direction"
                value="OUT"
                checked={direction === "OUT"}
                onChange={() => setDirection("OUT")}
                className="accent-forest"
              />
              Payment Made (to supplier)
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="radio"
                name="direction"
                value="IN"
                checked={direction === "IN"}
                onChange={() => setDirection("IN")}
                className="accent-forest"
              />
              Payment Received (from customer)
            </label>
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="date">
            Date
          </label>
          <input
            id="date"
            name="date"
            type="date"
            required
            defaultValue={defaults?.date ?? new Date().toISOString().slice(0, 10)}
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="amount">
            Amount
          </label>
          <input
            id="amount"
            name="amount"
            ref={amountRef}
            inputMode="decimal"
            type="number"
            step="0.01"
            min="0.01"
            required
            defaultValue={defaults?.amount ?? (linkedInvoice ? linkedInvoice.balanceDue.toFixed(2) : undefined)}
            className={`${inputClass} tabular`}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="method">
            Method
          </label>
          <select
            id="method"
            name="method"
            defaultValue={defaults?.method ?? "Cash"}
            required
            className={inputClass}
          >
            <option>Cash</option>
            <option>Bank Transfer</option>
            <option>Cheque</option>
            <option>Online</option>
          </select>
        </div>

        <div>
          <label className={labelClass} htmlFor="reference">
            Reference No.
          </label>
          <input
            id="reference"
            name="reference"
            defaultValue={
              defaults?.reference ??
              (linkedInvoice ? `${linkedInvoice.isReturn ? "Sale return" : "Invoice"} ${linkedInvoice.invoiceNo}` : "")
            }
            placeholder="e.g. Style Payment, T&C SNB, cheque #"
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label className={labelClass} htmlFor="notes">
            Notes
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={2}
            defaultValue={defaults?.notes ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      {state.error && (
        <p className="rounded-sm border border-maroon/30 bg-maroon/5 px-3 py-2 text-sm text-maroon">
          {state.error}
        </p>
      )}

      <div className="flex gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "Saving…" : submitLabel ?? "Record Payment"}
        </button>
        <Link href="/payments" className={btnSecondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
