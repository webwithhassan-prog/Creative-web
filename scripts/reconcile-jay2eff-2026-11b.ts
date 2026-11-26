/**
 * Adds product detail from Jay 2 Eff commercial invoices N971, N972, N976 and
 * N977 to JTF-033..036, which were entered amount-only from the statement.
 * Totals are unchanged; stock is added for each product line.
 * Run once with: npx tsx scripts/reconcile-jay2eff-2026-11b.ts
 */
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

type Line = { name: string; qty: number; rate: number };
const detail: Record<string, { ref: string; lines: Line[] }> = {
  "JTF-033": { ref: "N971", lines: [{ name: "UNI-SIL ME", qty: 30, rate: 405 }] },
  "JTF-034": { ref: "N972", lines: [{ name: "SOFTLINK G-55", qty: 600, rate: 200 }] },
  "JTF-035": {
    ref: "N976",
    lines: [
      { name: "Linkzyme SF conz", qty: 10, rate: 725 },
      { name: "Fashion Creat ABS-900L", qty: 30, rate: 300 },
    ],
  },
  "JTF-036": {
    ref: "N977",
    lines: [
      { name: "Fashion Desizing AMY-6000L", qty: 30, rate: 300 },
      { name: "UNI-SIL SM", qty: 30, rate: 405 },
    ],
  },
};

function fail(msg: string): never {
  throw new Error(`Aborted, nothing written: ${msg}`);
}

async function main() {
  const party = await prisma.party.findFirst({ where: { name: "Jay 2 Eff Enterprises" } });
  if (!party) fail("party not found");
  const invoices = await prisma.purchaseInvoice.findMany({
    where: { partyId: party.id, invoiceNo: { in: Object.keys(detail) } },
    include: { items: true },
  });
  if (invoices.length !== 4) fail("expected JTF-033..036");
  for (const inv of invoices) {
    const d = detail[inv.invoiceNo];
    const sum = d.lines.reduce((s, l) => s + l.qty * l.rate, 0);
    if (inv.partyRef !== d.ref) fail(`${inv.invoiceNo} ref ${inv.partyRef} != ${d.ref}`);
    if (Number(inv.totalAmount) !== sum) fail(`${inv.invoiceNo} total ${inv.totalAmount} != ${sum}`);
    if (inv.items.length !== 1 || inv.items[0].productId || !inv.items[0].description?.startsWith("As per supplier statement")) {
      fail(`${inv.invoiceNo} was edited since it was added`);
    }
  }

  await prisma.$transaction(
    async (tx) => {
      const products = await tx.product.findMany({ where: { companyId: party.companyId } });
      async function productFor(name: string) {
        const found = products.find((p) => p.name.toLowerCase() === name.toLowerCase());
        if (found) return found;
        const created = await tx.product.create({ data: { companyId: party!.companyId, name, unit: "kg" } });
        products.push(created);
        return created;
      }
      for (const inv of invoices) {
        const d = detail[inv.invoiceNo];
        const items: Prisma.PurchaseItemCreateManyInput[] = [];
        for (const l of d.lines) {
          const product = await productFor(l.name);
          items.push({ purchaseInvoiceId: inv.id, productId: product.id, quantity: l.qty, rate: l.rate, amount: l.qty * l.rate });
          await tx.product.update({
            where: { id: product.id },
            data: { currentStock: { increment: l.qty }, lastPurchaseRate: l.rate },
          });
        }
        await tx.purchaseItem.deleteMany({ where: { purchaseInvoiceId: inv.id } });
        await tx.purchaseItem.createMany({ data: items });
        await tx.purchaseInvoice.update({ where: { id: inv.id }, data: { notes: null } });
      }
      await tx.auditLog.create({
        data: {
          companyId: party.companyId,
          actorEmail: "system",
          actorName: "Ledger reconciliation",
          action: "UPDATE",
          entityType: "Purchase",
          summary: "Jay 2 Eff Enterprises: product detail added to JTF-033–036 from invoices N971, N972, N976, N977 (totals unchanged)",
        },
      });
    },
    { timeout: 120000, maxWait: 20000 }
  );
  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
