import { Link, useLocation } from "react-router-dom";
import { MessageCircle } from "lucide-react";

export default function ChatFab() {
  const location = useLocation();
  // Não exibir na própria página de mensagens
  if (location.pathname.startsWith("/portal-cliente/mensagens")) return null;

  return (
    <Link
      to="/portal-cliente/mensagens"
      aria-label="Falar com assistente virtual"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-primary text-primary-foreground shadow-lg hover:shadow-xl active:scale-95 transition-all h-14 px-5"
      style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.18)" }}
    >
      <MessageCircle className="w-5 h-5" />
      <span className="text-sm font-semibold hidden sm:inline">Falar com assistente</span>
    </Link>
  );
}
