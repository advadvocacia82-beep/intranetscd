import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Users, Tag, ScrollText, BarChart2, Settings, Brain, Stethoscope } from "lucide-react";
import DiagnosticoTab from "./DiagnosticoTab";
import WhatsAppWorkspace from "@/components/whatsapp/WhatsAppWorkspace";
import { WA_ESCRITORIO } from "@/config/whatsappSetores";
import ContatosTab from "./ContatosTab";
import AnalyticsTab from "./AnalyticsTab";
import ConfiguracoesTab from "./ConfiguracoesTab";
import LogsTab from "./LogsTab";
import WhatsAppIATab from "@/components/whatsapp/WhatsAppIATab";
import WhatsAppTagsTab from "@/components/whatsapp/WhatsAppTagsTab";

const PAINEIS = [
  { key: "ia", label: "Agentes IA", icon: Brain, render: () => <WhatsAppIATab /> },
  { key: "contatos", label: "Contatos", icon: Users, render: () => <ContatosTab /> },
  { key: "tags", label: "Tags", icon: Tag, render: () => <WhatsAppTagsTab /> },
  { key: "logs", label: "Logs", icon: ScrollText, render: () => <LogsTab /> },
  { key: "analytics", label: "Analytics", icon: BarChart2, render: () => <AnalyticsTab /> },
  {
    key: "configuracoes",
    label: "Configurações",
    icon: Settings,
    render: () => <ConfiguracoesTab />,
  },
  {
    key: "diagnostico",
    label: "Diagnóstico Z-API",
    icon: Stethoscope,
    render: () => <DiagnosticoTab sector="atendimento" />,
  },
] as const;

/** WhatsApp do escritório — mesmo visual do Comercial, com conta separada. */
export default function WhatsAppEscritorio() {
  const [aberto, setAberto] = useState<string | null>(null);
  const painel = PAINEIS.find((p) => p.key === aberto);

  return (
    <>
      <WhatsAppWorkspace
        config={WA_ESCRITORIO}
        extras={
          <>
            {PAINEIS.map(({ key, label, icon: Icon }) => (
              <Button
                key={key}
                variant="ghost"
                size="sm"
                className="h-8 gap-2 justify-start w-full"
                onClick={() => setAberto(key)}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="text-xs">{label}</span>
              </Button>
            ))}
          </>
        }
      />

      <Sheet open={!!painel} onOpenChange={(o) => !o && setAberto(null)}>
        <SheetContent side="right" className="w-full sm:max-w-4xl overflow-y-auto p-4">
          <SheetHeader className="mb-3">
            <SheetTitle>{painel?.label}</SheetTitle>
          </SheetHeader>
          {painel?.render()}
        </SheetContent>
      </Sheet>
    </>
  );
}
