import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { MessageCircle, KanbanSquare, Calendar } from "lucide-react";
import CentralAtendimento from "@/pages/whatsapp/CentralAtendimento";
import Pipeline from "@/pages/crm/Pipeline";
import AgendaCalendario from "@/pages/utilidades/AgendaCalendario";

export default function ComercialIndex() {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const initial = (hash || "").replace("#", "") || "whatsapp";
  const [tab, setTab] = useState(initial);

  useEffect(() => {
    if (hash) setTab(hash.replace("#", ""));
  }, [hash]);

  const handleChange = (v: string) => {
    setTab(v);
    navigate(`/comercial#${v}`, { replace: true });
  };

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Comercial</h1>
        <p className="text-muted-foreground text-sm">
          Atendimento (WhatsApp), Vendas (CRM) e Agendamentos — tudo integrado.
        </p>
      </div>

      <Tabs value={tab} onValueChange={handleChange} className="w-full">
        <TabsList>
          <TabsTrigger value="whatsapp" className="gap-2">
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </TabsTrigger>
          <TabsTrigger value="crm" className="gap-2">
            <KanbanSquare className="h-4 w-4" /> CRM
          </TabsTrigger>
          <TabsTrigger value="agenda" className="gap-2">
            <Calendar className="h-4 w-4" /> Agenda
          </TabsTrigger>
        </TabsList>

        <TabsContent value="whatsapp" className="mt-4">
          <CentralAtendimento />
        </TabsContent>
        <TabsContent value="crm" className="mt-4">
          <Pipeline />
        </TabsContent>
        <TabsContent value="agenda" className="mt-4">
          <AgendaCalendario />
        </TabsContent>
      </Tabs>
    </div>
  );
}
