import WhatsAppWorkspace from "@/components/whatsapp/WhatsAppWorkspace";
import { WA_COMERCIAL } from "@/config/whatsappSetores";

/** WhatsApp do setor Comercial — conta, conversas e histórico próprios. */
export default function ComercialWhatsApp() {
  return <WhatsAppWorkspace config={WA_COMERCIAL} />;
}
