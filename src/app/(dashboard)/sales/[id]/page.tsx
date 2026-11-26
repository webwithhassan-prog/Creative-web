import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy, Pencil, Undo2, Wallet } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatMoneyPk, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { PrintButton } from "@/components/PrintButton";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { InvoiceSheet } from "@/components/InvoiceSheet";
import { InvoicePdfActions } from "@/components/InvoicePdfActions";
import { btnSecondary } from "@/lib/ui";
import { requireActiveCompany } from "@/lib/company";
import { buildSaleInvoiceDoc } from "@/lib/invoiceDoc";
import { deleteSale } from "../actions";

export default async function SaleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { active } = await requireActiveCompany();
  const invoice = await prisma.saleInvoice.findUnique({
    where: { id },
    include: {
      party: true,
      items: { include: { product: true } },
      payments: { orderBy: { date: "asc" } },
    },
  });
  if (!invoice || invoice.companyId !== active.id) notFound();

  const isReturn = invoice.kind === "RETURN";
  // Money received against an invoice, or refunded against a return.
  const linkedPayments = invoice.payments.filter((p) => p.direction === (isReturn ? "OUT" : "IN"));
  const received = linkedPayments.reduce((s, p) => s + Number(p.amount), 0);
  const balanceDue = Math.max(Number(invoice.totalAmount) - received, 0);
  const original =
    isReturn && invoice.partyRef
      ? await prisma.saleInvoice.findFirst({
          where: { companyId: active.id, invoiceNo: invoice.partyRef, kind: "NORMAL" },
          select: { id: true, date: true },
        })
      : null;

  const doc = buildSaleInvoiceDoc({
    company: active,
    party: invoice.party,
    invoice,
    items: invoice.items.map((item) => ({
      name: item.product ? item.product.name : item.description || "",
      quantity: item.product ? item.quantity : null,
      unit: item.product ? item.product.unit : null,
      rate: item.rate,
      amount: item.amount,
    })),
    settled: received,
    originalDate: original?.date,
  });

  const shareText = [
    `*${doc.title} No. ${doc.invoiceNo}*`,
    `Date: ${doc.date}`,
    `Bill to: ${doc.billTo.name}`,
    "",
    ...doc.items.map((i) => (i.qty ? `• ${i.name} — ${i.qty} ${i.unit} × ${i.rate} = ${i.amount}` : `• ${i.name} — ${i.amount}`)),
    "",
    `*Total: ${doc.totalAmount}*`,
    doc.original ? `Against invoice No. ${doc.original.invoiceNo}${doc.original.date ? ` (${doc.original.date})` : ""}` : null,
    received > 0 ? `${doc.payment.label}: ${doc.payment.value}` : null,
    received > 0 ? `Balance: ${doc.payment.balance}` : null,
    `(${doc.amountInWords})`,
    "",
    `— ${active.name}${active.phone ? `, ${active.phone}` : ""}`,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return (
    <>
      <div className="no-print">
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {`Sale ${invoice.invoiceNo}`}
            {isReturn && (
              <span className="rounded-sm border border-maroon/30 bg-maroon/5 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-maroon">
                Return
              </span>
            )}
          </span>
        }
        subtitle={`${invoice.party.name} · ${formatDate(invoice.date)}`}
        action={
          <div className="no-print flex flex-wrap gap-2">
            <InvoicePdfActions data={doc} />
            <PrintButton />
            <WhatsAppButton phone={invoice.party.phone} text={shareText} />
            {balanceDue > 0.005 && (
              <Link
                href={`/payments/new?partyId=${invoice.partyId}&invoice=${invoice.id}`}
                className={btnSecondary}
              >
                <Wallet size={16} /> {isReturn ? "Pay refund" : "Receive payment"}
              </Link>
            )}
            {original && (
              <Link href={`/sales/${original.id}`} className={btnSecondary}>
                Original invoice {invoice.partyRef}
              </Link>
            )}
            {!isReturn && (
              <Link href={`/sales/new?returnOf=${invoice.id}`} className={btnSecondary}>
                <Undo2 size={16} /> Create return
              </Link>
            )}
            <Link href={`/sales/new?copy=${invoice.id}`} className={btnSecondary}>
              <Copy size={16} /> Copy as new
            </Link>
            <Link href={`/sales/${invoice.id}/edit`} className={btnSecondary}>
              <Pencil size={16} /> Edit
            </Link>
          </div>
        }
      />
      </div>

      <div className="-mx-4 sm:mx-0 print:mx-0">
        <InvoiceSheet doc={doc} />
      </div>

      {linkedPayments.length > 0 && (
        <div className="no-print ledger-sheet mx-auto mt-6 max-w-[820px] rounded-md p-4 sm:p-6">
          <h2 className="mb-2 font-serif text-sm font-semibold uppercase tracking-wide text-ink-soft">
            {isReturn ? "Refunds paid against this return" : "Payments received against this invoice"}
          </h2>
          <ul className="divide-y divide-rule text-sm">
            {linkedPayments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-ink-soft">
                  {formatDate(p.date)} · {p.method}
                  {p.reference ? ` · ${p.reference}` : ""}
                </span>
                <Link href={`/payments/${p.id}/edit`} className="tabular font-semibold text-forest-dark hover:underline">
                  {formatMoneyPk(p.amount)}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-right text-sm text-ink-soft">
            Balance due: <span className="tabular font-semibold text-ink">{formatMoney(balanceDue)}</span>
          </p>
        </div>
      )}

      <div className="no-print mx-auto mt-6 flex max-w-[820px] justify-end">
        <form action={deleteSale}>
          <input type="hidden" name="id" value={invoice.id} />
          <ConfirmSubmitButton confirmMessage="Delete this sale invoice? Stock levels will be reversed.">
            Delete Invoice
          </ConfirmSubmitButton>
        </form>
      </div>
    </>
  );
}
