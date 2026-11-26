/**
 * Brings Jay 2 Eff Enterprises in line with the supplier's Customer
 * Statement dated 14-Nov-2026 (closing balance 1,352,520 Dr in their books).
 *
 * - N795 (JTF-012): statement carries 12,150, not the 15,120 on the invoice.
 * - N954 (JTF-025): statement excludes the 1,000 freight on the invoice.
 * - N964, N966, N971, N972, N976, N977 added as JTF-031..036. The statement
 *   has totals only, so they are amount-only lines with no stock impact.
 * - Moves "Supplier ref: Nxxx" from notes into the partyRef field.
 *
 * Aborts without writing anything if the account isn't in the expected state.
 * Run once with: npx tsx scripts/reconcile-jay2eff-2026-11.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const newInvoices = [
  { invoiceNo: "JTF-031", ref: "N964", vNo: "3650", date: "2026-10-27", amount: 120000 },
  { invoiceNo: "JTF-032", ref: "N966", vNo: "3659", date: "2026-10-28", amount: 24000 },
  { invoiceNo: "JTF-033", ref: "N971", vNo: "3670", date: "2026-11-06", amount: 12150 },
  { invoiceNo: "JTF-034", ref: "N972", vNo: "3671", date: "2026-11-07", amount: 120000 },
  { invoiceNo: "JTF-035", ref: "N976", vNo: "3697", date: "2026-11-13", amount: 16250 },
  { invoiceNo: "JTF-036", ref: "N977", vNo: "3698", date: "2026-11-13", amount: 21150 },
];
const EXPECTED_FINAL_BALANCE = -1352520;

function fail(msg: string): never {
  throw new Error(`Aborted, nothing written: ${msg}`);
}

async function main() {
  const party = await prisma.party.findFirst({
    where: { name: "Jay 2 Eff Enterprises" },
    include: { purchaseInvoices: { include: { items: true } } },
  });
  if (!party) fail("party not found");
  const byNo = new Map(party.purchaseInvoices.map((i) => [i.invoiceNo, i]));

  const j12 = byNo.get("JTF-012");
  const j25 = byNo.get("JTF-025");
  if (!j12 || Number(j12.totalAmount) !== 15120 || j12.items.length !== 1) fail("JTF-012 not as expected");
  const freight = j25?.items.find((i) => i.description === "Shipping & Freight Charges");
  if (!j25 || Number(j25.totalAmount) !== 43000 || !freight) fail("JTF-025 not as expected");
  for (const n of newInvoices) {
    if (byNo.has(n.invoiceNo)) fail(`${n.invoiceNo} already exists`);
    if (party.purchaseInvoices.some((i) => i.notes?.includes(n.ref) || i.partyRef === n.ref)) fail(`${n.ref} already recorded`);
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.purchaseItem.update({
        where: { id: j12.items[0].id },
        data: { description: "Adasil SM (30 × Rs 405) — revised by supplier from 15,120", amount: 12150 },
      });
      await tx.purchaseInvoice.update({ where: { id: j12.id }, data: { subtotal: 12150, totalAmount: 12150 } });

      await tx.purchaseItem.delete({ where: { id: freight.id } });
      await tx.purchaseInvoice.update({ where: { id: j25.id }, data: { subtotal: 42000, totalAmount: 42000 } });

      for (const inv of party.purchaseInvoices) {
        const m = inv.notes?.match(/^Supplier ref: (\S+)$/);
        if (m) await tx.purchaseInvoice.update({ where: { id: inv.id }, data: { partyRef: m[1], notes: null } });
      }

      for (const n of newInvoices) {
        await tx.purchaseInvoice.create({
          data: {
            companyId: party.companyId,
            partyId: party.id,
            invoiceNo: n.invoiceNo,
            partyRef: n.ref,
            date: new Date(n.date),
            kind: "NORMAL",
            subtotal: n.amount,
            taxAmount: 0,
            totalAmount: n.amount,
            notes: "Amount from supplier statement of 14-Nov-2026; item detail to be added when the invoice arrives.",
            items: { create: [{ description: `As per supplier statement (V. No. ${n.vNo})`, amount: n.amount }] },
          },
        });
      }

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
          companyId: party.companyId,
          actorEmail: "system",
          actorName: "Ledger reconciliation",
          action: "UPDATE",
          entityType: "Purchase",
          summary:
            "Jay 2 Eff Enterprises matched to supplier statement of 14-Nov-2026 (Cr 1,352,520): N795 revised to 12,150, " +
            "N954 freight removed, N964/N966/N971/N972/N976/N977 added as JTF-031–036",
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
