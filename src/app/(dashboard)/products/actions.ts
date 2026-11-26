"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireActiveCompany } from "@/lib/company";
import { logActivity } from "@/lib/audit";
import { parseCsvWithHeader } from "@/lib/csv";
import type { ImportState } from "@/components/CsvImportForm";
import type { Prisma } from "@prisma/client";

export type FormState = { error?: string };
export type AdjustState = { error?: string; success?: string };

const productSchema = z.object({
  name: z.string().min(1, "Name is required"),
  sku: z.string().optional(),
  unit: z.string().min(1, "Unit is required"),
  currentStock: z.coerce.number().default(0),
  reorderLevel: z.coerce.number().min(0).default(0),
});

function readProduct(formData: FormData) {
  return productSchema.safeParse({
    name: formData.get("name"),
    sku: formData.get("sku") || undefined,
    unit: formData.get("unit"),
    currentStock: formData.get("currentStock") || 0,
    reorderLevel: formData.get("reorderLevel") || 0,
  });
}

export async function createProduct(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = readProduct(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const { active } = await requireActiveCompany();
  try {
    await prisma.product.create({ data: { ...parsed.data, companyId: active.id } });
  } catch {
    return { error: "A product with that SKU already exists." };
  }

  await logActivity({
    companyId: active.id,
    action: "CREATE",
    entityType: "Product",
    summary: `Product created: ${parsed.data.name}`,
  });

  revalidatePath("/products");
  redirect("/products");
}

export async function updateProduct(
  id: string,
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const parsed = readProduct(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const { active } = await requireActiveCompany();
  // Stock is changed only through adjustStock, so every change is recorded.
  const { name, sku, unit, reorderLevel } = parsed.data;
  try {
    const result = await prisma.product.updateMany({
      where: { id, companyId: active.id },
      data: { name, sku: sku ?? null, unit, reorderLevel },
    });
    if (result.count === 0) return { error: "Product not found" };
  } catch {
    return { error: "A product with that SKU already exists." };
  }

  await logActivity({
    companyId: active.id,
    action: "UPDATE",
    entityType: "Product",
    summary: `Product updated: ${parsed.data.name}`,
  });

  revalidatePath("/products");
  revalidatePath(`/products/${id}`);
  redirect(`/products/${id}`);
}

const adjustSchema = z.object({
  mode: z.enum(["SET", "CHANGE"]),
  value: z.coerce.number({ message: "Enter a quantity" }),
  reason: z.string().trim().min(1, "Give a reason, e.g. physical count or damaged goods").max(200),
  date: z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, "Choose a date"),
});

export async function adjustStock(
  productId: string,
  _prevState: AdjustState,
  formData: FormData
): Promise<AdjustState> {
  const parsed = adjustSchema.safeParse({
    mode: formData.get("mode"),
    value: formData.get("value"),
    reason: formData.get("reason"),
    date: formData.get("date"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const { active } = await requireActiveCompany();
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.companyId !== active.id) return { error: "Product not found" };

  const { mode, value, reason, date } = parsed.data;
  const current = Number(product.currentStock);
  const change = Math.round((mode === "SET" ? value - current : value) * 1000) / 1000;
  const next = current + change;
  if (change === 0) return { error: `Stock is already ${current} ${product.unit} — nothing to change.` };
  if (next < 0) return { error: `That would leave ${next} ${product.unit} in stock. Stock can't go below zero.` };

  await prisma.$transaction([
    prisma.stockAdjustment.create({
      data: { companyId: active.id, productId, date: new Date(date), change, reason },
    }),
    prisma.product.update({ where: { id: productId }, data: { currentStock: { increment: change } } }),
  ]);

  await logActivity({
    companyId: active.id,
    action: "UPDATE",
    entityType: "Stock",
    summary: `Stock of ${product.name} adjusted by ${change > 0 ? "+" : ""}${change} ${product.unit} to ${next} (${reason})`,
  });

  revalidatePath("/products");
  revalidatePath(`/products/${productId}`);
  return { success: `Stock updated to ${next} ${product.unit}.` };
}

export async function importProducts(
  _prevState: ImportState,
  formData: FormData
): Promise<ImportState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a CSV file to import" };
  }

  const { active } = await requireActiveCompany();
  const text = await file.text();
  const { rows } = parseCsvWithHeader(text);
  if (rows.length === 0) return { error: "No data rows found in that file" };

  const errors: string[] = [];
  const toCreate: Prisma.ProductCreateManyInput[] = [];

  rows.forEach((row, idx) => {
    const lineNo = idx + 2;
    const name = row["Name"]?.trim();
    if (!name) {
      errors.push(`Row ${lineNo}: Name is required`);
      return;
    }
    const currentStock = Number(row["Current Stock"]) || 0;
    const reorderLevel = Number(row["Reorder Level"]) || 0;

    toCreate.push({
      companyId: active.id,
      name,
      sku: row["SKU"] || undefined,
      unit: row["Unit"]?.trim() || "kg",
      currentStock,
      reorderLevel,
    });
  });

  let created = 0;
  for (const data of toCreate) {
    try {
      await prisma.product.create({ data });
      created++;
    } catch {
      errors.push(`"${data.name}": a product with that SKU already exists`);
    }
  }

  if (created > 0) {
    await logActivity({
      companyId: active.id,
      action: "CREATE",
      entityType: "Product",
      summary: `Imported ${created} product(s) from CSV`,
    });
    revalidatePath("/products");
  }

  return { result: { created, errors } };
}

export async function deleteProduct(formData: FormData) {
  const id = formData.get("id") as string;
  const { active } = await requireActiveCompany();

  const [product, purchases, sales] = await Promise.all([
    prisma.product.findUnique({ where: { id } }),
    prisma.purchaseItem.count({ where: { productId: id } }),
    prisma.saleItem.count({ where: { productId: id } }),
  ]);

  if (purchases + sales > 0) {
    redirect(`/products?error=has-history`);
  }

  await prisma.product.deleteMany({ where: { id, companyId: active.id } });

  if (product) {
    await logActivity({
      companyId: active.id,
      action: "DELETE",
      entityType: "Product",
      summary: `Product deleted: ${product.name}`,
    });
  }

  revalidatePath("/products");
  redirect("/products");
}

export type QuickProductResult =
  | { product: { id: string; name: string; unit: string }; existed: boolean }
  | { error: string };

/** Creates a product from inside the invoice form, or returns the existing one with that name. */
export async function quickCreateProduct(name: string, unit: string): Promise<QuickProductResult> {
  const cleanName = name.trim().replace(/\s+/g, " ");
  const cleanUnit = unit.trim() || "kg";
  if (!cleanName) return { error: "Enter a product name" };
  if (cleanName.length > 120 || cleanUnit.length > 20) return { error: "Name or unit is too long" };

  const { active } = await requireActiveCompany();
  const existing = await prisma.product.findFirst({
    where: { companyId: active.id, name: { equals: cleanName, mode: "insensitive" } },
  });
  if (existing) {
    if (!existing.isActive) await prisma.product.update({ where: { id: existing.id }, data: { isActive: true } });
    return { product: { id: existing.id, name: existing.name, unit: existing.unit }, existed: true };
  }

  const product = await prisma.product.create({ data: { companyId: active.id, name: cleanName, unit: cleanUnit } });
  await logActivity({
    companyId: active.id,
    action: "CREATE",
    entityType: "Product",
    summary: `Product created from invoice form: ${cleanName}`,
  });
  revalidatePath("/products");
  return { product: { id: product.id, name: product.name, unit: product.unit }, existed: false };
}
