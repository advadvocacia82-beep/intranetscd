import React, { useState } from "react";
import { Plus, Trash2, Edit, BookOpen, Zap, Bot, Power, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  useAiConfig, useTrainingDocs, useIntents, TrainingDoc, AiIntent, AiConfig,
} from "@/hooks/useWhatsapp";
import { toast } from "@/hooks/use-toast";

function PerfilTab({ config, onSave }: { config: AiConfig | null; onSave: (v: Partial<AiConfig>) => void }) {
  const [form, setForm] = useState<Partial<AiConfig>>({
    agent_name: config?.agent_name || "Assistente",
    company_name: config?.company_name || "",
    company_description: config?.company_description || "",
    purpose: config?.purpose || "vendas",
    communication_style: config?.communication_style || "formal",
    behavior_prompt: config?.behavior_prompt || "",
    website_url: config?.website_url || "",
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Nome do Agente</Label>
          <Input value={form.agent_name} onChange={(e) => setForm({ ...form, agent_name: e.target.value })} />
        </div>
        <div>
          <Label>Nome da Empresa</Label>
          <Input value={form.company_name || ""} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
        </div>
      </div>
      <div>
        <Label>Descrição da Empresa</Label>
        <Textarea value={form.company_description || ""} onChange={(e) => setForm({ ...form, company_description: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>Propósito</Label>
          <Select value={form.purpose} onValueChange={(v) => setForm({ ...form, purpose: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="vendas">Vendas</SelectItem>
              <SelectItem value="suporte">Suporte</SelectItem>
              <SelectItem value="agendamento">Agendamento</SelectItem>
              <SelectItem value="informacoes">Informações</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Estilo de Comunicação</Label>
          <Select value={form.communication_style} onValueChange={(v) => setForm({ ...form, communication_style: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="formal">Formal</SelectItem>
              <SelectItem value="informal">Informal</SelectItem>
              <SelectItem value="tecnico">Técnico</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <Label>Prompt de Comportamento</Label>
        <Textarea
          rows={4}
          placeholder="Instruções específicas para o comportamento da IA..."
          value={form.behavior_prompt || ""}
          onChange={(e) => setForm({ ...form, behavior_prompt: e.target.value })}
        />
      </div>
      <div>
        <Label>URL do Site</Label>
        <Input value={form.website_url || ""} onChange={(e) => setForm({ ...form, website_url: e.target.value })} />
      </div>
      <Button onClick={() => onSave(form)}>Salvar Perfil</Button>
    </div>
  );
}

function TrabalhoTab({ config, onSave }: { config: AiConfig | null; onSave: (v: Partial<AiConfig>) => void }) {
  const [form, setForm] = useState<Partial<AiConfig>>({
    is_active: config?.is_active ?? false,
    response_delay_seconds: config?.response_delay_seconds ?? 2,
    show_typing_indicator: config?.show_typing_indicator ?? true,
    sign_agent_name: config?.sign_agent_name ?? false,
    use_emojis: config?.use_emojis ?? true,
    split_long_messages: config?.split_long_messages ?? true,
    restrict_topics: config?.restrict_topics ?? false,
    inactivity_timeout_minutes: config?.inactivity_timeout_minutes ?? null,
    inactivity_message: config?.inactivity_message || "",
  });

  const toggle = (key: keyof AiConfig) => setForm({ ...form, [key]: !form[key as keyof typeof form] });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">IA Ativa</CardTitle>
              <CardDescription className="text-xs">Responder automaticamente às mensagens</CardDescription>
            </div>
            <Switch checked={!!form.is_active} onCheckedChange={() => toggle("is_active")} />
          </div>
        </CardHeader>
      </Card>
      <div className="space-y-3">
        {[
          { key: "show_typing_indicator", label: "Mostrar 'digitando...'" },
          { key: "sign_agent_name", label: "Assinar com nome do agente" },
          { key: "use_emojis", label: "Usar emojis" },
          { key: "split_long_messages", label: "Dividir mensagens longas" },
          { key: "restrict_topics", label: "Restringir tópicos ao negócio" },
        ].map(({ key, label }) => (
          <div key={key} className="flex items-center justify-between py-2 border-b border-border/50">
            <Label>{label}</Label>
            <Switch checked={!!form[key as keyof typeof form]} onCheckedChange={() => toggle(key as keyof AiConfig)} />
          </div>
        ))}
      </div>
      <div>
        <Label>Delay de resposta (segundos)</Label>
        <Input
          type="number" min={0} max={30}
          value={form.response_delay_seconds}
          onChange={(e) => setForm({ ...form, response_delay_seconds: Number(e.target.value) })}
        />
      </div>
      <div>
        <Label>Timeout de inatividade (minutos)</Label>
        <Input
          type="number"
          placeholder="Sem timeout"
          value={form.inactivity_timeout_minutes || ""}
          onChange={(e) => setForm({ ...form, inactivity_timeout_minutes: e.target.value ? Number(e.target.value) : null })}
        />
      </div>
      <Button onClick={() => onSave(form)}>Salvar Configurações</Button>
    </div>
  );
}

function TreinamentosTab() {
  const { data: docs = [], addDoc, deleteDoc } = useTrainingDocs();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", content: "" });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Base de Conhecimento ({docs.length})</h3>
        <Button size="sm" onClick={() => setOpen(true)}><Plus size={14} className="mr-1" />Adicionar</Button>
      </div>
      <ScrollArea className="h-[400px]">
        <div className="space-y-2">
          {docs.map((doc) => (
            <Card key={doc.id} className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">{doc.title}</p>
                  <p className="text-xs text-muted-foreground truncate mt-1">{doc.content.slice(0, 100)}</p>
                  <Badge variant="outline" className="text-[10px] mt-1">{doc.status}</Badge>
                </div>
                <Button variant="ghost" size="sm" onClick={() => deleteDoc.mutate(doc.id)}>
                  <Trash2 size={14} className="text-destructive" />
                </Button>
              </div>
            </Card>
          ))}
          {docs.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">Nenhum documento</p>}
        </div>
      </ScrollArea>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Adicionar Documento</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Título</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <Label>Conteúdo</Label>
              <Textarea rows={6} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={async () => {
              await addDoc.mutateAsync(form);
              setForm({ title: "", content: "" });
              setOpen(false);
            }} disabled={!form.title || !form.content}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function IntencoesTab() {
  const { data: intents = [], upsertIntent, deleteIntent } = useIntents();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Partial<AiIntent>>({ intent_name: "", trigger_phrases: [], action_type: "message", action_value: "" });
  const [phrasesInput, setPhrasesInput] = useState("");

  const save = async () => {
    await upsertIntent.mutateAsync({ ...form, trigger_phrases: phrasesInput.split(",").map((p) => p.trim()).filter(Boolean) });
    setForm({ intent_name: "", trigger_phrases: [], action_type: "message", action_value: "" });
    setPhrasesInput("");
    setOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Intenções ({intents.length})</h3>
        <Button size="sm" onClick={() => setOpen(true)}><Plus size={14} className="mr-1" />Adicionar</Button>
      </div>
      <ScrollArea className="h-[400px]">
        <div className="space-y-2">
          {intents.map((intent) => (
            <Card key={intent.id} className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <p className="font-medium text-sm">{intent.intent_name}</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {intent.trigger_phrases.map((p, i) => <Badge key={i} variant="secondary" className="text-[10px]">{p}</Badge>)}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{intent.action_type}: {intent.action_value}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => deleteIntent.mutate(intent.id)}>
                  <Trash2 size={14} className="text-destructive" />
                </Button>
              </div>
            </Card>
          ))}
          {intents.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">Nenhuma intenção</p>}
        </div>
      </ScrollArea>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Intenção</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome da Intenção</Label>
              <Input value={form.intent_name} onChange={(e) => setForm({ ...form, intent_name: e.target.value })} />
            </div>
            <div>
              <Label>Frases gatilho (separadas por vírgula)</Label>
              <Input value={phrasesInput} onChange={(e) => setPhrasesInput(e.target.value)} placeholder="quero comprar, preço, quanto custa" />
            </div>
            <div>
              <Label>Tipo de Ação</Label>
              <Select value={form.action_type} onValueChange={(v) => setForm({ ...form, action_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="message">Enviar mensagem</SelectItem>
                  <SelectItem value="link">Abrir link</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{form.action_type === "link" ? "URL" : "Mensagem"}</Label>
              <Textarea value={form.action_value} onChange={(e) => setForm({ ...form, action_value: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={!form.intent_name || !form.action_value}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function IATab() {
  const { data: config, saveConfig } = useAiConfig();

  return (
    <div className="p-4">
      <Tabs defaultValue="perfil">
        <TabsList className="mb-4">
          <TabsTrigger value="perfil"><Bot size={13} className="mr-1" />Perfil</TabsTrigger>
          <TabsTrigger value="trabalho"><Power size={13} className="mr-1" />Trabalho</TabsTrigger>
          <TabsTrigger value="treinamentos"><BookOpen size={13} className="mr-1" />Treinamentos</TabsTrigger>
          <TabsTrigger value="intencoes"><Zap size={13} className="mr-1" />Intenções</TabsTrigger>
        </TabsList>
        <TabsContent value="perfil"><PerfilTab config={config || null} onSave={saveConfig.mutate} /></TabsContent>
        <TabsContent value="trabalho"><TrabalhoTab config={config || null} onSave={saveConfig.mutate} /></TabsContent>
        <TabsContent value="treinamentos"><TreinamentosTab /></TabsContent>
        <TabsContent value="intencoes"><IntencoesTab /></TabsContent>
      </Tabs>
    </div>
  );
}
