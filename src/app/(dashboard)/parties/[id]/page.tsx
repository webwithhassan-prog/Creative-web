import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus, Wallet, Download } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { buildPartyLedger, balanceLabel, statementForPeriod } from "@/lib/ledger";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { StatementPeriodFilter } from "@/components/StatementPeriodFilter";
import { formatMoney, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { PrintButton } from "@/components/PrintButton";
import { InvoiceLetterhead } from "@/components/InvoiceLetterhead";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { DownloadPdfButton } from "@/components/DownloadPdfButton";
import { btnPrimary, btnSecondary } from "@/lib/ui";
import { requireActiveCompany } from "@/lib/company";
import { deleteParty } from "../actions";

const TYPE_LABELS: Record<string, string> = {
  PURCHASE: "Purchase",
  PURCHASE_RETURN: "Purchase Return",
  SALE: "Sale",
  SALE_RETURN: "Sale Return",
  PAYMENT_IN: "Payment Received",
  PAYMENT_OUT: "Payment Made",
  OPENING: "Opening Balance",
};

export default async function PartyLedgerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; from?: string; to?: string }>;
}) {
  const { id } = await params;
  const { error, from: fromParam, to: toParam } = await searchParams;
  const validDay = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const from = validDay(fromParam);
  const to = validDay(toParam);
  const { active } = await requireActiveCompany();

  const party = await prisma.party.findUnique({
    where: { id },
    include: {
      purchaseInvoices: true,
      saleInvoices: true,
      payments: true,
    },
  });
  if (!party || party.companyId !== active.id) notFound();

  const allRows = buildPartyLedger(party);
  const currentBalance = allRows.length ? allRows[allRows.length - 1].balance : 0;
  const current = balanceLabel(currentBalance);

  const { rows, broughtForward, closing } = statementForPeriod(allRows, from, to);
  const { amount, side } = balanceLabel(closing);
  const bf = balanceLabel(broughtForward);
  const hasPeriod = Boolean(from || to);
  const periodLabel = hasPeriod
    ? `${from ? formatDate(from) : "Start"} to ${to ? formatDate(to) : formatDate(new Date())}`
    : null;

  const totalDebit = rows.reduce((s, r) => s + r.debit, 0);
  const totalCredit = rows.reduce((s, r) => s + r.credit, 0);

  const pdfData = {
    companyName: active.name,
    companyAddress: active.address ?? undefined,
    companyContact: [active.phone, active.email].filter(Boolean).join(" · ") || undefined,
    companyGstin: active.gstin ?? undefined,
    companyLogo: active.logo ?? undefined,
    docTitle: "Account Statement",
    date: periodLabel ?? formatDate(new Date()),
    partyLabel: party.type === "SUPPLIER" ? "Supplier" : "Customer",
    partyName: party.name,
    partyGstin: party.gstin ?? undefined,
    items: [
      ...(from
        ? [
            {
              label: `${formatDate(from)} — Balance brought forward`,
              qty: "",
              rate: "",
              amount: `${formatMoney(bf.amount)} ${bf.side}`,
            },
          ]
        : []),
      ...rows.map((row) => {
      const rowBalance = balanceLabel(row.balance);
      return {
        label: `${formatDate(row.date)} — ${TYPE_LABELS[row.type]}${row.reference ? ` (${row.reference})` : ""}`,
        qty: row.debit ? formatMoney(row.debit) : "",
        rate: row.credit ? formatMoney(row.credit) : "",
        amount: `${formatMoney(rowBalance.amount)} ${rowBalance.side}`,
      };
      }),
    ],
    subtotal: "",
    hideSubtotal: true,
    total: `${formatMoney(amount)} ${side}`,
    totalLabel: "Closing Balance",
    columnLabels: { desc: "Particulars", qty: "Debit", rate: "Credit", amount: "Balance" },
  };

  const recent = rows.slice(-8);
  const shareText = [
    `*Account statement — ${party.name}*`,
    periodLabel ? `Period: ${periodLabel}` : `As of ${formatDate(new Date())}`,
    "",
    ...(rows.length > recent.length ? [`(last ${recent.length} of ${rows.length} entries)`] : []),
    ...recent.map((r) => {
      const amt = r.debit ? `Dr ${formatMoney(r.debit)}` : `Cr ${formatMoney(r.credit)}`;
      return `${formatDate(r.date)}  ${TYPE_LABELS[r.type]}${r.reference ? ` ${r.reference}` : ""}  ${amt}`;
    }),
    "",
    `*Closing balance: ${formatMoney(amount)} ${side}* (${side === "Dr" ? "receivable" : "payable"})`,
    "",
    `— ${active.name}`,
  ].join("\n");
  const periodQuery = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();

  return (
    <>
      <PageHeader
        title={party.name}
        subtitle={`${party.type === "SUPPLIER" ? "Supplier" : "Customer"} Account Statement`}
        action={
          <div className="no-print flex flex-wrap gap-2">
            <PrintButton label="Print Statement" />
            <DownloadPdfButton data={pdfData} />
            <WhatsAppButton phone={party.phone} text={shareText} />
            <Link href={`/parties/${party.id}/export${periodQuery ? `?${periodQuery}` : ""}`} className={btnSecondary}>
              <Download size={16} /> Export CSV
            </Link>
            <Link href={`/parties/${party.id}/edit`} className={btnSecondary}>
              <Pencil size={16} /> Edit
            </Link>
            {party.type === "SUPPLIER" ? (
              <Link href={`/purchases/new?partyId=${party.id}`} className={btnPrimary}>
                <Plus size={16} /> New Purchase
              </Link>
            ) : (
              <Link href={`/sales/new?partyId=${party.id}`} className={btnPrimary}>
                <Plus size={16} /> New Sale
              </Link>
            )}
            <Link href={`/payments/new?partyId=${party.id}`} className={btnSecondary}>
              <Wallet size={16} /> Record Payment
            </Link>
          </div>
        }
      />

      {error === "has-history" && (
        <p className="no-print mb-5 rounded-sm border border-maroon/30 bg-maroon/5 px-3 py-2 text-sm text-maroon">
          This account has purchases, sales or payments recorded against it and
          cannot be deleted. Mark it inactive instead, or remove its
          transactions first.
        </p>
      )}

      <InvoiceLetterhead company={active} />

      <div className="mb-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="ledger-sheet order-2 rounded-md p-4 sm:p-6 sm:pl-6 md:order-1 md:col-span-2">
          <h2 className="mb-3 font-serif text-sm font-semibold uppercase tracking-wide text-ink-soft">
            Account Details
          </h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-soft">Phone</dt>
            <dd className="text-ink">{party.phone || "—"}</dd>
            <dt className="text-ink-soft">Email</dt>
            <dd className="text-ink">{party.email || "—"}</dd>
            <dt className="text-ink-soft">Address</dt>
            <dd className="text-ink">{party.address || "—"}</dd>
            <dt className="text-ink-soft">GSTIN</dt>
            <dd className="text-ink">{party.gstin || "—"}</dd>
            <dt className="text-ink-soft">Invoice Code</dt>
            <dd className="text-ink">{party.invoicePrefix || "—"}</dd>
            <dt className="text-ink-soft">Notes</dt>
            <dd className="text-ink">{party.notes || "—"}</dd>
          </dl>
        </div>

        <div className="ledger-sheet order-1 flex flex-col justify-center rounded-md p-4 sm:p-6 sm:pl-6 md:order-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Current Balance
          </p>
          <p
            className={`tabular mt-2 font-serif text-3xl font-bold ${
              current.side === "Dr" ? "text-forest" : "text-maroon"
            }`}
          >
            {formatMoney(current.amount)}
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            {current.side === "Dr" ? "Receivable (owed to you)" : "Payable (you owe)"}
          </p>
        </div>
      </div>

      <StatementPeriodFilter partyId={party.id} from={from} to={to} />
      {periodLabel && <p className="print-only mb-2 text-sm font-semibold text-ink">Period: {periodLabel}</p>}

      <div className="ledger-sheet rounded-md">
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-rule-strong bg-paper-alt/70 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
              <th className="py-3 pl-6 pr-4">Date</th>
              <th className="px-4 py-3">Particulars</th>
              <th className="px-4 py-3">Ref</th>
              <th className="px-4 py-3 text-right">Debit</th>
              <th className="px-4 py-3 text-right">Credit</th>
              <th className="px-4 py-3 text-right">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {from && (
              <tr className="bg-paper-alt/40">
                <td className="whitespace-nowrap py-3 pl-6 pr-4 text-ink-soft">{formatDate(from)}</td>
                <td className="px-4 py-3 font-medium text-ink">Balance brought forward</td>
                <td className="px-4 py-3 text-ink-soft">—</td>
                <td className="px-4 py-3" />
                <td className="px-4 py-3" />
                <td className={`tabular px-4 py-3 text-right font-semibold ${bf.side === "Dr" ? "text-forest" : "text-maroon"}`}>
                  {formatMoney(bf.amount)} {bf.side}
                </td>
              </tr>
            )}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-soft">
                  {hasPeriod ? "No transactions in this period." : "No transactions recorded yet."}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const rowBalance = balanceLabel(row.balance);
                return (
                  <tr key={row.id} className="transition hover:bg-paper-alt/50">
                    <td className="whitespace-nowrap py-3 pl-6 pr-4 text-ink-soft">
                      {formatDate(row.date)}
                    </td>
                    <td className="px-4 py-3 text-ink">
                      {TYPE_LABELS[row.type]}
                    </td>
                    <td className="px-4 py-3 text-ink-soft">{row.reference || "—"}</td>
                    <td className="tabular px-4 py-3 text-right text-ink">
                      {row.debit ? formatMoney(row.debit) : ""}
                    </td>
                    <td className="tabular px-4 py-3 text-right text-ink">
                      {row.credit ? formatMoney(row.credit) : ""}
                    </td>
                    <td
                      className={`tabular px-4 py-3 text-right font-semibold ${
                        rowBalance.side === "Dr" ? "text-forest" : "text-maroon"
                      }`}
                    >
                      {formatMoney(rowBalance.amount)} {rowBalance.side}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {(rows.length > 0 || from) && (
            <tfoot>
              <tr className="border-t-2 border-rule-strong bg-paper-alt/70 font-semibold">
                <td colSpan={3} className="py-3 pl-6 pr-4 text-ink">
                  {hasPeriod ? "Period total / closing" : "Total"}
                </td>
                <td className="tabular px-4 py-3 text-right">{formatMoney(totalDebit)}</td>
                <td className="tabular px-4 py-3 text-right">{formatMoney(totalCredit)}</td>
                <td className={`tabular px-4 py-3 text-right ${side === "Dr" ? "text-forest" : "text-maroon"}`}>
                  {formatMoney(amount)} {side}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
        </div>
      </div>

      <div className="no-print mt-6 flex justify-end">
        <form action={deleteParty}>
          <input type="hidden" name="id" value={party.id} />
          <ConfirmSubmitButton confirmMessage={`Delete ${party.name}? This cannot be undone.`}>
            Delete Account
          </ConfirmSubmitButton>
        </form>
      </div>
    </>
  );
}
