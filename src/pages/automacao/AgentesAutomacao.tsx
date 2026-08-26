import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Bot, Plus, Pencil, Power, ArrowLeft, Loader2, Copy, Trash2, FlaskConical, History, Sparkles, Send, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

type Direcionamento = "humano" | "crm" | "agenda" | "encerramento";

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
  direcionamento: Direcionamento;
  versao_prompt: number;
  created_at: string;
};

type AgentVersion = {
  id: string;
  versao: number;
  system_prompt: string;
  modelo: string;
  temperatura: number;
  change_note: string | null;
  created_at: string;
};

const MODELS = [
  { value: "google/gemini-3-flash-preview", label: "Gemini 3 Flash" },
  { value: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  { value: "openai/gpt-5.6-sol", label: "OpenAI GPT-5.6 Sol" },
  { value: "claude-sonnet-4-6", label: "Claude Sonnet" },
];

const DIRECIONAMENTOS: Array<{ value: Direcionamento; label: string }> = [
  { value: "humano", label: "Encaminhar para humano" },
  { value: "crm", label: "Registrar no CRM" },
  { value: "agenda", label: "Agendar atendimento" },
  { value: "encerramento", label: "Encerrar conversa" },
];

const DEFAULT_PROMPT = "Você é um agente comercial do escritório Dra. Sueli Pereira Dias. Atenda leads do WhatsApp com cordialidade, pergunte nome e objetivo, qualifique a necessidade, proponha agendamento quando fizer sentido e nunca prometa resultado jurídico. Responda em mensagens curtas de WhatsApp, em português brasileiro.";

export default function AgentesAutomacao() {
  const [params] = useSearchParams();
  const initialSector = params.get("sector") === "atendimento" ? "atendimento" : "comercial";
  const [sector, setSector] = useState<"comercial" | "atendimento">(initialSector);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<PackAgent> | null>(null);
  const [genOpen, setGenOpen] = useState(false);
  const [genGoal, setGenGoal] = useState("");
  const [genContext, setGenContext] = useState("");
  const [generating, setGenerating] = useState(false);
  const [testAgent, setTestAgent] = useState<PackAgent | null>(null);
  const [testInput, setTestInput] = useState("");
  const [testThread, setTestThread] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [testing, setTesting] = useState(false);
  const [historyAgent, setHistoryAgent] = useState<PackAgent | null>(null);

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
        .select("id,instance_agent_id,sector,name,description,modelo,temperatura,system_prompt,is_active,is_public,agent_color,direcionamento,versao_prompt,created_at")
        .eq("sector", sector)
        .order("org_position", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as PackAgent[];
    },
  });

  const { data: versions = [] } = useQuery({
    queryKey: ["agent-versions", historyAgent?.id],
    enabled: !!historyAgent?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_ai_agents_pack_versions")
        .select("id,versao,system_prompt,modelo,temperatura,change_note,created_at")
        .eq("agent_id", historyAgent!.id)
        .order("versao", { ascending: false });
      if (error) throw error;
      return (data || []) as AgentVersion[];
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
        name: payload.name?.trim() || "Agente",
        description: payload.description || null,
        modelo: payload.modelo || "google/gemini-3-flash-preview",
        temperatura: Number(payload.temperatura ?? 0.5),
        system_prompt: payload.system_prompt || DEFAULT_PROMPT,
        is_active: payload.is_active !== false,
        is_public: true,
        agent_color: payload.agent_color || "#16a34a",
        direcionamento: payload.direcionamento || "humano",
        purpose: "atendimento por WhatsApp",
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["automacao-pack-agents"] }),
  });

  const duplicate = useMutation({
    mutationFn: async (agent: PackAgent) => {
      const instanceId = agent.instance_agent_id || await ensureInstance();
      const { error } = await supabase.from("whatsapp_ai_agents_pack").insert({
        instance_agent_id: instanceId,
        sector: agent.sector,
        name: `${agent.name} (cópia)`,
        description: agent.description,
        modelo: agent.modelo,
        temperatura: agent.temperatura,
        system_prompt: agent.system_prompt,
        is_active: false,
        is_public: true,
        agent_color: agent.agent_color,
        direcionamento: agent.direcionamento,
        purpose: "atendimento por WhatsApp",
        communication_style: "whatsapp curto e cordial",
        use_emojis: true, sign_agent_name: false, restrict_to_training: false,
        split_long_messages: true, response_delay_seconds: 1,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast({ title: "Agente duplicado" }); qc.invalidateQueries({ queryKey: ["automacao-pack-agents"] }); },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: async (agent: PackAgent) => {
      const { error } = await supabase.from("whatsapp_ai_agents_pack").delete().eq("id", agent.id);
      if (error) throw error;
    },
    onSuccess: () => { toast({ title: "Agente excluído" }); qc.invalidateQueries({ queryKey: ["automacao-pack-agents"] }); },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const startNew = () => {
    setEditing({
      sector,
      name: sector === "comercial" ? "Novo Agente Comercial" : "Novo Agente de Atendimento",
      modelo: "google/gemini-3-flash-preview",
      temperatura: 0.5,
      system_prompt: DEFAULT_PROMPT,
      is_active: true,
      is_public: true,
      agent_color: "#16a34a",
      direcionamento: "humano" as Direcionamento,
    });
    setOpen(true);
  };

  const generatePrompt = async () => {
    if (!editing) return;
    if (!genGoal.trim()) { toast({ title: "Descreva o objetivo do agente", variant: "destructive" }); return; }
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("automacao-agent-generate-prompt", {
        body: { agent_type: editing.name || "Agente WhatsApp", goal: genGoal, office_context: genContext, sector },
      });
      if (error) throw error;
      const text = (data as any)?.system_prompt;
      if (!text) throw new Error("Resposta vazia");
      setEditing({ ...editing, system_prompt: text });
      toast({ title: "Prompt gerado", description: "Revise antes de salvar." });
      setGenOpen(false);
      setGenGoal(""); setGenContext("");
    } catch (e: any) {
      toast({ title: "Falha ao gerar prompt", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  const runTest = async () => {
    if (!testAgent || !testInput.trim()) return;
    const msg = testInput.trim();
    setTestInput("");
    const history = [...testThread, { role: "user" as const, content: msg }];
    setTestThread(history);
    setTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("automacao-agent-test", {
        body: { agent_id: testAgent.id, user_message: msg, history: testThread },
      });
      if (error) throw error;
      const reply = (data as any)?.reply || "(sem resposta)";
      setTestThread([...history, { role: "assistant", content: reply }]);
    } catch (e: any) {
      toast({ title: "Falha no teste", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setTesting(false);
    }
  };

  const restoreVersion = useMutation({
    mutationFn: async (v: AgentVersion) => {
      if (!historyAgent) return;
      const { error } = await supabase.from("whatsapp_ai_agents_pack").update({
        system_prompt: v.system_prompt,
        modelo: v.modelo,
        temperatura: v.temperatura,
      }).eq("id", historyAgent.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Versão restaurada" });
      qc.invalidateQueries({ queryKey: ["automacao-pack-agents"] });
      qc.invalidateQueries({ queryKey: ["agent-versions"] });
    },
    onError: (e: any) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
            <Link to="/comercial/whatsapp"><ArrowLeft className="h-4 w-4 mr-1" /> Voltar ao WhatsApp</Link>
          </Button>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Bot className="h-6 w-6 text-primary" /> Agentes de Automação</h1>
          <p className="text-sm text-muted-foreground">Centro único de inteligência. WhatsApp apenas exibe e seleciona agentes daqui.</p>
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
        <Card><CardHeader className="pb-2"><CardDescription>Setor</CardDescription><CardTitle className="text-base capitalize">{sector}</CardTitle></CardHeader></Card>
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
                  <div className="min-w-0">
                    <CardTitle className="text-lg truncate">{agent.name}</CardTitle>
                    <CardDescription className="line-clamp-2">{agent.description || "Sem descrição"}</CardDescription>
                  </div>
                  <Badge variant={agent.is_active ? "default" : "secondary"}>{agent.is_active ? "Ativo" : "Inativo"}</Badge>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  <Badge variant="outline" className="text-[10px]">v{agent.versao_prompt}</Badge>
                  <Badge variant="outline" className="text-[10px] capitalize">{DIRECIONAMENTOS.find(d => d.value === agent.direcionamento)?.label || agent.direcionamento}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-xs text-muted-foreground"><strong>Modelo:</strong> {agent.modelo}</div>
                <div className="text-xs text-muted-foreground line-clamp-3">{agent.system_prompt}</div>
                <div className="flex flex-wrap gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => { setEditing(agent); setOpen(true); }}><Pencil className="h-3.5 w-3.5 mr-1" /> Editar</Button>
                  <Button variant="outline" size="sm" onClick={() => { setTestAgent(agent); setTestThread([]); }}><FlaskConical className="h-3.5 w-3.5 mr-1" /> Testar</Button>
                  <Button variant="outline" size="sm" onClick={() => setHistoryAgent(agent)}><History className="h-3.5 w-3.5 mr-1" /> Histórico</Button>
                  <Button variant="outline" size="sm" onClick={() => duplicate.mutate(agent)}><Copy className="h-3.5 w-3.5 mr-1" /> Duplicar</Button>
                  <Button variant={agent.is_active ? "secondary" : "default"} size="sm" onClick={() => toggle.mutate(agent)}><Power className="h-3.5 w-3.5 mr-1" /> {agent.is_active ? "Desativar" : "Ativar"}</Button>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => { if (confirm(`Excluir o agente "${agent.name}"? Esta ação não pode ser desfeita.`)) remove.mutate(agent); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Editar/Criar */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? "Editar agente" : "Novo agente"}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5"><Label>Nome</Label><Input value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Modelo IA</Label><Select value={editing.modelo || "google/gemini-3-flash-preview"} onValueChange={(v) => setEditing({ ...editing, modelo: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{MODELS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent></Select></div>
              </div>
              <div className="space-y-1.5"><Label>Objetivo / Descrição</Label><Input value={editing.description || ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} placeholder="Para que este agente serve?" /></div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Prompt do agente</Label>
                  <Button type="button" variant="outline" size="sm" onClick={() => setGenOpen(true)}><Sparkles className="h-3.5 w-3.5 mr-1" /> Gerar com IA</Button>
                </div>
                <Textarea rows={12} className="font-mono text-xs" value={editing.system_prompt || ""} onChange={(e) => setEditing({ ...editing, system_prompt: e.target.value })} />
              </div>
              <div className="grid gap-4 md:grid-cols-4">
                <div className="space-y-1.5"><Label>Temperatura</Label><Input type="number" min="0" max="2" step="0.1" value={editing.temperatura ?? 0.5} onChange={(e) => setEditing({ ...editing, temperatura: Number(e.target.value) })} /></div>
                <div className="space-y-1.5"><Label>Direcionamento</Label><Select value={editing.direcionamento || "humano"} onValueChange={(v: Direcionamento) => setEditing({ ...editing, direcionamento: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{DIRECIONAMENTOS.map(d => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent></Select></div>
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

      {/* Modal Gerar Prompt IA */}
      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" /> Gerar prompt com IA</DialogTitle><DialogDescription>Claude gera um prompt otimizado para WhatsApp do escritório.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Objetivo do agente</Label><Textarea rows={3} value={genGoal} onChange={(e) => setGenGoal(e.target.value)} placeholder="Ex: qualificar leads vindos de Meta Ads, identificar caso jurídico e encaminhar pra agendamento." /></div>
            <div className="space-y-1.5"><Label>Contexto extra (opcional)</Label><Textarea rows={2} value={genContext} onChange={(e) => setGenContext(e.target.value)} placeholder="Ex: foco em Direito Previdenciário e TEA, tom acolhedor." /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGenOpen(false)}>Cancelar</Button>
            <Button onClick={generatePrompt} disabled={generating}>{generating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Sparkles className="h-4 w-4 mr-2" />} Gerar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Simular conversa */}
      <Dialog open={!!testAgent} onOpenChange={(o) => { if (!o) { setTestAgent(null); setTestThread([]); } }}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><FlaskConical className="h-5 w-5 text-primary" /> Simular — {testAgent?.name}</DialogTitle><DialogDescription>Envie mensagens como se fosse o cliente. Nada é salvo na conversa real.</DialogDescription></DialogHeader>
          <ScrollArea className="h-80 border rounded-md p-3 bg-muted/30">
            {testThread.length === 0 ? (
              <div className="text-center text-sm text-muted-foreground py-12">Nenhuma mensagem ainda. Envie a primeira abaixo.</div>
            ) : testThread.map((m, i) => (
              <div key={i} className={`mb-2 flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`rounded-lg px-3 py-2 max-w-[80%] text-sm ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-card border"}`}>{m.content}</div>
              </div>
            ))}
            {testing && <div className="text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin inline mr-1" /> Agente respondendo...</div>}
          </ScrollArea>
          <div className="flex gap-2">
            <Input value={testInput} onChange={(e) => setTestInput(e.target.value)} placeholder="Mensagem do cliente..." onKeyDown={(e) => { if (e.key === "Enter") runTest(); }} />
            <Button onClick={runTest} disabled={testing || !testInput.trim()}><Send className="h-4 w-4" /></Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Histórico */}
      <Dialog open={!!historyAgent} onOpenChange={(o) => !o && setHistoryAgent(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><History className="h-5 w-5" /> Histórico de versões — {historyAgent?.name}</DialogTitle></DialogHeader>
          <ScrollArea className="h-96">
            {versions.length === 0 ? (
              <div className="text-center text-sm text-muted-foreground py-8">Nenhuma versão registrada.</div>
            ) : versions.map((v) => (
              <Card key={v.id} className="mb-3">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge>v{v.versao}</Badge>
                      <span className="text-xs text-muted-foreground">{new Date(v.created_at).toLocaleString("pt-BR")}</span>
                    </div>
                    {v.versao !== historyAgent?.versao_prompt && (
                      <Button size="sm" variant="outline" onClick={() => restoreVersion.mutate(v)}><RotateCcw className="h-3.5 w-3.5 mr-1" /> Restaurar</Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-xs text-muted-foreground mb-1">Modelo: {v.modelo} · Temp: {v.temperatura}</div>
                  <pre className="text-xs whitespace-pre-wrap bg-muted/40 p-2 rounded max-h-40 overflow-auto">{v.system_prompt}</pre>
                  {v.change_note && <div className="text-xs italic mt-1">{v.change_note}</div>}
                </CardContent>
              </Card>
            ))}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
