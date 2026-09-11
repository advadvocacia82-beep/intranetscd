import React, { useState } from "react";
import {
  MessageCircle, Brain, Users, BarChart2, Settings, ScrollText, LayoutDashboard,
  Phone, Wifi, WifiOff, Tag,
} from "lucide-react";
import ConversasTab from "./ConversasTab";
import WhatsAppIATab from "@/components/whatsapp/WhatsAppIATab";
import ContatosTab from "./ContatosTab";
import AnalyticsTab from "./AnalyticsTab";
import ConfiguracoesTab from "./ConfiguracoesTab";
import LogsTab from "./LogsTab";
import WhatsAppTagsTab from "@/components/whatsapp/WhatsAppTagsTab";
import { useAuth } from "@/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

type ViewKey = "conversas" | "ia" | "contatos" | "tags" | "analytics" | "configuracoes" | "logs";

const NAV_ITEMS: { key: ViewKey; label: string; icon: React.ElementType }[] = [
  { key: "conversas", label: "Conversas", icon: MessageCircle },
  { key: "ia", label: "Agentes IA", icon: Brain },
  { key: "contatos", label: "Contatos", icon: Users },
  { key: "tags", label: "Tags", icon: Tag },
  { key: "logs", label: "Logs", icon: ScrollText },
  { key: "analytics", label: "Analytics", icon: BarChart2 },
  { key: "configuracoes", label: "Configurações", icon: Settings },
];

export default function CentralAtendimento({ sector }: { sector?: "atendimento" | "comercial" } = {}) {
  const [activeView, setActiveView] = useState<ViewKey>("conversas");
  const { user } = useAuth();

  const userInitials = user?.email ? user.email.slice(0, 2).toUpperCase() : "US";

  const renderMainContent = () => {
    switch (activeView) {
      case "conversas": return <ConversasTab sector={sector} />;
      case "ia": return <WhatsAppIATab />;
      case "contatos": return <ContatosTab />;
      case "tags": return <WhatsAppTagsTab />;
      case "analytics": return <AnalyticsTab />;
      case "configuracoes": return <ConfiguracoesTab />;
      case "logs": return <LogsTab />;
      default: return <ConversasTab sector={sector} />;
    }
  };

  return (
    <div className="wa-dark flex h-[calc(100vh-64px)]">
      {/* Sidebar */}
      <div className="wa-sidebar flex flex-col shrink-0 overflow-hidden">
        {/* Logo area */}
        <div className="flex items-center justify-center h-14 border-b border-[hsl(var(--wa-border))]">
          <MessageCircle size={22} className="text-[hsl(var(--wa-accent-green))] shrink-0" />
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-3 space-y-1 px-2">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveView(key)}
              className={cn(
                "flex items-center w-full rounded-lg px-3 py-2.5 transition-colors group relative",
                activeView === key
                  ? "bg-[hsl(var(--wa-bg-elevated))] text-[hsl(var(--wa-accent-blue))]"
                  : "text-[hsl(var(--wa-text-muted))] hover:bg-[hsl(var(--wa-bg-elevated))] hover:text-[hsl(var(--wa-text-primary))]"
              )}
            >
              {activeView === key && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-[hsl(var(--wa-accent-blue))] rounded-r" />
              )}
              <Icon size={18} className="shrink-0" />
              <span className="wa-nav-label text-xs font-medium">{label}</span>
            </button>
          ))}
        </nav>

        {/* User footer */}
        <div className="border-t border-[hsl(var(--wa-border))] p-2">
          <div className="flex items-center gap-2 px-2 py-2">
            <div className="relative shrink-0">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="text-[10px] font-bold bg-[hsl(var(--wa-accent-blue))]/20 text-[hsl(var(--wa-accent-blue))]">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
              <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[hsl(var(--wa-accent-green))] border-2 border-[hsl(222,30%,5%)]" />
            </div>
            <span className="wa-nav-label text-[11px] font-medium text-[hsl(var(--wa-text-primary))] truncate">
              {user?.email?.split("@")[0] || "Usuário"}
            </span>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 min-w-0 overflow-hidden">
        {renderMainContent()}
      </div>
    </div>
  );
}
