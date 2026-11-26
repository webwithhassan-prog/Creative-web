import { MessageCircle } from "lucide-react";
import { whatsappLink } from "@/lib/whatsapp";
import { btnSecondary } from "@/lib/ui";

export function WhatsAppButton({ phone, text }: { phone?: string | null; text: string }) {
  return (
    <a
      href={whatsappLink(phone, text)}
      target="_blank"
      rel="noopener noreferrer"
      className={btnSecondary}
      title={phone ? `Send to ${phone} on WhatsApp` : "Share on WhatsApp"}
    >
      <MessageCircle size={16} className="text-[#1f9d55]" /> WhatsApp
    </a>
  );
}
