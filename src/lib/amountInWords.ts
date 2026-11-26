const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n];
  return [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join(" ");
}

function belowThousand(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  return [hundreds ? `${ONES[hundreds]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
}

/** Whole number in the Pakistani system (Crore / Lakh / Thousand). */
function integerToWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${integerToWords(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  return parts.join(" ");
}

/** e.g. 1352520 -> "Rupees Thirteen Lakh Fifty Two Thousand Five Hundred Twenty Only" */
export function amountInWords(value: number | string | { toString(): string }): string {
  const num = Math.abs(Number(value));
  const rupees = Math.floor(num);
  const paisa = Math.round((num - rupees) * 100);
  const words = `Rupees ${integerToWords(rupees)}`;
  return paisa ? `${words} and ${belowHundred(paisa)} Paisa Only` : `${words} Only`;
}

function belowThousandWithAnd(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (!hundreds) return belowHundred(rest);
  return rest ? `${ONES[hundreds]} Hundred and ${belowHundred(rest)}` : `${ONES[hundreds]} Hundred`;
}

function integerToInvoiceWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${integerToInvoiceWords(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (n) parts.push(belowThousandWithAnd(n));
  return parts.join(" ");
}

/** Invoice style, e.g. 624375 -> "Six Lakh Twenty Four Thousand Three Hundred and Seventy Five Rupees only" */
export function amountInWordsInvoice(value: number | string | { toString(): string }): string {
  const num = Math.abs(Number(value));
  const rupees = Math.floor(num);
  const paisa = Math.round((num - rupees) * 100);
  const words = `${integerToInvoiceWords(rupees)} Rupees`;
  return paisa ? `${words} and ${belowHundred(paisa)} Paisa only` : `${words} only`;
}
