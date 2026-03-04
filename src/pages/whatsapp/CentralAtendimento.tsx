import React, { useEffect, useState } from "react";
import { MessageCircle, Brain, Users, BarChart2, Settings, Phone, Wifi, WifiOff, ScrollText } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import ConversasTab from "./ConversasTab";
import IATab from "./IATab";
import ContatosTab from "./ContatosTab";
import AnalyticsTab from "./AnalyticsTab";
import ConfiguracoesTab from "./ConfiguracoesTab";
import LogsTab from "./LogsTab";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";

function formatPhoneDisplay(raw: string | null | undefined): string {
  if (!raw) return "(98) 97022-7644";
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) {
    const ddd = digits.slice(2, 4);
    const rest = digits.slice(4);
    if (rest.length === 9) return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
    if (rest.length === 8) return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  }
  return digits || "(98) 97022-7644";
}

export default function CentralAtendimento() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);

  useEffect(() => {
    // Busca o status da instância Z-API silenciosamente
    supabase.functions.invoke("zapi-send-message", { body: { action: "check-status" } })
      .then(({ data }) => {
        if (data) {
          setConnected(data.connected === true);
          const phone = data.phone || data.instance?.phone || null;
          setPhoneNumber(phone);
        }
      })
      .catch(() => {});
  }, []);

  // Número fixo confirmado pelo usuário como o correto
  const displayPhone = phoneNumber ? formatPhoneDisplay(phoneNumber) : "(98) 97022-7644";
  const isConnected = connected === true;

  return (
    <div className="flex flex-col h-[calc(100vh-64px)]">
      <div className="px-4 pt-4 pb-0 border-b border-border bg-background shrink-0">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-green-500/10">
              <MessageCircle size={20} className="text-green-500" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">Central de Atendimento</h1>
              <p className="text-xs text-muted-foreground">WhatsApp Business</p>
            </div>
          </div>
          {/* Número conectado */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-muted/30">
            <div className={`w-2 h-2 rounded-full shrink-0 ${connected === null ? "bg-muted-foreground animate-pulse" : isConnected ? "bg-green-500" : "bg-destructive"}`} />
            {isConnected ? <Wifi size={13} className="text-green-500 shrink-0" /> : <WifiOff size={13} className="text-muted-foreground shrink-0" />}
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] text-muted-foreground">Número conectado</span>
              <span className="text-xs font-semibold font-mono flex items-center gap-1">
                <Phone size={10} className="text-green-500" />
                {displayPhone}
              </span>
            </div>
            <Badge
              variant="outline"
              className={`text-[10px] h-4 px-1.5 ml-1 ${isConnected ? "border-green-500/40 text-green-600 dark:text-green-400" : "border-muted-foreground/30 text-muted-foreground"}`}
            >
              {connected === null ? "..." : isConnected ? "Online" : "Offline"}
            </Badge>
          </div>
        </div>
      </div>
      <Tabs defaultValue="conversas" className="flex flex-col flex-1 min-h-0">
        <div className="px-4 border-b border-border bg-background shrink-0">
          <TabsList className="h-9 bg-transparent p-0 gap-0">
            {[
              { value: "conversas", label: "Conversas", icon: MessageCircle },
              { value: "ia", label: "Inteligência Artificial", icon: Brain },
              { value: "contatos", label: "Contatos", icon: Users },
              { value: "logs", label: "Logs / Erros", icon: ScrollText },
              { value: "analytics", label: "Analytics", icon: BarChart2 },
              { value: "configuracoes", label: "Configurações", icon: Settings },
            ].map(({ value, label, icon: Icon }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary text-xs px-3 h-9 font-medium"
              >
                <Icon size={13} className="mr-1.5" />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{label.split(" ")[0]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">
          <TabsContent value="conversas" className="h-full mt-0 data-[state=active]:flex data-[state=active]:flex-col">
            <ConversasTab />
          </TabsContent>
          <TabsContent value="ia" className="h-full mt-0 overflow-y-auto">
            <IATab />
          </TabsContent>
          <TabsContent value="contatos" className="h-full mt-0 overflow-y-auto">
            <ContatosTab />
          </TabsContent>
          <TabsContent value="logs" className="h-full mt-0 overflow-hidden">
            <LogsTab />
          </TabsContent>
          <TabsContent value="analytics" className="h-full mt-0 overflow-y-auto">
            <AnalyticsTab />
          </TabsContent>
          <TabsContent value="configuracoes" className="h-full mt-0 overflow-y-auto">
            <ConfiguracoesTab />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
