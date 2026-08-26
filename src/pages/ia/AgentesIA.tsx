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
import { Plus, Bot, MessageSquare, Pencil, Trash2, Search, Heart, Briefcase, Shield, Banknote, FileCheck, Languages, Sparkles, Loader2, Upload, X as XIcon, Copy, Globe } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import AgentFilesSection from "@/components/ia/AgentFilesSection";
import { TagsInput } from "@/components/ui/tags-input";
import { deriveProvider } from "@/lib/aiProvider";
import AgentTimbradoSection from "@/components/ia/AgentTimbradoSection";
import { copiarTimbre, removerTimbre, timbrePathDoAgente } from "@/lib/timbreDocx";

const ICONS: Record<string, any> = { Bot, Heart, Briefcase, Shield, Banknote, FileCheck, Languages, Sparkles };

const MODELS = [
  { value: "claude-opus-4-8", label: "Claude Opus 4.8", badge: "Top" },
  { value: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", badge: "Recomendado" },
  { value: "claude-haiku-4-5", label: "Claude Haiku 4.5", badge: "Rápido" },
  { value: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash", badge: "Rápido" },
  { value: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro", badge: "Poderoso" },
  { value: "perplexity/sonar-pro", label: "Perplexity Sonar Pro", badge: "Com busca web" },
  { value: "perplexity/sonar", label: "Perplexity Sonar", badge: "Busca web rápida" },
  { value: "openai/gpt-5.6-sol", label: "GPT-5.6 Sol", badge: "OpenAI" },
  { value: "openai/gpt-5.6-terra", label: "GPT-5.6 Terra", badge: "Equilibrado" },
  { value: "openai/gpt-5.6-luna", label: "GPT-5.6 Luna", badge: "Rápido" },
];

// Busca na web: só provedores com ferramenta nativa.
// Anthropic → tool "web_search_20250305"; Perplexity (sonar) → busca nativa embutida.
const modeloSuportaBuscaWeb = (model: string) =>
  model.startsWith("claude-") || model.startsWith("perplexity/");

const CATEGORY_CIRCLE: Record<string, string> = {
  geral: "bg-slate-100 dark:bg-slate-800",
  tea: "bg-violet-100 dark:bg-violet-900/40",
  trabalhista: "bg-amber-100 dark:bg-amber-900/40",
  previdenciario: "bg-blue-100 dark:bg-blue-900/40",
  bancario: "bg-emerald-100 dark:bg-emerald-900/40",
  revisao: "bg-pink-100 dark:bg-pink-900/40",
  comunicacao: "bg-cyan-100 dark:bg-cyan-900/40",
};

const CATEGORY_PILL: Record<string, string> = {
  geral: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  tea: "bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200",
  trabalhista: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  previdenciario: "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200",
  bancario: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200",
  revisao: "bg-pink-100 text-pink-900 dark:bg-pink-900/40 dark:text-pink-200",
  comunicacao: "bg-cyan-100 text-cyan-900 dark:bg-cyan-900/40 dark:text-cyan-200",
};

const CATEGORIES = [
  { value: "geral", label: "Geral" },
  { value: "tea", label: "TEA / Direitos da Pessoa Autista" },
  { value: "trabalhista", label: "Trabalhista" },
  { value: "previdenciario", label: "Previdenciário" },
  { value: "bancario", label: "Bancário" },
  { value: "revisao", label: "Revisão" },
  { value: "comunicacao", label: "Comunicação" },
];

const CATEGORY_BADGE: Record<string, string> = {
  geral: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  tea: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  trabalhista: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  previdenciario: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  bancario: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  revisao: "bg-pink-500/15 text-pink-300 border-pink-500/30",
  comunicacao: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
};

interface Agent {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  system_prompt: string;
  model: string;
  temperature: number;
  max_tokens: number;
  is_active: boolean;
  is_public: boolean;
  owner_id: string | null;
  category: string;
  provider: string | null;
  avatar_url: string | null;
  tags: string[];
  usar_papel_timbrado?: boolean;
  modelo_peticao_url?: string | null;
  modelo_peticao_nome?: string | null;
  peticao_timbre_path?: string | null;
  peticao_titulo?: string | null;
  peticao_exibir_titulo?: boolean;
  web_search_enabled?: boolean;
  web_search_max_uses?: number;
}

export default function AgentesIA() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [providerTab, setProviderTab] = useState<"intranet" | "chatgpt">("intranet");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [editing, setEditing] = useState<Agent | null>(null);
  const [open, setOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const { data: agents = [], isLoading } = useQuery({
    queryKey: ["intranet-agents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("intranet_agents")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        // Erro de rede/RLS não deve derrubar a tela — lista vazia + log
        console.error("[AgentesIA] falha ao carregar agentes:", error);
        return [] as Agent[];
      }
      return (data ?? []) as Agent[];
    },
    retry: 2,
  });


  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<Agent>) => {
      if (editing?.id) {
        const { error } = await supabase
          .from("intranet_agents")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
        return { id: editing.id, isNew: false };
      } else {
        const { data, error } = await supabase
          .from("intranet_agents")
          .insert({ ...payload, owner_id: user?.id } as any)
          .select("id")
          .single();
        if (error) throw error;
        return { id: data.id as string, isNew: true };
      }
    },
    onSuccess: (res) => {
      toast.success(res.isNew ? "Agente criado — agora você pode anexar arquivos" : "Agente atualizado");
      queryClient.invalidateQueries({ queryKey: ["intranet-agents"] });
      if (res.isNew) {
        setEditing((prev) => (prev ? { ...prev, id: res.id } : prev));
      } else {
        setOpen(false);
        setEditing(null);
      }
    },
    onError: (e: any) => {
      const detail = [e?.message, e?.details, e?.hint, e?.code].filter(Boolean).join(" — ");
      console.error("[AgentesIA] save error:", e);
      toast.error(detail || "Erro ao salvar agente");
    },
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

  const duplicateMutation = useMutation({
    mutationFn: async (orig: Agent) => {
      if (!user) throw new Error("Sessão expirada");

      // 1) Lê TODAS as colunas do original (resiliente a colunas novas)
      const { data: full, error: readErr } = await supabase
        .from("intranet_agents")
        .select("*")
        .eq("id", orig.id)
        .single();
      if (readErr) throw readErr;

      const IGNORAR = new Set(["id", "created_at", "updated_at", "created_by", "owner_id", "name"]);
      const payload: Record<string, any> = {};
      for (const [k, v] of Object.entries(full as any)) if (!IGNORAR.has(k)) payload[k] = v;
      payload.name = `${orig.name} (cópia)`;
      payload.owner_id = user.id;
      payload.is_public = false; // cópia começa privada
      payload.peticao_timbre_path = null; // será a cópia física, não o mesmo arquivo

      const { data: created, error: insErr } = await supabase
        .from("intranet_agents")
        .insert(payload as any)
        .select("id")
        .single();
      if (insErr) throw insErr;
      const newId = created.id as string;

      let timbreCopiado: string | null = null;
      let arquivos = 0;

      try {
        // 2) Cópia FÍSICA do timbre (nunca compartilhar o mesmo arquivo)
        const timbreOrig = (full as any).peticao_timbre_path as string | null;
        if (timbreOrig) {
          const destino = timbrePathDoAgente(newId);
          await copiarTimbre(timbreOrig, destino);
          timbreCopiado = destino;
          const { error } = await supabase
            .from("intranet_agents")
            .update({ peticao_timbre_path: destino } as any)
            .eq("id", newId);
          if (error) throw error;
        }

        // 3) Copia ai_training_documents (metadados + Storage)
        const { data: docs } = await supabase
          .from("ai_training_documents")
          .select("title,file_name,file_url,content_type,file_size_bytes,status,content,is_primary,ocr_status,ocr_text")
          .eq("agent_id", orig.id);
        for (const d of docs ?? []) {
          let newPath: string | null = null;
          if (d.file_url) {
            try {
              const { data: blob } = await supabase.storage.from("ai-training-files").download(d.file_url);
              if (blob) {
                const ext = d.file_name?.split(".").pop() || "bin";
                newPath = `${newId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
                await supabase.storage
                  .from("ai-training-files")
                  .upload(newPath, blob, { contentType: d.content_type || undefined, upsert: false });
              }
            } catch (e) {
              console.warn("[duplicate] falha ao copiar arquivo", d.file_name, e);
            }
          }
          const { error } = await supabase.from("ai_training_documents").insert({
            agent_id: newId,
            user_id: user.id,
            title: d.title,
            file_name: d.file_name,
            file_url: newPath,
            content_type: d.content_type,
            file_size_bytes: d.file_size_bytes,
            status: d.status,
            content: d.content,
            is_primary: d.is_primary,
            ocr_status: d.ocr_status,
            ocr_text: d.ocr_text,
          } as any);
          if (error) throw error;
          arquivos++;
        }
      } catch (e) {
        // Rollback: remove agente novo e o timbre já enviado
        console.error("[duplicate] rollback", e);
        if (timbreCopiado) await removerTimbre(timbreCopiado).catch(() => {});
        await supabase.from("intranet_agents").delete().eq("id", newId);
        throw e;
      }

      return { newId, comTimbre: !!timbreCopiado, arquivos };
    },
    onSuccess: (res) => {
      toast.success(
        `Agente duplicado — ${res.comTimbre ? "com papel timbrado" : "sem timbre próprio"}, ${res.arquivos} arquivo(s) copiado(s)`,
      );
      queryClient.invalidateQueries({ queryKey: ["intranet-agents"] });
    },
    onError: (e: any) => toast.error(e?.message || "Falha ao duplicar"),
  });

  const isChatGPT = (a: Agent) => (a.provider ?? deriveProvider(a.model)) === "openai";
  const filtered = agents.filter((a) => {
    const matchesSearch =
      (a.name ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (a.description ?? "").toLowerCase().includes(search.toLowerCase());
    const matchesCat = activeCategory === "all" || a.category === activeCategory;
    const matchesProvider = providerTab === "chatgpt" ? isChatGPT(a) : !isChatGPT(a);
    const matchesTags = selectedTags.length === 0 || selectedTags.every((t) => (a.tags ?? []).includes(t));
    const canSee = a.is_active || isAdmin || a.owner_id === user?.id;
    return matchesSearch && matchesCat && matchesProvider && matchesTags && canSee;
  });
  const intranetCount = agents.filter((a) => !isChatGPT(a) && (a.is_active || isAdmin || a.owner_id === user?.id)).length;
  const chatgptCount = agents.filter((a) => isChatGPT(a) && (a.is_active || isAdmin || a.owner_id === user?.id)).length;
  const allTags = Array.from(new Set(agents.flatMap((a) => a.tags ?? []))).sort();

  const handleGenerate = async () => {
    if (!editing) return;
    if (!editing.name.trim() || !editing.description?.trim()) {
      toast.error("Informe nome e descrição para gerar instruções");
      return;
    }
    setGenerating(true);
    setEditing({ ...editing, system_prompt: "" });

    try {
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const resp = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-agent-instructions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: editing.name,
            description: editing.description,
            category: editing.category,
          }),
        }
      );

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        if (resp.status === 429) toast.error("Muitas requisições. Tente em instantes.");
        else if (resp.status === 402) toast.error("Créditos da IA esgotados.");
        else toast.error(err.error || "Falha ao gerar instruções");
        setGenerating(false);
        return;
      }

      const reader = resp.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let acc = "";
      let done = false;
      while (!done) {
        const { value, done: d } = await reader.read();
        if (d) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") { done = true; break; }
          try {
            const parsed = JSON.parse(json);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              acc += delta;
              setEditing((prev) => prev ? { ...prev, system_prompt: acc } : prev);
            }
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }
      toast.success("Instruções geradas pela IA");
    } catch (e: any) {
      toast.error(e.message || "Falha ao gerar instruções");
    } finally {
      setGenerating(false);
    }
  };

  const openNew = () => {
    const model = providerTab === "chatgpt" ? "openai/gpt-5.6-sol" : "claude-sonnet-4-6";
    setEditing({
      id: "",
      name: "",
      description: "",
      icon: "Bot",
      color: "#3b82f6",
      system_prompt: "",
      model,
      temperature: 0.7,
      max_tokens: 4096,
      is_active: true,
      is_public: true, // padrão: agente global (visível para toda a intranet)
      owner_id: user?.id ?? null,
      category: "geral",
      provider: deriveProvider(model),
      avatar_url: null,
      tags: [],
      usar_papel_timbrado: true,
      modelo_peticao_url: null,
      modelo_peticao_nome: null,
      peticao_timbre_path: null,
      peticao_titulo: null,
      peticao_exibir_titulo: false,
      web_search_enabled: modeloSuportaBuscaWeb(model),
      web_search_max_uses: 5,
    } as Agent);
    setOpen(true);
  };

  const handleModelChange = (v: string) => {
    if (!editing) return;
    const suporta = modeloSuportaBuscaWeb(v);
    setEditing({
      ...editing,
      model: v,
      provider: deriveProvider(v),
      web_search_enabled: suporta ? editing.web_search_enabled : false,
    });
  };

  const handleAvatarUpload = async (file: File) => {
    if (!editing) return;
    if (!editing.id) {
      toast.error("Salve o agente antes de enviar avatar");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Avatar deve ter no máximo 2MB");
      return;
    }
    setUploadingAvatar(true);
    try {
      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      const path = `agents/${editing.id}/avatar.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("ai-training-files")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("ai-training-files").getPublicUrl(path);
      const url = `${pub.publicUrl}?v=${Date.now()}`;
      await supabase.from("intranet_agents").update({ avatar_url: url }).eq("id", editing.id);
      setEditing({ ...editing, avatar_url: url });
      queryClient.invalidateQueries({ queryKey: ["intranet-agents"] });
      toast.success("Avatar atualizado");
    } catch (e: any) {
      toast.error(e.message || "Falha ao enviar avatar");
    } finally {
      setUploadingAvatar(false);
    }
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
      max_tokens: Math.max(256, Math.min(32000, Number(editing.max_tokens) || 4096)),
      is_active: editing.is_active,
      is_public: !!editing.is_public,
      category: editing.category,
      provider: editing.provider ?? deriveProvider(editing.model),
      avatar_url: editing.avatar_url,
      tags: editing.tags ?? [],
      usar_papel_timbrado: editing.usar_papel_timbrado ?? true,
      modelo_peticao_url: editing.modelo_peticao_url ?? null,
      modelo_peticao_nome: editing.modelo_peticao_nome ?? null,
      peticao_timbre_path: editing.peticao_timbre_path ?? null,
      peticao_titulo: editing.peticao_titulo ?? null,
      peticao_exibir_titulo: editing.peticao_exibir_titulo ?? false,
      web_search_enabled: modeloSuportaBuscaWeb(editing.model)
        ? !!editing.web_search_enabled
        : false,
      web_search_max_uses: Math.max(1, Math.min(20, Number(editing.web_search_max_uses) || 5)),
    } as any);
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

      <Tabs value={providerTab} onValueChange={(v) => setProviderTab(v as "intranet" | "chatgpt")}>
        <TabsList>
          <TabsTrigger value="intranet">Intranet ({intranetCount})</TabsTrigger>
          <TabsTrigger value="chatgpt">ChatGPT ({chatgptCount})</TabsTrigger>
        </TabsList>
      </Tabs>

      <Tabs value={activeCategory} onValueChange={setActiveCategory}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="all">Todos ({filtered.length})</TabsTrigger>
          {CATEGORIES.map((c) => {
            const count = agents.filter((a) => a.category === c.value && (providerTab === "chatgpt" ? isChatGPT(a) : !isChatGPT(a))).length;
            if (count === 0) return null;
            return (
              <TabsTrigger key={c.value} value={c.value}>
                {c.label} ({count})
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      {allTags.length > 0 && (
        <div className="flex items-center flex-wrap gap-1.5">
          <span className="text-xs text-muted-foreground mr-1">Tags:</span>
          {allTags.map((t) => {
            const active = selectedTags.includes(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedTags(active ? selectedTags.filter((x) => x !== t) : [...selectedTags, t])}
                className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                  active
                    ? "bg-violet-600 text-white border-violet-600"
                    : "bg-transparent text-muted-foreground border-border hover:border-violet-400"
                }`}
              >
                {t}
              </button>
            );
          })}
          {selectedTags.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedTags([])}
              className="text-[11px] px-2 py-0.5 rounded-full text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              <XIcon className="h-3 w-3" /> limpar
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <p className="text-muted-foreground">Carregando...</p>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center text-muted-foreground">
            Nenhum agente encontrado.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((agent) => {
            const Icon = ICONS[agent.icon] ?? Bot;
            const isOwner = agent.owner_id === user?.id;
            const canEdit = isOwner || isAdmin;
            const circleClass = CATEGORY_CIRCLE[agent.category] ?? CATEGORY_CIRCLE.geral;
            const pillClass = CATEGORY_PILL[agent.category] ?? CATEGORY_PILL.geral;
            const catLabel = CATEGORIES.find((c) => c.value === agent.category)?.label ?? agent.category;
            return (
              <div
                key={agent.id}
                className="flex flex-col items-center text-center gap-1 rounded-xl border border-border bg-card px-3.5 py-3 transition-all hover:border-violet-500 hover:-translate-y-0.5"
                style={{ maxHeight: 220 }}
              >
                {/* Badge Público/Privado */}
                <span
                  className={`self-end text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                    agent.is_public
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                      : "bg-pink-100 text-pink-900 dark:bg-pink-900/40 dark:text-pink-300"
                  }`}
                >
                  {agent.is_public ? "Público" : "Privado"}
                </span>

                {/* Avatar customizado OU ícone */}
                {agent.avatar_url ? (
                  <img
                    src={agent.avatar_url}
                    alt={agent.name}
                    className="h-11 w-11 rounded-full object-cover mb-0.5 border border-border"
                  />
                ) : (
                  <div
                    className={`h-11 w-11 rounded-full flex items-center justify-center mb-0.5 ${circleClass}`}
                    style={{ color: agent.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                )}

                {/* Nome */}
                <div className="text-[13px] font-medium leading-snug text-foreground line-clamp-1">
                  {agent.name}
                </div>

                {/* Descrição */}
                <div className="text-[11px] text-muted-foreground leading-snug line-clamp-1">
                  {agent.description || "—"}
                </div>

                {/* Categoria + tags */}
                <div className="flex flex-wrap items-center justify-center gap-1 mt-0.5 mb-2">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${pillClass}`}>
                    {catLabel}
                  </span>
                  {(agent.tags ?? []).slice(0, 3).map((t) => (
                    <span key={t} className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                      #{t}
                    </span>
                  ))}
                </div>

                {/* Botões */}
                <div className="flex gap-1.5 w-full mt-auto">
                  <button
                    onClick={() => navigate(`/ia/agentes/${agent.id}`)}
                    disabled={!agent.is_active}
                    className="flex-1 py-1.5 rounded-md bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Conversar
                  </button>
                  {canEdit && (
                    <>
                      <button
                        onClick={() => { setEditing(agent); setOpen(true); }}
                        className="px-2.5 py-1.5 rounded-md border border-border bg-transparent text-muted-foreground hover:text-foreground text-[11px] transition-colors"
                        title="Editar"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => duplicateMutation.mutate(agent)}
                          disabled={duplicateMutation.isPending}
                          className="px-2.5 py-1.5 rounded-md border border-border bg-transparent text-muted-foreground hover:text-foreground text-[11px] transition-colors disabled:opacity-50"
                          title="Duplicar agente (com timbre e arquivos)"
                        >
                          {duplicateMutation.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Copy className="h-3 w-3" />}
                        </button>
                      )}
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button
                            className="px-2.5 py-1.5 rounded-md border border-border bg-transparent text-muted-foreground hover:text-destructive text-[11px] transition-colors"
                            title="Excluir"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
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
                    </>
                  )}
                </div>
              </div>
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
                  <Label>Modelo <span className="text-[10px] text-muted-foreground">({editing.provider ?? deriveProvider(editing.model) ?? "—"})</span></Label>
                  <Select
                    value={editing.model}
                    onValueChange={handleModelChange}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MODELS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          <span className="inline-flex items-center gap-2">
                            {m.label}
                            {m.badge && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300">
                                {m.badge}
                              </span>
                            )}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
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
                <div className="space-y-1.5">
                  <Label>Máx. tokens (resposta)</Label>
                  <Input
                    type="number"
                    min={256}
                    max={32000}
                    step={256}
                    value={editing.max_tokens ?? 4096}
                    onChange={(e) => setEditing({ ...editing, max_tokens: Number(e.target.value) })}
                  />
                </div>

                {/* Busca na web */}
                <div className="col-span-2 rounded-xl border border-border p-3 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <Label className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-muted-foreground" />
                        Permitir busca na web
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        O agente pesquisa na internet antes de responder e cita a fonte. Essencial para
                        jurisprudência atualizada.
                      </p>
                      {!modeloSuportaBuscaWeb(editing.model) && (
                        <p className="text-xs text-amber-600 dark:text-amber-400">
                          O modelo selecionado ({editing.model}) não oferece ferramenta nativa de busca na
                          web. Escolha um modelo Claude ou Perplexity Sonar para habilitar.
                        </p>
                      )}
                    </div>
                    <Switch
                      checked={!!editing.web_search_enabled && modeloSuportaBuscaWeb(editing.model)}
                      disabled={!modeloSuportaBuscaWeb(editing.model)}
                      onCheckedChange={(v) => setEditing({ ...editing, web_search_enabled: v })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Máximo de buscas por resposta</Label>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      step={1}
                      disabled={!editing.web_search_enabled || !modeloSuportaBuscaWeb(editing.model)}
                      value={editing.web_search_max_uses ?? 5}
                      onChange={(e) =>
                        setEditing({ ...editing, web_search_max_uses: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>

                {/* Avatar customizado */}
                <div className="space-y-1.5 col-span-2">
                  <Label>Avatar do agente (opcional, 256x256)</Label>
                  <div className="flex items-center gap-3">
                    {editing.avatar_url ? (
                      <img src={editing.avatar_url} alt="avatar" className="h-14 w-14 rounded-full object-cover border border-border" />
                    ) : (
                      <div className="h-14 w-14 rounded-full flex items-center justify-center bg-muted text-muted-foreground border border-dashed border-border">
                        <Bot className="h-6 w-6" />
                      </div>
                    )}
                    <div className="flex flex-col gap-1">
                      <input
                        id={`avatar-${editing.id || "new"}`}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleAvatarUpload(f);
                          e.target.value = "";
                        }}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={uploadingAvatar || !editing.id}
                        onClick={() => document.getElementById(`avatar-${editing.id || "new"}`)?.click()}
                      >
                        {uploadingAvatar ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1.5" />}
                        {editing.avatar_url ? "Trocar avatar" : "Enviar avatar"}
                      </Button>
                      {editing.avatar_url && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => setEditing({ ...editing, avatar_url: null })}
                        >
                          Remover
                        </Button>
                      )}
                      <p className="text-[10px] text-muted-foreground">
                        {!editing.id ? "Salve o agente antes de enviar o avatar." : "PNG/JPG/WebP até 2MB. Recomendado 256x256."}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tags */}
                <div className="space-y-1.5 col-span-2">
                  <Label>Tags (filtros livres)</Label>
                  <TagsInput
                    value={editing.tags ?? []}
                    onChange={(tags) => setEditing({ ...editing, tags })}
                    suggestions={allTags}
                    placeholder="ex.: laudo, autismo, urgente — Enter para adicionar"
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
                      disabled={generating || !editing.name?.trim() || !editing.description?.trim()}
                    >
                      {generating ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      Gerar instruções com IA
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
                <AgentFilesSection agentId={editing?.id ?? null} />
                <AgentTimbradoSection
                  agentId={editing?.id || null}
                  usarTimbrado={editing.usar_papel_timbrado ?? true}
                  modeloNome={editing.modelo_peticao_nome ?? null}
                  timbrePath={editing.peticao_timbre_path ?? null}
                  tituloDocumento={editing.peticao_titulo ?? null}
                  exibirTitulo={editing.peticao_exibir_titulo ?? false}
                  onChange={(patch) => setEditing({ ...editing, ...patch } as Agent)}
                />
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
                <div className="flex items-center justify-between col-span-2 border rounded-lg p-3">
                  <div>
                    <Label>Compartilhar com a equipe</Label>
                    <p className="text-xs text-muted-foreground">
                      Quando ativado, o agente fica visível para todos os usuários da intranet. Desativado, somente você vê.
                    </p>
                  </div>
                  <Switch
                    checked={editing.is_public}
                    onCheckedChange={(v) => setEditing({ ...editing, is_public: v })}
                  />
                </div>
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
