import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Bot, Plus, Pencil, Power, ArrowLeft, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

type PackAgent = {
  id: string;
  instance_agent_id: string;
  sector: string;
  name: string;
  description: string | null;
  modelo: string;
  temperatura: number;
  system_prompt: string;
  is_active: boolean;
  is_public: boolean;
  agent_color: string | null;
  created_at: string;
};

const MODELS = [
  { value: "google/gemini-3-flash-preview", label: "Gemini 3 Flash" },
  { value: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  { value: "openai/gpt-5", label: "OpenAI GPT-5" },
  { value: "claude-sonnet-4-6", label: "Claude Sonnet" },
];

const DEFAULT_PROMPT = "Você é um agente comercial do escritório Dra. Sueli Pereira Dias. Atenda leads do WhatsApp com cordialidade, pergunte nome e objetivo, qualifique a necessidade, proponha agendamento quando fizer sentido e nunca prometa resultado jurídico. Responda em mensagens curtas de WhatsApp, em português brasileiro.";

export default function AgentesAutomacao() {
  const [params] = useSearchParams();
  const initialSector = params.get("sector") === "atendimento" ? "atendimento" : "comercial";
  const [sector, setSector] = useState<"comercial" | "atendimento">(initialSector);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<PackAgent> | null>(null);
  const qc = useQueryClient();
  const { user } = useAuth();

  const { data: instances = [] } = useQuery({
    queryKey: ["whatsapp-agent-instances", sector],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_agents")
        .select("id,name,sector,is_active")
        .eq("sector", sector)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
  });

  const { data: agents = [], isLoading } = useQuery({
    queryKey: ["automacao-pack-agents", sector],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_ai_agents_pack")
        .select("id,instance_agent_id,sector,name,description,modelo,temperatura,system_prompt,is_active,is_public,agent_color,created_at")
        .eq("sector", sector)
        .order("org_position", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as PackAgent[];
    },
  });

  const activeCount = useMemo(() => agents.filter((a) => a.is_active).length, [agents]);

  const ensureInstance = async () => {
    if (instances[0]?.id) return instances[0].id as string;
    if (!user?.id) throw new Error("Sessão expirada");
    const { data, error } = await supabase
      .from("whatsapp_agents")
      .insert({
        user_id: user.id,
        name: sector === "comercial" ? "WhatsApp Comercial" : "WhatsApp Atendimento",
        description: "Instância lógica criada para agentes IA",
        sector,
        is_active: true,
        is_default: true,
      })
      .select("id")
      .single();
    if (error) throw error;
    return data.id as string;
  };

  const save = useMutation({
    mutationFn: async (payload: Partial<PackAgent>) => {
      const instanceId = payload.instance_agent_id || await ensureInstance();
      const row: any = {
        instance_agent_id: instanceId,
        sector,
        name: payload.name?.trim() || "Agente Comercial",
        description: payload.description || null,
        modelo: payload.modelo || "google/gemini-3-flash-preview",
        temperatura: Number(payload.temperatura ?? 0.5),
        system_prompt: payload.system_prompt || DEFAULT_PROMPT,
        is_active: payload.is_active !== false,
        is_public: true,
        agent_color: payload.agent_color || "#16a34a",
        purpose: "atendimento comercial por WhatsApp",
        communication_style: "whatsapp curto e cordial",
        use_emojis: true,
        sign_agent_name: false,
        restrict_to_training: false,
        split_long_messages: true,
        response_delay_seconds: 1,
      };
      if (payload.id) {
        const { error } = await supabase.from("whatsapp_ai_agents_pack").update(row).eq("id", payload.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("whatsapp_ai_agents_pack").insert(row);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: "Agente salvo" });
      qc.invalidateQueries({ queryKey: ["automacao-pack-agents"] });
      qc.invalidateQueries({ queryKey: ["whatsapp_ai_agents_pack"] });
      setOpen(false);
      setEditing(null);
    },
    onError: (e: any) => toast({ title: "Erro ao salvar", description: e?.message || String(e), variant: "destructive" }),
  });

  const toggle = useMutation({
    mutationFn: async (agent: PackAgent) => {
      const { error } = await supabase.from("whatsapp_ai_agents_pack").update({ is_active: !agent.is_active }).eq("id", agent.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automacao-pack-agents"] });
      qc.invalidateQueries({ queryKey: ["whatsapp_ai_agents_pack"] });
    },
  });

  const startNew = () => {
    setEditing({
      sector,
      name: sector === "comercial" ? "Recepção Comercial Gemini" : "Agente de Atendimento",
      modelo: "google/gemini-3-flash-preview",
      temperatura: 0.5,
      system_prompt: DEFAULT_PROMPT,
      is_active: true,
      is_public: true,
      agent_color: "#16a34a",
    });
    setOpen(true);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
            <Link to="/comercial/whatsapp"><ArrowLeft className="h-4 w-4 mr-1" /> Voltar ao WhatsApp</Link>
          </Button>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Bot className="h-6 w-6 text-primary" /> Agentes de Automação</h1>
          <p className="text-sm text-muted-foreground">Agentes reais usados pelo WhatsApp Comercial e pelo módulo de automação.</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={sector} onValueChange={(v: any) => setSector(v)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="comercial">Comercial</SelectItem>
              <SelectItem value="atendimento">Atendimento</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={startNew}><Plus className="h-4 w-4 mr-2" /> Novo agente</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardDescription>Total</CardDescription><CardTitle>{agents.length}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Ativos</CardDescription><CardTitle>{activeCount}</CardTitle></CardHeader></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Modelo padrão</CardDescription><CardTitle className="text-base">Gemini</CardTitle></CardHeader></Card>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" /> Carregando agentes...</div>
      ) : agents.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><p className="text-sm text-muted-foreground mb-4">Nenhum agente neste setor.</p><Button onClick={startNew}>Criar primeiro agente</Button></CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((agent) => (
            <Card key={agent.id} className="overflow-hidden">
              <div className="h-1" style={{ backgroundColor: agent.agent_color || "#16a34a" }} />
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg">{agent.name}</CardTitle>
                    <CardDescription className="line-clamp-2">{agent.description || "Sem descrição"}</CardDescription>
                  </div>
                  <Badge variant={agent.is_active ? "default" : "secondary"}>{agent.is_active ? "Ativo" : "Inativo"}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-xs text-muted-foreground"><strong>Modelo:</strong> {agent.modelo}</div>
                <div className="text-xs text-muted-foreground line-clamp-3">{agent.system_prompt}</div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => { setEditing(agent); setOpen(true); }}><Pencil className="h-3.5 w-3.5 mr-1" /> Editar</Button>
                  <Button variant={agent.is_active ? "secondary" : "default"} size="sm" onClick={() => toggle.mutate(agent)}><Power className="h-3.5 w-3.5 mr-1" /> {agent.is_active ? "Desativar" : "Ativar"}</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{editing?.id ? "Editar agente" : "Novo agente"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5"><Label>Nome</Label><Input value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Modelo IA</Label><Select value={editing.modelo || "google/gemini-3-flash-preview"} onValueChange={(v) => setEditing({ ...editing, modelo: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{MODELS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent></Select></div>
              </div>
              <div className="space-y-1.5"><Label>Descrição</Label><Input value={editing.description || ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Prompt base</Label><Textarea rows={8} value={editing.system_prompt || ""} onChange={(e) => setEditing({ ...editing, system_prompt: e.target.value })} /></div>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-1.5"><Label>Temperatura</Label><Input type="number" min="0" max="2" step="0.1" value={editing.temperatura ?? 0.5} onChange={(e) => setEditing({ ...editing, temperatura: Number(e.target.value) })} /></div>
                <div className="space-y-1.5"><Label>Cor</Label><Input type="color" value={editing.agent_color || "#16a34a"} onChange={(e) => setEditing({ ...editing, agent_color: e.target.value })} /></div>
                <div className="flex items-center gap-2 pt-6"><Switch checked={editing.is_active !== false} onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} /><Label>Ativo</Label></div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={() => editing && save.mutate(editing)} disabled={save.isPending}>{save.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}