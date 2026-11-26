import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { listCompanies, getActiveCompanyId } from "@/lib/company";
import { formatMoney, formatDate } from "@/lib/format";

export type SearchResult = {
  kind: "Supplier" | "Customer" | "Product" | "Purchase" | "Sale" | "Payment";
  label: string;
  detail: string;
  href: string;
};

const LIMIT = 5;

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return Response.json({ results: [] }, { status: 401 });

  const companyId = await getActiveCompanyId(await listCompanies());
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!companyId || q.length < 2) return Response.json({ results: [] });

  const contains = { contains: q, mode: "insensitive" as const };
  const [parties, products, purchases, sales, payments] = await Promise.all([
    prisma.party.findMany({
      where: { companyId, OR: [{ name: contains }, { phone: contains }, { invoicePrefix: contains }] },
      select: { id: true, name: true, type: true, phone: true },
      orderBy: { name: "asc" },
      take: LIMIT,
    }),
    prisma.product.findMany({
      where: { companyId, OR: [{ name: contains }, { sku: contains }] },
      select: { id: true, name: true, currentStock: true, unit: true },
      orderBy: { name: "asc" },
      take: LIMIT,
    }),
    prisma.purchaseInvoice.findMany({
      where: { companyId, OR: [{ invoiceNo: contains }, { partyRef: contains }, { party: { name: contains } }] },
      select: { id: true, invoiceNo: true, partyRef: true, date: true, totalAmount: true, kind: true, party: { select: { name: true } } },
      orderBy: { date: "desc" },
      take: LIMIT,
    }),
    prisma.saleInvoice.findMany({
      where: { companyId, OR: [{ invoiceNo: contains }, { partyRef: contains }, { party: { name: contains } }] },
      select: { id: true, invoiceNo: true, partyRef: true, date: true, totalAmount: true, kind: true, party: { select: { name: true } } },
      orderBy: { date: "desc" },
      take: LIMIT,
    }),
    prisma.payment.findMany({
      where: { companyId, OR: [{ reference: contains }, { party: { name: contains } }] },
      select: { id: true, date: true, amount: true, direction: true, reference: true, party: { select: { name: true } } },
      orderBy: { date: "desc" },
      take: LIMIT,
    }),
  ]);

  const results: SearchResult[] = [
    ...parties.map((p) => ({
      kind: p.type === "SUPPLIER" ? ("Supplier" as const) : ("Customer" as const),
      label: p.name,
      detail: p.phone ?? "Open account statement",
      href: `/parties/${p.id}`,
    })),
    ...products.map((p) => ({
      kind: "Product" as const,
      label: p.name,
      detail: `${Number(p.currentStock)} ${p.unit} in stock`,
      href: `/products/${p.id}`,
    })),
    ...purchases.map((i) => ({
      kind: "Purchase" as const,
      label: `${i.invoiceNo}${i.partyRef ? ` (${i.partyRef})` : ""}${i.kind === "RETURN" ? " · Return" : ""}`,
      detail: `${i.party.name} · ${formatDate(i.date)} · ${formatMoney(i.totalAmount)}`,
      href: `/purchases/${i.id}`,
    })),
    ...sales.map((i) => ({
      kind: "Sale" as const,
      label:
        i.kind === "RETURN"
          ? `Return ${i.invoiceNo}${i.partyRef ? ` · against invoice ${i.partyRef}` : ""}`
          : `Invoice ${i.invoiceNo}${i.partyRef ? ` (${i.partyRef})` : ""}`,
      detail: `${i.party.name} · ${formatDate(i.date)} · ${formatMoney(i.totalAmount)}`,
      href: `/sales/${i.id}`,
    })),
    ...payments.map((p) => ({
      kind: "Payment" as const,
      label: `${p.direction === "OUT" ? "Paid to" : "Received from"} ${p.party.name}`,
      detail: `${formatDate(p.date)} · ${formatMoney(p.amount)}${p.reference ? ` · ${p.reference}` : ""}`,
      href: `/payments/${p.id}/edit`,
    })),
  ];

  return Response.json({ results });
}
