/**
 * wa.me link that opens WhatsApp with a message ready to send. Local
 * Pakistani numbers (0300-1234567) are converted to international form;
 * without a usable number WhatsApp asks which chat to send it to.
 */
export function whatsappLink(phone: string | null | undefined, text: string): string {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = `92${digits.slice(1)}`;
  const target = digits.length >= 10 ? digits : "";
  return `https://wa.me/${target}?text=${encodeURIComponent(text)}`;
}
