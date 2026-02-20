import React, { useState } from "react";
import { MessageCircle, Brain, Users, BarChart2, Settings, Radio } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import ConversasTab from "./ConversasTab";
import IATab from "./IATab";
import ContatosTab from "./ContatosTab";
import AnalyticsTab from "./AnalyticsTab";
import CanaisTab from "./CanaisTab";
import ConfiguracoesTab from "./ConfiguracoesTab";

export default function CentralAtendimento() {
  return (
    <div className="flex flex-col h-[calc(100vh-64px)]">
      <div className="px-4 pt-4 pb-0 border-b border-border bg-background shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2 rounded-lg bg-green-500/10">
            <MessageCircle size={20} className="text-green-500" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">Central de Atendimento</h1>
            <p className="text-xs text-muted-foreground">WhatsApp & Canais digitais</p>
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
              { value: "analytics", label: "Analytics", icon: BarChart2 },
              { value: "canais", label: "Canais", icon: Radio },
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
          <TabsContent value="analytics" className="h-full mt-0 overflow-y-auto">
            <AnalyticsTab />
          </TabsContent>
          <TabsContent value="canais" className="h-full mt-0 overflow-y-auto">
            <CanaisTab />
          </TabsContent>
          <TabsContent value="configuracoes" className="h-full mt-0 overflow-y-auto">
            <ConfiguracoesTab />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
