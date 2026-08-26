import { useState } from "react";
import { Bot, Plus, Copy, Trash2, Power, PowerOff, Pencil, Clock, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAgents, useAiConfig, WhatsappAgent, AiConfig } from "@/hooks/useWhatsapp";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

const AI_MODELS = [
  { value: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (Rápido)" },
  { value: "google/gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite (Econômico)" },
  { value: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro (Avançado)" },
  { value: "google/gemini-3-flash-preview", label: "Gemini 3 Flash (Preview)" },
  { value: "google/gemini-3-pro-preview", label: "Gemini 3 Pro (Preview)" },
  { value: "openai/gpt-5.6-terra", label: "GPT-5.6 Terra (Equilibrado)" },
  { value: "openai/gpt-5.6-sol", label: "GPT-5.6 Sol (Premium)" },
  { value: "openai/gpt-5.6-luna", label: "GPT-5.6 Luna (Econômico)" },
];

const WEEKDAYS = [
  { value: "0", label: "Dom" },
  { value: "1", label: "Seg" },
  { value: "2", label: "Ter" },
  { value: "3", label: "Qua" },
  { value: "4", label: "Qui" },
  { value: "5", label: "Sex" },
  { value: "6", label: "Sáb" },
];

function AgentFormDialog({
  open,
  onClose,
  agent,
  isNew,
}: {
  open: boolean;
  onClose: () => void;
  agent: WhatsappAgent | null;
  isNew: boolean;
}) {
  const { user } = useAuth();
  const { createAgent, updateAgent } = useAgents();
  const { data: aiConfig, saveConfig } = useAiConfig(agent?.id);

  const [name, setName] = useState(agent?.name || "");
  const [description, setDescription] = useState(agent?.description || "");
  const [isActive, setIsActive] = useState(agent?.is_active ?? true);

  // AI Config fields
  const [prompt, setPrompt] = useState(aiConfig?.behavior_prompt || "");
  const [model, setModel] = useState((aiConfig as any)?.ai_model || "google/gemini-2.5-flash");
  const [temperature, setTemperature] = useState((aiConfig as any)?.temperature || 0.7);
  const [maxTokens, setMaxTokens] = useState((aiConfig as any)?.max_tokens || 450);
  const [initialMessage, setInitialMessage] = useState((aiConfig as any)?.initial_message || "");
  const [mode, setMode] = useState((aiConfig as any)?.mode || "automatic");
  const [commStyle, setCommStyle] = useState(aiConfig?.communication_style || "formal");
  const [useEmojis, setUseEmojis] = useState(aiConfig?.use_emojis ?? false);
  const [signName, setSignName] = useState(aiConfig?.sign_agent_name ?? false);
  const [splitMessages, setSplitMessages] = useState(aiConfig?.split_long_messages ?? true);
  const [restrictTopics, setRestrictTopics] = useState(aiConfig?.restrict_topics ?? false);
  const [agentName, setAgentName] = useState(aiConfig?.agent_name || name || "Assistente");
  const [companyName, setCompanyName] = useState(aiConfig?.company_name || "");
  const [companyDesc, setCompanyDesc] = useState(aiConfig?.company_description || "");
  const [responseDelay, setResponseDelay] = useState(aiConfig?.response_delay_seconds || 2);

  // Working hours
  const [workingHoursEnabled, setWorkingHoursEnabled] = useState((aiConfig as any)?.working_hours_enabled ?? false);
  const [workingStart, setWorkingStart] = useState((aiConfig as any)?.working_hours_start || "08:00");
  const [workingEnd, setWorkingEnd] = useState((aiConfig as any)?.working_hours_end || "18:00");
  const [workingDays, setWorkingDays] = useState<string[]>(((aiConfig as any)?.working_days || "1,2,3,4,5").split(","));
  const [outOfHoursMsg, setOutOfHoursMsg] = useState((aiConfig as any)?.out_of_hours_message || "");

  // Sync state when dialog opens with new data
  useState(() => {
    if (aiConfig) {
      setPrompt(aiConfig.behavior_prompt || "");
      setModel((aiConfig as any).ai_model || "google/gemini-2.5-flash");
      setTemperature((aiConfig as any).temperature || 0.7);
      setMaxTokens((aiConfig as any).max_tokens || 450);
      setInitialMessage((aiConfig as any).initial_message || "");
      setMode((aiConfig as any).mode || "automatic");
      setCommStyle(aiConfig.communication_style || "formal");
      setUseEmojis(aiConfig.use_emojis ?? false);
      setSignName(aiConfig.sign_agent_name ?? false);
      setSplitMessages(aiConfig.split_long_messages ?? true);
      setRestrictTopics(aiConfig.restrict_topics ?? false);
      setAgentName(aiConfig.agent_name || name || "Assistente");
      setCompanyName(aiConfig.company_name || "");
      setCompanyDesc(aiConfig.company_description || "");
      setResponseDelay(aiConfig.response_delay_seconds || 2);
      setWorkingHoursEnabled((aiConfig as any).working_hours_enabled ?? false);
      setWorkingStart((aiConfig as any).working_hours_start || "08:00");
      setWorkingEnd((aiConfig as any).working_hours_end || "18:00");
      setWorkingDays(((aiConfig as any).working_days || "1,2,3,4,5").split(","));
      setOutOfHoursMsg((aiConfig as any).out_of_hours_message || "");
    }
  });

  const handleSave = async () => {
    if (!name.trim()) {
      toast({ title: "Nome é obrigatório", variant: "destructive" });
      return;
    }
    try {
      let agentId = agent?.id;
      if (isNew) {
        const newAgent = await createAgent.mutateAsync({ name, description, is_active: isActive });
        agentId = newAgent.id;
      } else if (agent) {
        await updateAgent.mutateAsync({ id: agent.id, name, description, is_active: isActive });
      }

      if (agentId) {
        const configPayload: any = {
          agent_name: agentName || name,
          behavior_prompt: prompt,
          communication_style: commStyle,
          use_emojis: useEmojis,
          sign_agent_name: signName,
          split_long_messages: splitMessages,
          restrict_topics: restrictTopics,
          company_name: companyName,
          company_description: companyDesc,
          response_delay_seconds: responseDelay,
          is_active: isActive,
          ai_model: model,
          temperature,
          max_tokens: maxTokens,
          initial_message: initialMessage || null,
          mode,
          working_hours_enabled: workingHoursEnabled,
          working_hours_start: workingStart,
          working_hours_end: workingEnd,
          working_days: workingDays.join(","),
          out_of_hours_message: outOfHoursMsg || null,
        };

        // Check if config exists for this agent
        const { data: existing } = await supabase
          .from("ai_assistant_config")
          .select("id")
          .eq("user_id", user!.id)
          .eq("agent_id", agentId)
          .maybeSingle();

        if (existing) {
          await supabase.from("ai_assistant_config").update(configPayload).eq("id", existing.id);
        } else {
          await supabase.from("ai_assistant_config").insert({
            ...configPayload,
            user_id: user!.id,
            agent_id: agentId,
          });
        }
      }

      toast({ title: isNew ? "Agente criado com sucesso!" : "Agente atualizado!" });
      onClose();
    } catch (e: any) {
      toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" });
    }
  };

  const toggleDay = (day: string) => {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bot size={18} />
            {isNew ? "Novo Agente de IA" : `Editar: ${agent?.name}`}
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="general">Geral</TabsTrigger>
            <TabsTrigger value="prompt">Prompt</TabsTrigger>
            <TabsTrigger value="model">Modelo</TabsTrigger>
            <TabsTrigger value="hours">Horário</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Nome do Agente *</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Atendente Virtual" />
              </div>
              <div>
                <Label>Nome exibido nas mensagens</Label>
                <Input value={agentName} onChange={(e) => setAgentName(e.target.value)} placeholder="Assistente" />
              </div>
            </div>
            <div>
              <Label>Descrição</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descreva a função deste agente..." />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Empresa</Label>
                <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Nome da empresa" />
              </div>
              <div>
                <Label>Estilo de Comunicação</Label>
                <Select value={commStyle} onValueChange={setCommStyle}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="formal">Formal</SelectItem>
                    <SelectItem value="informal">Informal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Descrição da empresa</Label>
              <Textarea value={companyDesc} onChange={(e) => setCompanyDesc(e.target.value)} placeholder="Sobre a empresa..." rows={2} />
            </div>
            <div>
              <Label>Modo de operação</Label>
              <Select value={mode} onValueChange={setMode}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="automatic">Automático — IA responde diretamente</SelectItem>
                  <SelectItem value="assistant">Assistente — IA sugere, operador aprova</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Mensagem inicial (primeira interação)</Label>
              <Textarea value={initialMessage} onChange={(e) => setInitialMessage(e.target.value)} placeholder="Mensagem enviada automaticamente na primeira interação..." rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between">
                <Label>Usar emojis</Label>
                <Switch checked={useEmojis} onCheckedChange={setUseEmojis} />
              </div>
              <div className="flex items-center justify-between">
                <Label>Assinar nome</Label>
                <Switch checked={signName} onCheckedChange={setSignName} />
              </div>
              <div className="flex items-center justify-between">
                <Label>Dividir mensagens longas</Label>
                <Switch checked={splitMessages} onCheckedChange={setSplitMessages} />
              </div>
              <div className="flex items-center justify-between">
                <Label>Restringir tópicos</Label>
                <Switch checked={restrictTopics} onCheckedChange={setRestrictTopics} />
              </div>
            </div>
            <div>
              <Label>Delay de resposta (segundos): {responseDelay}s</Label>
              <Slider value={[responseDelay]} onValueChange={([v]) => setResponseDelay(v)} min={0} max={10} step={1} className="mt-2" />
            </div>
            <div className="flex items-center justify-between">
              <Label>Agente ativo</Label>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>
          </TabsContent>

          <TabsContent value="prompt" className="space-y-4 mt-4">
            <div>
              <Label>Prompt / Instruções de comportamento</Label>
              <p className="text-xs text-muted-foreground mb-2">
                Defina o contexto, regras de atendimento, tom de voz, restrições e objetivo do agente.
              </p>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Você é um assistente jurídico especializado em..."
                rows={12}
                className="font-mono text-sm"
              />
            </div>
          </TabsContent>

          <TabsContent value="model" className="space-y-4 mt-4">
            <div>
              <Label>Modelo de IA</Label>
              <Select value={model} onValueChange={setModel}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {AI_MODELS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Temperatura: {temperature}</Label>
              <p className="text-xs text-muted-foreground mb-2">
                Menor = mais preciso e determinístico. Maior = mais criativo.
              </p>
              <Slider value={[temperature]} onValueChange={([v]) => setTemperature(v)} min={0} max={1} step={0.1} className="mt-2" />
            </div>
            <div>
              <Label>Limite de tokens: {maxTokens}</Label>
              <p className="text-xs text-muted-foreground mb-2">
                Controla o tamanho máximo da resposta da IA.
              </p>
              <Slider value={[maxTokens]} onValueChange={([v]) => setMaxTokens(v)} min={100} max={2000} step={50} className="mt-2" />
            </div>
          </TabsContent>

          <TabsContent value="hours" className="space-y-4 mt-4">
            <div className="flex items-center justify-between">
              <div>
                <Label>Horário de funcionamento</Label>
                <p className="text-xs text-muted-foreground">Agente responde apenas dentro do horário configurado</p>
              </div>
              <Switch checked={workingHoursEnabled} onCheckedChange={setWorkingHoursEnabled} />
            </div>
            {workingHoursEnabled && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Início</Label>
                    <Input type="time" value={workingStart} onChange={(e) => setWorkingStart(e.target.value)} />
                  </div>
                  <div>
                    <Label>Fim</Label>
                    <Input type="time" value={workingEnd} onChange={(e) => setWorkingEnd(e.target.value)} />
                  </div>
                </div>
                <div>
                  <Label className="mb-2 block">Dias de funcionamento</Label>
                  <div className="flex gap-2">
                    {WEEKDAYS.map((d) => (
                      <Button
                        key={d.value}
                        variant={workingDays.includes(d.value) ? "default" : "outline"}
                        size="sm"
                        onClick={() => toggleDay(d.value)}
                        className="w-10 h-8 text-xs"
                      >
                        {d.label}
                      </Button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label>Mensagem fora do horário</Label>
                  <Textarea
                    value={outOfHoursMsg}
                    onChange={(e) => setOutOfHoursMsg(e.target.value)}
                    placeholder="Nosso horário de atendimento é de segunda a sexta, das 8h às 18h..."
                    rows={3}
                  />
                </div>
              </>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSave}>{isNew ? "Criar Agente" : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AgentesIA() {
  const { user } = useAuth();
  const { data: agents = [], deleteAgent } = useAgents();
  const [editAgent, setEditAgent] = useState<WhatsappAgent | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleNew = () => {
    setEditAgent(null);
    setIsNew(true);
    setDialogOpen(true);
  };

  const handleEdit = (agent: WhatsappAgent) => {
    setEditAgent(agent);
    setIsNew(false);
    setDialogOpen(true);
  };

  const handleDuplicate = async (agent: WhatsappAgent) => {
    try {
      // Duplicate agent
      const { data: newAgent, error } = await supabase
        .from("whatsapp_agents")
        .insert({
          user_id: user!.id,
          name: `${agent.name} (Cópia)`,
          description: agent.description,
          is_active: false,
        })
        .select()
        .single();
      if (error) throw error;

      // Duplicate AI config
      const { data: config } = await supabase
        .from("ai_assistant_config")
        .select("*")
        .eq("agent_id", agent.id)
        .maybeSingle();

      if (config) {
        const { id, created_at, updated_at, ...rest } = config;
        await supabase.from("ai_assistant_config").insert({
          ...rest,
          agent_id: newAgent.id,
          user_id: user!.id,
        });
      }

      toast({ title: "Agente duplicado!" });
    } catch (e: any) {
      toast({ title: "Erro ao duplicar", description: e.message, variant: "destructive" });
    }
  };

  const handleToggle = async (agent: WhatsappAgent) => {
    try {
      await supabase.from("whatsapp_agents").update({ is_active: !agent.is_active }).eq("id", agent.id);
      // Also toggle AI config
      const { data: config } = await supabase
        .from("ai_assistant_config")
        .select("id")
        .eq("agent_id", agent.id)
        .maybeSingle();
      if (config) {
        await supabase.from("ai_assistant_config").update({ is_active: !agent.is_active }).eq("id", config.id);
      }
      toast({ title: agent.is_active ? "Agente desativado" : "Agente ativado" });
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <Bot className="w-7 h-7 text-primary" />
            Agentes de IA — CRM
          </h1>
          <p className="text-muted-foreground mt-1">
            Gerencie agentes de IA para atendimento automatizado via WhatsApp
          </p>
        </div>
        <Button onClick={handleNew}>
          <Plus size={16} className="mr-2" /> Novo Agente
        </Button>
      </div>

      {agents.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Bot size={48} className="text-muted-foreground/30 mb-4" />
            <p className="text-muted-foreground text-sm">Nenhum agente criado ainda</p>
            <Button className="mt-4" onClick={handleNew}>
              <Plus size={16} className="mr-2" /> Criar primeiro agente
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <Card key={agent.id} className={!agent.is_active ? "opacity-60" : ""}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${agent.is_active ? "bg-primary/10" : "bg-muted"}`}>
                      <Bot size={16} className={agent.is_active ? "text-primary" : "text-muted-foreground"} />
                    </div>
                    <div>
                      <CardTitle className="text-sm">{agent.name}</CardTitle>
                      {agent.description && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{agent.description}</p>
                      )}
                    </div>
                  </div>
                  <Badge variant={agent.is_active ? "default" : "secondary"} className="text-[10px]">
                    {agent.is_active ? "Ativo" : "Inativo"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="flex gap-1 flex-wrap">
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleEdit(agent)}>
                    <Pencil size={11} className="mr-1" /> Editar
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleDuplicate(agent)}>
                    <Copy size={11} className="mr-1" /> Duplicar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => handleToggle(agent)}
                  >
                    {agent.is_active ? <PowerOff size={11} className="mr-1" /> : <Power size={11} className="mr-1" />}
                    {agent.is_active ? "Desativar" : "Ativar"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs text-destructive hover:text-destructive"
                    onClick={() => {
                      if (confirm("Excluir este agente?")) deleteAgent.mutate(agent.id);
                    }}
                  >
                    <Trash2 size={11} />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {dialogOpen && (
        <AgentFormDialog
          open={dialogOpen}
          onClose={() => { setDialogOpen(false); setEditAgent(null); }}
          agent={editAgent}
          isNew={isNew}
        />
      )}
    </div>
  );
}
