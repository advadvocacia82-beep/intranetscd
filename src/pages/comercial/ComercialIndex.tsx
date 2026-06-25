import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { MessageCircle, KanbanSquare, Calendar, Sparkles } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import CentralAtendimento from "@/pages/whatsapp/CentralAtendimento";
import Pipeline from "@/pages/crm/Pipeline";
import AgendaCalendario from "@/pages/utilidades/AgendaCalendario";

function AutoQualifyToggle() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["comercial-auto-qualify-setting"],
    queryFn: async () => {
      const { data } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "comercial_auto_qualify")
        .maybeSingle();
      return (data?.value as any)?.enabled !== false;
    },
  });
  const enabled = data ?? true;
  const toggle = useMutation({
    mutationFn: async (v: boolean) => {
      await supabase
        .from("system_settings")
        .upsert({ key: "comercial_auto_qualify", value: { enabled: v } as any }, { onConflict: "key" });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["comercial-auto-qualify-setting"] });
      toast({ title: "Configuração salva" });
    },
  });
  return (
    <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-1.5">
      <Sparkles className="h-4 w-4 text-primary" />
      <Label className="text-xs font-medium cursor-pointer">Auto-qualificação IA</Label>
      <Switch checked={enabled} onCheckedChange={(v) => toggle.mutate(v)} />
      <Badge variant={enabled ? "default" : "secondary"} className="text-[10px]">
        {enabled ? "Ativa" : "Manual"}
      </Badge>
    </div>
  );
}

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
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Comercial</h1>
          <p className="text-muted-foreground text-sm">
            WhatsApp · CRM · Agenda — qualificação automática de leads e funil integrado.
          </p>
        </div>
        {tab === "whatsapp" && <AutoQualifyToggle />}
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
          <CentralAtendimento sector="comercial" />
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
