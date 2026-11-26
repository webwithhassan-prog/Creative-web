import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildPartyLedger, balanceLabel, statementForPeriod } from "@/lib/ledger";
import { formatDate } from "@/lib/format";
import { toCsv, csvResponse } from "@/lib/csv";
import { requireActiveCompany } from "@/lib/company";

const TYPE_LABELS: Record<string, string> = {
  PURCHASE: "Purchase",
  PURCHASE_RETURN: "Purchase Return",
  SALE: "Sale",
  SALE_RETURN: "Sale Return",
  PAYMENT_IN: "Payment Received",
  PAYMENT_OUT: "Payment Made",
  OPENING: "Opening Balance",
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { active } = await requireActiveCompany();

  const party = await prisma.party.findUnique({
    where: { id },
    include: { purchaseInvoices: true, saleInvoices: true, payments: true },
  });
  if (!party || party.companyId !== active.id) {
    return new Response("Not found", { status: 404 });
  }

  const validDay = (v: string | null) => (v && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v) ? v : undefined);
  const from = validDay(request.nextUrl.searchParams.get("from"));
  const to = validDay(request.nextUrl.searchParams.get("to"));
  const { rows, broughtForward } = statementForPeriod(buildPartyLedger(party), from, to);
  const bf = balanceLabel(broughtForward);
  const csv = toCsv(
    ["Date", "Particulars", "Reference", "Debit", "Credit", "Balance"],
    [
      ...(from ? [[formatDate(from), "Balance brought forward", "", "", "", `${bf.amount.toFixed(2)} ${bf.side}`]] : []),
      ...rows.map((r) => {
      const { amount, side } = balanceLabel(r.balance);
      return [
        formatDate(r.date),
        TYPE_LABELS[r.type],
        r.reference ?? "",
        r.debit ? r.debit.toFixed(2) : "",
        r.credit ? r.credit.toFixed(2) : "",
        `${amount.toFixed(2)} ${side}`,
      ];
      }),
    ]
  );

  const safeName = party.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  return csvResponse(`${safeName}-statement.csv`, csv);
}
