import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/PageHeader";
import { PaymentForm } from "@/components/PaymentForm";
import { requireActiveCompany } from "@/lib/company";
import { getPartyBalances } from "@/lib/balances";
import { createPayment } from "../actions";

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ partyId?: string; invoice?: string }>;
}) {
  const { partyId, invoice: invoiceId } = await searchParams;
  const { active } = await requireActiveCompany();

  const [parties, balances, invoice] = await Promise.all([
    prisma.party.findMany({
      where: { companyId: active.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, type: true },
    }),
    getPartyBalances(active.id),
    invoiceId
      ? prisma.saleInvoice.findFirst({
          where: { id: invoiceId, companyId: active.id },
          include: { payments: { select: { amount: true, direction: true } } },
        })
      : null,
  ]);
  const linkedInvoice = invoice
    ? {
        id: invoice.id,
        invoiceNo: invoice.invoiceNo,
        isReturn: invoice.kind === "RETURN",
        balanceDue: Math.max(
          Number(invoice.totalAmount) -
            invoice.payments
              .filter((p) => p.direction === (invoice.kind === "RETURN" ? "OUT" : "IN"))
              .reduce((s, p) => s + Number(p.amount), 0),
          0
        ),
      }
    : undefined;

  return (
    <>
      <PageHeader title="Record Payment" subtitle="Log a payment made or received" />
      <div className="ledger-sheet max-w-2xl rounded-md p-6 pl-6">
        <PaymentForm
          parties={parties}
          defaultPartyId={invoice?.partyId ?? partyId}
          linkedInvoice={linkedInvoice}
          balances={Object.fromEntries(balances)}
          action={createPayment}
        />
      </div>
    </>
  );
}
