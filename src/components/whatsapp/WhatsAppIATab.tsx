import { useMemo, useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Maximize2, Plus, Pencil, Trash2, Upload, FileText, Link2, Globe, BookOpen, Zap, Sparkles, Bot, Network, Sliders } from "lucide-react";
import { useWhatsAppAIConfig, type WAAIConfig, type WAAIDoc, type WAAIIntent } from "@/hooks/useWhatsAppAIConfig";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import WhatsAppHelpButton from "./WhatsAppHelpButton";
import { WA_HELP_IA_PERFIL, WA_HELP_IA_TREINAMENTO, WA_HELP_IA_INTENCOES } from "./whatsappHelpContent";
import AgentesPackTab from "./ia-config/AgentesPackTab";
import OrgStagesTab from "./ia-config/OrgStagesTab";
import SectorDefaultsTab from "./ia-config/SectorDefaultsTab";

const PURPOSES = ["atendimento ao cliente", "qualificacao de leads", "agendamento", "suporte tecnico", "outros"];
const STYLES = ["formal", "informal", "tecnico", "amigavel"];
const CATEGORIES = ["geral", "produtos", "precos", "horarios", "politicas", "faq", "scripts", "objections", "casos_exemplo"];
const PRIORITIES = ["baixa", "normal", "alta", "critica"];
const ACTION_TYPES = ["message", "transfer_to_human", "schedule_appointment", "send_link", "tag_conversation", "assign_to_user"];

const PRIORITY_COLORS: Record<string, string> = {
  critica: "bg-red-500/20 text-red-400 border-red-500/30",
  alta: "bg-orange-500/20 text-orange-400 border-orange-500/30",
  normal: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  baixa: "bg-muted text-muted-foreground",
};

export default function WhatsAppIATab({ agentId = null }: { agentId?: string | null }) {
  const api = useWhatsAppAIConfig(agentId);
  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-4">
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Sparkles size={20} className="text-primary" /> Agente IA
        </h2>
        <p className="text-sm text-muted-foreground">Perfil, base de treinamento e intenções do seu assistente.</p>
      </div>
      <Tabs defaultValue="perfil" className="w-full">
        <TabsList className="grid grid-cols-6 w-full">
          <TabsTrigger value="perfil" className="gap-2"><Sparkles size={14} />Perfil</TabsTrigger>
          <TabsTrigger value="treinamento" className="gap-2"><BookOpen size={14} />Treinamento</TabsTrigger>
          <TabsTrigger value="intencoes" className="gap-2"><Zap size={14} />Intenções</TabsTrigger>
          <TabsTrigger value="agentes" className="gap-2"><Bot size={14} />Agentes IA</TabsTrigger>
          <TabsTrigger value="organograma" className="gap-2"><Network size={14} />Organograma</TabsTrigger>
          <TabsTrigger value="defaults" className="gap-2"><Sliders size={14} />Defaults</TabsTrigger>
        </TabsList>
        <TabsContent value="perfil" className="mt-4"><PerfilTab api={api} /></TabsContent>
        <TabsContent value="treinamento" className="mt-4"><TreinamentoTab api={api} /></TabsContent>
        <TabsContent value="intencoes" className="mt-4"><IntencoesTab api={api} /></TabsContent>
        <TabsContent value="agentes" className="mt-4"><AgentesPackTab /></TabsContent>
        <TabsContent value="organograma" className="mt-4"><OrgStagesTab /></TabsContent>
        <TabsContent value="defaults" className="mt-4"><SectorDefaultsTab /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ─────────── Perfil ─────────── */
function PerfilTab({ api }: { api: ReturnType<typeof useWhatsAppAIConfig> }) {
  const [draft, setDraft] = useState<Partial<WAAIConfig>>({});
  const [confirmActivate, setConfirmActivate] = useState(false);
  const [fullscreenPrompt, setFullscreenPrompt] = useState(false);

  const cfg = useMemo<WAAIConfig>(() => ({
    is_active: false, agent_name: "Assistente", purpose: "atendimento ao cliente",
    communication_style: "formal", use_emojis: true, sign_agent_name: false,
    split_long_messages: true, voice_response_enabled: false, show_typing_indicator: true,
    response_delay_seconds: 2, auto_load_chat_history: true, include_advbox_context: true,
    include_internal_notes: true,
    ...(api.config || {}),
    ...draft,
  }), [api.config, draft]);

  const set = (k: keyof WAAIConfig, v: any) => setDraft(d => ({ ...d, [k]: v }));

  async function handleSave() {
    await api.updateConfig(cfg);
    setDraft({});
  }

  async function handleToggleActive(next: boolean) {
    if (next && !cfg.is_active) {
      setConfirmActivate(true);
    } else {
      set("is_active", next);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><WhatsAppHelpButton {...WA_HELP_IA_PERFIL} /></div>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Status do agente</CardTitle>
            <div className="flex items-center gap-2">
              <span className="text-sm">{cfg.is_active ? "Ativo" : "Inativo"}</span>
              <Switch checked={cfg.is_active} onCheckedChange={handleToggleActive} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 gap-4">
          <Field label="Nome do assistente">
            <Input value={cfg.agent_name} onChange={e => set("agent_name", e.target.value)} />
          </Field>
          <Field label="Propósito">
            <Select value={cfg.purpose} onValueChange={v => set("purpose", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PURPOSES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Estilo de comunicação">
            <Select value={cfg.communication_style} onValueChange={v => set("communication_style", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STYLES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Site (opcional)">
            <Input value={cfg.website_url || ""} onChange={e => set("website_url", e.target.value)} placeholder="https://..." />
          </Field>
          <Field label="Empresa">
            <Input value={cfg.company_name || ""} onChange={e => set("company_name", e.target.value)} />
          </Field>
          <Field label="Descrição da empresa">
            <Textarea rows={2} value={cfg.company_description || ""} onChange={e => set("company_description", e.target.value)} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Prompt de comportamento</CardTitle>
            <Button size="sm" variant="ghost" onClick={() => setFullscreenPrompt(true)}>
              <Maximize2 size={14} className="mr-1" /> Tela cheia
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Textarea rows={10} value={cfg.behavior_prompt || ""} onChange={e => set("behavior_prompt", e.target.value)}
            placeholder="Você é um assistente de... Sempre responda em português..." />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Comportamento</CardTitle></CardHeader>
        <CardContent className="grid sm:grid-cols-2 gap-3">
          <SwitchRow label="Usar emojis" v={cfg.use_emojis} onChange={v => set("use_emojis", v)} />
          <SwitchRow label="Assinar nome do agente" v={cfg.sign_agent_name} onChange={v => set("sign_agent_name", v)} />
          <SwitchRow label="Dividir mensagens longas" v={cfg.split_long_messages} onChange={v => set("split_long_messages", v)} />
          <SwitchRow label="Responder por voz" v={cfg.voice_response_enabled} onChange={v => set("voice_response_enabled", v)} />
          <SwitchRow label="Indicador 'digitando'" v={cfg.show_typing_indicator} onChange={v => set("show_typing_indicator", v)} />
          <Field label="Atraso de resposta (segundos)">
            <Input type="number" min={0} value={cfg.response_delay_seconds}
              onChange={e => set("response_delay_seconds", Number(e.target.value))} />
          </Field>
        </CardContent>
        {cfg.voice_response_enabled && (
          <CardContent className="pt-0 space-y-3 border-t mt-1 pt-4">
            <Field label="ID da voz (ElevenLabs)">
              <Input value={cfg.elevenlabs_voice_id || ""} onChange={e => set("elevenlabs_voice_id", e.target.value)}
                placeholder="Ex.: EXAVITQu4vr4xnSDxMaL" />
            </Field>
            <div className="flex items-center gap-3 flex-wrap">
              <TestVoiceButton voiceId={cfg.elevenlabs_voice_id || ""} />
              <p className="text-xs text-muted-foreground flex-1 min-w-[220px]">
                Para ativar, cadastre a chave de API do ElevenLabs nos segredos do projeto
                (ELEVENLABS_VOICE_API_KEY). Cliente que mandar áudio receberá resposta em áudio
                com essa voz; cliente que mandar texto continua recebendo texto.
              </p>
            </div>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Inatividade</CardTitle></CardHeader>
        <CardContent className="grid sm:grid-cols-2 gap-3">
          <Field label="Timeout (minutos)">
            <Input type="number" min={0} value={cfg.inactivity_timeout_minutes ?? ""}
              onChange={e => set("inactivity_timeout_minutes", e.target.value ? Number(e.target.value) : null)} />
          </Field>
          <Field label="Mensagem de inatividade">
            <Textarea rows={2} value={cfg.inactivity_message || ""} onChange={e => set("inactivity_message", e.target.value)} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Contexto</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <SwitchRow label="Carregar histórico da conversa automaticamente" v={cfg.auto_load_chat_history}
            onChange={v => set("auto_load_chat_history", v)} />
          <SwitchRow label="Incluir contexto do ADVBox (cliente)" v={cfg.include_advbox_context}
            onChange={v => set("include_advbox_context", v)} />
          <SwitchRow label="Incluir notas internas" v={cfg.include_internal_notes}
            onChange={v => set("include_internal_notes", v)} />
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave}>Salvar perfil</Button>
      </div>

      <AlertDialog open={confirmActivate} onOpenChange={setConfirmActivate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ativar IA?</AlertDialogTitle>
            <AlertDialogDescription>
              A IA vai responder automaticamente todas as conversas. Tem certeza?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { set("is_active", true); setConfirmActivate(false); }}>
              Sim, ativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={fullscreenPrompt} onOpenChange={setFullscreenPrompt}>
        <DialogContent className="max-w-5xl w-[95vw] h-[85vh] flex flex-col">
          <DialogHeader><DialogTitle>Prompt de comportamento</DialogTitle></DialogHeader>
          <Textarea className="flex-1 resize-none font-mono text-sm" value={cfg.behavior_prompt || ""}
            onChange={e => set("behavior_prompt", e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setFullscreenPrompt(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ─────────── Treinamento ─────────── */
function TreinamentoTab({ api }: { api: ReturnType<typeof useWhatsAppAIConfig> }) {
  const [filterCat, setFilterCat] = useState<string>("__all__");
  const [filterPri, setFilterPri] = useState<string>("__all__");
  const [editing, setEditing] = useState<Partial<WAAIDoc> | null>(null);

  const filtered = api.docs.filter(d =>
    (filterCat === "__all__" || d.category === filterCat) &&
    (filterPri === "__all__" || d.priority === filterPri)
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <div className="flex gap-2 items-center">
          <WhatsAppHelpButton {...WA_HELP_IA_TREINAMENTO} />
          <Select value={filterCat} onValueChange={setFilterCat}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Categoria" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todas categorias</SelectItem>
              {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterPri} onValueChange={setFilterPri}>
            <SelectTrigger className="w-[160px]"><SelectValue placeholder="Prioridade" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todas prioridades</SelectItem>
              {PRIORITIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => setEditing({ title: "", content: "", content_type: "text", category: "geral", priority: "normal" })}>
          <Plus size={14} className="mr-1" /> Novo documento
        </Button>
      </div>

      {filtered.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground text-sm">
          Nenhum documento de treinamento ainda. Adicione textos, arquivos ou URLs para alimentar a IA.
        </CardContent></Card>
      ) : (
        <div className="grid gap-2">
          {filtered.map(d => (
            <Card key={d.id} className="hover:bg-muted/30 transition">
              <CardContent className="py-3 flex items-start gap-3">
                <div className="mt-1">
                  {d.content_type === "file" && <Upload size={16} className="text-muted-foreground" />}
                  {d.content_type === "url" && <Link2 size={16} className="text-muted-foreground" />}
                  {d.content_type === "text" && <FileText size={16} className="text-muted-foreground" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{d.title}</span>
                    <Badge variant="outline" className="text-[10px]">{d.category}</Badge>
                    <Badge className={`text-[10px] border ${PRIORITY_COLORS[d.priority] || ""}`}>{d.priority}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{d.content || d.file_name}</p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(d)}><Pencil size={14} /></Button>
                  <Button size="sm" variant="ghost" onClick={() => d.id && api.deleteDoc(d.id)}><Trash2 size={14} /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <DocDialog open={!!editing} value={editing} onClose={() => setEditing(null)}
        onSave={async (doc) => {
          if (doc.id) await api.updateDoc(doc as any);
          else await api.addDoc(doc as any);
          setEditing(null);
        }} />
    </div>
  );
}

function DocDialog({ open, value, onClose, onSave }: {
  open: boolean; value: Partial<WAAIDoc> | null;
  onClose: () => void; onSave: (d: Partial<WAAIDoc>) => Promise<void>;
}) {
  const [doc, setDoc] = useState<Partial<WAAIDoc>>({});
  const { user } = useAuth();
  const [uploading, setUploading] = useState(false);
  useMemo(() => { if (open) setDoc(value || {}); }, [open, value]);
  const set = (k: keyof WAAIDoc, v: any) => setDoc(d => ({ ...d, [k]: v }));

  async function handleFile(file: File) {
    if (!user) return;
    setUploading(true);
    try {
      const path = `${user.id}/${Date.now()}-${file.name}`;
      const { error } = await supabase.storage.from("whatsapp-training").upload(path, file);
      if (error) throw error;
      const { data: signed } = await supabase.storage.from("whatsapp-training").createSignedUrl(path, 60 * 60 * 24 * 365);
      set("file_name", file.name);
      set("file_url", signed?.signedUrl || path);
      set("content", `[Arquivo: ${file.name}]`);
      toast.success("Arquivo enviado");
    } catch (e: any) {
      toast.error(e.message || "Falha no upload");
    } finally { setUploading(false); }
  }

  async function handleFetchUrl() {
    if (!doc.content) return;
    try {
      const res = await fetch(doc.content);
      const text = await res.text();
      const stripped = text.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 8000);
      set("content", stripped);
      toast.success("Conteúdo extraído da URL");
    } catch { toast.error("Não consegui buscar a URL"); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>{doc.id ? "Editar documento" : "Novo documento"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Field label="Título">
            <Input value={doc.title || ""} onChange={e => set("title", e.target.value)} />
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Tipo">
              <Select value={doc.content_type || "text"} onValueChange={v => set("content_type", v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Texto</SelectItem>
                  <SelectItem value="file">Arquivo</SelectItem>
                  <SelectItem value="url">URL</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Categoria">
              <Select value={doc.category || "geral"} onValueChange={v => set("category", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Prioridade">
              <Select value={doc.priority || "normal"} onValueChange={v => set("priority", v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PRIORITIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
          {doc.content_type === "file" && (
            <Field label="Arquivo">
              <Input type="file" disabled={uploading} onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
              {doc.file_name && <p className="text-xs text-muted-foreground mt-1">📎 {doc.file_name}</p>}
            </Field>
          )}
          {doc.content_type === "url" && (
            <Field label="URL">
              <div className="flex gap-2">
                <Input value={doc.content || ""} onChange={e => set("content", e.target.value)} placeholder="https://..." />
                <Button type="button" variant="outline" onClick={handleFetchUrl}><Globe size={14} /></Button>
              </div>
            </Field>
          )}
          {doc.content_type === "text" && (
            <Field label="Conteúdo">
              <Textarea rows={8} value={doc.content || ""} onChange={e => set("content", e.target.value)} />
            </Field>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => doc.title && onSave(doc)}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─────────── Intenções ─────────── */
function IntencoesTab({ api }: { api: ReturnType<typeof useWhatsAppAIConfig> }) {
  const [editing, setEditing] = useState<Partial<WAAIIntent> | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center gap-2">
        <WhatsAppHelpButton {...WA_HELP_IA_INTENCOES} />
        <Button onClick={() => setEditing({ intent_name: "", trigger_phrases: [], action_type: "message", action_value: "", is_active: true })}>
          <Plus size={14} className="mr-1" /> Nova intenção
        </Button>
      </div>
      {api.intents.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground text-sm">
          Nenhuma intenção configurada. Crie atalhos como "preço" → enviar tabela.
        </CardContent></Card>
      ) : (
        <div className="grid gap-2">
          {api.intents.map(it => (
            <Card key={it.id}>
              <CardContent className="py-3 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{it.intent_name}</span>
                    <Badge variant="outline" className="text-[10px]">{it.action_type}</Badge>
                    {!it.is_active && <Badge variant="secondary" className="text-[10px]">inativa</Badge>}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {(it.trigger_phrases || []).slice(0, 6).map((p, i) => (
                      <Badge key={i} variant="secondary" className="text-[10px]">{p}</Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 truncate">{it.action_value}</p>
                </div>
                <Switch checked={it.is_active} onCheckedChange={(v) => it.id && api.updateIntent({ id: it.id, is_active: v })} />
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(it)}><Pencil size={14} /></Button>
                  <Button size="sm" variant="ghost" onClick={() => it.id && api.deleteIntent(it.id)}><Trash2 size={14} /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <IntentDialog open={!!editing} value={editing} onClose={() => setEditing(null)}
        onSave={async (it) => {
          if (it.id) await api.updateIntent(it as any);
          else await api.addIntent(it as any);
          setEditing(null);
        }} />
    </div>
  );
}

function IntentDialog({ open, value, onClose, onSave }: {
  open: boolean; value: Partial<WAAIIntent> | null;
  onClose: () => void; onSave: (i: Partial<WAAIIntent>) => Promise<void>;
}) {
  const [it, setIt] = useState<Partial<WAAIIntent>>({});
  const [phrasesText, setPhrasesText] = useState("");
  useMemo(() => {
    if (open) {
      setIt(value || {});
      setPhrasesText((value?.trigger_phrases || []).join("\n"));
    }
  }, [open, value]);
  const set = (k: keyof WAAIIntent, v: any) => setIt(d => ({ ...d, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{it.id ? "Editar intenção" : "Nova intenção"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Field label="Nome da intenção">
            <Input value={it.intent_name || ""} onChange={e => set("intent_name", e.target.value)} />
          </Field>
          <Field label="Frases-gatilho (uma por linha)">
            <Textarea rows={4} value={phrasesText} onChange={e => setPhrasesText(e.target.value)} placeholder="quero saber preço&#10;quanto custa" />
          </Field>
          <Field label="Tipo de ação">
            <Select value={it.action_type || "message"} onValueChange={v => set("action_type", v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{ACTION_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Valor da ação">
            <Textarea rows={3} value={it.action_value || ""} onChange={e => set("action_value", e.target.value)}
              placeholder={it.action_type === "send_link" ? "https://..." : it.action_type === "tag_conversation" ? "tag-id" : "Texto da resposta..."} />
          </Field>
          <div className="flex items-center justify-between">
            <Label>Ativa</Label>
            <Switch checked={it.is_active ?? true} onCheckedChange={v => set("is_active", v)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => {
            const phrases = phrasesText.split("\n").map(s => s.trim()).filter(Boolean);
            if (!it.intent_name || phrases.length === 0) { toast.error("Nome e ao menos 1 frase"); return; }
            onSave({ ...it, trigger_phrases: phrases });
          }}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─────────── helpers ─────────── */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function SwitchRow({ label, v, onChange }: { label: string; v: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between rounded-md border px-3 py-2">
      <Label className="text-sm">{label}</Label>
      <Switch checked={v} onCheckedChange={onChange} />
    </div>
  );
}

function TestVoiceButton({ voiceId }: { voiceId: string }) {
  const [loading, setLoading] = useState(false);

  async function handleTest() {
    if (!voiceId.trim()) {
      toast.error("Informe o ID da voz (ElevenLabs) antes de testar.");
      return;
    }
    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/elevenlabs-test-voice`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ voiceId: voiceId.trim() }),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err?.error || "Não foi possível gerar o áudio de teste.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      await audio.play();
      toast.success("Reproduzindo áudio de teste");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao testar a voz");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleTest} disabled={loading}>
      {loading ? "Gerando áudio..." : "Testar voz"}
    </Button>
  );
}
