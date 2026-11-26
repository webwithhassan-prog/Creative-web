import Link from "next/link";
import { notFound } from "next/navigation";
import { Boxes, Coins, Pencil, Plus, Receipt, ShoppingCart } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatMoney, formatDate, formatQty } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { StockAdjustForm } from "@/components/StockAdjustForm";
import { btnPrimary, btnSecondary } from "@/lib/ui";
import { requireActiveCompany } from "@/lib/company";
import { adjustStock } from "../actions";

type Movement = {
  key: string;
  date: Date;
  createdAt: Date;
  label: string;
  href?: string;
  party?: { id: string; name: string };
  change: number;
  rate: number | null;
};

const MAX_ROWS = 150;

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { active } = await requireActiveCompany();

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product || product.companyId !== active.id) notFound();

  const [purchaseItems, saleItems, adjustments] = await Promise.all([
    prisma.purchaseItem.findMany({
      where: { productId: id },
      include: { purchaseInvoice: { include: { party: { select: { id: true, name: true } } } } },
    }),
    prisma.saleItem.findMany({
      where: { productId: id },
      include: { saleInvoice: { include: { party: { select: { id: true, name: true } } } } },
    }),
    prisma.stockAdjustment.findMany({ where: { productId: id } }),
  ]);

  const movements: Movement[] = [
    ...purchaseItems.map((i) => {
      const inv = i.purchaseInvoice;
      const isReturn = inv.kind === "RETURN";
      return {
        key: i.id,
        date: inv.date,
        createdAt: inv.createdAt,
        label: `${isReturn ? "Purchase return" : "Purchase"} ${inv.invoiceNo}${inv.partyRef ? ` (${inv.partyRef})` : ""}`,
        href: `/purchases/${inv.id}`,
        party: inv.party,
        change: (isReturn ? -1 : 1) * Number(i.quantity),
        rate: i.rate !== null ? Number(i.rate) : null,
      };
    }),
    ...saleItems.map((i) => {
      const inv = i.saleInvoice;
      const isReturn = inv.kind === "RETURN";
      return {
        key: i.id,
        date: inv.date,
        createdAt: inv.createdAt,
        label: `${isReturn ? "Sale return" : "Sale"} ${inv.invoiceNo}`,
        href: `/sales/${inv.id}`,
        party: inv.party,
        change: (isReturn ? 1 : -1) * Number(i.quantity),
        rate: i.rate !== null ? Number(i.rate) : null,
      };
    }),
    ...adjustments.map((a) => ({
      key: a.id,
      date: a.date,
      createdAt: a.createdAt,
      label: `Stock adjustment — ${a.reason}`,
      change: Number(a.change),
      rate: null,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime() || b.createdAt.getTime() - a.createdAt.getTime());

  // Walk back from today's stock so each row shows the stock after it.
  const withStock = movements.reduce<(Movement & { after: number })[]>((acc, m) => {
    const prev = acc[acc.length - 1];
    const after = prev ? prev.after - prev.change : Number(product.currentStock);
    acc.push({ ...m, after });
    return acc;
  }, []);

  const bought = purchaseItems.filter((i) => i.purchaseInvoice.kind === "NORMAL");
  const sold = saleItems.filter((i) => i.saleInvoice.kind === "NORMAL");
  const sumQty = (items: { quantity: unknown }[]) => items.reduce((s, i) => s + Number(i.quantity), 0);
  const sumAmt = (items: { amount: unknown }[]) => items.reduce((s, i) => s + Number(i.amount), 0);
  const boughtQty = sumQty(bought);
  const soldQty = sumQty(sold);
  const avgBuy = boughtQty ? sumAmt(bought) / boughtQty : null;
  const avgSell = soldQty ? sumAmt(sold) / soldQty : null;

  const bySupplier = new Map<string, { name: string; qty: number; lastRate: number; lastDate: Date }>();
  for (const i of [...bought].sort((a, b) => a.purchaseInvoice.date.getTime() - b.purchaseInvoice.date.getTime())) {
    const party = i.purchaseInvoice.party;
    const entry = bySupplier.get(party.id) ?? { name: party.name, qty: 0, lastRate: 0, lastDate: i.purchaseInvoice.date };
    entry.qty += Number(i.quantity);
    entry.lastRate = Number(i.rate);
    entry.lastDate = i.purchaseInvoice.date;
    bySupplier.set(party.id, entry);
  }

  const stock = Number(product.currentStock);
  const lowStock = stock <= Number(product.reorderLevel);
  const boundAdjust = adjustStock.bind(null, product.id);

  return (
    <>
      <PageHeader
        title={product.name}
        subtitle={[product.sku, `Stock measured in ${product.unit}`].filter(Boolean).join(" · ")}
        action={
          <div className="no-print flex flex-wrap gap-2">
            <Link href={`/products/${product.id}/edit`} className={btnSecondary}>
              <Pencil size={16} /> Edit
            </Link>
            <Link href="/purchases/new" className={btnPrimary}>
              <Plus size={16} /> New Purchase
            </Link>
          </div>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="In Stock"
          icon={Boxes}
          value={`${formatQty(stock)} ${product.unit}`}
          hint={lowStock ? `At or below reorder level (${formatQty(Number(product.reorderLevel))})` : "Healthy"}
          tone={lowStock ? "bad" : "neutral"}
        />
        <StatCard
          label="Stock Value"
          icon={Coins}
          value={product.lastPurchaseRate ? formatMoney(stock * Number(product.lastPurchaseRate)) : "—"}
          hint="At last purchase rate"
        />
        <StatCard
          label="Avg. Purchase Rate"
          icon={ShoppingCart}
          value={avgBuy !== null ? formatMoney(avgBuy) : "—"}
          hint={`${formatQty(boughtQty)} ${product.unit} bought in total`}
        />
        <StatCard
          label="Avg. Sale Rate"
          icon={Receipt}
          value={avgSell !== null ? formatMoney(avgSell) : "—"}
          hint={`${formatQty(soldQty)} ${product.unit} sold in total`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="ledger-sheet rounded-md">
            <h2 className="border-b border-rule px-6 py-3 font-serif text-sm font-semibold uppercase tracking-wide text-ink-soft">
              Stock movements
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-rule-strong bg-paper-alt/70 text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                    <th className="py-3 pl-6 pr-4">Date</th>
                    <th className="px-4 py-3">Entry</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Rate</th>
                    <th className="px-4 py-3 text-right">Stock after</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {withStock.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-ink-soft">
                        No purchases, sales or adjustments for this product yet.
                      </td>
                    </tr>
                  ) : (
                    withStock.slice(0, MAX_ROWS).map((m) => (
                      <tr key={m.key} className="transition hover:bg-paper-alt/50">
                        <td className="whitespace-nowrap py-3 pl-6 pr-4 text-ink-soft">{formatDate(m.date)}</td>
                        <td className="px-4 py-3">
                          {m.href ? (
                            <Link href={m.href} className="font-medium text-forest-dark hover:underline">
                              {m.label}
                            </Link>
                          ) : (
                            <span className="text-ink">{m.label}</span>
                          )}
                          {m.party && (
                            <Link href={`/parties/${m.party.id}`} className="block text-xs text-ink-soft hover:underline">
                              {m.party.name}
                            </Link>
                          )}
                        </td>
                        <td
                          className={`tabular whitespace-nowrap px-4 py-3 text-right font-semibold ${
                            m.change >= 0 ? "text-forest" : "text-maroon"
                          }`}
                        >
                          {m.change >= 0 ? "+" : "−"}
                          {formatQty(Math.abs(m.change))}
                        </td>
                        <td className="tabular whitespace-nowrap px-4 py-3 text-right text-ink-soft">
                          {m.rate !== null ? formatMoney(m.rate) : "—"}
                        </td>
                        <td className="tabular whitespace-nowrap px-4 py-3 text-right text-ink">{formatQty(m.after)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {withStock.length > MAX_ROWS && (
              <p className="border-t border-rule px-6 py-3 text-xs text-ink-soft">
                Showing the latest {MAX_ROWS} of {withStock.length} movements.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="ledger-sheet no-print rounded-md p-6 pl-6">
            <h2 className="mb-1 font-serif text-sm font-semibold uppercase tracking-wide text-ink-soft">Adjust stock</h2>
            <p className="mb-4 text-xs text-ink-soft">
              For counts, damage or corrections. Purchases and sales already update stock on their own.
            </p>
            <StockAdjustForm action={boundAdjust} currentStock={stock} unit={product.unit} />
          </div>

          <div className="ledger-sheet rounded-md p-6 pl-6">
            <h2 className="mb-3 font-serif text-sm font-semibold uppercase tracking-wide text-ink-soft">Suppliers</h2>
            {bySupplier.size === 0 ? (
              <p className="text-sm text-ink-soft">Not purchased yet.</p>
            ) : (
              <ul className="divide-y divide-rule text-sm">
                {[...bySupplier.entries()].map(([partyId, s]) => (
                  <li key={partyId} className="py-2.5">
                    <Link href={`/parties/${partyId}`} className="font-medium text-forest-dark hover:underline">
                      {s.name}
                    </Link>
                    <p className="tabular text-xs text-ink-soft">
                      {formatQty(s.qty)} {product.unit} · last {formatMoney(s.lastRate)} on {formatDate(s.lastDate)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
