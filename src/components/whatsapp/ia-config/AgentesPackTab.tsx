import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PROMPT_PADRAO_QUALIFICACAO } from "../../../../supabase/functions/_shared/comercial-prompt-padrao";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  Plus, Pencil, Trash2, Eye, Bot, Sparkles, Loader2, Upload,
  MessageCircle, Briefcase, Scale, Star, Phone, User, Heart, Brain,
  Shield, FileText, HelpCircle, Headphones, Smile, Zap, Target, Award,
  Download,
} from "lucide-react";

type Sector = "atendimento" | "comercial";

const ICONS: Record<string, any> = {
  Bot, MessageCircle, Briefcase, Scale, Star, Phone, User, Heart, Sparkles, Brain,
  Shield, FileText, HelpCircle, Headphones, Smile, Zap, Target, Award,
};

type Agent = {
  id?: string;
  instance_agent_id: string;
  sector: Sector;
  name: string;
  description: string | null;
  modelo: string;
  temperatura: number;
  system_prompt: string;
  is_active: boolean;
  is_public: boolean;
  icon_name: string | null;
  agent_color: string | null;
  org_stage_id: string | null;
  org_position: number;
  org_role: string | null;
  purpose: string | null;
  communication_style: string | null;
  use_emojis: boolean | null;
  sign_agent_name: boolean | null;
  restrict_to_training: boolean | null;
  split_long_messages: boolean | null;
  response_delay_seconds: number | null;
};

const EMPTY: Agent = {
  instance_agent_id: "",
  sector: "atendimento",
  name: "",
  description: "",
  modelo: "claude-sonnet-4-6",
  temperatura: 0.7,
  system_prompt: "",
  is_active: true,
  is_public: false,
  icon_name: "Bot",
  agent_color: "#3b82f6",
  org_stage_id: null,
  org_position: 0,
  org_role: null,
  purpose: null,
  communication_style: null,
  use_emojis: null,
  sign_agent_name: null,
  restrict_to_training: null,
  split_long_messages: null,
  response_delay_seconds: null,
};

export default function AgentesPackTab() {
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [stages, setStages] = useState<any[]>([]);
  const [instances, setInstances] = useState<any[]>([]);
  const [sectorFilter, setSectorFilter] = useState<Sector>("atendimento");
  const [editing, setEditing] = useState<Agent | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Agent | null>(null);
  const [effectiveConfig, setEffectiveConfig] = useState<any>(null);

  async function reload() {
    setLoading(true);
    const [a, s, i] = await Promise.all([
      supabase.from("whatsapp_ai_agents_pack" as any).select("*").order("sector").order("org_position"),
      supabase.from("whatsapp_ai_org_stages" as any).select("*").order("sector").order("order_index"),
      supabase.from("whatsapp_agents").select("id,name,sector").order("created_at"),
    ]);
    if (a.error) toast.error("Erro ao carregar agentes: " + a.error.message);
    setAgents((a.data as any) || []);
    setStages((s.data as any) || []);
    setInstances((i.data as any) || []);
    setLoading(false);
  }
  useEffect(() => { reload(); }, []);

  const filtered = useMemo(() => agents.filter(a => a.sector === sectorFilter), [agents, sectorFilter]);

  async function handleSave(a: Agent): Promise<string | null> {
    if (!a.name?.trim() || !a.system_prompt?.trim() || !a.instance_agent_id) {
      toast.error("Nome, prompt e instância são obrigatórios.");
      return null;
    }
    const payload: any = { ...a };
    delete payload.id;
    if (a.id) {
      const { error } = await supabase.from("whatsapp_ai_agents_pack" as any).update(payload).eq("id", a.id);
      if (error) { toast.error("Falha ao salvar: " + error.message); return null; }
      toast.success("Agente atualizado");
      reload();
      return a.id;
    } else {
      const { data, error } = await supabase.from("whatsapp_ai_agents_pack" as any).insert(payload).select("id").single();
      if (error) { toast.error("Falha ao salvar: " + error.message); return null; }
      toast.success("Agente criado — agora você pode anexar arquivos");
      reload();
      const newId = (data as any).id as string;
      setEditing(prev => prev ? { ...prev, id: newId } : prev);
      return newId;
    }
  }

  async function handleDelete(a: Agent) {
    if (!a.id) return;
    const { error } = await supabase.from("whatsapp_ai_agents_pack" as any).delete().eq("id", a.id);
    if (error) { toast.error("Falha ao remover: " + error.message); return; }
    toast.success("Agente removido");
    setConfirmDelete(null);
    reload();
  }

  async function loadEffectiveConfig(agentId: string) {
    const { data, error } = await supabase.rpc("get_agent_effective_config" as any, { p_agent_id: agentId });
    if (error) { toast.error(error.message); return; }
    setEffectiveConfig(data);
  }

  if (roleLoading) return <Skeleton className="h-32 w-full" />;
  if (!isAdmin) {
    return <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">
      Somente administradores podem configurar agentes IA.
    </CardContent></Card>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Tabs value={sectorFilter} onValueChange={(v) => setSectorFilter(v as Sector)}>
          <TabsList>
            <TabsTrigger value="atendimento">Atendimento</TabsTrigger>
            <TabsTrigger value="comercial">Comercial</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button onClick={() => setEditing({ ...EMPTY, sector: sectorFilter })}>
          <Plus size={14} className="mr-1" /> Novo Agente
        </Button>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 gap-3">
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-40 w-full" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">
          Nenhum agente cadastrado para "{sectorFilter}". Clique em "Novo Agente" para começar.
        </CardContent></Card>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {filtered.map(a => {
            const stage = stages.find(s => s.id === a.org_stage_id);
            const instance = instances.find(i => i.id === a.instance_agent_id);
            const Icon = ICONS[a.icon_name || "Bot"] || Bot;
            return (
              <Card key={a.id} className="min-w-[264px]" style={{ borderLeft: `4px solid ${a.agent_color || "#3b82f6"}` }}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon size={18} style={{ color: a.agent_color || undefined }} className="shrink-0" />
                      <CardTitle className="text-base truncate">{a.name}</CardTitle>
                    </div>
                    <div className="flex gap-1">
                      <Badge variant={a.is_active ? "default" : "secondary"} className="text-[10px]">
                        {a.is_active ? "Ativo" : "Inativo"}
                      </Badge>
                      {a.is_public && <Badge variant="outline" className="text-[10px]">Público</Badge>}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{a.description || "—"}</p>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex flex-wrap gap-1 text-[10px]">
                    {stage && <Badge variant="outline">{stage.name} · pos {a.org_position}</Badge>}
                    {a.org_role && <Badge variant="outline">{a.org_role}</Badge>}
                    <Badge variant="outline">temp {a.temperatura}</Badge>
                    {instance && <Badge variant="outline">{instance.name}</Badge>}
                  </div>
                  <div className="flex gap-1 justify-end pt-1">
                    <Popover onOpenChange={(o) => o && a.id && loadEffectiveConfig(a.id)}>
                      <PopoverTrigger asChild>
                        <Button size="sm" variant="ghost" title="Ver config efetiva">
                          <Eye size={14} />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[420px] max-h-[400px] overflow-auto">
                        <pre className="text-[10px] whitespace-pre-wrap">{JSON.stringify(effectiveConfig, null, 2)}</pre>
                      </PopoverContent>
                    </Popover>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(a)}><Pencil size={14} /></Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(a)}><Trash2 size={14} /></Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AgentDialog
        open={!!editing}
        agent={editing}
        stages={stages}
        instances={instances}
        onClose={() => setEditing(null)}
        onSave={handleSave}
      />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover agente?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete?.name} será removido permanentemente. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelete && handleDelete(confirmDelete)}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AgentDialog({ open, agent, stages, instances, onClose, onSave }: {
  open: boolean; agent: Agent | null; stages: any[]; instances: any[];
  onClose: () => void; onSave: (a: Agent) => Promise<string | null>;
}) {
  const [form, setForm] = useState<Agent>(EMPTY);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open && agent) setForm(agent); }, [open, agent]);
  const set = <K extends keyof Agent>(k: K, v: Agent[K]) => setForm(f => ({ ...f, [k]: v }));
  const sectorStages = stages.filter(s => s.sector === form.sector);

  async function handleGenerate() {
    if (!form.name?.trim()) {
      toast.error("Informe o nome do agente primeiro.");
      return;
    }
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("whatsapp-agent-generate-prompt", {
        body: {
          agent_name: form.name,
          description: form.description || "",
          sector: form.sector,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.system_prompt) {
        set("system_prompt", data.system_prompt);
        toast.success("Instruções geradas pela IA");
      }
    } catch (e: any) {
      toast.error(e?.message || "Falha ao gerar instruções");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmit() {
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{form.id ? "Editar agente" : "Novo agente"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Nome *</Label><Input value={form.name} onChange={e => set("name", e.target.value)} /></div>
            <div>
              <Label>Setor *</Label>
              <Select value={form.sector} onValueChange={v => set("sector", v as Sector)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="atendimento">Atendimento</SelectItem>
                  <SelectItem value="comercial">Comercial</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Descrição curta</Label>
            <Input value={form.description || ""} onChange={e => set("description", e.target.value)} placeholder="Ex.: Triagem inicial de novos clientes TEA" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Instância (whatsapp_agents) *</Label>
              <Select value={form.instance_agent_id} onValueChange={v => set("instance_agent_id", v)}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {instances.map(i => <SelectItem key={i.id} value={i.id}>{i.name} ({i.sector})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Modelo</Label>
              <Input value={form.modelo} onChange={e => set("modelo", e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Ícone</Label>
              <Select value={form.icon_name || "Bot"} onValueChange={v => set("icon_name", v)}>
                <SelectTrigger>
                  <SelectValue>
                    {(() => {
                      const I = ICONS[form.icon_name || "Bot"] || Bot;
                      return <span className="inline-flex items-center gap-2"><I size={14} /> {form.icon_name || "Bot"}</span>;
                    })()}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.keys(ICONS).map(k => {
                    const I = ICONS[k];
                    return <SelectItem key={k} value={k}>
                      <span className="inline-flex items-center gap-2"><I size={14} /> {k}</span>
                    </SelectItem>;
                  })}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Cor</Label>
              <Input type="color" value={form.agent_color || "#3b82f6"} onChange={e => set("agent_color", e.target.value)} className="h-10 p-1" />
            </div>
            <div>
              <Label>Temperatura: {form.temperatura}</Label>
              <Slider min={0} max={2} step={0.1} value={[form.temperatura]} onValueChange={([v]) => set("temperatura", v)} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label>System Prompt *</Label>
              <Button type="button" size="sm" variant="outline" onClick={handleGenerate} disabled={generating || !form.name?.trim()}>
                {generating ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 mr-1.5" />}
                Gerar instruções com IA
              </Button>
            </div>
            {form.sector === "comercial" && (
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="secondary"
                  onClick={() => {
                    if (form.system_prompt?.trim() && !window.confirm("Substituir o prompt atual pelo modelo de qualificação?")) return;
                    set("system_prompt", PROMPT_PADRAO_QUALIFICACAO);
                  }}>
                  Usar modelo de qualificação
                </Button>
                <span className="text-xs text-muted-foreground">
                  O texto {"{{LINK_FORMULARIO}}"} é trocado automaticamente pelo link do Formulário Geral na hora do envio; mantenha-o no prompt.
                </span>
              </div>
            )}
            <Textarea rows={8} value={form.system_prompt} onChange={e => set("system_prompt", e.target.value)}
              placeholder="Descreva nome e descrição e clique em 'Gerar instruções com IA'..." className="font-mono text-xs" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Org Stage</Label>
              <Select value={form.org_stage_id || "__none__"} onValueChange={v => set("org_stage_id", v === "__none__" ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Nenhum</SelectItem>
                  {sectorStages.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Org Position</Label>
              <Input type="number" value={form.org_position} onChange={e => set("org_position", Number(e.target.value))} />
            </div>
          </div>

          <TrainingDocsSection agentId={form.id ?? null} />

          <div className="grid grid-cols-2 gap-3 pt-1 border-t">
            <div className="flex items-center justify-between border rounded-md px-3 py-2">
              <Label>Ativo</Label>
              <Switch checked={form.is_active} onCheckedChange={v => set("is_active", v)} />
            </div>
            <div className="flex items-center justify-between border rounded-md px-3 py-2">
              <Label>Público</Label>
              <Switch checked={form.is_public} onCheckedChange={v => set("is_public", v)} />
            </div>
          </div>

          <details className="border rounded-lg p-3">
            <summary className="cursor-pointer text-sm font-medium">Overrides (opcionais — vazio herda do Default do Setor)</summary>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div><Label>Purpose</Label><Input value={form.purpose || ""} onChange={e => set("purpose", e.target.value || null)} /></div>
              <div><Label>Communication Style</Label><Input value={form.communication_style || ""} onChange={e => set("communication_style", e.target.value || null)} /></div>
              <div><Label>Org Role</Label><Input value={form.org_role || ""} onChange={e => set("org_role", e.target.value || null)} /></div>
              <div><Label>Response Delay (s)</Label>
                <Input type="number" value={form.response_delay_seconds ?? ""} onChange={e => set("response_delay_seconds", e.target.value ? Number(e.target.value) : null)} />
              </div>
              <TriSwitch label="Use Emojis" v={form.use_emojis} onChange={v => set("use_emojis", v)} />
              <TriSwitch label="Sign Agent Name" v={form.sign_agent_name} onChange={v => set("sign_agent_name", v)} />
              <TriSwitch label="Restrict to Training" v={form.restrict_to_training} onChange={v => set("restrict_to_training", v)} />
              <TriSwitch label="Split Long Messages" v={form.split_long_messages} onChange={v => set("split_long_messages", v)} />
            </div>
          </details>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <Button onClick={handleSubmit} disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TriSwitch({ label, v, onChange }: { label: string; v: boolean | null; onChange: (v: boolean | null) => void }) {
  return (
    <div className="flex items-center justify-between border rounded-md px-3 py-2">
      <Label className="text-xs">{label}</Label>
      <Select value={v === null ? "__inherit__" : v ? "true" : "false"} onValueChange={(val) => onChange(val === "__inherit__" ? null : val === "true")}>
        <SelectTrigger className="w-28 h-8 text-xs"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="__inherit__">Herdar</SelectItem>
          <SelectItem value="true">Sim</SelectItem>
          <SelectItem value="false">Não</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

const ACCEPTED = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp";
const MAX_BYTES = 100 * 1024 * 1024;
const BUCKET = "whatsapp-agent-training-docs";

type TrainingDoc = {
  id: string;
  agent_pack_id: string;
  file_name: string;
  file_path: string;
  file_size: number | null;
  mime_type: string | null;
  is_primary: boolean;
  created_at: string;
};

function formatSize(b: number | null) {
  if (!b) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
}

function TrainingDocsSection({ agentId }: { agentId: string | null }) {
  const { user } = useAuth();
  const [docs, setDocs] = useState<TrainingDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function reload() {
    if (!agentId) { setDocs([]); return; }
    setLoading(true);
    const { data, error } = await supabase
      .from("whatsapp_ai_agent_training_docs" as any)
      .select("*")
      .eq("agent_pack_id", agentId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setDocs((data as any) || []);
    setLoading(false);
  }
  useEffect(() => { reload(); }, [agentId]);

  async function handleUpload(files: FileList) {
    if (!agentId || !user) { toast.error("Salve o agente antes de enviar arquivos"); return; }
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (file.size > MAX_BYTES) { toast.error(`${file.name}: maior que 100MB`); continue; }
        const ext = file.name.split(".").pop() || "bin";
        const path = `${agentId}/${Date.now()}_${Math.random().toString(36).slice(2,8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, {
          contentType: file.type, upsert: false,
        });
        if (upErr) throw upErr;
        const { error: insErr } = await supabase.from("whatsapp_ai_agent_training_docs" as any).insert({
          agent_pack_id: agentId,
          file_name: file.name,
          file_path: path,
          file_size: file.size,
          mime_type: file.type || null,
          is_primary: false,
          created_by: user.id,
        });
        if (insErr) throw insErr;
      }
      toast.success("Arquivos enviados");
      reload();
    } catch (e: any) {
      toast.error(e?.message || "Falha no upload");
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove(doc: TrainingDoc) {
    if (!confirm(`Remover "${doc.file_name}"?`)) return;
    await supabase.storage.from(BUCKET).remove([doc.file_path]);
    const { error } = await supabase.from("whatsapp_ai_agent_training_docs" as any).delete().eq("id", doc.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Arquivo removido");
    reload();
  }

  async function togglePrimary(doc: TrainingDoc) {
    if (!doc.is_primary) {
      await supabase.from("whatsapp_ai_agent_training_docs" as any)
        .update({ is_primary: false })
        .eq("agent_pack_id", doc.agent_pack_id)
        .eq("is_primary", true);
    }
    const { error } = await supabase.from("whatsapp_ai_agent_training_docs" as any)
      .update({ is_primary: !doc.is_primary })
      .eq("id", doc.id);
    if (error) { toast.error(error.message); return; }
    reload();
  }

  async function handleDownload(doc: TrainingDoc) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.file_path, 60);
    if (error) { toast.error(error.message); return; }
    window.open(data.signedUrl, "_blank");
  }

  if (!agentId) {
    return (
      <div className="border rounded-lg p-4 bg-muted/30 text-sm text-muted-foreground">
        Salve o agente primeiro para vincular arquivos de referência.
      </div>
    );
  }

  return (
    <div className="space-y-2 border rounded-lg p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Label>Arquivos de referência</Label>
          <p className="text-xs text-muted-foreground">
            A IA usará esses arquivos como base de conhecimento. Marque um como principal.
          </p>
        </div>
        <input ref={fileRef} type="file" multiple accept={ACCEPTED} className="hidden"
          onChange={e => { if (e.target.files?.length) { handleUpload(e.target.files); e.target.value = ""; } }} />
        <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1.5" />}
          Enviar arquivo
        </Button>
      </div>

      {loading ? (
        <div className="py-4 text-center text-muted-foreground"><Loader2 className="h-4 w-4 mx-auto animate-spin" /></div>
      ) : docs.length === 0 ? (
        <div className="py-6 text-center text-xs text-muted-foreground">
          Nenhum arquivo vinculado. Aceita PDF, DOCX, TXT e imagens (até 100MB).
        </div>
      ) : (
        <div className="divide-y max-h-56 overflow-y-auto">
          {docs.map(d => (
            <div key={d.id} className="flex items-center gap-2 py-2">
              <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-medium truncate">{d.file_name}</span>
                  {d.is_primary && (
                    <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/30 hover:bg-amber-500/15 text-[10px] py-0">
                      <Star className="h-2.5 w-2.5 mr-0.5 fill-current" /> Principal
                    </Badge>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground">{formatSize(d.file_size)} · {d.mime_type || "—"}</div>
              </div>
              <div className="flex">
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDownload(d)} title="Baixar">
                  <Download className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => togglePrimary(d)}
                  title={d.is_primary ? "Desmarcar principal" : "Marcar como principal"}>
                  <Star className={`h-3.5 w-3.5 ${d.is_primary ? "fill-amber-500 text-amber-500" : ""}`} />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleRemove(d)} title="Remover">
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
