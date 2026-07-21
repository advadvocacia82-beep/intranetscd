import { MessageCircle } from "lucide-react";
import { PORTAL_WHATSAPP_URL } from "@/config/portal";

const MSG = encodeURIComponent("Olá! Preciso de ajuda com meu processo.");

export default function WhatsAppFab() {
  return (
    <a
      href={`${PORTAL_WHATSAPP_URL}?text=${MSG}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar com o escritório no WhatsApp"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-[#25D366] text-white shadow-lg shadow-black/20 h-14 px-5 hover:brightness-110 active:scale-95 transition-all"
      style={{ minHeight: 56 }}
    >
      <MessageCircle className="w-6 h-6" aria-hidden />
      <span className="font-semibold text-base hidden sm:inline">WhatsApp</span>
    </a>
  );
}
