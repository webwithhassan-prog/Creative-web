"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { inputClass, labelClass, btnPrimary, btnSecondary } from "@/lib/ui";
import { formatMoney } from "@/lib/format";
import { PartyBalanceHint } from "@/components/PartyBalanceHint";
import { quickCreateProduct } from "@/app/(dashboard)/products/actions";

type Party = { id: string; name: string };
type Product = { id: string; name: string; unit: string; lastRate: number | null };
type FormState = { error?: string };
type Row = {
  key: number;
  custom: boolean;
  productId: string;
  description: string;
  quantity: string;
  rate: string;
  amount: string;
};

let rowKey = 0;
const NEW_PRODUCT = "__new__";

function QuickProductPanel({
  onCreated,
  onCancel,
}: {
  onCreated: (product: Product) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("kg");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    const result = await quickCreateProduct(name, unit);
    setBusy(false);
    if ("error" in result) setError(result.error);
    else onCreated({ ...result.product, lastRate: null });
  }

  return (
    <div className="mt-2 space-y-2 rounded-sm border border-forest/40 bg-forest/5 p-3">
      <p className="text-xs font-semibold text-forest-dark">New product</p>
      <div className="flex flex-wrap gap-2">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") onCancel();
          }}
          aria-label="New product name"
          placeholder="Product name"
          className={`${inputClass} min-w-0 flex-[3]`}
        />
        <input
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          aria-label="Unit"
          placeholder="kg"
          list="unit-options"
          className={`${inputClass} w-24 flex-1`}
        />
        <datalist id="unit-options">
          {["kg", "litre", "bag", "drum", "pcs", "meter"].map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
      </div>
      {error && <p className="text-xs text-maroon">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={busy || !name.trim()} className={`${btnPrimary} px-3 py-1.5 text-xs`}>
          {busy ? "Adding…" : "Add product"}
        </button>
        <button type="button" onClick={onCancel} className={`${btnSecondary} px-3 py-1.5 text-xs`}>
          Cancel
        </button>
      </div>
    </div>
  );
}

const emptyRow = (): Row => ({
  key: rowKey++,
  custom: false,
  productId: "",
  description: "",
  quantity: "",
  rate: "",
  amount: "",
});

export type InvoiceDefaults = {
  invoiceNo: string;
  partyRef: string | null;
  date: string;
  partyId: string;
  kind: "NORMAL" | "RETURN";
  taxRate: number | null;
  notes: string | null;
  items: {
    productId: string | null;
    description: string | null;
    quantity: number | null;
    rate: number | null;
    amount: number;
  }[];
};

/** Content of an existing invoice used to start a new one ("Copy as new"). */
export type InvoicePrefill = Pick<InvoiceDefaults, "partyId" | "kind" | "taxRate" | "items">;

function rowsFrom(items?: InvoiceDefaults["items"]): Row[] {
  if (!items || items.length === 0) return [emptyRow()];
  return items.map((it) => ({
    key: rowKey++,
    custom: !it.productId,
    productId: it.productId ?? "",
    description: it.description ?? "",
    quantity: it.quantity != null ? String(it.quantity) : "",
    rate: it.rate != null ? String(it.rate) : "",
    amount: it.productId ? "" : String(it.amount),
  }));
}

export function InvoiceForm({
  mode,
  parties,
  products,
  defaultPartyId,
  invoiceNo,
  invoiceNoSuggestions,
  invoiceNoAlternatives,
  returnInvoiceNo,
  balances,
  defaultTaxRate,
  defaults,
  prefill,
  prefillRef,
  submitLabel,
  action,
  cancelHref,
}: {
  mode: "PURCHASE" | "SALE";
  parties: Party[];
  products: Product[];
  defaultPartyId?: string;
  invoiceNo: string;
  invoiceNoSuggestions?: Record<string, string>;
  /** Second numbering style offered per party (e.g. customer-code series next to the plain sequence). */
  invoiceNoAlternatives?: Record<string, string>;
  /** Next number for returns, when returns keep their own sequence. */
  returnInvoiceNo?: string;
  balances?: Record<string, number>;
  defaultTaxRate?: number;
  defaults?: InvoiceDefaults;
  prefill?: InvoicePrefill;
  prefillRef?: string;
  submitLabel?: string;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  cancelHref: string;
}) {
  const source = defaults ?? prefill;
  const [state, formAction, pending] = useActionState(action, {});
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(source?.items));
  const [kind, setKind] = useState<"NORMAL" | "RETURN">(source?.kind ?? "NORMAL");
  const [taxEnabled, setTaxEnabled] = useState(source ? source.taxRate !== null : false);
  const [taxRate, setTaxRate] = useState(String(source?.taxRate ?? defaultTaxRate ?? 18));

  const initialPartyId = source?.partyId ?? defaultPartyId ?? "";
  const [partyId, setPartyId] = useState(initialPartyId);
  const [invoiceNoValue, setInvoiceNoValue] = useState(
    () =>
      defaults?.invoiceNo ??
      (source?.kind === "RETURN" && returnInvoiceNo ? returnInvoiceNo : undefined) ??
      (initialPartyId ? invoiceNoSuggestions?.[initialPartyId] : undefined) ??
      invoiceNo
  );

  function handleKindChange(next: "NORMAL" | "RETURN") {
    setKind(next);
    if (defaults || !returnInvoiceNo) return;
    // Swap between the sale and return sequences unless the number was typed by hand.
    if (next === "RETURN" && invoiceNoValue === invoiceNo) setInvoiceNoValue(returnInvoiceNo);
    if (next === "NORMAL" && invoiceNoValue === returnInvoiceNo) setInvoiceNoValue(invoiceNo);
  }
  const invoiceNoRef = useRef<HTMLInputElement>(null);
  const [received, setReceived] = useState("");

  function handlePartyChange(id: string) {
    setPartyId(id);
    // Only auto-number on create — never overwrite an existing invoice's number.
    if (!defaults) {
      const suggestion = invoiceNoSuggestions?.[id];
      if (suggestion) {
        setInvoiceNoValue(suggestion);
        requestAnimationFrame(() => invoiceNoRef.current?.select());
      }
    }
  }

  const [productList, setProductList] = useState<Product[]>(products);
  const [addingFor, setAddingFor] = useState<number | null>(null);
  const productMap = useMemo(() => new Map(productList.map((p) => [p.id, p])), [productList]);

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        if (patch.productId && !r.rate) {
          const product = productMap.get(patch.productId);
          if (product?.lastRate) next.rate = String(product.lastRate);
        }
        return next;
      })
    );
  }

  const subtotal = rows.reduce((sum, r) => {
    if (r.custom) return sum + (Number(r.amount) || 0);
    return sum + (Number(r.quantity) || 0) * (Number(r.rate) || 0);
  }, 0);
  const taxAmount = taxEnabled ? (subtotal * (Number(taxRate) || 0)) / 100 : 0;
  const grandTotal = subtotal + taxAmount;

  const itemsJson = JSON.stringify(
    rows
      .filter((r) => (r.custom ? r.description.trim() && Number(r.amount) > 0 : r.productId && r.quantity))
      .map((r) =>
        r.custom
          ? { description: r.description.trim(), amount: Number(r.amount) || 0 }
          : { productId: r.productId, quantity: Number(r.quantity), rate: Number(r.rate) || 0 }
      )
  );

  const partyLabel = mode === "PURCHASE" ? "Supplier" : "Customer";
  const refLabel =
    mode === "PURCHASE" ? "Supplier's Invoice No." : kind === "RETURN" ? "Original Invoice No." : "Customer PO / Ref No.";
  const isReturn = kind === "RETURN";
  const noun = mode === "PURCHASE" ? "Purchase" : "Sale";

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="items" value={itemsJson} />
      <input type="hidden" name="kind" value={kind} />

      <div className="no-print flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => handleKindChange("NORMAL")}
          className={`rounded-sm border px-3 py-1.5 text-sm font-semibold transition ${
            !isReturn ? "border-forest bg-forest text-paper" : "border-rule-strong bg-paper text-ink-soft hover:bg-paper-alt"
          }`}
        >
          {noun}
        </button>
        <button
          type="button"
          onClick={() => handleKindChange("RETURN")}
          className={`rounded-sm border px-3 py-1.5 text-sm font-semibold transition ${
            isReturn ? "border-maroon bg-maroon text-paper" : "border-rule-strong bg-paper text-ink-soft hover:bg-paper-alt"
          }`}
        >
          {noun} Return
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-2">
          <label className={labelClass} htmlFor="partyId">
            {partyLabel}
          </label>
          <select
            id="partyId"
            name="partyId"
            required
            value={partyId}
            onChange={(e) => handlePartyChange(e.target.value)}
            className={inputClass}
          >
            <option value="" disabled>
              Select {partyLabel.toLowerCase()}…
            </option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {partyId && balances && partyId in balances && <PartyBalanceHint balance={balances[partyId]} />}
        </div>
        <div>
          <label className={labelClass} htmlFor="invoiceNo">
            Invoice No.
          </label>
          <input
            id="invoiceNo"
            name="invoiceNo"
            required
            ref={invoiceNoRef}
            value={invoiceNoValue}
            onChange={(e) => setInvoiceNoValue(e.target.value)}
            className={`${inputClass} tabular`}
          />
          {!defaults && partyId && invoiceNoAlternatives?.[partyId] && (
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Numbering style">
              {[invoiceNoSuggestions?.[partyId] ?? invoiceNo, invoiceNoAlternatives[partyId]].map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setInvoiceNoValue(option)}
                  aria-pressed={invoiceNoValue === option}
                  className={`tabular rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                    invoiceNoValue === option
                      ? "border-forest bg-forest text-paper"
                      : "border-rule-strong bg-paper text-ink-soft hover:text-ink"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          )}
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
        <div className="sm:col-span-2 lg:col-span-2">
          <label className={labelClass} htmlFor="partyRef">
            {refLabel} <span className="font-normal normal-case tracking-normal">(optional)</span>
          </label>
          <input
            id="partyRef"
            name="partyRef"
            defaultValue={defaults?.partyRef ?? prefillRef ?? ""}
            placeholder={
              mode === "PURCHASE"
                ? "e.g. N957 — number printed on their invoice"
                : kind === "RETURN"
                  ? "e.g. 59 — the sale invoice being returned"
                  : "e.g. PO-1182"
            }
            className={`${inputClass} tabular`}
          />
        </div>
      </div>

      <div className="ledger-sheet rounded-md">
        <div className="hidden border-b border-rule-strong bg-paper-alt/70 text-xs font-semibold uppercase tracking-wide text-ink-soft sm:grid sm:grid-cols-[minmax(0,1fr)_7rem_4rem_7rem_8rem_2.5rem] sm:items-center">
          <div className="py-3 pl-6 pr-4">Product / Description</div>
          <div className="px-2 py-3 text-right">Quantity</div>
          <div className="px-2 py-3">Unit</div>
          <div className="px-2 py-3 text-right">Rate</div>
          <div className="px-2 py-3 text-right">Amount</div>
          <div />
        </div>

        <div className="divide-y divide-rule">
          {rows.map((row, idx) => {
            const product = productMap.get(row.productId);
            const amount = row.custom ? Number(row.amount) || 0 : (Number(row.quantity) || 0) * (Number(row.rate) || 0);
            return (
              <div
                key={row.key}
                className="grid grid-cols-3 gap-x-3 gap-y-2 p-4 sm:grid-cols-[minmax(0,1fr)_7rem_4rem_7rem_8rem_2.5rem] sm:items-start sm:gap-0 sm:py-2 sm:pl-6 sm:pr-0"
              >
                <div className="col-span-3 flex items-start gap-2 sm:col-span-1 sm:pr-4">
                  <span className="mt-2 text-xs font-semibold text-ink-soft sm:hidden">{idx + 1}.</span>
                  <div className="min-w-0 flex-1 space-y-1">
                    {row.custom ? (
                      <input
                        value={row.description}
                        onChange={(e) => updateRow(row.key, { description: e.target.value })}
                        required
                        aria-label="Description"
                        placeholder="Description, e.g. Freight charges"
                        className={inputClass}
                      />
                    ) : (
                      <select
                        value={row.productId}
                        onChange={(e) =>
                          e.target.value === NEW_PRODUCT
                            ? setAddingFor(row.key)
                            : updateRow(row.key, { productId: e.target.value })
                        }
                        required
                        aria-label="Product"
                        className={inputClass}
                      >
                        <option value="" disabled>
                          Select product…
                        </option>
                        <option value={NEW_PRODUCT}>＋ Add new product…</option>
                        {productList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {addingFor === row.key && (
                      <QuickProductPanel
                        onCancel={() => setAddingFor(null)}
                        onCreated={(product) => {
                          setProductList((prev) =>
                            prev.some((p) => p.id === product.id)
                              ? prev
                              : [...prev, product].sort((a, b) => a.name.localeCompare(b.name))
                          );
                          updateRow(row.key, { productId: product.id });
                          setAddingFor(null);
                        }}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateRow(
                          row.key,
                          row.custom
                            ? { custom: false, description: "", amount: "" }
                            : { custom: true, productId: "", quantity: "", rate: "" }
                        )
                      }
                      className="text-xs font-medium text-ink-soft hover:text-forest hover:underline"
                    >
                      {row.custom ? "Use a product instead" : "No product? Add a custom line"}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== row.key) : prev))}
                    className="flex h-9 w-9 shrink-0 items-center justify-center text-ink-soft transition hover:text-maroon sm:hidden"
                    aria-label="Remove line"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                {row.custom ? (
                  <div className="hidden sm:col-span-3 sm:block" />
                ) : (
                  <>
                    <label className="block sm:px-2">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-soft sm:hidden">
                        Qty{product ? ` (${product.unit})` : ""}
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.001"
                        min="0"
                        value={row.quantity}
                        onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                        required
                        aria-label="Quantity"
                        className={`${inputClass} tabular text-right`}
                      />
                    </label>
                    <div className="hidden px-2 pt-2 text-sm text-ink-soft sm:block">{product?.unit ?? "—"}</div>
                    <label className="block sm:px-2">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-soft sm:hidden">
                        Rate
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={row.rate}
                        onChange={(e) => updateRow(row.key, { rate: e.target.value })}
                        required
                        aria-label="Rate"
                        className={`${inputClass} tabular text-right`}
                      />
                    </label>
                  </>
                )}

                <div className={`${row.custom ? "col-span-3" : ""} sm:col-span-1 sm:px-2`}>
                  <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-soft sm:hidden">
                    Amount
                  </span>
                  {row.custom ? (
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0.01"
                      value={row.amount}
                      onChange={(e) => updateRow(row.key, { amount: e.target.value })}
                      required
                      aria-label="Amount"
                      placeholder="Amount"
                      className={`${inputClass} tabular text-right`}
                    />
                  ) : (
                    <p className="tabular pt-2 text-right text-sm font-medium text-ink">{formatMoney(amount)}</p>
                  )}
                </div>

                <div className="hidden pt-1 text-center sm:block">
                  <button
                    type="button"
                    onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== row.key) : prev))}
                    className="flex h-8 w-8 items-center justify-center text-ink-soft transition hover:text-maroon"
                    aria-label="Remove line"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="border-t border-rule-strong px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, emptyRow()])}
            className="flex items-center gap-1.5 text-sm font-semibold text-forest hover:underline"
          >
            <Plus size={15} /> Add Line
          </button>
        </div>

        <dl className="space-y-2 border-t border-rule-strong px-4 py-3 text-sm sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-ink-soft">Subtotal</dt>
            <dd className="tabular text-ink">{formatMoney(subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt>
              <label className="flex flex-wrap items-center gap-2 text-ink-soft">
                <input
                  type="checkbox"
                  name="taxEnabled"
                  checked={taxEnabled}
                  onChange={(e) => setTaxEnabled(e.target.checked)}
                  className="h-4 w-4 accent-forest"
                />
                Apply tax
                {taxEnabled && (
                  <span className="flex items-center gap-1">
                    <input
                      type="number"
                      inputMode="decimal"
                      name="taxRate"
                      step="0.01"
                      min="0"
                      max="100"
                      value={taxRate}
                      onChange={(e) => setTaxRate(e.target.value)}
                      aria-label="Tax rate"
                      className="w-16 rounded-sm border border-rule-strong bg-paper px-1.5 py-0.5 text-right text-sm tabular"
                    />
                    %
                  </span>
                )}
              </label>
            </dt>
            <dd className="tabular text-ink">{taxEnabled ? formatMoney(taxAmount) : "—"}</dd>
          </div>
        </dl>
        <div className="flex items-center justify-between gap-4 border-t-2 border-rule-strong bg-paper-alt/70 px-4 py-3 sm:px-6">
          <span className="font-semibold text-ink">{isReturn ? "Return Total" : "Total"}</span>
          <span className="tabular font-serif text-lg font-bold text-forest-dark">{formatMoney(grandTotal)}</span>
        </div>
      </div>

      {mode === "SALE" && !defaults && !isReturn && (
        <div className="ledger-sheet rounded-md p-4 sm:p-6">
          <p className="mb-3 text-sm font-semibold text-ink">
            Payment received now <span className="font-normal text-ink-soft">(optional)</span>
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="receivedAmount">
                Amount received
              </label>
              <input
                id="receivedAmount"
                name="receivedAmount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={received}
                onChange={(e) => setReceived(e.target.value)}
                placeholder="0"
                className={`${inputClass} tabular`}
              />
              <button
                type="button"
                onClick={() => setReceived(grandTotal.toFixed(2))}
                disabled={grandTotal <= 0}
                className="mt-1.5 text-xs font-semibold text-forest hover:underline disabled:opacity-40"
              >
                Full amount ({formatMoney(grandTotal)})
              </button>
            </div>
            <div>
              <label className={labelClass} htmlFor="receivedMethod">
                Method
              </label>
              <select id="receivedMethod" name="receivedMethod" defaultValue="Cash" className={inputClass}>
                <option>Cash</option>
                <option>Bank Transfer</option>
                <option>Cheque</option>
                <option>Online</option>
              </select>
            </div>
            <div>
              <p className={labelClass}>Balance on this invoice</p>
              <p className="tabular py-2 font-serif text-lg font-bold text-forest-dark">
                {formatMoney(Math.max(grandTotal - (Number(received) || 0), 0))}
              </p>
            </div>
          </div>
        </div>
      )}

      <div>
        <label className={labelClass} htmlFor="notes">
          Notes
        </label>
        <textarea id="notes" name="notes" rows={2} defaultValue={defaults?.notes ?? ""} className={inputClass} />
      </div>

      {state.error && (
        <p role="alert" className="rounded-sm border border-maroon/30 bg-maroon/5 px-3 py-2 text-sm text-maroon">
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending ? "Saving…" : submitLabel ?? `Save ${isReturn ? `${noun} Return` : noun}`}
        </button>
        <Link href={cancelHref} className={btnSecondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
