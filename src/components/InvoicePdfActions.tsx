"use client";

import { useState } from "react";
import type { jsPDF } from "jspdf";
import { FileDown, Share2 } from "lucide-react";
import { btnSecondary, btnPrimary } from "@/lib/ui";
import { rasterizeLogo } from "@/lib/pdf";
import type { InvoiceDoc } from "@/lib/invoiceDoc";

const INK: [number, number, number] = [43, 43, 51];
const LINE: [number, number, number] = [154, 160, 166];
const MARGIN = 36;

export async function buildInvoicePdf(data: InvoiceDoc): Promise<jsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const W = pageW - MARGIN * 2;
  const X = MARGIN;
  const bottom = pageH - 40;

  doc.setTextColor(...INK);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.6);
  const font = (style: "normal" | "bold", size: number) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  };
  const wrap = (text: string, width: number) => doc.splitTextToSize(text, width) as string[];
  /** "Label: value" with the value in bold, as on the source format. */
  const labelled = (label: string, value: string, x: number, ly: number, size = 9) => {
    font("normal", size);
    doc.text(`${label}: `, x, ly);
    const w = doc.getTextWidth(`${label}: `);
    font("bold", size);
    doc.text(value, x + w, ly);
  };
  // Returns use shaded heading bands, like the source format.
  const band = (x: number, by: number, w: number, h: number) => {
    if (data.isReturn) {
      doc.setFillColor(241, 242, 244);
      doc.rect(x, by, w, h, "FD");
    } else {
      doc.rect(x, by, w, h);
    }
  };

  let y = 44;
  font("bold", 17);
  doc.text(data.title, pageW / 2, y, { align: "center" });
  y += 12;

  // ---- Company header ----
  const logo = data.company.logo ? await rasterizeLogo(data.company.logo) : null;
  const headTop = y;
  let textX = X + 12;
  let logoBottom = headTop;
  if (logo) {
    const scale = Math.min(70 / logo.width, 58 / logo.height);
    const lw = logo.width * scale;
    const lh = logo.height * scale;
    doc.addImage(logo.dataUrl, "PNG", X + 10 + (70 - lw) / 2, headTop + 9, lw, lh);
    textX = X + 92;
    logoBottom = headTop + 9 + 58;
  }
  let ty = headTop + 24;
  font("bold", 15);
  doc.text(data.company.name, textX, ty);
  font("normal", 9);
  if (data.company.address) {
    ty += 14;
    doc.text(data.company.address, textX, ty);
  }
  ty += 16;
  if (data.company.phone) labelled("Phone", data.company.phone, textX, ty);
  if (data.company.email) {
    font("bold", 9);
    const emailW = doc.getTextWidth(`Email: ${data.company.email}`);
    labelled("Email", data.company.email, Math.min(X + W * 0.58, X + W - 12 - emailW), ty);
  }
  if (data.company.gstin) {
    ty += 13;
    font("normal", 9);
    doc.text(`GSTIN / NTN: ${data.company.gstin}`, textX, ty);
  }
  const headH = Math.max(ty + 12, logoBottom + 8) - headTop;
  doc.rect(X, headTop, W, headH);
  y = headTop + headH + 7;

  // ---- Bill To / Invoice Details ----
  const half = W / 2;
  font("bold", 9);
  band(X, y, half, 17);
  band(X + half, y, half, 17);
  doc.text(data.partyHeading, X + 6, y + 12);
  doc.text(data.detailsHeading, X + half + 6, y + 12);
  y += 17;
  type Line = { text: string; bold?: boolean; gap?: number; label?: string };
  const left: Line[] = [{ text: data.billTo.name, bold: true }];
  if (data.billTo.address) wrap(data.billTo.address, half - 12).forEach((t) => left.push({ text: t }));
  if (data.billTo.phone) left.push({ label: "Contact No", text: data.billTo.phone, gap: 6 });
  if (data.billTo.gstin) left.push({ label: "GSTIN / NTN", text: data.billTo.gstin });
  const right: [string, string][] = [
    ["No", data.invoiceNo],
    ["Date", data.date],
    ...data.extraDetails.map((d) => [d.label, d.value] as [string, string]),
  ];
  const original: [string, string][] = data.original
    ? [["Invoice No.", data.original.invoiceNo], ...(data.original.date ? [["Invoice date", data.original.date] as [string, string]] : [])]
    : [];
  const leftH = left.reduce((h, l) => h + 12 + (l.gap ?? 0), 0);
  const detailH = Math.max(leftH, right.length * 12, original.length * 12) + 10;
  doc.rect(X, y, half, detailH);
  doc.rect(X + half, y, half, detailH);
  if (original.length) {
    doc.line(X + half * 1.5, y, X + half * 1.5, y + detailH);
    original.forEach(([label, value], i) => labelled(label, value, X + half * 1.5 + 6, y + 13 + i * 12));
  }
  let ly = y + 13;
  for (const l of left) {
    ly += l.gap ?? 0;
    if (l.label) {
      labelled(l.label, l.text, X + 6, ly);
    } else {
      font(l.bold ? "bold" : "normal", 9);
      doc.text(l.text, X + 6, ly);
    }
    ly += 12;
  }
  right.forEach(([label, value], i) => {
    if (label === "Date" && !data.isReturn) {
      font("normal", 9);
      doc.text(`${label}: ${value}`, X + half + 6, y + 13 + i * 12);
    } else {
      labelled(label, value, X + half + 6, y + 13 + i * 12);
    }
  });
  y += detailH + 7;

  // ---- Items ----
  const cols = [
    { label: "#", w: 22, align: "left" as const },
    { label: "Item Name", w: 0, align: "left" as const },
    { label: "Quantity", w: 62, align: "right" as const },
    { label: "Unit", w: 46, align: "right" as const },
    { label: "Price/ Unit (Rs)", w: 92, align: "right" as const },
    { label: "Amount(Rs)", w: 92, align: "right" as const },
  ];
  cols[1].w = W - cols.reduce((s, c) => s + c.w, 0);
  const colX = cols.map((_, i) => X + cols.slice(0, i).reduce((s, c) => s + c.w, 0));

  const drawRow = (cells: string[], h: number, bold: boolean, wrapped?: string[], isHeader = false) => {
    font(bold ? "bold" : "normal", 8.5);
    cols.forEach((c, i) => {
      if (isHeader) band(colX[i], y, c.w, h);
      else doc.rect(colX[i], y, c.w, h);
      if (i === 1 && wrapped) {
        wrapped.forEach((line, li) => doc.text(line, colX[i] + 5, y + 12 + li * 11));
      } else if (cells[i]) {
        const tx = c.align === "right" ? colX[i] + c.w - 5 : colX[i] + 5;
        doc.text(cells[i], tx, y + 12, { align: c.align });
      }
    });
    y += h;
  };
  const header = () => drawRow(cols.map((c) => c.label), 18, true, undefined, true);
  header();
  data.items.forEach((item, i) => {
    font("bold", 8.5);
    const lines = wrap(item.name, cols[1].w - 10);
    const h = Math.max(17, lines.length * 11 + 7);
    if (y + h > bottom) {
      doc.addPage();
      y = 40;
      header();
    }
    drawRow([String(i + 1), "", item.qty, item.unit, item.rate, item.amount], h, false, undefined);
    font("bold", 8.5);
    lines.forEach((line, li) => doc.text(line, colX[1] + 5, y - h + 12 + li * 11));
  });
  if (y + 17 > bottom) {
    doc.addPage();
    y = 40;
  }
  drawRow(["", "Total", data.totalQty, "", "", data.totalAmount], 17, true);

  // ---- Summary ----
  const sumW = W * 0.42;
  const sumX = X + W - sumW;
  font("normal", 9);
  const wordLines = wrap(data.amountInWords, sumW - 12);
  const rowsH = data.summary.length * 16 + 16 + wordLines.length * 11 + 9 + 32;
  if (y + rowsH > bottom) {
    doc.addPage();
    y = 40;
  }
  doc.rect(X, y, W, rowsH);
  doc.line(sumX, y, sumX, y + rowsH);
  if (data.notes) {
    font("normal", 8.5);
    wrap(`Notes: ${data.notes}`, W - sumW - 12).forEach((line, i) => doc.text(line, X + 6, y + 13 + i * 11));
  }
  let sy = y;
  const sumRow = (label: string, value: string, bold = false, border = true) => {
    font(bold ? "bold" : "normal", 9);
    doc.text(label, sumX + 6, sy + 11.5);
    doc.text(":", sumX + sumW * 0.42, sy + 11.5);
    doc.text(value, sumX + sumW - 6, sy + 11.5, { align: "right" });
    sy += 16;
    if (border) doc.line(sumX, sy, X + W, sy);
  };
  data.summary.forEach((r) => sumRow(r.label, r.value, r.bold));
  band(sumX, sy, sumW, 16);
  font("bold", 9);
  doc.text(data.wordsLabel, sumX + 6, sy + 11.5);
  sy += 16;
  doc.line(sumX, sy, X + W, sy);
  font("normal", 9);
  wordLines.forEach((line, i) => doc.text(line, sumX + 6, sy + 12 + i * 11));
  sy += wordLines.length * 11 + 9;
  doc.line(sumX, sy, X + W, sy);
  sumRow(data.payment.label, data.payment.value, false, false);
  sumRow("Balance", data.payment.balance, false, false);
  y += rowsH + 9;

  // ---- Terms ----
  font("normal", 9);
  const termLines = data.terms ? wrap(data.terms, W - 12) : [];
  const termsH = data.terms ? 16 + termLines.length * 11 + 9 : 0;
  const signH = 16 + 70;
  if (y + termsH + signH > bottom) {
    doc.addPage();
    y = 40;
  }
  if (data.terms) {
    doc.rect(X, y, W, termsH);
    doc.line(X, y + 16, X + W, y + 16);
    font("bold", 9);
    doc.text("Terms And Conditions:", X + 6, y + 11.5);
    font("normal", 9);
    termLines.forEach((line, i) => doc.text(line, X + 6, y + 28 + i * 11));
    y += termsH;
  }

  // ---- Signature ----
  const signX = X + W / 2;
  doc.rect(signX, y, W / 2, signH);
  band(signX, y, W / 2, 16);
  font("bold", 9);
  doc.text(`For ${data.company.name}:`, signX + 6, y + 11.5);
  const boxW = 110;
  doc.setDrawColor(196, 199, 204);
  doc.rect(signX + W / 4 - boxW / 2, y + 26, boxW, 36);
  doc.setDrawColor(...LINE);
  font("normal", 8.5);
  doc.text("Authorized Signatory", signX + W / 4, y + 74, { align: "center" });

  const pages = doc.getNumberOfPages();
  if (pages > 1) {
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      font("normal", 8);
      doc.text(`Page ${i} of ${pages}`, pageW / 2, pageH - 20, { align: "center" });
    }
  }
  return doc;
}

export function InvoicePdfActions({ data }: { data: InvoiceDoc }) {
  const [busy, setBusy] = useState<"download" | "share" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const filename = `${data.filename}.pdf`;

  async function download() {
    setBusy("download");
    try {
      (await buildInvoicePdf(data)).save(filename);
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    setBusy("share");
    setMessage(null);
    try {
      const pdf = await buildInvoicePdf(data);
      const file = new File([pdf.output("blob")], filename, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${data.title} ${data.invoiceNo}` });
      } else {
        pdf.save(filename);
        setMessage("Sharing files isn't supported here, so the PDF was downloaded instead.");
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") setMessage("Couldn't share the PDF. Try Download PDF instead.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <button type="button" onClick={download} disabled={busy !== null} className={btnSecondary}>
        <FileDown size={16} /> {busy === "download" ? "Preparing…" : "Download PDF"}
      </button>
      <button type="button" onClick={share} disabled={busy !== null} className={btnPrimary}>
        <Share2 size={16} /> {busy === "share" ? "Preparing…" : "Share PDF"}
      </button>
      {message && (
        <p role="status" className="w-full text-xs text-ink-soft">
          {message}
        </p>
      )}
    </>
  );
}
