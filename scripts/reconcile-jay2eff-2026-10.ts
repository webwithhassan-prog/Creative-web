/**
 * Reconciles the Jay 2 Eff Enterprises account (Process Links Internationals)
 * against the supplier's 28 commercial invoices N587–N957 (received Nov 2026).
 *
 * - JTF-001..019 (pre-July 2026, imported earlier as lump sums): replace the
 *   generic line with the invoice's product/qty/rate detail as description
 *   text. These predate stock tracking in the app, so they deliberately do
 *   not touch product stock.
 * - JTF-020..026 (entered manually): tag with supplier invoice no., and
 *   correct N948 (date 08-Oct, Bio Polish @ 4,248), N952 (Bio Polish @ 4,248)
 *   and N954 (Rs 1,000 freight).
 * - N881, N922, N923, N957 were missing: added as JTF-027..030 with stock.
 *
 * Aborts without writing anything if the account isn't in the expected state.
 * Run once with: npx tsx scripts/reconcile-jay2eff-2026-10.ts
 */
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();
const PARTY_NAME = "Jay 2 Eff Enterprises";

type Line = { name: string; qty: number; rate: number };

const historical: Record<string, { lines: Line[]; isReturn?: boolean }> = {
  N587: { lines: [{ name: "UNI-SIL ME", qty: 150, rate: 405 }] },
  N588: { lines: [{ name: "BIO POLISH CONC (LIQ)", qty: 30, rate: 1000 }] },
  N607: { lines: [{ name: "UNI-SIL SM", qty: 150, rate: 405 }] },
  N675: { lines: [{ name: "Silicon Combi", qty: 150, rate: 405 }] },
  N677: { lines: [{ name: "Silicon Combi", qty: 750, rate: 405 }] },
  N682: { lines: [{ name: "Silicon Combi", qty: 450, rate: 405 }] },
  "N682-CR": { lines: [{ name: "Silicon Combi", qty: 450, rate: 405 }], isReturn: true },
  N690: { lines: [{ name: "Silicon Combi", qty: 300, rate: 405 }] },
  N695: { lines: [{ name: "Silicon Combi", qty: 300, rate: 405 }] },
  N723: {
    lines: [
      { name: "Uni-Sil ME 90", qty: 150, rate: 350 },
      { name: "Linkzyme SF Conz", qty: 50, rate: 725 },
      { name: "Linkzyme DR 300", qty: 120, rate: 105 },
    ],
  },
  "N723-CR": { lines: [{ name: "Linkzyme SF Conz", qty: 50, rate: 725 }], isReturn: true },
  N795: { lines: [{ name: "Adasil SM", qty: 30, rate: 504 }] },
  N782: { lines: [{ name: "Softlink G55", qty: 240, rate: 200 }] },
  N792: { lines: [{ name: "Softlink G55", qty: 360, rate: 200 }] },
  N796: { lines: [{ name: "UNI-SIL ME", qty: 30, rate: 405 }] },
  N815: { lines: [{ name: "UNI-SIL SM", qty: 30, rate: 405 }] },
  N816: { lines: [{ name: "Softlink G55", qty: 480, rate: 200 }] },
  N827: { lines: [{ name: "Softlink G55", qty: 360, rate: 200 }] },
  N838: { lines: [{ name: "Softlink G55", qty: 480, rate: 200 }] },
};

// Manually-entered invoices, matched to supplier invoice numbers.
const manualRefs: Record<string, string> = {
  "JTF-020": "N873",
  "JTF-021": "N934",
  "JTF-022": "N946",
  "JTF-023": "N948",
  "JTF-024": "N952",
  "JTF-025": "N954",
  "JTF-026": "N956",
};

const BIO_PRODUCT = "Highly Concentrated Bio Enzyme"; // what the user named "BIO POLISH"
const BIO_RATE = 4248;

const missing: { invoiceNo: string; ref: string; date: string; lines: Line[] }[] = [
  { invoiceNo: "JTF-027", ref: "N881", date: "2026-07-16", lines: [{ name: "UNI-SIL ME", qty: 30, rate: 405 }] },
  {
    invoiceNo: "JTF-028",
    ref: "N922",
    date: "2026-07-29",
    lines: [
      { name: "Hydrophilic Silicon", qty: 120, rate: 435 },
      { name: "SOFTLINK G-55", qty: 120, rate: 200 },
      { name: "Bio Polish Conc (Liq)", qty: 90, rate: 550 },
    ],
  },
  { invoiceNo: "JTF-029", ref: "N923", date: "2026-07-30", lines: [{ name: "UNI-SIL SM", qty: 30, rate: 405 }] },
  { invoiceNo: "JTF-030", ref: "N957", date: "2026-10-19", lines: [{ name: "SOFTLINK G-55", qty: 480, rate: 200 }] },
];

const EXPECTED_FINAL_BALANCE = -1042940; // Cr 1,042,940 payable

function textLine(l: Line, isReturn?: boolean) {
  const detail = `${l.name} (${l.qty} × Rs ${l.rate.toLocaleString("en-PK")})`;
  return isReturn ? `Return: ${detail}` : detail;
}

function fail(msg: string): never {
  throw new Error(`Aborted, nothing written: ${msg}`);
}

async function main() {
  const party = await prisma.party.findFirst({
    where: { name: PARTY_NAME },
    include: { purchaseInvoices: { include: { items: { include: { product: true } } } }, payments: true },
  });
  if (!party) fail("party not found");
  const companyId = party.companyId;
  const byNo = new Map(party.purchaseInvoices.map((i) => [i.invoiceNo, i]));

  // ---- Guards ----
  for (const m of missing) {
    if (byNo.has(m.invoiceNo)) fail(`${m.invoiceNo} already exists`);
    if (party.purchaseInvoices.some((i) => i.notes?.includes(m.ref))) fail(`${m.ref} already recorded`);
  }
  for (const inv of party.purchaseInvoices) {
    const ref = inv.notes?.startsWith("Supplier ref: ") ? inv.notes.slice("Supplier ref: ".length) : null;
    if (ref && historical[ref]) {
      const sum = historical[ref].lines.reduce((s, l) => s + l.qty * l.rate, 0);
      if (Math.abs(sum - Number(inv.totalAmount)) > 0.005) fail(`${inv.invoiceNo} (${ref}) total ${inv.totalAmount} != ${sum}`);
      if (inv.items.length !== 1 || inv.items[0].productId) fail(`${inv.invoiceNo} was edited since import`);
    }
  }
  for (const no of Object.keys(manualRefs)) {
    const inv = byNo.get(no);
    if (!inv) fail(`${no} missing`);
    if (inv.notes) fail(`${no} already has notes: ${inv.notes}`);
    if (Number(inv.taxAmount) !== 0) fail(`${no} has tax applied`);
  }
  const j23 = byNo.get("JTF-023")!;
  const j24 = byNo.get("JTF-024")!;
  const j25 = byNo.get("JTF-025")!;
  if (Number(j23.totalAmount) !== 88000 || Number(j24.totalAmount) !== 70000 || Number(j25.totalAmount) !== 42000) {
    fail("JTF-023/024/025 totals changed since review");
  }

  await prisma.$transaction(
    async (tx) => {
      // 1. Historical detail as text lines (no stock impact).
      for (const inv of party.purchaseInvoices) {
        const ref = inv.notes?.slice("Supplier ref: ".length);
        const h = ref ? historical[ref] : undefined;
        if (!h) continue;
        await tx.purchaseItem.deleteMany({ where: { purchaseInvoiceId: inv.id } });
        await tx.purchaseItem.createMany({
          data: h.lines.map((l) => ({
            purchaseInvoiceId: inv.id,
            description: textLine(l, h.isReturn),
            amount: l.qty * l.rate,
          })),
        });
      }

      // 2. Tag manual entries with supplier invoice numbers.
      for (const [no, ref] of Object.entries(manualRefs)) {
        await tx.purchaseInvoice.update({ where: { id: byNo.get(no)!.id }, data: { notes: `Supplier ref: ${ref}` } });
      }

      // 3. Corrections. Bio Polish quantity is unchanged, so stock is unaffected.
      for (const inv of [j23, j24]) {
        const bio = inv.items.find((i) => i.product?.name === BIO_PRODUCT);
        if (!bio) fail(`${inv.invoiceNo} has no ${BIO_PRODUCT} line`);
        const newAmount = Number(bio.quantity) * BIO_RATE;
        await tx.purchaseItem.update({ where: { id: bio.id }, data: { rate: BIO_RATE, amount: newAmount } });
        const total = Number(inv.totalAmount) - Number(bio.amount) + newAmount;
        await tx.purchaseInvoice.update({
          where: { id: inv.id },
          data: {
            subtotal: total,
            totalAmount: total,
            ...(inv.invoiceNo === "JTF-023" ? { date: new Date("2026-10-08") } : {}),
          },
        });
      }
      await tx.product.update({ where: { id: j23.items.find((i) => i.product?.name === BIO_PRODUCT)!.productId! }, data: { lastPurchaseRate: BIO_RATE } });

      await tx.purchaseItem.create({
        data: { purchaseInvoiceId: j25.id, description: "Shipping & Freight Charges", amount: 1000 },
      });
      await tx.purchaseInvoice.update({ where: { id: j25.id }, data: { subtotal: 43000, totalAmount: 43000 } });

      // 4. Missing invoices, with stock.
      const products = await tx.product.findMany({ where: { companyId } });
      async function productFor(name: string) {
        const found = products.find((p) => p.name.toLowerCase() === name.toLowerCase());
        if (found) return found;
        const created = await tx.product.create({ data: { companyId, name, unit: "kg" } });
        products.push(created);
        return created;
      }
      for (const m of missing) {
        const total = m.lines.reduce((s, l) => s + l.qty * l.rate, 0);
        const items: Prisma.PurchaseItemCreateWithoutPurchaseInvoiceInput[] = [];
        for (const l of m.lines) {
          const product = await productFor(l.name);
          items.push({ product: { connect: { id: product.id } }, quantity: l.qty, rate: l.rate, amount: l.qty * l.rate });
          await tx.product.update({
            where: { id: product.id },
            data: { currentStock: { increment: l.qty }, lastPurchaseRate: l.rate },
          });
        }
        await tx.purchaseInvoice.create({
          data: {
            companyId,
            partyId: party.id,
            invoiceNo: m.invoiceNo,
            date: new Date(m.date),
            kind: "NORMAL",
            subtotal: total,
            taxAmount: 0,
            totalAmount: total,
            notes: `Supplier ref: ${m.ref}`,
            items: { create: items },
          },
        });
      }
      // SOFTLINK G-55's latest purchase rate is still 200; re-set in case N922 ran last.
      await tx.product.updateMany({ where: { companyId, name: "SOFTLINK G-55" }, data: { lastPurchaseRate: 200 } });

      // 5. Verify the balance before committing.
      const fresh = await tx.party.findUniqueOrThrow({
        where: { id: party.id },
        include: { purchaseInvoices: true, payments: true },
      });
      let bal = Number(fresh.openingBalance) * (fresh.openingBalanceSide === "CREDIT" ? -1 : 1);
      for (const inv of fresh.purchaseInvoices) bal += (inv.kind === "RETURN" ? 1 : -1) * Number(inv.totalAmount);
      for (const p of fresh.payments) bal += (p.direction === "OUT" ? 1 : -1) * Number(p.amount);
      if (Math.abs(bal - EXPECTED_FINAL_BALANCE) > 0.005) fail(`balance ${bal} != ${EXPECTED_FINAL_BALANCE}`);

      await tx.auditLog.create({
        data: {
          companyId,
          actorEmail: "system",
          actorName: "Ledger reconciliation",
          action: "UPDATE",
          entityType: "Purchase",
          summary:
            "Jay 2 Eff Enterprises reconciled to supplier invoices N587–N957: product detail added to JTF-001–019, " +
            "JTF-023/024/025 corrected (N948/N952 Bio Polish @ 4,248; N954 freight 1,000), JTF-027–030 added (N881, N922, N923, N957)",
        },
      });
      console.log(`Done. Jay 2 Eff balance: Cr ${(-bal).toLocaleString("en-PK")}`);
    },
    { timeout: 120000, maxWait: 20000 }
  );
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
