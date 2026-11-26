import { formatMoneyPk, formatDateDashed, formatQty } from "@/lib/format";
import { amountInWordsInvoice } from "@/lib/amountInWords";

export const DEFAULT_INVOICE_TERMS = "Thank you for doing business with us.";

/** Everything the printed/PDF invoice needs, already formatted for display. */
export type InvoiceDoc = {
  title: string;
  isReturn: boolean;
  company: { name: string; phone?: string; email?: string; address?: string; gstin?: string; logo?: string };
  partyHeading: string;
  detailsHeading: string;
  billTo: { name: string; phone?: string; address?: string; gstin?: string };
  invoiceNo: string;
  date: string;
  /** Extra detail lines, e.g. customer PO no. */
  extraDetails: { label: string; value: string }[];
  /** For returns: the sale invoice being returned against. */
  original?: { invoiceNo: string; date?: string };
  items: { name: string; qty: string; unit: string; rate: string; amount: string }[];
  totalQty: string;
  totalAmount: string;
  summary: { label: string; value: string; bold?: boolean }[];
  wordsLabel: string;
  amountInWords: string;
  payment: { label: string; value: string; balance: string };
  terms?: string;
  notes?: string;
  filename: string;
};

type Numeric = number | string | { toString(): string };

export function buildSaleInvoiceDoc(args: {
  company: { name: string; phone: string | null; email: string | null; address: string | null; gstin: string | null; logo: string | null; invoiceTerms: string | null };
  party: { name: string; phone: string | null; address: string | null; gstin: string | null };
  invoice: {
    invoiceNo: string;
    partyRef: string | null;
    date: Date;
    kind: "NORMAL" | "RETURN";
    subtotal: Numeric;
    taxRate: Numeric | null;
    taxAmount: Numeric;
    totalAmount: Numeric;
    notes: string | null;
  };
  items: { name: string; quantity: Numeric | null; unit: string | null; rate: Numeric | null; amount: Numeric }[];
  /** Received against an invoice, or refunded against a return. */
  settled: number;
  /** For returns: date of the original invoice, when it is in the system. */
  originalDate?: Date | null;
}): InvoiceDoc {
  const { company, party, invoice, items, settled } = args;
  const isReturn = invoice.kind === "RETURN";
  const total = Number(invoice.totalAmount);
  const productLines = items.filter((i) => i.quantity !== null);
  const capitalize = (u: string | null) => (u ? u.charAt(0).toUpperCase() + u.slice(1) : "-");

  const summary: InvoiceDoc["summary"] = [{ label: "Sub Total", value: formatMoneyPk(invoice.subtotal) }];
  if (invoice.taxRate !== null) {
    summary.push({ label: `Tax (${Number(invoice.taxRate)}%)`, value: formatMoneyPk(invoice.taxAmount) });
  }
  summary.push({ label: "Total", value: formatMoneyPk(total), bold: true });

  return {
    title: isReturn ? "Sale Return" : "Invoice",
    isReturn,
    company: {
      name: company.name,
      phone: company.phone ?? undefined,
      email: company.email ?? undefined,
      address: company.address ?? undefined,
      gstin: company.gstin ?? undefined,
      logo: company.logo ?? undefined,
    },
    partyHeading: isReturn ? "Return From:" : "Bill To:",
    detailsHeading: isReturn ? "Return Details:" : "Invoice Details:",
    billTo: {
      name: party.name,
      phone: party.phone ?? undefined,
      address: party.address ?? undefined,
      gstin: party.gstin ?? undefined,
    },
    invoiceNo: invoice.invoiceNo,
    date: formatDateDashed(invoice.date),
    extraDetails: !isReturn && invoice.partyRef ? [{ label: "PO / Ref No.", value: invoice.partyRef }] : [],
    original:
      isReturn && invoice.partyRef
        ? { invoiceNo: invoice.partyRef, date: args.originalDate ? formatDateDashed(args.originalDate) : undefined }
        : undefined,
    items: items.map((i) => ({
      name: i.name,
      qty: i.quantity !== null ? formatQty(i.quantity) : "",
      unit: i.quantity !== null ? capitalize(i.unit) : "",
      rate: i.rate !== null ? formatMoneyPk(i.rate) : "",
      amount: formatMoneyPk(i.amount),
    })),
    totalQty: productLines.length ? formatQty(productLines.reduce((s, i) => s + Number(i.quantity), 0)) : "",
    totalAmount: formatMoneyPk(total),
    summary,
    wordsLabel: isReturn ? "Amount In Words :" : "Invoice Amount In Words :",
    amountInWords: amountInWordsInvoice(total),
    payment: {
      label: isReturn ? "Paid" : "Received",
      value: formatMoneyPk(settled),
      balance: formatMoneyPk(Math.max(total - settled, 0)),
    },
    terms: isReturn ? undefined : company.invoiceTerms?.trim() || DEFAULT_INVOICE_TERMS,
    notes: invoice.notes ?? undefined,
    filename: `${isReturn ? "Sale_Return" : "Invoice"}_${invoice.invoiceNo}_${formatDateDashed(invoice.date)}`.replace(/[^a-z0-9_-]+/gi, "-"),
  };
}
