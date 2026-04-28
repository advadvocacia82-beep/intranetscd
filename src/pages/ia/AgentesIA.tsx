import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Plus, Bot, MessageSquare, Pencil, Trash2, Search, Heart, Briefcase, Shield, Banknote, FileCheck, Languages, Sparkles, Wand2, Loader2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

const ICONS: Record<string, any> = { Bot, Heart, Briefcase, Shield, Banknote, FileCheck, Languages, Sparkles };

const MODELS = [
  { value: "google/gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite (rápido)" },
  { value: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (equilibrado)" },
  { value: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro (avançado)" },
  { value: "google/gemini-3-flash-preview", label: "Gemini 3 Flash Preview" },
];

const CATEGORIES = [
  { value: "geral", label: "Geral" },
  { value: "tea", label: "TEA / Direitos da Pessoa Autista" },
  { value: "trabalhista", label: "Trabalhista" },
  { value: "previdenciario", label: "Previdenciário" },
  { value: "bancario", label: "Bancário" },
  { value: "revisao", label: "Revisão" },
  { value: "comunicacao", label: "Comunicação" },
];

interface Agent {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  system_prompt: string;
  model: string;
  temperature: number;
  is_active: boolean;
  is_public: boolean;
  owner_id: string | null;
  category: string;
}

export default function AgentesIA() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [editing, setEditing] = useState<Agent | null>(null);
  const [open, setOpen] = useState(false);
  const [generating, setGenerating] = useState(false);

  const { data: agents = [], isLoading } = useQuery({
    queryKey: ["intranet-agents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("intranet_agents")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Agent[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<Agent>) => {
      if (editing?.id) {
        const { error } = await supabase
          .from("intranet_agents")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("intranet_agents")
          .insert({ ...payload, owner_id: user?.id } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(editing?.id ? "Agente atualizado" : "Agente criado");
      queryClient.invalidateQueries({ queryKey: ["intranet-agents"] });
      setOpen(false);
      setEditing(null);
    },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("intranet_agents").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Agente excluído");
      queryClient.invalidateQueries({ queryKey: ["intranet-agents"] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao excluir"),
  });

  const filtered = agents.filter(
    (a) =>
      (activeCategory === "all" || a.category === activeCategory) &&
      (a.name.toLowerCase().includes(search.toLowerCase()) ||
        (a.description ?? "").toLowerCase().includes(search.toLowerCase()))
  );

  const handleGenerate = async () => {
    if (!editing) return;
    if (!editing.name.trim() || !editing.description?.trim()) {
      toast.error("Informe nome e descrição para gerar instruções");
      return;
    }
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-agent-instructions", {
        body: {
          name: editing.name,
          description: editing.description,
          category: editing.category,
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const prompt = (data as any)?.prompt as string;
      if (prompt) {
        setEditing({ ...editing, system_prompt: prompt });
        toast.success("Instruções geradas pela IA");
      } else {
        toast.error("Resposta vazia da IA");
      }
    } catch (e: any) {
      toast.error(e.message || "Falha ao gerar instruções");
    } finally {
      setGenerating(false);
    }
  };

  const openNew = () => {
    setEditing({
      id: "",
      name: "",
      description: "",
      icon: "Bot",
      color: "#3b82f6",
      system_prompt: "",
      model: "google/gemini-2.5-flash",
      temperature: 0.7,
      is_active: true,
      is_public: false,
      owner_id: user?.id ?? null,
      category: "geral",
    } as Agent);
    setOpen(true);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() || !editing.system_prompt.trim()) {
      toast.error("Nome e prompt do sistema são obrigatórios");
      return;
    }
    saveMutation.mutate({
      name: editing.name,
      description: editing.description,
      icon: editing.icon,
      color: editing.color,
      system_prompt: editing.system_prompt,
      model: editing.model,
      temperature: Number(editing.temperature),
      is_active: editing.is_active,
      is_public: editing.is_public && isAdmin,
      category: editing.category,
    });
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Bot className="h-8 w-8 text-primary" />
            Agentes de IA
          </h1>
          <p className="text-muted-foreground mt-1">
            Especialistas virtuais com conhecimento focado em áreas jurídicas
          </p>
        </div>
        <Button onClick={openNew}>
          <Plus className="h-4 w-4 mr-2" /> Novo agente
        </Button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar agente..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      <Tabs value={activeCategory} onValueChange={setActiveCategory}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="all">Todos ({agents.length})</TabsTrigger>
          {CATEGORIES.map((c) => {
            const count = agents.filter((a) => a.category === c.value).length;
            if (count === 0) return null;
            return (
              <TabsTrigger key={c.value} value={c.value}>
                {c.label} ({count})
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      {isLoading ? (
        <p className="text-muted-foreground">Carregando...</p>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center text-muted-foreground">
            Nenhum agente encontrado.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((agent) => {
            const Icon = ICONS[agent.icon] ?? Bot;
            const isOwner = agent.owner_id === user?.id;
            const canEdit = isOwner || isAdmin;
            return (
              <Card key={agent.id} className="hover:shadow-md transition-shadow flex flex-col">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${agent.color}22`, color: agent.color }}
                    >
                      <Icon className="h-6 w-6" />
                    </div>
                    <div className="flex gap-1 flex-wrap justify-end">
                      {agent.is_public && <Badge variant="secondary">Público</Badge>}
                      {!agent.is_active && <Badge variant="outline">Inativo</Badge>}
                    </div>
                  </div>
                  <CardTitle className="text-lg mt-3">{agent.name}</CardTitle>
                  <CardDescription className="line-clamp-3">{agent.description}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-2">
                  <Button
                    className="w-full"
                    onClick={() => navigate(`/ia/agentes/${agent.id}`)}
                    disabled={!agent.is_active}
                  >
                    <MessageSquare className="h-4 w-4 mr-2" /> Conversar
                  </Button>
                  {canEdit && (
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          setEditing(agent);
                          setOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" /> Editar
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="outline" size="sm">
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Excluir agente?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Esta ação removerá o agente "{agent.name}" e todas as conversas vinculadas.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => deleteMutation.mutate(agent.id)}>
                              Excluir
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Editar agente" : "Novo agente"}</DialogTitle>
            <DialogDescription>
              Configure o comportamento, modelo e estilo do seu especialista virtual.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5 col-span-2">
                  <Label>Nome *</Label>
                  <Input
                    required
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label>Descrição curta</Label>
                  <Input
                    value={editing.description ?? ""}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Categoria</Label>
                  <Select
                    value={editing.category}
                    onValueChange={(v) => setEditing({ ...editing, category: v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Ícone</Label>
                  <Select
                    value={editing.icon}
                    onValueChange={(v) => setEditing({ ...editing, icon: v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.keys(ICONS).map((k) => (
                        <SelectItem key={k} value={k}>{k}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Cor</Label>
                  <Input
                    type="color"
                    value={editing.color}
                    onChange={(e) => setEditing({ ...editing, color: e.target.value })}
                    className="h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Modelo</Label>
                  <Select
                    value={editing.model}
                    onValueChange={(v) => setEditing({ ...editing, model: v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MODELS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label>Temperatura ({editing.temperature.toFixed(2)})</Label>
                  <Input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={editing.temperature}
                    onChange={(e) => setEditing({ ...editing, temperature: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5 col-span-2">
                  <div className="flex items-center justify-between">
                    <Label>Prompt do sistema *</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleGenerate}
                      disabled={generating}
                    >
                      {generating ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      Gerar com IA
                    </Button>
                  </div>
                  <Textarea
                    required
                    rows={8}
                    value={editing.system_prompt}
                    onChange={(e) => setEditing({ ...editing, system_prompt: e.target.value })}
                    placeholder="Descreva nome e descrição do agente acima e clique em 'Gerar com IA' para criar um prompt profissional automaticamente."
                  />
                </div>
                <div className="flex items-center justify-between col-span-2 border rounded-lg p-3">
                  <div>
                    <Label>Ativo</Label>
                    <p className="text-xs text-muted-foreground">Quando desativado o agente não aceita conversas</p>
                  </div>
                  <Switch
                    checked={editing.is_active}
                    onCheckedChange={(v) => setEditing({ ...editing, is_active: v })}
                  />
                </div>
                {isAdmin && (
                  <div className="flex items-center justify-between col-span-2 border rounded-lg p-3">
                    <div>
                      <Label>Público para todos</Label>
                      <p className="text-xs text-muted-foreground">Visível para toda a intranet (apenas admins)</p>
                    </div>
                    <Switch
                      checked={editing.is_public}
                      onCheckedChange={(v) => setEditing({ ...editing, is_public: v })}
                    />
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? "Salvando..." : "Salvar"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
