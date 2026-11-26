import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/PageHeader";
import { InvoiceForm, type InvoicePrefill } from "@/components/InvoiceForm";
import { requireActiveCompany } from "@/lib/company";
import { getPartyBalances } from "@/lib/balances";
import { createSale, getSaleInvoiceNoSuggestions } from "../actions";

export default async function NewSalePage({
  searchParams,
}: {
  searchParams: Promise<{ partyId?: string; copy?: string; returnOf?: string }>;
}) {
  const { partyId, copy, returnOf } = await searchParams;
  const sourceId = returnOf ?? copy;
  const { active } = await requireActiveCompany();

  const [customers, products, { plain, plainReturn, byCode }, balances, source] = await Promise.all([
    prisma.party.findMany({
      where: { companyId: active.id, type: "CUSTOMER", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.product.findMany({
      where: { companyId: active.id, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, lastSaleRate: true },
    }),
    getSaleInvoiceNoSuggestions(),
    getPartyBalances(active.id),
    sourceId
      ? prisma.saleInvoice.findFirst({ where: { id: sourceId, companyId: active.id }, include: { items: true } })
      : null,
  ]);

  const activeProductIds = new Set(products.map((p) => p.id));
  const prefill: InvoicePrefill | undefined = source
    ? {
        partyId: source.partyId,
        kind: returnOf ? "RETURN" : source.kind,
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
        title={returnOf && source ? "New Sale Return" : "New Sale"}
        subtitle={
          returnOf && source
            ? `Returning goods from invoice ${source.invoiceNo} — remove lines or reduce quantities that weren't returned`
            : source
              ? `Copied from ${source.invoiceNo} — check quantities and date before saving`
              : "Record goods sold to a customer"
        }
      />
      <InvoiceForm
        mode="SALE"
        parties={customers}
        products={products.map((p) => ({
          id: p.id,
          name: p.name,
          unit: p.unit,
          lastRate: p.lastSaleRate ? Number(p.lastSaleRate) : null,
        }))}
        defaultPartyId={partyId}
        invoiceNo={plain}
        invoiceNoAlternatives={byCode}
        returnInvoiceNo={plainReturn}
        prefillRef={returnOf && source ? source.invoiceNo : undefined}
        balances={Object.fromEntries(balances)}
        defaultTaxRate={Number(active.defaultTaxRate)}
        prefill={prefill}
        action={createSale}
        cancelHref="/sales"
      />
    </>
  );
}
