import "server-only";
import { prisma } from "@/lib/prisma";

/**
 * Current signed balance for every party in a company (positive = Dr /
 * receivable, negative = Cr / payable), computed with aggregate queries
 * instead of loading every invoice — same convention as buildPartyLedger.
 */
export async function getPartyBalances(companyId: string): Promise<Map<string, number>> {
  const [parties, purchases, sales, payments] = await Promise.all([
    prisma.party.findMany({
      where: { companyId },
      select: { id: true, openingBalance: true, openingBalanceSide: true },
    }),
    prisma.purchaseInvoice.groupBy({
      by: ["partyId", "kind"],
      where: { companyId },
      _sum: { totalAmount: true },
    }),
    prisma.saleInvoice.groupBy({
      by: ["partyId", "kind"],
      where: { companyId },
      _sum: { totalAmount: true },
    }),
    prisma.payment.groupBy({
      by: ["partyId", "direction"],
      where: { companyId },
      _sum: { amount: true },
    }),
  ]);

  const balances = new Map<string, number>();
  for (const p of parties) {
    const opening = Number(p.openingBalance);
    balances.set(p.id, p.openingBalanceSide === "DEBIT" ? opening : -opening);
  }
  const add = (partyId: string, delta: number) => balances.set(partyId, (balances.get(partyId) ?? 0) + delta);

  for (const row of purchases) {
    const amt = Number(row._sum.totalAmount ?? 0);
    add(row.partyId, row.kind === "RETURN" ? amt : -amt);
  }
  for (const row of sales) {
    const amt = Number(row._sum.totalAmount ?? 0);
    add(row.partyId, row.kind === "RETURN" ? -amt : amt);
  }
  for (const row of payments) {
    const amt = Number(row._sum.amount ?? 0);
    add(row.partyId, row.direction === "OUT" ? amt : -amt);
  }
  return balances;
}
