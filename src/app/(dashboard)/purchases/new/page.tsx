import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/PageHeader";
import { InvoiceForm, type InvoicePrefill } from "@/components/InvoiceForm";
import { requireActiveCompany } from "@/lib/company";
import { getPartyBalances } from "@/lib/balances";
import { createPurchase, getPurchaseInvoiceNoSuggestions } from "../actions";

export default async function NewPurchasePage({
  searchParams,
}: {
  searchParams: Promise<{ partyId?: string; copy?: string }>;
}) {
  const { partyId, copy } = await searchParams;
  const { active } = await requireActiveCompany();

  const [suppliers, products, { suggestions, fallback }, balances, source] = await Promise.all([
    prisma.party.findMany({
      where: { companyId: active.id, type: "SUPPLIER", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.product.findMany({
      where: { companyId: active.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, lastPurchaseRate: true },
    }),
    getPurchaseInvoiceNoSuggestions(),
    getPartyBalances(active.id),
    copy
      ? prisma.purchaseInvoice.findFirst({ where: { id: copy, companyId: active.id }, include: { items: true } })
      : null,
  ]);

  const activeProductIds = new Set(products.map((p) => p.id));
  const prefill: InvoicePrefill | undefined = source
    ? {
        partyId: source.partyId,
        kind: source.kind,
        taxRate: source.taxRate !== null ? Number(source.taxRate) : null,
        items: source.items
          .filter((i) => !i.productId || activeProductIds.has(i.productId))
          .map((i) => ({
            productId: i.productId,
            description: i.description,
            quantity: i.quantity !== null ? Number(i.quantity) : null,
            rate: i.rate !== null ? Number(i.rate) : null,
            amount: Number(i.amount),
          })),
      }
    : undefined;

  return (
    <>
      <PageHeader
        title="New Purchase"
        subtitle={source ? `Copied from ${source.invoiceNo} — check quantities and date before saving` : "Record goods received from a supplier"}
      />
      <InvoiceForm
        mode="PURCHASE"
        parties={suppliers}
        products={products.map((p) => ({
          id: p.id,
          name: p.name,
          unit: p.unit,
          lastRate: p.lastPurchaseRate ? Number(p.lastPurchaseRate) : null,
        }))}
        defaultPartyId={partyId}
        invoiceNo={fallback}
        invoiceNoSuggestions={suggestions}
        balances={Object.fromEntries(balances)}
        defaultTaxRate={Number(active.defaultTaxRate)}
        prefill={prefill}
        action={createPurchase}
        cancelHref="/purchases"
      />
    </>
  );
}
