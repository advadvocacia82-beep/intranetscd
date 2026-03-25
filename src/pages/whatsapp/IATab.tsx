import React, { useState, useCallback } from "react";
import {
  Plus, Trash2, Bot, Power, BookOpen, Zap, ChevronDown,
  Upload, FileText, Video, Link2, Globe, Loader2, X, Check, Sparkles, Pencil,
  Calendar, Clock, MapPin, MessageCircle,
} from "lucide-react";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useAiConfig, useTrainingDocs, useIntents, useAgents, useUploadTrainingFile,
  TrainingDoc, AiIntent, AiConfig, WhatsappAgent,
} from "@/hooks/useWhatsapp";
import { useAgentConfig, useSaveAgentConfig, useConversasComAgente } from "@/hooks/useAgentConfig";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const PURPOSES = [
  { value: "vendas", label: "Vendas" },
  { value: "suporte", label: "Suporte" },
  { value: "agendamento", label: "Agendamento" },
  { value: "informacoes", label: "Informações" },
];

// ─── Agent Selector ───────────────────────────────────────────────────────────
function AgentSelector({
  agents,
  selectedId,
  onSelect,
  onCreate,
  onRename,
  defaultAgentName,
}: {
  agents: WhatsappAgent[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onCreate: () => void;
  onRename?: (id: string, name: string) => void;
  defaultAgentName?: string;
}) {
  const selected = agents.find((a) => a.id === selectedId);
  const label = selected ? selected.name : (defaultAgentName || "Agente Padrão (sem número)");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  // For renaming the default agent (null id)
  const [editingDefault, setEditingDefault] = useState(false);
  const [defaultName, setDefaultName] = useState(label);

  const startEdit = (e: React.MouseEvent, agent: WhatsappAgent) => {
    e.stopPropagation();
    setEditingId(agent.id);
    setEditingName(agent.name);
  };

  const confirmEdit = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    if (editingName.trim() && editingId && onRename) {
      onRename(editingId, editingName.trim());
    }
    setEditingId(null);
  };

  const isEditingSelected = selected && editingId === selected.id;

  return (
    <div className="flex items-center gap-2 mb-4 pb-4 border-b border-border">
      <Bot size={16} className="text-primary shrink-0" />

      {/* Inline rename for selected agent (shown instead of dropdown) */}
      {isEditingSelected ? (
        <div className="flex items-center gap-1 flex-1">
          <input
            autoFocus
            value={editingName}
            onChange={(e) => setEditingName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { if (editingName.trim() && onRename) { onRename(selected.id, editingName.trim()); } setEditingId(null); }
              if (e.key === "Escape") setEditingId(null);
            }}
            className="flex-1 text-sm bg-background border border-border rounded px-2 py-1 outline-none focus:border-primary"
            placeholder="Nome do agente"
          />
          <Button size="sm" className="h-8 shrink-0" onClick={() => { if (editingName.trim() && onRename) { onRename(selected.id, editingName.trim()); } setEditingId(null); }}>
            <Check size={13} />
          </Button>
          <Button size="sm" variant="ghost" className="h-8 shrink-0" onClick={() => setEditingId(null)}>
            <X size={13} />
          </Button>
        </div>
      ) : editingDefault ? (
        <div className="flex items-center gap-1 flex-1">
          <input
            autoFocus
            value={defaultName}
            onChange={(e) => setDefaultName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { if (defaultName.trim() && onRename) { onRename("default", defaultName.trim()); } setEditingDefault(false); }
              if (e.key === "Escape") setEditingDefault(false);
            }}
            className="flex-1 text-sm bg-background border border-border rounded px-2 py-1 outline-none focus:border-primary"
            placeholder="Nome do agente padrão"
          />
          <Button size="sm" className="h-8 shrink-0" onClick={() => { if (defaultName.trim() && onRename) { onRename("default", defaultName.trim()); } setEditingDefault(false); }}>
            <Check size={13} />
          </Button>
          <Button size="sm" variant="ghost" className="h-8 shrink-0" onClick={() => setEditingDefault(false)}>
            <X size={13} />
          </Button>
        </div>
      ) : (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="flex-1 justify-between font-normal">
                <span className="truncate">{label}</span>
                <ChevronDown size={14} className="ml-2 shrink-0 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-72" align="start">
              <DropdownMenuItem onClick={() => onSelect(null)} className="gap-2 group pr-2">
                {!selectedId && <Check size={12} />}
                <span className={cn("flex-1 text-sm", !selectedId ? "font-medium" : "")}>{label}</span>
              </DropdownMenuItem>
              {agents.length > 0 && <DropdownMenuSeparator />}
              {agents.map((a) => (
                <DropdownMenuItem
                  key={a.id}
                  onClick={() => onSelect(a.id)}
                  className="gap-2 pr-2 group"
                  onSelect={(e) => { if (editingId === a.id) e.preventDefault(); }}
                >
                  {selectedId === a.id && <Check size={12} />}
                  <div className={cn("flex-1 min-w-0", selectedId === a.id && "font-medium")}>
                    {editingId === a.id ? (
                      <input
                        autoFocus
                        value={editingName}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") confirmEdit(e); if (e.key === "Escape") setEditingId(null); }}
                        className="w-full text-sm bg-background border border-border rounded px-1.5 py-0.5 outline-none focus:border-primary"
                      />
                    ) : (
                      <>
                        <p className="text-sm truncate">{a.name}</p>
                        {a.phone_number && <p className="text-xs text-muted-foreground">{a.phone_number}</p>}
                      </>
                    )}
                  </div>
                  {editingId === a.id ? (
                    <button onClick={confirmEdit} className="ml-1 p-1 text-primary hover:bg-primary/10 rounded">
                      <Check size={13} />
                    </button>
                  ) : (
                    <button
                      onClick={(e) => startEdit(e, a)}
                      className="ml-1 p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded opacity-0 group-hover:opacity-100"
                      title="Renomear agente"
                    >
                      <Pencil size={12} />
                    </button>
                  )}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onCreate} className="gap-2 text-primary">
                <Plus size={13} /> Novo Agente
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Edit button — shown next to dropdown trigger */}
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 h-8 w-8 p-0"
            title="Renomear agente"
            onClick={() => {
              if (selected) {
                setEditingId(selected.id);
                setEditingName(selected.name);
              } else {
                setDefaultName(label);
                setEditingDefault(true);
              }
            }}
          >
            <Pencil size={14} />
          </Button>
        </>
      )}
    </div>
  );
}

// ─── New Agent Dialog (simplified - no Z-API fields) ──────────────────────────
function NewAgentDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreate: (agent: { name: string; phone_number?: string }) => void;
}) {
  const [form, setForm] = useState({ name: "", phone_number: "" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Novo Agente de IA</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Nome do Agente *</Label>
            <Input
              placeholder="Ex: Captação de Leads"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <Label>Número de WhatsApp (opcional)</Label>
            <Input
              placeholder="+55 11 99999-9999"
              value={form.phone_number}
              onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            As credenciais da Z-API serão preenchidas automaticamente a partir da instância já cadastrada.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button
            disabled={!form.name.trim()}
            onClick={() => {
              onCreate({
                name: form.name,
                phone_number: form.phone_number || undefined,
              });
              setForm({ name: "", phone_number: "" });
              onOpenChange(false);
            }}
          >
            Criar Agente
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Perfil Tab ───────────────────────────────────────────────────────────────
function PerfilTab({
  config,
  onSave,
  agentId,
}: {
  config: AiConfig | null;
  onSave: (v: Partial<AiConfig>) => void;
  agentId: string | null;
}) {
  const [form, setForm] = useState<Partial<AiConfig>>({
    agent_name: config?.agent_name || "Assistente",
    company_name: config?.company_name || "",
    company_description: config?.company_description || "",
    purpose: config?.purpose || "vendas,suporte,agendamento,informacoes",
    communication_style: config?.communication_style || "formal",
    behavior_prompt: config?.behavior_prompt || "",
    website_url: config?.website_url || "",
  });
  const [selectedPurposes, setSelectedPurposes] = useState<string[]>(
    (config?.purpose || "vendas,suporte,agendamento,informacoes").split(",").filter(Boolean)
  );
  const [importing, setImporting] = useState(false);

  const togglePurpose = (value: string) => {
    setSelectedPurposes((prev) =>
      prev.includes(value) ? prev.filter((p) => p !== value) : [...prev, value]
    );
  };

  const importFromSite = async () => {
    if (!form.website_url) {
      toast({ title: "Informe a URL do site antes de importar", variant: "destructive" });
      return;
    }
    setImporting(true);
    try {
      // Step 1: scrape the URL
      const { data: scrapeData, error: scrapeErr } = await supabase.functions.invoke("scrape-training-url", {
        body: { url: form.website_url },
      });
      if (scrapeErr || scrapeData?.error) throw new Error(scrapeErr?.message || scrapeData?.error);

      const siteContent = scrapeData.content as string;

      // Step 2: ask AI to extract profile data
      const LOVABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;

      const aiRes = await fetch(`${supabaseUrl}/functions/v1/ai-legal`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${LOVABLE_KEY}`,
        },
        body: JSON.stringify({
          action: "analyze",
          prompt: `Com base no conteúdo do site abaixo, extraia informações para configurar um assistente virtual jurídico. Retorne APENAS um JSON válido com esta estrutura:
{
  "company_name": "nome da empresa/escritório",
  "company_description": "descrição resumida em até 200 caracteres",
  "agent_name": "nome sugerido para o assistente",
  "behavior_prompt": "prompt de comportamento detalhado para um assistente jurídico que atende clientes com propósito de vendas, suporte, agendamento e informações. Deve mencionar o nome do escritório, áreas de atuação e como se comportar com clientes."
}

Conteúdo do site:
${siteContent.slice(0, 5000)}`,
        }),
      });

      if (aiRes.ok) {
        const aiData = await aiRes.json();
        const raw = aiData.result || aiData.content || "";
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          setForm((prev) => ({
            ...prev,
            company_name: parsed.company_name || prev.company_name,
            company_description: parsed.company_description || prev.company_description,
            agent_name: parsed.agent_name || prev.agent_name,
            behavior_prompt: parsed.behavior_prompt || prev.behavior_prompt,
          }));
          toast({ title: "✅ Dados importados do site com sucesso!" });
        }
      } else {
        // Fallback: just use scraped title
        setForm((prev) => ({ ...prev, company_name: scrapeData.title || prev.company_name }));
        toast({ title: "Site lido! Preencha os demais campos manualmente." });
      }
    } catch (err: any) {
      toast({ title: "Erro ao importar site", description: err.message, variant: "destructive" });
    } finally {
      setImporting(false);
    }
  };

  const handleSave = () => {
    onSave({ ...form, purpose: selectedPurposes.join(",") });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="wa-field-group">
          <Label className="text-[hsl(var(--wa-text-muted))] text-xs mb-1 block">Nome do Agente</Label>
          <Input className="bg-transparent border-0 p-0 h-auto text-[hsl(var(--wa-text-primary))] focus-visible:ring-0" value={form.agent_name} onChange={(e) => setForm({ ...form, agent_name: e.target.value })} />
        </div>
        <div className="wa-field-group">
          <Label className="text-[hsl(var(--wa-text-muted))] text-xs mb-1 block">Nome da Empresa</Label>
          <Input className="bg-transparent border-0 p-0 h-auto text-[hsl(var(--wa-text-primary))] focus-visible:ring-0" value={form.company_name || ""} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
        </div>
      </div>
      <div className="wa-field-group">
        <Label className="text-[hsl(var(--wa-text-muted))] text-xs mb-1 block">Descrição da Empresa</Label>
        <Textarea
          rows={2}
          className="bg-transparent border-0 p-0 resize-none text-[hsl(var(--wa-text-primary))] focus-visible:ring-0"
          value={form.company_description || ""}
          onChange={(e) => setForm({ ...form, company_description: e.target.value })}
        />
      </div>

      {/* Propósito — pills toggleáveis */}
      <div>
        <Label className="mb-2 block text-[hsl(var(--wa-text-muted))] text-xs">Propósito</Label>
        <div className="flex flex-wrap gap-2">
          {PURPOSES.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => togglePurpose(value)}
              className={cn(
                "px-4 py-2 rounded-full text-xs font-medium border transition-all flex items-center gap-1.5",
                selectedPurposes.includes(value)
                  ? "bg-[hsl(var(--wa-accent-blue))]/15 border-[hsl(var(--wa-accent-blue))] text-[hsl(var(--wa-accent-blue))]"
                  : "bg-[hsl(var(--wa-bg-elevated))] border-[hsl(var(--wa-border))] text-[hsl(var(--wa-text-muted))] hover:border-[hsl(var(--wa-text-muted))]"
              )}
            >
              {selectedPurposes.includes(value) && <Check size={12} />}
              {label}
            </button>
          ))}
        </div>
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
      <div>
        <Label>Prompt de Comportamento</Label>
        <Textarea
          rows={5}
          placeholder="Instruções específicas para o comportamento da IA..."
          value={form.behavior_prompt || ""}
          onChange={(e) => setForm({ ...form, behavior_prompt: e.target.value })}
        />
      </div>

      {/* URL do Site + Importar */}
      <div>
        <Label>URL do Site</Label>
        <div className="flex gap-2 mt-1">
          <Input
            placeholder="https://seuescritorrio.com.br"
            value={form.website_url || ""}
            onChange={(e) => setForm({ ...form, website_url: e.target.value })}
            className="flex-1"
          />
          <Button
            variant="outline"
            onClick={importFromSite}
            disabled={importing || !form.website_url}
            className="shrink-0"
          >
            {importing ? <Loader2 size={14} className="animate-spin mr-1" /> : <Sparkles size={14} className="mr-1" />}
            Importar
          </Button>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Clique em "Importar" para extrair informações do site e preencher o perfil automaticamente.
        </p>
      </div>

      <Button onClick={handleSave}>Salvar Perfil</Button>
    </div>
  );
}

// ─── Trabalho Tab ─────────────────────────────────────────────────────────────
function TrabalhoTab({
  config,
  onSave,
}: {
  config: AiConfig | null;
  onSave: (v: Partial<AiConfig>) => void;
}) {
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

// ─── Rich Add Doc Dialog ──────────────────────────────────────────────────────
function AddDocDialog({
  open,
  onOpenChange,
  agentId,
  addDoc,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  agentId: string | null;
  addDoc: ReturnType<typeof useTrainingDocs>["addDoc"];
}) {
  const [tab, setTab] = useState("text");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);

  const uploadFile = useUploadTrainingFile();

  const reset = () => {
    setTitle(""); setContent(""); setUrl(""); setFile(null); setTab("text"); setLoading(false);
  };

  const handleClose = () => { reset(); onOpenChange(false); };

  // File drop handling
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) { setFile(f); if (!title) setTitle(f.name.replace(/\.[^.]+$/, "")); }
  }, [title]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) { setFile(f); if (!title) setTitle(f.name.replace(/\.[^.]+$/, "")); }
  };

  const fetchUrl = async () => {
    if (!url) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("scrape-training-url", {
        body: { url },
      });
      if (error || data?.error) throw new Error(error?.message || data?.error);
      setContent(data.content);
      if (!title) setTitle(data.title || url);
      toast({ title: "Conteúdo extraído com sucesso!" });
    } catch (err: any) {
      toast({ title: "Erro ao buscar URL", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      toast({ title: "Informe um título", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      if (tab === "text") {
        if (!content.trim()) { toast({ title: "Informe o conteúdo", variant: "destructive" }); return; }
        await addDoc.mutateAsync({ title, content, content_type: "text" });
      } else if (tab === "url") {
        if (!content.trim()) { toast({ title: "Busque o conteúdo da URL primeiro", variant: "destructive" }); return; }
        await addDoc.mutateAsync({ title, content, content_type: "url", file_url: url });
      } else if (tab === "file" || tab === "video") {
        if (!file) { toast({ title: "Selecione um arquivo", variant: "destructive" }); return; }
        const { url: fileUrl, fileName } = await uploadFile.mutateAsync(file);
        const isVideo = tab === "video";
        const docContent = content || `[${isVideo ? "Vídeo" : "Arquivo"}: ${fileName}]\n\nArquivo enviado para base de treinamento.`;
        await addDoc.mutateAsync({
          title,
          content: docContent,
          content_type: isVideo ? "video" : "file",
          file_name: fileName,
          file_url: fileUrl,
        });
      }
      handleClose();
    } catch (err: any) {
      toast({ title: "Erro ao salvar", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const canSave = title.trim() && (
    (tab === "text" && content.trim()) ||
    (tab === "url" && content.trim()) ||
    ((tab === "file" || tab === "video") && file)
  );

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar à Base de Conhecimento</DialogTitle>
        </DialogHeader>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid grid-cols-4 w-full">
            <TabsTrigger value="text" className="text-xs gap-1"><FileText size={12} />Texto</TabsTrigger>
            <TabsTrigger value="file" className="text-xs gap-1"><Upload size={12} />Arquivo</TabsTrigger>
            <TabsTrigger value="video" className="text-xs gap-1"><Video size={12} />Vídeo</TabsTrigger>
            <TabsTrigger value="url" className="text-xs gap-1"><Link2 size={12} />URL</TabsTrigger>
          </TabsList>

          {/* Título (comum a todos) */}
          <div className="mt-4">
            <Label>Título *</Label>
            <Input
              placeholder="Ex: Serviços do Escritório"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {/* TEXTO */}
          <TabsContent value="text" className="mt-3 space-y-3">
            <div>
              <Label>Conteúdo</Label>
              <Textarea
                rows={7}
                placeholder="Cole ou escreva o conteúdo de treinamento..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>
          </TabsContent>

          {/* ARQUIVO */}
          <TabsContent value="file" className="mt-3 space-y-3">
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors",
                isDragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/30"
              )}
              onClick={() => document.getElementById("training-file-input")?.click()}
            >
              {file ? (
                <div className="flex items-center gap-2 justify-center">
                  <FileText size={16} className="text-primary" />
                  <span className="text-sm font-medium">{file.name}</span>
                  <button onClick={(e) => { e.stopPropagation(); setFile(null); }} className="text-muted-foreground hover:text-destructive">
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <Upload size={24} className="mx-auto mb-2 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Arraste ou clique para selecionar</p>
                  <p className="text-xs text-muted-foreground mt-1">PDF, DOC, DOCX, TXT, PNG, JPG, WEBP</p>
                </>
              )}
              <input
                id="training-file-input"
                type="file"
                accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
            <div>
              <Label>Descrição (opcional)</Label>
              <Textarea
                rows={3}
                placeholder="Descreva o conteúdo do arquivo para a IA..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>
          </TabsContent>

          {/* VÍDEO */}
          <TabsContent value="video" className="mt-3 space-y-3">
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={cn(
                "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors",
                isDragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/30"
              )}
              onClick={() => document.getElementById("training-video-input")?.click()}
            >
              {file ? (
                <div className="flex items-center gap-2 justify-center">
                  <Video size={16} className="text-primary" />
                  <span className="text-sm font-medium">{file.name}</span>
                  <button onClick={(e) => { e.stopPropagation(); setFile(null); }} className="text-muted-foreground hover:text-destructive">
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <Video size={24} className="mx-auto mb-2 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Arraste ou clique para selecionar vídeo/áudio</p>
                  <p className="text-xs text-muted-foreground mt-1">MP4, MOV, AVI, MP3, WAV, OGG</p>
                </>
              )}
              <input
                id="training-video-input"
                type="file"
                accept="video/*,audio/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
            <div>
              <Label>Descrição do conteúdo *</Label>
              <Textarea
                rows={4}
                placeholder="Descreva o que o vídeo/áudio contém para que a IA possa usar essa informação..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Descreva manualmente o conteúdo do vídeo. Ex: "Apresentação sobre nossos serviços de direito trabalhista..."
              </p>
            </div>
          </TabsContent>

          {/* URL */}
          <TabsContent value="url" className="mt-3 space-y-3">
            <div>
              <Label>URL do Site ou Página</Label>
              <div className="flex gap-2 mt-1">
                <Input
                  placeholder="https://exemplo.com.br/sobre"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="flex-1"
                />
                <Button
                  variant="outline"
                  onClick={fetchUrl}
                  disabled={loading || !url}
                  className="shrink-0"
                >
                  {loading ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />}
                </Button>
              </div>
            </div>
            {content && (
              <div>
                <Label>Conteúdo extraído</Label>
                <Textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="text-xs"
                />
              </div>
            )}
            {!content && (
              <p className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-lg">
                Insira uma URL e clique no botão para extrair o conteúdo
              </p>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={handleClose}>Cancelar</Button>
          <Button onClick={handleSave} disabled={!canSave || loading}>
            {loading && <Loader2 size={14} className="animate-spin mr-1" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Treinamentos Tab ─────────────────────────────────────────────────────────
function TreinamentosTab({ agentId, websiteUrl }: { agentId: string | null; websiteUrl?: string | null }) {
  const { data: docs = [], addDoc, deleteDoc } = useTrainingDocs(agentId);
  const [open, setOpen] = useState(false);
  const [importingUrl, setImportingUrl] = useState(false);
  const [siteUrl, setSiteUrl] = useState(websiteUrl || "");

  const importFromWebsite = async () => {
    const url = siteUrl.trim();
    if (!url) {
      toast({ title: "Informe a URL do site para importar", variant: "destructive" });
      return;
    }
    setImportingUrl(true);
    try {
      const { data: scrapeData, error: scrapeErr } = await supabase.functions.invoke("scrape-training-url", {
        body: { url },
      });
      if (scrapeErr || scrapeData?.error) throw new Error(scrapeErr?.message || scrapeData?.error);

      const siteContent = scrapeData.content as string;
      const title = scrapeData.title || url;

      await addDoc.mutateAsync({
        title: `Site: ${title}`,
        content: siteContent,
        content_type: "url",
        file_url: url,
      });
      toast({ title: "✅ Conteúdo do site adicionado à base de conhecimento!" });
    } catch (err: any) {
      toast({ title: "Erro ao importar site", description: err.message, variant: "destructive" });
    } finally {
      setImportingUrl(false);
    }
  };

  const contentTypeIcon = (type: string) => {
    if (type === "video") return <Video size={12} />;
    if (type === "file") return <FileText size={12} />;
    if (type === "url") return <Link2 size={12} />;
    return <FileText size={12} />;
  };

  return (
    <div className="space-y-4">
      {/* Import from website */}
      <div className="flex gap-2 p-3 border border-border rounded-lg bg-muted/30">
        <Globe size={14} className="text-muted-foreground shrink-0 mt-2.5" />
        <div className="flex-1 space-y-1.5">
          <p className="text-xs text-muted-foreground font-medium">Importar conteúdo do site automaticamente</p>
          <div className="flex gap-2">
            <input
              type="url"
              placeholder="https://seuescritorrio.com.br"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              className="flex-1 text-sm bg-background border border-border rounded px-3 py-1.5 outline-none focus:border-primary"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={importFromWebsite}
              disabled={importingUrl || !siteUrl.trim()}
              className="shrink-0"
            >
              {importingUrl
                ? <Loader2 size={13} className="animate-spin mr-1" />
                : <Sparkles size={13} className="mr-1" />}
              Importar
            </Button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Base de Conhecimento ({docs.length})</h3>
        <Button size="sm" onClick={() => setOpen(true)}><Plus size={14} className="mr-1" />Adicionar</Button>
      </div>
      <ScrollArea className="h-[300px]">
        <div className="space-y-2">
          {docs.map((doc) => (
            <Card key={doc.id} className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm">{doc.title}</p>
                    <Badge variant="outline" className="text-[10px] gap-1 flex items-center">
                      {contentTypeIcon(doc.content_type)}
                      {doc.content_type}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-1">{doc.content.slice(0, 120)}</p>
                  {doc.file_name && (
                    <p className="text-xs text-muted-foreground mt-1">📎 {doc.file_name}</p>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={() => deleteDoc.mutate(doc.id)}>
                  <Trash2 size={14} className="text-destructive" />
                </Button>
              </div>
            </Card>
          ))}
          {docs.length === 0 && (
            <div className="text-center py-10 border border-dashed rounded-lg">
              <BookOpen size={32} className="mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Nenhum documento de treinamento</p>
              <p className="text-xs text-muted-foreground mt-1">Adicione textos, arquivos, vídeos ou URLs</p>
            </div>
          )}
        </div>
      </ScrollArea>

      <AddDocDialog open={open} onOpenChange={setOpen} agentId={agentId} addDoc={addDoc} />
    </div>
  );
}

// ─── Intenções Tab ────────────────────────────────────────────────────────────
function IntencoesTab({ agentId }: { agentId: string | null }) {
  const { data: intents = [], upsertIntent, deleteIntent } = useIntents(agentId);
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
      <ScrollArea className="h-[380px]">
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

// ─── Agenda Tab ───────────────────────────────────────────────────────────────
function AgendaTab({ agentId }: { agentId: string | null }) {
  const { data: agentConfig, isLoading } = useAgentConfig(agentId);
  const saveConfig = useSaveAgentConfig();
  const { data: activeConvCount = 0 } = useConversasComAgente(agentId);

  const DIAS_SEMANA = [
    { value: "seg", label: "Seg" },
    { value: "ter", label: "Ter" },
    { value: "qua", label: "Qua" },
    { value: "qui", label: "Qui" },
    { value: "sex", label: "Sex" },
    { value: "sab", label: "Sáb" },
    { value: "dom", label: "Dom" },
  ];

  const [form, setForm] = useState({
    horario_inicio: "08:00",
    horario_fim: "18:00",
    dias_atendimento: ["seg", "ter", "qua", "qui", "sex"],
    duracao_consulta: 60,
    endereco_escritorio: "",
  });

  // Sync form when config loads
  React.useEffect(() => {
    if (agentConfig) {
      setForm({
        horario_inicio: agentConfig.horario_inicio || "08:00",
        horario_fim: agentConfig.horario_fim || "18:00",
        dias_atendimento: agentConfig.dias_atendimento || ["seg", "ter", "qua", "qui", "sex"],
        duracao_consulta: agentConfig.duracao_consulta || 60,
        endereco_escritorio: agentConfig.endereco_escritorio || "",
      });
    }
  }, [agentConfig]);

  const toggleDay = (day: string) => {
    setForm((prev) => ({
      ...prev,
      dias_atendimento: prev.dias_atendimento.includes(day)
        ? prev.dias_atendimento.filter((d) => d !== day)
        : [...prev.dias_atendimento, day],
    }));
  };

  const handleSave = () => {
    if (!agentId) {
      toast({ title: "Selecione um agente primeiro", variant: "destructive" });
      return;
    }
    saveConfig.mutate(
      { agente_id: agentId, ...form },
      { onSuccess: () => toast({ title: "Configuração de agenda salva!" }) }
    );
  };

  if (!agentId) {
    return (
      <div className="text-center py-10 border border-dashed rounded-lg">
        <Calendar size={32} className="mx-auto mb-2 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Selecione ou crie um agente para configurar a agenda</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Active conversations counter */}
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <MessageCircle size={18} className="text-primary" />
              </div>
              <div>
                <p className="font-semibold text-sm">{activeConvCount} conversas ativas</p>
                <p className="text-xs text-muted-foreground">Usando este agente agora</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label className="flex items-center gap-1 mb-1"><Clock size={12} /> Horário de Início</Label>
          <Input
            type="time"
            value={form.horario_inicio}
            onChange={(e) => setForm({ ...form, horario_inicio: e.target.value })}
          />
        </div>
        <div>
          <Label className="flex items-center gap-1 mb-1"><Clock size={12} /> Horário de Fim</Label>
          <Input
            type="time"
            value={form.horario_fim}
            onChange={(e) => setForm({ ...form, horario_fim: e.target.value })}
          />
        </div>
      </div>

      <div>
        <Label className="mb-2 block">Dias de Atendimento</Label>
        <div className="flex flex-wrap gap-2">
          {DIAS_SEMANA.map(({ value, label }) => (
            <label
              key={value}
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded border cursor-pointer transition-colors",
                form.dias_atendimento.includes(value)
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border hover:bg-muted/50"
              )}
            >
              <Checkbox
                checked={form.dias_atendimento.includes(value)}
                onCheckedChange={() => toggleDay(value)}
              />
              <span className="text-sm">{label}</span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <Label className="mb-1 block">Duração por Consulta</Label>
        <Select
          value={String(form.duracao_consulta)}
          onValueChange={(v) => setForm({ ...form, duracao_consulta: Number(v) })}
        >
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="30">30 minutos</SelectItem>
            <SelectItem value="45">45 minutos</SelectItem>
            <SelectItem value="60">60 minutos</SelectItem>
            <SelectItem value="90">90 minutos</SelectItem>
            <SelectItem value="120">120 minutos</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="flex items-center gap-1 mb-1"><MapPin size={12} /> Endereço do Escritório</Label>
        <Textarea
          rows={2}
          placeholder="Rua X, nº 123 — Centro, São Luís/MA — CEP 65000-000"
          value={form.endereco_escritorio}
          onChange={(e) => setForm({ ...form, endereco_escritorio: e.target.value })}
        />
        <p className="text-xs text-muted-foreground mt-1">
          Usado na mensagem de confirmação de agendamento automático
        </p>
      </div>

      <Button onClick={handleSave} disabled={saveConfig.isPending}>
        {saveConfig.isPending ? <Loader2 size={14} className="animate-spin mr-1" /> : null}
        Salvar Configuração de Agenda
      </Button>
    </div>
  );
}

// ─── Main IATab ───────────────────────────────────────────────────────────────
export default function IATab() {
  const { data: agents = [], createAgent, updateAgent, isSuccess: agentsLoaded } = useAgents();
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [newAgentOpen, setNewAgentOpen] = useState(false);
  const [defaultsCreated, setDefaultsCreated] = useState(false);
  const { data: config, saveConfig } = useAiConfig(selectedAgentId);

  // Auto-create 2 default agents when list is empty
  React.useEffect(() => {
    if (!agentsLoaded || agents.length > 0 || defaultsCreated) return;
    setDefaultsCreated(true);

    const createDefaults = async () => {
      try {
        const agendamento = await createAgent.mutateAsync({
          name: "Agente de Agendamento",
          description: "Coletar dados para agendamento de reuniões e registrar na agenda",
        });
        // Save behavior prompt for agendamento agent
        const { data: userData } = await supabase.auth.getUser();
        if (userData?.user) {
          await supabase.from("ai_assistant_config").upsert({
            user_id: userData.user.id,
            agent_id: agendamento.id,
            agent_name: "Agente de Agendamento",
            purpose: "agendamento",
            behavior_prompt: "Você é um assistente de agendamento da ScD Advocacia. Colete: assunto da reunião, data e horário desejados, e com quem o cliente quer se reunir. Confirme os dados e registre o agendamento.",
            communication_style: "formal",
            is_active: true,
          } as any, { onConflict: "user_id,agent_id" });
        }

        const suporte = await createAgent.mutateAsync({
          name: "Agente de Suporte",
          description: "Atender dúvidas gerais sobre serviços jurídicos e encaminhar demandas",
        });
        if (userData?.user) {
          await supabase.from("ai_assistant_config").upsert({
            user_id: userData.user.id,
            agent_id: suporte.id,
            agent_name: "Agente de Suporte",
            purpose: "suporte,informacoes",
            behavior_prompt: "Você é um assistente de suporte da ScD Advocacia. Atenda dúvidas gerais, identifique a necessidade do cliente e encaminhe para o setor correto quando necessário.",
            communication_style: "formal",
            is_active: true,
          } as any, { onConflict: "user_id,agent_id" });
        }

        setSelectedAgentId(agendamento.id);
        toast({ title: "✅ Agentes padrão criados automaticamente!" });
      } catch (err: any) {
        console.error("Erro ao criar agentes padrão:", err);
      }
    };
    createDefaults();
  }, [agentsLoaded, agents.length, defaultsCreated]);

  const handleRename = (id: string, name: string) => {
    if (id === "default") {
      // For the default agent, update the agent_name in the AI config
      saveConfig.mutate({ agent_name: name }, {
        onSuccess: () => toast({ title: "Agente renomeado!" }),
      });
    } else {
      updateAgent.mutate({ id, name }, {
        onSuccess: () => toast({ title: "Agente renomeado!" }),
      });
    }
  };

  return (
    <div className="p-4 overflow-y-auto h-full">
      {/* Agent Selector */}
      <AgentSelector
        agents={agents}
        selectedId={selectedAgentId}
        onSelect={setSelectedAgentId}
        onCreate={() => setNewAgentOpen(true)}
        onRename={handleRename}
        defaultAgentName={config?.agent_name}
      />

      <NewAgentDialog
        open={newAgentOpen}
        onOpenChange={setNewAgentOpen}
        onCreate={(agent) => {
          createAgent.mutate(agent, {
            onSuccess: (newAgent) => {
              setSelectedAgentId(newAgent.id);
            },
          });
        }}
      />

      {/* Switch Global de IA - Premium */}
      <div
        className={cn(
          "mb-6 rounded-xl border-2 p-4 transition-all",
          config?.is_active
            ? "border-[hsl(var(--wa-accent-blue))]/40 bg-[hsl(var(--wa-accent-blue))]/5 glow-blue"
            : "border-[hsl(var(--wa-border))] bg-[hsl(var(--wa-bg-surface))]"
        )}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={cn(
              "p-2 rounded-lg transition-colors",
              config?.is_active ? "bg-[hsl(var(--wa-accent-blue))]/15" : "bg-[hsl(var(--wa-bg-elevated))]"
            )}>
              <Bot size={18} className={config?.is_active ? "text-[hsl(var(--wa-accent-blue))]" : "text-[hsl(var(--wa-text-muted))]"} />
            </div>
            <div>
              <p className="font-semibold text-sm text-[hsl(var(--wa-text-primary))]">
                {config?.is_active ? "IA Respondendo Automaticamente" : "IA Desativada"}
              </p>
              <p className="text-xs text-[hsl(var(--wa-text-muted))]">
                {config?.is_active
                  ? "A IA responde mensagens recebidas neste agente"
                  : "Nenhuma resposta automática será enviada"}
              </p>
            </div>
          </div>
          <Switch
            checked={!!config?.is_active}
            onCheckedChange={(v) => saveConfig.mutate({ is_active: v })}
            className={cn(
              config?.is_active
                ? "data-[state=checked]:bg-[hsl(var(--wa-accent-blue))]"
                : ""
            )}
          />
        </div>
      </div>

      {/* Sub-abas da IA - Premium tabs */}
      <Tabs defaultValue="perfil">
        <div className="border-b border-[hsl(var(--wa-border))] mb-4">
          <TabsList className="bg-transparent p-0 h-auto gap-0">
            {[
              { value: "perfil", label: "Perfil", icon: Bot },
              { value: "trabalho", label: "Trabalho", icon: Power },
              { value: "agenda", label: "Agenda", icon: Calendar },
              { value: "treinamentos", label: "Treinamentos", icon: BookOpen },
              { value: "intencoes", label: "Intenções", icon: Zap },
            ].map(({ value, label, icon: Icon }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-[hsl(var(--wa-accent-blue))] data-[state=active]:bg-transparent data-[state=active]:text-[hsl(var(--wa-text-primary))] data-[state=active]:shadow-none text-[hsl(var(--wa-text-muted))] text-xs px-4 py-2.5"
              >
                <Icon size={13} className="mr-1.5" />{label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="perfil">
          <PerfilTab config={config || null} onSave={saveConfig.mutate} agentId={selectedAgentId} />
        </TabsContent>
        <TabsContent value="trabalho">
          <TrabalhoTab config={config || null} onSave={saveConfig.mutate} />
        </TabsContent>
        <TabsContent value="agenda">
          <AgendaTab agentId={selectedAgentId} />
        </TabsContent>
        <TabsContent value="treinamentos">
          <TreinamentosTab agentId={selectedAgentId} websiteUrl={config?.website_url} />
        </TabsContent>
        <TabsContent value="intencoes">
          <IntencoesTab agentId={selectedAgentId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
