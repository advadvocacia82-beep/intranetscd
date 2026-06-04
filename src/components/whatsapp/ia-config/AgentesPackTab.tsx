import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Plus, Pencil, Trash2, Eye, Bot } from "lucide-react";

type Sector = "atendimento" | "comercial";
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
  modelo: "claude-sonnet-4-5-20250929",
  temperatura: 0.7,
  system_prompt: "",
  is_active: true,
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

  async function handleSave(a: Agent) {
    if (!a.name?.trim() || !a.system_prompt?.trim() || !a.instance_agent_id) {
      toast.error("Nome, prompt e instância são obrigatórios.");
      return;
    }
    const payload: any = { ...a };
    delete payload.id;
    const q = a.id
      ? supabase.from("whatsapp_ai_agents_pack" as any).update(payload).eq("id", a.id)
      : supabase.from("whatsapp_ai_agents_pack" as any).insert(payload);
    const { error } = await q;
    if (error) { toast.error("Falha ao salvar: " + error.message); return; }
    toast.success(a.id ? "Agente atualizado" : "Agente criado");
    setEditing(null);
    reload();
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
            return (
              <Card key={a.id} className="min-w-[264px]" style={{ borderLeft: `4px solid ${a.agent_color || "#3b82f6"}` }}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Bot size={16} className="text-primary shrink-0" />
                      <CardTitle className="text-base truncate">{a.name}</CardTitle>
                    </div>
                    <Badge variant={a.is_active ? "default" : "secondary"} className="text-[10px]">
                      {a.is_active ? "Ativo" : "Inativo"}
                    </Badge>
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
  onClose: () => void; onSave: (a: Agent) => void;
}) {
  const [form, setForm] = useState<Agent>(EMPTY);
  useEffect(() => { if (open && agent) setForm(agent); }, [open, agent]);
  const set = <K extends keyof Agent>(k: K, v: Agent[K]) => setForm(f => ({ ...f, [k]: v }));
  const sectorStages = stages.filter(s => s.sector === form.sector);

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
            <Label>Descrição</Label>
            <Textarea rows={2} value={form.description || ""} onChange={e => set("description", e.target.value)} />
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
          <div>
            <Label>Temperatura: {form.temperatura}</Label>
            <Slider min={0} max={2} step={0.1} value={[form.temperatura]} onValueChange={([v]) => set("temperatura", v)} />
          </div>
          <div>
            <Label>System Prompt *</Label>
            <Textarea rows={8} value={form.system_prompt} onChange={e => set("system_prompt", e.target.value)}
              placeholder="Você é..." className="font-mono text-xs" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Cor do agente</Label>
              <Input type="color" value={form.agent_color || "#3b82f6"} onChange={e => set("agent_color", e.target.value)} className="h-10 p-1" />
            </div>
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
          <div className="flex items-center justify-between pt-1 border-t">
            <Label>Ativo</Label>
            <Switch checked={form.is_active} onCheckedChange={v => set("is_active", v)} />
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
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => onSave(form)}>Salvar</Button>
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
