import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Calendar, Check, CheckSquare, ChevronLeft, ChevronRight,
  Clock3, Download, Eye, Loader2, MessageSquare, Phone, Printer, RefreshCw, Search, Send,
  Settings, Timer, Users, X, BarChart3, MoreHorizontal, MessageSquareText, UserRound
} from "lucide-react";
import { differenceInCalendarDays, format, isPast } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PainelTarefas } from "@/components/tarefas/PainelTarefas";
import { AvisosTarefasConfig } from "@/components/tarefas/AvisosTarefasConfig";
import { MinhasTarefas } from "@/components/tarefas/MinhasTarefas";
import { ComentariosMencoes } from "@/components/tarefas/ComentariosMencoes";
import { StatusSincronizacao } from "@/components/tarefas/StatusSincronizacao";
import { AssistenteIaConfig, ConferenciaTarefas } from "@/components/tarefas/AssistenteIaConfig";
import { useTarefasCache, useTarefasDados } from "@/hooks/useTarefasDados";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  type TarefaPainel, categoriaDe, contarBlocos, intervaloProximos3, visaoDe, fmtDia as fmtDiaCore,
} from "../../../supabase/functions/_shared/tarefas-painel-core";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useColaboradoresAdvbox, useUpdateColaborador, useSyncColaboradoresAdvbox, isColaboradorValido, normalizarTelefoneBR } from "@/hooks/useColaboradoresAdvbox";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { exportToCSV, exportToPDF, type ExportColumn } from "@/lib/export-utils";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useProfile } from "@/hooks/useProfile";
import { UserCheck, ListFilter, Activity } from "lucide-react";
import RelatorioTarefasDialog from "@/components/juridico/RelatorioTarefasDialog";
import ResponsaveisMultiSelect from "@/components/juridico/ResponsaveisMultiSelect";
import VinculoManualColaboradores from "@/components/juridico/VinculoManualColaboradores";
import { aplicarFiltros, contarIndicadores, estaAtrasada, filtrosAtivos, FILTROS_PADRAO, type Filtros } from "@/lib/tarefas/filtros";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  prepararTarefas,
  montarRelatorioIndividual,
  hojeLocalISO,
  type TarefaBruta,
} from "@/lib/tarefas/prioridades";

/** Converte a Task da tela para o formato do motor de prioridades. */
const toBruta = (t: Task): TarefaBruta => ({
  advbox_task_id: t.advboxTaskId || t.id,
  task: t.task,
  comments: t.comments,
  customers_display: t.customer,
  process_number: t.process,
  date_deadline: t.deadline ? t.deadline.toISOString() : null,
  status: t.status,
  responsible: t.responsible,
  responsible_user_ids: t.responsibleIds,
});

/** Relatório operacional (PV) de um colaborador a partir das tarefas da tela. */
export function montarMensagemColaborador(nome: string, tarefas: Task[]): string {
  const hoje = hojeLocalISO();
  return montarRelatorioIndividual(nome, prepararTarefas(tarefas.map(toBruta), hoje), hoje);
}


/* ── types ── */
type Task = {
  id: string;
  advboxTaskId: string;
  task: string;
  comments: string;
  customer: string;
  process: string;
  responsible: string;
  responsibleIds: number[];
  author: string;
  local: string;
  created: Date | null;
  start: Date | null;
  deadline: Date | null;
  status: string;
  origem: "advbox" | "interna";
  /** linha original, para contar com as mesmas regras do Painel e de Minhas Tarefas */
  bruta: TarefaPainel;
};

/* ── helpers ── */
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const show = (v: unknown) => txt(v) || "—";
const toDate = (v: unknown) => {
  const s = txt(v); if (!s) return null;
  // "YYYY-MM-DD" sem hora = data local (meia-noite UTC virava o dia anterior e a tarefa de hoje aparecia atrasada).
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s.includes("T") ? s : s.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
};
const fmt = (d: Date | null) => d ? format(d, "dd/MM/yy HH:mm") : "—";
const fmtShort = (d: Date | null) => d ? format(d, "dd/MM/yy") : "—";
const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const PAGE_SIZE = 50;

function dlMeta(d: Date | null) {
  if (!d) return { label: "Sem prazo", cls: "bg-muted text-muted-foreground", overdue: false };
  const diff = differenceInCalendarDays(d, new Date());
  if (diff < 0) return { label: `${Math.abs(diff)}d atraso`, cls: "bg-destructive/10 text-destructive", overdue: true };
  if (diff === 0) return { label: "Hoje", cls: "bg-primary/10 text-primary", overdue: false };
  if (diff <= 3) return { label: `${diff}d`, cls: "bg-primary/10 text-primary", overdue: false };
  return { label: `${diff}d`, cls: "bg-muted text-muted-foreground", overdue: false };
}

/** Valida e normaliza um WhatsApp brasileiro para o padrão 55 + DDD + número. */
function validatePhone(raw: string | null | undefined): { ok: boolean; normalized: string; reason: string } {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return { ok: false, normalized: "", reason: "Telefone vazio" };
  const norm55 = normalizarTelefoneBR(raw);
  if (!norm55) return { ok: false, normalized: digits, reason: `Telefone inválido (${digits.length} dígitos)` };
  return { ok: true, normalized: norm55, reason: "" };
}

/** Sends a WhatsApp message via the edge function and returns the FULL raw HTTP response details. Never throws. */
async function sendWppRaw(phone: string, content: string): Promise<{
  ok: boolean;
  status: number;
  statusText: string;
  body: any;
  payload: { phone: string; content: string; messageType: string };
  errorMessage: string | null;
}> {
  const payload = { phone, content, messageType: "text" };
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/zapi-send-message`;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify(payload),
    });
    const text = await resp.text();
    let body: any = text;
    try { body = JSON.parse(text); } catch { /* keep text */ }
    const ok = resp.ok && !(body && typeof body === "object" && (body.error || body.success === false));
    const errorMessage = ok
      ? null
      : (typeof body === "object" && body !== null
          ? (body.error || body.message || body.details || JSON.stringify(body))
          : String(body || `${resp.status} ${resp.statusText}`));
    return { ok, status: resp.status, statusText: resp.statusText, body, payload, errorMessage };
  } catch (e: any) {
    return {
      ok: false,
      status: 0,
      statusText: "NETWORK_ERROR",
      body: null,
      payload,
      errorMessage: e?.message || String(e),
    };
  }
}

/** Per-task result row used in the results modal. */
type SendResult = {
  task: string;
  process: string;
  customer: string;
  responsible: string;
  colabName: string;
  phone: string;
  status: "enviado" | "erro" | "ignorado_dup" | "sem_colab" | "sem_whatsapp" | "telefone_invalido";
  statusLabel: string;
  httpStatus?: number;
  httpStatusText?: string;
  errorMessage?: string;
  payload?: any;
  response?: any;
  at: string;
};

function buildMsg(t: Task) {
  return [
    "📋 *Tarefa*",
    `*Tarefa:* ${show(t.task)}`,
    `*Cliente:* ${show(t.customer)}`,
    `*Processo:* ${show(t.process)}`,
    `*Prazo:* ${fmt(t.deadline)}`,
    `*Responsável:* ${show(t.responsible)}`,
    `*Observações:* ${show(t.comments)}`,
    "",
    "Verifique e execute conforme lançado.",
  ].join("\n");
}

/* export columns */
const exportColumns: ExportColumn[] = [
  { key: "task", label: "Tarefa" },
  { key: "customer", label: "Cliente" },
  { key: "process", label: "Nº Processo" },
  { key: "responsible", label: "Responsável" },
  { key: "status", label: "Status", format: (v, r) => {
    if (v === "completed") return "Concluída";
    if (r.deadline && isPast(r.deadline)) return "Atrasada";
    return "Pendente";
  }},
  { key: "deadline", label: "Prazo", format: (v) => v ? format(v, "dd/MM/yyyy") : "—" },
  { key: "comments", label: "Observações" },
];

/* ── hook: tarefas internas da Intranet ── */
function useTarefasInternas() {
  return useQuery({
    queryKey: ["tarefas-internas-lista"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tarefas_processuais" as any)
        .select("id, titulo, descricao, responsavel_id, status, prazo, created_at")
        .limit(2000);
      if (error) { console.error("[Tarefas] internas:", error.message); return []; }
      return (data || []) as any[];
    },
    staleTime: 1000 * 60 * 5,
  });
}

/* ── main component ── */
export default function JuridicoTarefas() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { profile } = useProfile();
  const [tab, setTab] = useState("minhas");
  const [tipoLista, setTipoLista] = useState<"tarefa" | "comentario" | "alerta" | "todos">("tarefa");
  const [relatorioOpen, setRelatorioOpen] = useState(false);
  const [scopeMine, setScopeMine] = useState(true); // user comum sempre true
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_PADRAO);
  const [resps, setResps] = useState<number[]>([]);
  const setF = (patch: Partial<Filtros>) => { setFiltros((f) => ({ ...f, ...patch })); setPage(0); };
  const [page, setPage] = useState(0);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [bulkSending, setBulkSending] = useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastConfirmOpen, setBroadcastConfirmOpen] = useState(false);
  const [broadcastProgress, setBroadcastProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [scheduleTask, setScheduleTask] = useState<Task | null>(null);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("09:00");
  const [scheduleMsg, setScheduleMsg] = useState("");
  const [editColab, setEditColab] = useState<{ id: string; nome: string; whatsapp: string } | null>(null);
  const [sendResults, setSendResults] = useState<SendResult[] | null>(null);
  const [resultDetail, setResultDetail] = useState<SendResult | null>(null);

  // Weekly report state
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [reportGroupId, setReportGroupId] = useState("");
  const [reportGroupName, setReportGroupName] = useState("");
  const [reportEnabled, setReportEnabled] = useState(false);
  const [reportConfigId, setReportConfigId] = useState<string | null>(null);
  const [sendingReport, setSendingReport] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [previewColabId, setPreviewColabId] = useState<string>("");

  const [autoEnabled, setAutoEnabled] = useState(false);
  const [sendTime, setSendTime] = useState("09:00");
  const [reprocessando, setReprocessando] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const { data: colaboradores = [] } = useColaboradoresAdvbox();
  const updateColab = useUpdateColaborador();
  const syncColab = useSyncColaboradoresAdvbox();

  // Fonte única: o mesmo cache (todas as linhas) alimenta Minhas Tarefas, Painel, Comentários e esta lista.
  const dados = useTarefasDados();
  const { data: cachedData = [], isLoading } = useTarefasCache();
  const { data: internasData = [] } = useTarefasInternas();

  // Load existing report config
  useEffect(() => {
    if (!user?.id) return;
    supabase
      .from("weekly_task_report_config" as any)
      .select("*")
      .eq("user_id", user.id)
      .limit(1)
      .then(({ data }) => {
        if (data && data.length > 0) {
          const cfg = data[0] as any;
          setReportConfigId(cfg.id);
          setReportGroupId(cfg.group_id || "");
          setReportGroupName(cfg.group_name || "");
          setReportEnabled(cfg.enabled ?? false);
          setAutoEnabled(cfg.auto_enabled ?? cfg.enabled ?? false);
          setSendTime((cfg.send_time || "09:00").slice(0, 5));
        }
      });
  }, [user?.id]);

  /* parse cached rows into Task objects */
  const allTasks = useMemo<Task[]>(() =>
    cachedData.map((item: any) => ({
      id: item.id,
      advboxTaskId: txt(item.advbox_task_id),
      task: txt(item.task),
      comments: txt(item.comments),
      customer: txt(item.customers_display),
      process: txt(item.process_number),
      responsible: txt(item.responsible),
      responsibleIds: Array.isArray(item.responsible_user_ids) ? item.responsible_user_ids.map(Number).filter(Boolean) : [],
      author: txt(item.author),
      local: txt(item.local),
      created: toDate(item.created_at_advbox),
      start: toDate(item.start),
      deadline: toDate(item.date_deadline),
      status: txt(item.status),
      origem: "advbox" as const,
      bruta: item as TarefaPainel,
    })),
  [cachedData]);

  /* colaboradores válidos = ativos na Intranet E ativos no ADVBox */
  const activeColabs = useMemo(() =>
    colaboradores.filter(isColaboradorValido).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")),
  [colaboradores]);

  const colabPorAdvId = useMemo(
    () => new Map(activeColabs.map((c) => [Number(c.advbox_user_id), c])),
    [activeColabs],
  );
  const idsValidos = useMemo(() => new Set(colabPorAdvId.keys()), [colabPorAdvId]);

  /* helper: check if a task's responsible field contains a given collaborator name */
  const matchesColab = useCallback((taskResp: string, colabName: string) => {
    if (!colabName || !taskResp) return false;
    const cn = norm(colabName);
    return taskResp.split(",").some((part) => norm(part) === cn);
  }, []);

  /** Vínculo tarefa ↔ colaborador: preferência absoluta pelo ID do ADVBox. */
  const taskBelongsTo = useCallback((t: Task, c: any | null | undefined) => {
    if (!c) return false;
    if (t.responsibleIds.length > 0) return t.responsibleIds.includes(Number(c.advbox_user_id));
    return matchesColab(t.responsible, c.nome || "");
  }, [matchesColab]);

  /* somente tarefas de colaboradores válidos (ativos no ADVBox) */
  const nomesAtivos = useMemo(
    () => new Set(activeColabs.map((c) => norm(c.nome || "")).filter(Boolean)),
    [activeColabs],
  );
  const tarefasInternas = useMemo<Task[]>(() => internasData.map((r: any) => {
    const c = colaboradores.find((x) => x.intranet_user_id === r.responsavel_id);
    return {
      id: `int-${r.id}`, advboxTaskId: "", task: txt(r.titulo), comments: txt(r.descricao),
      customer: "", process: "", responsible: c?.nome || "", responsibleIds: c?.advbox_user_id ? [Number(c.advbox_user_id)] : [],
      author: "", local: "", created: toDate(r.created_at), start: null,
      deadline: r.prazo ? new Date(`${r.prazo}T12:00:00`) : null,
      status: r.status === "concluida" || r.status === "cancelada" ? "completed" : "pending",
      origem: "interna" as const,
      bruta: {
        id: `int-${r.id}`, task: txt(r.titulo), date_deadline: r.prazo || null,
        status: r.status === "concluida" || r.status === "cancelada" ? "completed" : "pending",
        responsible_user_ids: c?.advbox_user_id ? [Number(c.advbox_user_id)] : [],
      } as TarefaPainel,
    };
  }), [internasData, colaboradores]);

  const validTasks = useMemo(() => {
    if (colaboradores.length === 0) return [...allTasks, ...tarefasInternas]; // ainda sem sincronização
    return [...tarefasInternas, ...allTasks.filter((t) => {
      if (t.responsibleIds.length > 0) return t.responsibleIds.some((id) => idsValidos.has(id));
      if (!t.responsible) return false;
      return t.responsible.split(/[,;/]+/).some((part) => nomesAtivos.has(norm(part)));
    })];
  }, [allTasks, tarefasInternas, nomesAtivos, idsValidos, colaboradores.length]);


  /* identify user's own collaborator record (Intranet ↔ ADVBOX) */
  const myColab = useMemo(() => {
    if (!user) return null;
    const email = norm(user.email || "");
    const fullName = norm(profile?.full_name || "");
    const phoneDigits = (profile?.phone || "").replace(/\D/g, "");
    const cpf = (profile?.cpf || "").replace(/\D/g, "");
    return colaboradores.find((c) => c.intranet_user_id === user.id)
      || colaboradores.find((c) => email && norm(c.email || "") === email)
      || colaboradores.find((c) => cpf && (c.cpf || "").replace(/\D/g, "") === cpf)
      || colaboradores.find((c) => phoneDigits.length >= 10 && c.whatsapp && c.whatsapp.replace(/\D/g, "").endsWith(phoneDigits.slice(-10)))
      || colaboradores.find((c) => fullName && c.nome && norm(c.nome) === fullName)
      || null;
  }, [user, profile, colaboradores]);

  const effectiveScopeMine = isAdmin ? scopeMine : true;
  const myName = myColab?.nome || profile?.full_name || "";

  /* escopo (minhas / responsáveis escolhidos) */
  const escopo = useMemo(() => validTasks.filter((t) => {
    // Tipo do registro: por padrão só tarefas reais (comentários e alertas do ADVBox ficam fora).
    if (tipoLista !== "todos" && categoriaDe(t.bruta) !== tipoLista) return false;
    if (effectiveScopeMine) return myColab ? taskBelongsTo(t, myColab) : !!(myName && matchesColab(t.responsible, myName));
    if (resps.length > 0) return resps.some((id) => taskBelongsTo(t, colabPorAdvId.get(id)));
    return true;
  }).map((t) => {
    // Em "minhas": o que EU já concluí conta como concluído, mesmo que outro responsável ainda não.
    if (!effectiveScopeMine || !myColab?.advbox_user_id || t.status === "completed") return t;
    const v = visaoDe(t.bruta, myColab as any);
    return v.status === "completed" ? { ...t, status: "completed", bruta: v } : t;
  }), [validTasks, effectiveScopeMine, myColab, myName, resps, taskBelongsTo, matchesColab, colabPorAdvId, tipoLista]);

  /* filter */
  const filtered = useMemo(() =>
    aplicarFiltros(escopo, filtros)
      .sort((a, b) => (b.created?.getTime() ?? b.start?.getTime() ?? 0) - (a.created?.getTime() ?? a.start?.getTime() ?? 0)),
  [escopo, filtros]);

  /* pagination */
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  /* indicadores: seguem todos os filtros, exceto data e status (que os próprios cartões escolhem) */
  const ind = useMemo(() => {
    const base = aplicarFiltros(escopo, filtros, new Date(), { data: true, status: true });
    // mesma conta do Painel e de Minhas Tarefas
    return { total: contarIndicadores(base).total, ...contarBlocos(base.map((t) => t.bruta), dados.hoje) };
  }, [escopo, filtros, dados.hoje]);
  const total = ind.total;
  const p3Lista = intervaloProximos3(dados.hoje);
  const nAtivos = filtrosAtivos(filtros, effectiveScopeMine ? 0 : resps.length);
  const limparFiltros = () => { setFiltros(FILTROS_PADRAO); setResps([]); setPage(0); };
  const opcoesResp = useMemo(() => activeColabs.filter((c) => c.advbox_user_id && c.nome).map((c) => ({ id: Number(c.advbox_user_id), nome: c.nome as string })), [activeColabs]);

  /* sync via edge function */
  const syncFromAdvbox = useCallback(async () => {
    setSyncing(true);
    try {
      // 1) colaboradores (vínculo Intranet ↔ ADVBox, telefones, inativos)
      try {
        await syncColab.mutateAsync();
      } catch (e) {
        console.error("[Tarefas] sync colaboradores:", e);
      }
      // 2) tarefas
      const { data, error } = await supabase.functions.invoke("advbox-sync-history");
      if (error) {
        const ctxStatus = (error as any)?.context?.status;
        const ctxBody = await (error as any)?.context?.text?.().catch(() => null);
        throw new Error(`[${ctxStatus ?? "?"}] ${error.message}${ctxBody ? ` — ${ctxBody}` : ""}`);
      }
      await qc.invalidateQueries({ queryKey: ["advbox-cached-tasks"] });
      qc.invalidateQueries({ queryKey: ["advbox-tarefas-ultima-sync"] });
      const d: any = data || {};
      if (d.skipped) { toast.info("Já existe uma sincronização em andamento — os dados atualizam em instantes."); return; }
      const parts: string[] = [];
      if (d.users_found !== undefined) parts.push(`${d.users_found} usuários`);
      if (d.users_linked !== undefined) parts.push(`${d.users_linked} vinculados`);
      if (d.phones_found !== undefined) parts.push(`${d.phones_found} telefones`);
      if (d.tasks_found !== undefined) parts.push(`${d.tasks_found} tarefas`);
      if (d.tasks_linked !== undefined) parts.push(`${d.tasks_linked} vinculadas`);
      if (d.tasks_ignored !== undefined) parts.push(`${d.tasks_ignored} ignoradas`);
      if (d.tasks_completed) parts.push(`${d.tasks_completed} fechadas no ADVBOX`);
      if (d.completa === false) parts.push(d.erro ? `coleta parcial: ${d.erro}` : "coleta parcial");
      if (d.errors !== undefined) parts.push(`${d.errors} erros`);
      toast.success(parts.length ? `Sincronização: ${parts.join(" · ")}` : "Sincronização concluída");
    } catch (e: any) {
      console.error("[Tarefas] sync error:", e);
      qc.invalidateQueries({ queryKey: ["advbox-tarefas-ultima-sync"] });
      toast.error(e.message || "Erro na sincronização");
    } finally {
      setSyncing(false);
    }
  }, [qc, syncColab]);

  const toggle = (id: string) => setCheckedIds((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  /** Resolve o colaborador VÁLIDO do responsável da tarefa (nome exato → primeiro+último nome). */
  const findColab = (name: string) => {
    const n = norm(name);
    if (!n) return null;
    const exact = activeColabs.find((c) => norm(c.nome || "") === n);
    if (exact) return exact;
    const key = (v: string) => {
      const parts = norm(v).split(" ").filter((p) => p.length > 2);
      return parts.length ? `${parts[0]}|${parts[parts.length - 1]}` : "";
    };
    const k = key(name);
    if (!k) return null;
    return activeColabs.find((c) => key(c.nome || "") === k) || null;
  };

  /** Colaborador da tarefa: ID ADVBox primeiro, texto do responsável como último recurso. */
  const findColabForTask = (t: Task) => {
    for (const id of t.responsibleIds) {
      const c = colabPorAdvId.get(id);
      if (c) return c;
    }
    return findColab(t.responsible);
  };

  const buildResult = (t: Task, c: any, status: SendResult["status"], extra: Partial<SendResult> = {}): SendResult => ({
    task: t.task || "—",
    process: t.process || "—",
    customer: t.customer || "—",
    responsible: t.responsible || "—",
    colabName: c?.nome || (status === "sem_colab" ? "Não encontrado" : "—"),
    phone: c?.whatsapp || "—",
    status,
    statusLabel: ({
      enviado: "Enviado",
      erro: "Falhou",
      ignorado_dup: "Já enviado hoje",
      sem_colab: "Sem vínculo ADVBOX",
      sem_whatsapp: "WhatsApp não cadastrado",
      telefone_invalido: "Telefone inválido",
    } as Record<SendResult["status"], string>)[status],
    at: new Date().toISOString(),
    ...extra,
  });

  const persistEnvio = async (postId: number, c: any, mensagem: string, r: Awaited<ReturnType<typeof sendWppRaw>> | null, status: "enviado" | "erro", errorOverride?: string) => {
    if (!postId) return;
    await supabase.from("tarefas_whatsapp_envios" as any).insert({
      advbox_post_id: postId,
      colaborador_id: c?.id || null,
      numero_whatsapp: c?.whatsapp || r?.payload?.phone || null,
      mensagem,
      status_envio: status,
      retorno_api: r ? { status: r.status, statusText: r.statusText, body: r.body, payload: r.payload } : null,
      erro_envio: status === "erro" ? (errorOverride || r?.errorMessage || "Erro desconhecido") : null,
      enviado_por: user?.id || null,
    } as any);
  };

  const send = async (t: Task) => {
    const c = findColabForTask(t);
    if (!c) {
      const r = buildResult(t, null, "sem_colab", { errorMessage: `Responsável "${t.responsible}" não vinculado a um colaborador ADVBOX.` });
      setSendResults([r]); toast.error(r.errorMessage!); return;
    }
    const phoneCheck = validatePhone(c.whatsapp);
    if (!c.whatsapp) {
      const r = buildResult(t, c, "sem_whatsapp", { errorMessage: `${c.nome} não possui WhatsApp cadastrado.` });
      setSendResults([r]); toast.error(r.errorMessage!); return;
    }
    if (!phoneCheck.ok) {
      const r = buildResult(t, c, "telefone_invalido", { errorMessage: phoneCheck.reason });
      setSendResults([r]); toast.error(`Telefone inválido (${c.nome}): ${phoneCheck.reason}`); return;
    }
    if (!isAdmin && (myColab || myName) && !(myColab ? taskBelongsTo(t, myColab) : matchesColab(t.responsible, myName))) {
      toast.error("Você só pode enviar lembretes das suas próprias tarefas");
      return;
    }
    const postId = parseInt(t.advboxTaskId || "0", 10);
    if (postId) {
      const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
      const { data: dup } = await supabase
        .from("tarefas_whatsapp_envios" as any)
        .select("id").eq("advbox_post_id", postId).eq("colaborador_id", c.id)
        .gte("sent_at", todayStart.toISOString()).limit(1);
      if (dup && dup.length > 0) {
        const r = buildResult(t, c, "ignorado_dup", { errorMessage: "Já enviado hoje (deduplicação diária)." });
        setSendResults([r]); toast.info(r.errorMessage!); return;
      }
    }
    setSendingId(t.id);
    const mensagem = buildMsg(t);
    const r = await sendWppRaw(phoneCheck.normalized, mensagem);
    const result = buildResult(t, c, r.ok ? "enviado" : "erro", {
      httpStatus: r.status, httpStatusText: r.statusText, errorMessage: r.errorMessage || undefined,
      payload: r.payload, response: r.body,
    });
    setSendResults([result]);
    await persistEnvio(postId, c, mensagem, r, r.ok ? "enviado" : "erro");
    if (r.ok) toast.success(`Enviado para ${c.nome}`);
    else toast.error(`Falha [${r.status} ${r.statusText}]: ${r.errorMessage}`);
    setSendingId(null);
  };

  const bulkSend = async () => {
    if (!isAdmin) { toast.error("Apenas administradores"); return; }
    setBulkConfirmOpen(false);
    setBulkSending(true);
    const results: SendResult[] = [];
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);

    // Pre-validation pass
    type Pending = { t: Task; c: any };
    const pending: Pending[] = [];
    for (const t of filtered) {
      const c = findColabForTask(t);
      if (!c) { results.push(buildResult(t, null, "sem_colab", { errorMessage: `Responsável "${t.responsible}" não vinculado a colaborador ADVBOX.` })); continue; }
      if (!c.whatsapp) { results.push(buildResult(t, c, "sem_whatsapp", { errorMessage: `${c.nome} não possui WhatsApp cadastrado.` })); continue; }
      const v = validatePhone(c.whatsapp);
      if (!v.ok) { results.push(buildResult(t, c, "telefone_invalido", { errorMessage: v.reason })); continue; }
      pending.push({ t, c });
    }

    for (const { t, c } of pending) {
      const postId = parseInt(t.advboxTaskId || "0", 10);
      if (postId) {
        const { data: dup } = await supabase
          .from("tarefas_whatsapp_envios" as any)
          .select("id").eq("advbox_post_id", postId).eq("colaborador_id", c.id)
          .gte("sent_at", todayStart.toISOString()).limit(1);
        if (dup && dup.length > 0) {
          results.push(buildResult(t, c, "ignorado_dup", { errorMessage: "Já enviado hoje (deduplicação diária)." }));
          continue;
        }
      }
      const mensagem = buildMsg(t);
      const r = await sendWppRaw(validatePhone(c.whatsapp).normalized, mensagem);
      results.push(buildResult(t, c, r.ok ? "enviado" : "erro", {
        httpStatus: r.status, httpStatusText: r.statusText, errorMessage: r.errorMessage || undefined,
        payload: r.payload, response: r.body,
      }));
      await persistEnvio(postId, c, mensagem, r, r.ok ? "enviado" : "erro");
      await new Promise((res) => setTimeout(res, 400));
    }

    setBulkSending(false);
    setSendResults(results);
    const ok = results.filter((r) => r.status === "enviado").length;
    const fail = results.filter((r) => ["erro", "telefone_invalido"].includes(r.status)).length;
    const sem = results.filter((r) => ["sem_colab", "sem_whatsapp"].includes(r.status)).length;
    const dup = results.filter((r) => r.status === "ignorado_dup").length;
    if (fail + sem > 0) toast.error(`Concluído com falhas: ${ok} ok · ${fail} falha · ${sem} sem WhatsApp/vínculo · ${dup} dup`);
    else toast.success(`Concluído: ${ok} enviadas · ${dup} já enviadas hoje`);
  };

  /** Admin-only: for every active collaborator with a valid WhatsApp,
   *  sends ONE consolidated message listing THEIR own pending tasks.
   *  Logs one envio row per task (for audit/dedup). */
  const broadcastToAllColabs = async () => {
    if (!isAdmin) { toast.error("Apenas administradores"); return; }
    setBroadcastConfirmOpen(false);
    setBroadcastSending(true);
    const results: SendResult[] = [];
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);

    // Build target list: active colabs WITH valid whatsapp
    const targets = activeColabs
      .map((c) => {
        const v = validatePhone(c.whatsapp);
        const myTasks = validTasks.filter((t) => t.status === "pending" && taskBelongsTo(t, c));
        return { c, v, myTasks };
      });

    // Audit rows for colabs we'll skip
    for (const { c, v, myTasks } of targets) {
      if (!c.whatsapp) {
        results.push({
          task: "—", process: "—", customer: "—",
          responsible: c.nome || "—", colabName: c.nome || "—",
          phone: "—", status: "sem_whatsapp", statusLabel: "WhatsApp não cadastrado",
          errorMessage: `${c.nome} não possui WhatsApp cadastrado.`,
          at: new Date().toISOString(),
        });
        continue;
      }
      if (!v.ok) {
        results.push({
          task: "—", process: "—", customer: "—",
          responsible: c.nome || "—", colabName: c.nome || "—",
          phone: c.whatsapp, status: "telefone_invalido", statusLabel: "Telefone inválido",
          errorMessage: v.reason, at: new Date().toISOString(),
        });
        continue;
      }
      if (myTasks.length === 0) continue; // nothing to send, no log noise
    }

    const sendable = targets.filter(({ c, v, myTasks }) => c.whatsapp && v.ok && myTasks.length > 0);
    setBroadcastProgress({ done: 0, total: sendable.length, current: "" });

    let idx = 0;
    for (const { c, myTasks } of sendable) {
      idx++;
      setBroadcastProgress({ done: idx, total: sendable.length, current: c.nome || "" });

      // dedup per task (today)
      const postIds = myTasks
        .map((t) => parseInt(t.advboxTaskId || "0", 10))
        .filter((n) => n > 0);
      let dupPostIds = new Set<number>();
      if (postIds.length > 0) {
        const { data: dup } = await supabase
          .from("tarefas_whatsapp_envios" as any)
          .select("advbox_post_id")
          .eq("colaborador_id", c.id)
          .in("advbox_post_id", postIds)
          .gte("sent_at", todayStart.toISOString());
        dupPostIds = new Set(((dup || []) as any[]).map((d) => Number(d.advbox_post_id)));
      }
      const toSend = myTasks.filter((t) => {
        const pid = parseInt(t.advboxTaskId || "0", 10);
        return !pid || !dupPostIds.has(pid);
      });

      // Log skipped (dup) tasks
      for (const t of myTasks) {
        const pid = parseInt(t.advboxTaskId || "0", 10);
        if (pid && dupPostIds.has(pid)) {
          results.push(buildResult(t, c, "ignorado_dup", { errorMessage: "Já enviado hoje (deduplicação diária)." }));
        }
      }

      if (toSend.length === 0) continue;

      // Relatório operacional (fila de trabalho priorizada)
      const mensagem = montarMensagemColaborador(c.nome || "", toSend);


      const r = await sendWppRaw(validatePhone(c.whatsapp).normalized, mensagem);
      const baseExtra = {
        httpStatus: r.status, httpStatusText: r.statusText,
        errorMessage: r.errorMessage || undefined,
        payload: r.payload, response: r.body,
      };
      for (const t of toSend) {
        results.push(buildResult(t, c, r.ok ? "enviado" : "erro", baseExtra));
        const pid = parseInt(t.advboxTaskId || "0", 10);
        await persistEnvio(pid, c, mensagem, r, r.ok ? "enviado" : "erro");
      }
      await new Promise((res) => setTimeout(res, 600));
    }

    setBroadcastSending(false);
    setBroadcastProgress(null);
    setSendResults(results);
    const ok = results.filter((r) => r.status === "enviado").length;
    const fail = results.filter((r) => ["erro", "telefone_invalido"].includes(r.status)).length;
    const sem = results.filter((r) => r.status === "sem_whatsapp").length;
    const dup = results.filter((r) => r.status === "ignorado_dup").length;
    if (fail + sem > 0) toast.error(`Broadcast concluído com falhas: ${ok} ok · ${fail} falha · ${sem} sem WhatsApp · ${dup} dup`);
    else toast.success(`Broadcast concluído: ${ok} tarefa(s) enviada(s) · ${dup} já enviadas hoje`);
  };





  const schedule = async () => {
    if (!scheduleTask || !scheduleDate || !scheduleTime) { toast.error("Preencha data e hora"); return; }
    const c = findColabForTask(scheduleTask);
    if (!c?.whatsapp) { toast.error(`WhatsApp não cadastrado para ${scheduleTask.responsible}`); return; }
    try {
      const { error } = await supabase.from("whatsapp_scheduled_messages" as any).insert({
        phone: c.whatsapp, content: scheduleMsg.trim() || buildMsg(scheduleTask),
        scheduled_at: new Date(`${scheduleDate}T${scheduleTime}:00`).toISOString(),
        status: "pending", contact_name: c.nome,
      } as any);
      if (error) throw error;
      toast.success("Agendado com sucesso");
      setScheduleTask(null); setScheduleDate(""); setScheduleTime("09:00"); setScheduleMsg("");
    } catch (e: any) { toast.error(e.message || "Erro"); }
  };

  /** Refaz o cruzamento Intranet ↔ ADVBox e regrava os IDs nas tarefas. */
  const reprocessarVinculos = async () => {
    setReprocessando(true);
    try {
      const { data, error } = await supabase.functions.invoke("tarefas-colaboradores-sync", { body: { reprocessar: true } });
      if (error) throw error;
      await supabase.functions.invoke("tarefas-responsaveis-vincular", { body: {} });
      await qc.invalidateQueries({ queryKey: ["colaboradores-advbox"] });
      await qc.invalidateQueries({ queryKey: ["advbox-cached-tasks"] });
      const d: any = data || {};
      toast.success(`Vínculos reprocessados: ${d.visiveis ?? "?"} colaborador(es) sincronizado(s)`);
    } catch (e: any) {
      toast.error(e.message || "Erro ao reprocessar vínculos");
    } finally {
      setReprocessando(false);
    }
  };

  /* weekly report helpers */
  const fetchGroups = async () => {
    setLoadingGroups(true);
    try {
      // Grupos do WhatsApp Comercial (mesma instância usada no envio do relatório)
      const { data, error } = await supabase.functions.invoke("zapi-list-groups", { body: { sector: "comercial" } });
      if (error) {
        const body = await (error as any)?.context?.text?.().catch(() => null);
        let msg = error.message;
        try { msg = JSON.parse(body || "").error || msg; } catch { /* ignore */ }
        throw new Error(msg);
      }
      const lista = ((data as any)?.groups ?? []).map((g: any) => ({ id: g.group_id, phone: g.group_id, name: g.group_name || g.group_id }));
      setGroups(lista);
      if ((data as any)?.connected === false) toast.warning("WhatsApp Comercial desconectado — conecte pelo QR Code.");
      else if (lista.length === 0) toast.info("Nenhum grupo encontrado no WhatsApp Comercial");
    } catch (e: any) {
      toast.error(e.message || "Erro ao buscar grupos");
    } finally {
      setLoadingGroups(false);
    }
  };

  const saveReportConfig = async () => {
    if (!user?.id) return;
    if (!reportGroupId) { toast.error("Selecione um grupo"); return; }
    setSavingConfig(true);
    try {
      if (reportConfigId) {
        const { error } = await supabase.from("weekly_task_report_config" as any)
          .update({ group_id: reportGroupId, group_name: reportGroupName, enabled: reportEnabled, auto_enabled: autoEnabled, send_time: sendTime, frequency: "daily", timezone: "America/Fortaleza" } as any)
          .eq("id", reportConfigId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("weekly_task_report_config" as any)
          .insert({ user_id: user.id, group_id: reportGroupId, group_name: reportGroupName, enabled: reportEnabled, auto_enabled: autoEnabled, send_time: sendTime, frequency: "daily", timezone: "America/Fortaleza" } as any)
          .select()
          .single();
        if (error) throw error;
        if (data) setReportConfigId((data as any).id);
      }
      toast.success("Configuração salva!");
    } catch (e: any) {
      toast.error(e.message || "Erro ao salvar");
    } finally {
      setSavingConfig(false);
    }
  };

  // Report logs
  const [reportLogs, setReportLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const fetchReportLogs = async () => {
    setLoadingLogs(true);
    try {
      const { data } = await supabase
        .from("weekly_report_logs" as any)
        .select("*")
        .order("sent_at", { ascending: false })
        .limit(20);
      setReportLogs(data || []);
    } catch { /* ignore */ }
    finally { setLoadingLogs(false); }
  };

  useEffect(() => { if (tab === "config") fetchReportLogs(); }, [tab]);

  const gerarPreview = async () => {
    setPreviewLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-weekly-task-report", {
        body: { preview: true },
      });
      if (error) throw error;
      setPreviewData(data as any);
      setPreviewOpen(true);
    } catch (e: any) {
      toast.error(e.message || "Erro ao gerar preview");
    } finally {
      setPreviewLoading(false);
    }
  };

  const sendReportNow = async () => {

    setSendingReport(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-weekly-task-report", {
        body: reportGroupId
          ? { manual: true, groupId: reportGroupId, groupName: reportGroupName }
          : { manual: true },
      });
      if (error) throw error;
      const res = data as any;
      if (res?.sent > 0) {
        toast.success(`Relatório enviado! ${res.total_overdue} atrasadas, ${res.total_upcoming} a cumprir`);
      } else if (res?.failed > 0) {
        toast.error("Falha ao enviar relatório. Verifique os logs.");
      } else {
        toast.info("Nenhuma tarefa para reportar.");
      }
      fetchReportLogs();
    } catch (e: any) {
      toast.error(e.message || "Erro ao enviar");
    } finally {
      setSendingReport(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="flex items-center gap-2 text-xl font-bold text-foreground">
          <CheckSquare className="h-5 w-5 text-primary" /> Tarefas
        </h1>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button
              variant="default"
              size="sm"
              onClick={() => setBroadcastConfirmOpen(true)}
              disabled={broadcastSending || bulkSending || activeColabs.length === 0}
              title="Envia para cada colaborador (com WhatsApp cadastrado) uma mensagem consolidada com as tarefas dele"
            >
              {broadcastSending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Users className="mr-1.5 h-3.5 w-3.5" />}
              Enviar para colaboradores
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Mais ações">
                {previewLoading || bulkSending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <MoreHorizontal className="mr-1.5 h-3.5 w-3.5" />}
                Mais
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem disabled={filtered.length === 0} onClick={() => exportToCSV(filtered, exportColumns, "tarefas")}>
                <Download className="mr-2 h-3.5 w-3.5" /> Exportar Excel (lista filtrada)
              </DropdownMenuItem>
              <DropdownMenuItem disabled={filtered.length === 0} onClick={() => exportToPDF(filtered, exportColumns, "Relatório de Tarefas")}>
                <Printer className="mr-2 h-3.5 w-3.5" /> Exportar PDF (lista filtrada)
              </DropdownMenuItem>
              {isAdmin && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={previewLoading} onClick={gerarPreview}>
                    <ListFilter className="mr-2 h-3.5 w-3.5" /> Pré-visualizar relatório
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setRelatorioOpen(true)}>
                    <MessageSquare className="mr-2 h-3.5 w-3.5" /> Enviar relatório para o grupo
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={bulkSending || broadcastSending || filtered.length === 0} onClick={() => setBulkConfirmOpen(true)}>
                    <Send className="mr-2 h-3.5 w-3.5" /> Enviar manualmente (1 por tarefa filtrada)
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {isAdmin && <RelatorioTarefasDialog open={relatorioOpen} onOpenChange={setRelatorioOpen} />}
        </div>
      </div>

      {/* status da coleta do ADVBox + Sincronizar agora */}
      <StatusSincronizacao sincronizando={syncing} onSincronizar={syncFromAdvbox} />

      {/* Preview do relatório inteligente */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Preview do relatório de prioridades</DialogTitle>
            <DialogDescription>
              {previewData
                ? `${previewData.tarefas_consideradas} tarefas consideradas · 🔴 ${previewData.totais?.critica ?? 0} · 🟠 ${previewData.totais?.alta ?? 0} · 🟡 ${previewData.totais?.normal ?? 0} · ⚪ ${previewData.totais?.acompanhamento ?? 0} · 🗂️ ${previewData.totais?.revisao ?? 0}`
                : "Nada gerado ainda."}
            </DialogDescription>
          </DialogHeader>
          <Tabs defaultValue="grupo">
            <TabsList>
              <TabsTrigger value="grupo">Grupo (executivo)</TabsTrigger>
              <TabsTrigger value="colab">Colaborador (PV)</TabsTrigger>
            </TabsList>
            <TabsContent value="grupo">
              <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">
                {previewData?.grupo || "—"}
              </pre>
            </TabsContent>
            <TabsContent value="colab" className="space-y-2">
              <Select
                value={previewColabId || String(previewData?.individuais?.[0]?.advbox_user_id || "")}
                onValueChange={setPreviewColabId}
              >
                <SelectTrigger className="w-72"><SelectValue placeholder="Colaborador" /></SelectTrigger>
                <SelectContent>
                  {(previewData?.individuais || []).map((i: any) => (
                    <SelectItem key={i.advbox_user_id} value={String(i.advbox_user_id)}>
                      {i.nome} ({i.total})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">
                {(previewData?.individuais || []).find(
                  (i: any) => String(i.advbox_user_id) === (previewColabId || String(previewData?.individuais?.[0]?.advbox_user_id || "")),
                )?.mensagem || "—"}
              </pre>
            </TabsContent>
          </Tabs>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk send confirm dialog */}

      <Dialog open={bulkConfirmOpen} onOpenChange={setBulkConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar tarefas manualmente</DialogTitle>
            <DialogDescription>
              Será enviada uma mensagem de WhatsApp para cada colaborador responsável pelas <b>{filtered.length}</b> tarefa(s) atualmente filtradas.
              Tarefas já enviadas hoje para o mesmo colaborador serão ignoradas (deduplicação diária).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkConfirmOpen(false)}>Cancelar</Button>
            <Button onClick={bulkSend} disabled={bulkSending}>
              {bulkSending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
              Confirmar envio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Broadcast — send each colaborador their own tasks */}
      <Dialog open={broadcastConfirmOpen} onOpenChange={setBroadcastConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar tarefas para todos os colaboradores</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  Cada colaborador <b>ativo e com WhatsApp válido</b> receberá uma única
                  mensagem com a lista <b>das suas próprias tarefas pendentes</b>.
                </p>
                <ul className="text-xs text-muted-foreground list-disc pl-5 space-y-0.5">
                  <li>Colaboradores ativos: <b>{activeColabs.length}</b></li>
                  <li>Com WhatsApp válido: <b>{activeColabs.filter((c) => validatePhone(c.whatsapp).ok).length}</b></li>
                  <li>Sem WhatsApp: <b>{activeColabs.filter((c) => !c.whatsapp).length}</b></li>
                  <li>Tarefas pendentes consideradas: <b>{allTasks.filter((t) => t.status === "pending").length}</b></li>
                </ul>
                <p className="text-xs text-muted-foreground">
                  Tarefas já enviadas hoje para o mesmo colaborador serão ignoradas (deduplicação diária).
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBroadcastConfirmOpen(false)}>Cancelar</Button>
            <Button onClick={broadcastToAllColabs} disabled={broadcastSending}>
              {broadcastSending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Users className="mr-1.5 h-3.5 w-3.5" />}
              Confirmar envio para todos
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {broadcastSending && broadcastProgress && (
        <div className="rounded-lg border border-border bg-card p-3 flex items-center gap-3">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <div className="text-sm">
            Enviando para colaboradores… <b>{broadcastProgress.done}</b> de <b>{broadcastProgress.total}</b>
            {broadcastProgress.current && <> — atual: <b>{broadcastProgress.current}</b></>}
          </div>
        </div>
      )}




      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-9">
          <TabsTrigger value="minhas" className="gap-1.5 text-xs"><UserRound className="h-3.5 w-3.5" />Minhas tarefas</TabsTrigger>
          <TabsTrigger value="painel" className="gap-1.5 text-xs"><BarChart3 className="h-3.5 w-3.5" />Painel{isAdmin ? " da gestão" : ""}</TabsTrigger>
          <TabsTrigger value="tarefas" className="gap-1.5 text-xs"><CheckSquare className="h-3.5 w-3.5" />Todas as tarefas</TabsTrigger>
          <TabsTrigger value="comentarios" className="gap-1.5 text-xs"><MessageSquareText className="h-3.5 w-3.5" />Comentários e menções</TabsTrigger>
          <TabsTrigger value="config" className="gap-1.5 text-xs"><Settings className="h-3.5 w-3.5" />Configurações</TabsTrigger>
        </TabsList>

        {/* ── MINHAS TAREFAS (padrão) ── */}
        <TabsContent value="minhas"><MinhasTarefas dados={dados} onVerComentarios={() => setTab("comentarios")} /></TabsContent>

        {/* ── PAINEL ── */}
        <TabsContent value="painel"><PainelTarefas dados={dados} /></TabsContent>

        {/* ── COMENTÁRIOS E MENÇÕES ── */}
        <TabsContent value="comentarios"><ComentariosMencoes dados={dados} /></TabsContent>

        {/* ── TAREFAS ── */}
        <TabsContent value="tarefas" className="space-y-4 mt-3">
          {/* scope toggle (admin only) + identidade */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
            <div className="flex items-center gap-2 text-sm">
              <UserCheck className="h-4 w-4 text-primary" />
              {isAdmin ? (
                <>
                  <Switch checked={scopeMine} onCheckedChange={(v) => { setScopeMine(v); setPage(0); }} />
                  <span className="text-foreground">
                    {scopeMine ? "Minhas tarefas" : "Todas as tarefas"}
                  </span>
                  {scopeMine && myName && <Badge variant="outline" className="text-[10px]">{myName}</Badge>}
                  {!scopeMine && <Badge variant="outline" className="text-[10px]">Admin</Badge>}
                </>
              ) : (
                <>
                  <span className="text-foreground font-medium">Minhas tarefas</span>
                  {myName ? <Badge variant="outline" className="text-[10px]">{myName}</Badge> : <Badge variant="destructive" className="text-[10px]">Sem vínculo ADVBOX</Badge>}
                </>
              )}
            </div>
            {!myColab && !isAdmin && (
              <span className="text-xs text-destructive">Seu usuário ainda não está vinculado a um colaborador ADVBOX. Peça ao admin.</span>
            )}
          </div>

          {/* indicadores — seguem os filtros; clicar escolhe o período/status */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <Metric label="Total" value={ind.total} icon={<CheckSquare className="h-4 w-4 text-primary" />} active={filtros.data === "all" && filtros.status === "all"} onClick={() => setF({ data: "all", status: "all" })} />
            <Metric label="Pendentes" value={ind.pendentes} icon={<Clock3 className="h-4 w-4 text-primary" />} active={filtros.status === "pending" && filtros.data === "all"} onClick={() => setF({ status: "pending", data: "all" })} />
            <Metric label="Atrasadas" value={ind.atrasadas} icon={<AlertTriangle className="h-4 w-4 text-destructive" />} active={filtros.data === "overdue"} onClick={() => setF({ data: "overdue", status: "all" })} />
            <Metric label="Hoje" value={ind.hoje} icon={<Calendar className="h-4 w-4 text-primary" />} active={filtros.data === "today"} onClick={() => setF({ data: "today", status: "pending" })} />
            <Metric label="Amanhã" value={ind.amanha} icon={<Calendar className="h-4 w-4 text-primary" />} active={filtros.data === "tomorrow"} onClick={() => setF({ data: "tomorrow", status: "pending" })} />
            <Metric label={`Próx. 3 dias (${fmtDiaCore(p3Lista.de).slice(0, 5)}–${fmtDiaCore(p3Lista.ate).slice(0, 5)})`} value={ind.proximos3} icon={<Timer className="h-4 w-4 text-primary" />} active={filtros.data === "next3"} onClick={() => setF({ data: "next3", status: "pending" })} />
            <Metric label="Sem prazo" value={ind.sem_prazo} icon={<ListFilter className="h-4 w-4 text-muted-foreground" />} active={filtros.data === "no_deadline"} onClick={() => setF({ data: "no_deadline", status: "pending" })} />
          </div>

          {/* barra de filtros */}
          <Card>
            <CardContent className="p-3 space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative sm:col-span-2 lg:col-span-2">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={filtros.busca} onChange={(e) => setF({ busca: e.target.value })} placeholder="Buscar em tudo (tarefa, cliente, processo, responsável)..." className="pl-8 h-9 text-sm" aria-label="Busca geral" />
                </div>
                <Input value={filtros.processo} onChange={(e) => setF({ processo: e.target.value })} placeholder="Nº do processo ou partes" className="h-9 text-sm" aria-label="Processo" />
                <Input value={filtros.cliente} onChange={(e) => setF({ cliente: e.target.value })} placeholder="Nome do cliente" className="h-9 text-sm" aria-label="Cliente" />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <Select value={filtros.data} onValueChange={(v) => setF({ data: v as Filtros["data"] })}>
                  <SelectTrigger className="h-9 text-sm" aria-label="Data"><Calendar className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" /><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Qualquer data</SelectItem>
                    <SelectItem value="today">Hoje</SelectItem>
                    <SelectItem value="tomorrow">Amanhã</SelectItem>
                    <SelectItem value="next3">Próximos 3 dias (depois de amanhã)</SelectItem>
                    <SelectItem value="next7">Próximos 7 dias</SelectItem>
                    <SelectItem value="overdue">Atrasadas</SelectItem>
                    <SelectItem value="no_deadline">Sem prazo</SelectItem>
                    <SelectItem value="custom">Período personalizado</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filtros.status} onValueChange={(v) => setF({ status: v as Filtros["status"] })}>
                  <SelectTrigger className="h-9 text-sm" aria-label="Status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os status</SelectItem>
                    <SelectItem value="pending">Pendentes</SelectItem>
                    <SelectItem value="completed">Concluídas</SelectItem>
                    <SelectItem value="overdue">Atrasadas</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filtros.origem} onValueChange={(v) => setF({ origem: v as Filtros["origem"] })}>
                  <SelectTrigger className="h-9 text-sm" aria-label="Origem"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as origens</SelectItem>
                    <SelectItem value="advbox">ADVBOX</SelectItem>
                    <SelectItem value="interna">Tarefas internas</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={tipoLista} onValueChange={(v) => { setTipoLista(v as typeof tipoLista); setPage(0); }}>
                  <SelectTrigger className="h-9 text-sm" aria-label="Tipo de registro"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tarefa">Só tarefas reais</SelectItem>
                    <SelectItem value="comentario">Comentários e menções</SelectItem>
                    <SelectItem value="alerta">Alertas de tarefa excluída (histórico)</SelectItem>
                    <SelectItem value="todos">Tudo o que veio do ADVBox</SelectItem>
                  </SelectContent>
                </Select>
                {isAdmin && !scopeMine ? (
                  <ResponsaveisMultiSelect opcoes={opcoesResp} valor={resps} onChange={(ids) => { setResps(ids); setPage(0); }} />
                ) : (
                  <div className="flex h-9 items-center rounded-md border border-dashed border-border px-3 text-xs text-muted-foreground">
                    <Users className="mr-1.5 h-3.5 w-3.5" />Responsável: {myName || "—"}
                  </div>
                )}
              </div>
              {filtros.data === "custom" && (
                <div className="flex flex-wrap items-center gap-2">
                  <Label className="text-xs text-muted-foreground">De</Label>
                  <Input type="date" value={filtros.de} onChange={(e) => setF({ de: e.target.value })} className="h-9 w-[160px] text-sm" aria-label="Data inicial" />
                  <Label className="text-xs text-muted-foreground">até</Label>
                  <Input type="date" value={filtros.ate} onChange={(e) => setF({ ate: e.target.value })} className="h-9 w-[160px] text-sm" aria-label="Data final" />
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{filtered.length} tarefa(s) encontrada(s){nAtivos > 0 ? ` · ${nAtivos} filtro(s) ativo(s)` : ""}</span>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={limparFiltros} disabled={nAtivos === 0}>
                  <X className="mr-1 h-3.5 w-3.5" />Limpar filtros
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* table */}
          {isLoading ? (
            <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : total === 0 && nAtivos === 0 ? (
            <Card>
              <CardContent className="py-12 text-center space-y-3">
                <p className="text-sm text-muted-foreground">Nenhuma tarefa encontrada para você.</p>
                <Button variant="outline" size="sm" onClick={syncFromAdvbox} disabled={syncing}>
                  {syncing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                  Sincronizar com ADVBOX
                </Button>
              </CardContent>
            </Card>
          ) : filtered.length === 0 ? (
            <Card><CardContent className="py-12 text-center space-y-2 text-sm text-muted-foreground">
              <p>Nenhuma tarefa com esses filtros</p>
              <Button variant="outline" size="sm" onClick={limparFiltros}>Limpar filtros</Button>
            </CardContent></Card>
          ) : (
            <>
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <Table className="min-w-[880px]">
                    <TableHeader>
                      <TableRow className="text-xs">
                        <TableHead className="w-10" />
                        <TableHead>Tarefa</TableHead>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Processo</TableHead>
                        <TableHead>Responsável</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="w-[100px] text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pageItems.map((t) => {
                        const dl = dlMeta(t.deadline);
                        const done = checkedIds.has(t.id);
                        const concluida = t.status === "completed";
                        const atrasada = estaAtrasada(t, new Date());
                        const diasAte = t.deadline ? differenceInCalendarDays(t.deadline, new Date()) : null;
                        const proxima = !concluida && diasAte !== null && diasAte >= 0 && diasAte <= 3;
                        return (
                          <TableRow key={t.id} className={`text-sm ${done ? "opacity-50" : ""} ${atrasada ? "bg-destructive/5 border-l-2 border-l-destructive" : proxima ? "bg-primary/5 border-l-2 border-l-primary" : ""}`}>
                            <TableCell><Checkbox checked={done} onCheckedChange={() => toggle(t.id)} aria-label="Marcar" /></TableCell>
                            <TableCell className="max-w-[280px]">
                              <p className={`font-medium text-foreground ${done || concluida ? "line-through" : ""}`}>{show(t.task)}</p>
                              {t.comments && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{t.comments}</p>}
                              {t.origem === "interna" && <Badge variant="outline" className="mt-1 text-[10px]">Interna</Badge>}
                            </TableCell>
                            <TableCell className="max-w-[200px] text-foreground">{show(t.customer)}</TableCell>
                            <TableCell className="whitespace-nowrap text-xs font-mono text-muted-foreground">{show(t.process)}</TableCell>
                            <TableCell className="max-w-[200px] text-foreground">{show(t.responsible)}</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1.5 whitespace-nowrap">
                                <span className="text-foreground">{fmtShort(t.deadline)}</span>
                                {!concluida && <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${dl.cls}`}>{dl.label}</Badge>}
                              </div>
                            </TableCell>
                            <TableCell>
                              {concluida ? <Badge variant="secondary" className="text-[10px]">Concluída</Badge>
                                : atrasada ? <Badge variant="destructive" className="text-[10px]">Atrasada</Badge>
                                : <Badge variant="outline" className="text-[10px]">Pendente</Badge>}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-0.5">
                                <Button variant="ghost" size="icon" className="h-7 w-7" title="Detalhes" onClick={() => setDetailTask(t)}><Eye className="h-3.5 w-3.5" /></Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7" title="Enviar WhatsApp" disabled={sendingId === t.id || concluida} onClick={() => send(t)}>
                                  {sendingId === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7" title="Agendar" disabled={concluida} onClick={() => { setScheduleTask(t); setScheduleMsg(buildMsg(t)); }}><Timer className="h-3.5 w-3.5" /></Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </Card>

              {/* pagination */}
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>{filtered.length} tarefas · Página {safePage + 1}/{totalPages}</span>
                <div className="flex gap-1">
                  <Button variant="outline" size="icon" className="h-8 w-8" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} aria-label="Página anterior"><ChevronLeft className="h-4 w-4" /></Button>
                  <Button variant="outline" size="icon" className="h-8 w-8" disabled={safePage >= totalPages - 1} onClick={() => setPage(safePage + 1)} aria-label="Próxima página"><ChevronRight className="h-4 w-4" /></Button>
                </div>
              </div>
            </>
          )}
        </TabsContent>

        {/* ── CONFIG ── */}
        <TabsContent value="config" className="mt-3 space-y-4">
          {isAdmin && <ConferenciaTarefas />}
          {isAdmin && <AssistenteIaConfig />}
          {isAdmin && <AvisosTarefasConfig colaboradores={colaboradores} />}
          {/* Diagnóstico de vínculo e dados */}
          <Card>
            <CardContent className="p-4 space-y-3">
              <div>
                <p className="font-semibold text-foreground flex items-center gap-2"><Activity className="h-4 w-4 text-primary" />Diagnóstico</p>
                <p className="text-xs text-muted-foreground mt-0.5">Vínculo Intranet ↔ ADVBOX, qualidade das tarefas e WhatsApp</p>
              </div>
              {(() => {
                const totalColabs = activeColabs.length;
                const comWhats = activeColabs.filter((c) => validatePhone(c.whatsapp).ok).length;
                const semWhats = totalColabs - comWhats;
                const comResp = allTasks.filter((t) => t.responsible).length;
                const semResp = allTasks.length - comResp;
                const comCliente = allTasks.filter((t) => t.customer).length;
                const semCliente = allTasks.length - comCliente;
                const comProc = allTasks.filter((t) => t.process).length;
                const semProc = allTasks.length - comProc;
                const items = [
                  { k: "Colaboradores ativos (Intranet + ADVBOX)", v: totalColabs },
                  { k: "WhatsApp cadastrado", v: comWhats, danger: false },
                  { k: "WhatsApp ausente", v: semWhats, danger: semWhats > 0 },
                  { k: "Seu vínculo ADVBOX", v: myColab ? (myColab.nome || "OK") : "Sem vínculo", danger: !myColab },
                  { k: "Tarefas sincronizadas", v: allTasks.length },
                  { k: "Tarefas com responsável", v: comResp },
                  { k: "Tarefas sem responsável", v: semResp, danger: semResp > 0 },
                  { k: "Tarefas com cliente", v: comCliente },
                  { k: "Tarefas sem cliente", v: semCliente, danger: semCliente > 0 },
                  { k: "Tarefas com processo", v: comProc },
                  { k: "Tarefas sem processo", v: semProc, danger: semProc > 0 },
                ];
                return (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {items.map((it) => (
                      <div key={it.k} className="rounded-md border border-border bg-muted/30 p-2.5">
                        <p className="text-[11px] text-muted-foreground">{it.k}</p>
                        <p className={`text-base font-semibold ${it.danger ? "text-destructive" : "text-foreground"}`}>{it.v}</p>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </CardContent>
          </Card>


          {/* Colaboradores */}
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-foreground flex items-center gap-2"><Users className="h-4 w-4 text-primary" />Colaboradores</p>
                  <p className="text-xs text-muted-foreground mt-0.5">WhatsApp para recebimento de tarefas</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={reprocessarVinculos} disabled={reprocessando}>
                    {reprocessando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Activity className="mr-1.5 h-3.5 w-3.5" />}Reprocessar vínculos
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => syncColab.mutate()} disabled={syncColab.isPending}>
                    {syncColab.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}Sincronizar
                  </Button>
                </div>
              </div>
              {activeColabs.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">Sincronize para carregar os colaboradores ativos na Intranet e no ADVBOX.</p>
              ) : (
                <>
                  <Table>
                    <TableHeader><TableRow className="text-xs">
                      <TableHead>Usuário Intranet</TableHead><TableHead>Usuário ADVBox</TableHead>
                      <TableHead>WhatsApp</TableHead><TableHead>Origem</TableHead>
                      <TableHead>Critério</TableHead><TableHead>Status</TableHead>
                      <TableHead>Alertas</TableHead><TableHead className="text-right">Ação</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {activeColabs.map((c) => (
                        <TableRow key={c.id} className="text-sm">
                          <TableCell className="font-medium">
                            {c.nome || "—"}
                            {c.email && <p className="text-[11px] text-muted-foreground">{c.email}</p>}
                          </TableCell>
                          <TableCell className="text-xs">
                            <span className="text-foreground">{c.nome || "—"}</span>
                            <p className="text-[11px] text-muted-foreground font-mono">ID {c.advbox_user_id}</p>
                          </TableCell>
                          <TableCell>{validatePhone(c.whatsapp).ok
                            ? <Badge variant="outline" className="gap-1 text-xs"><Phone className="h-3 w-3" />{validatePhone(c.whatsapp).normalized}</Badge>
                            : <span className="text-xs text-destructive">{validatePhone(c.whatsapp).reason}</span>}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{c.whatsapp_origem || "—"}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px] uppercase">{c.advbox_vinculo_origem || c.vinculo_origem || "—"}</Badge>
                          </TableCell>
                          <TableCell>
                            {c.intranet_user_id
                              ? <Badge variant="secondary" className="text-xs">Sincronizado</Badge>
                              : <Badge variant="destructive" className="text-xs">Conflito de vínculo</Badge>}
                          </TableCell>
                          <TableCell>{c.receber_alertas ? <Check className="h-3.5 w-3.5 text-primary" /> : <X className="h-3.5 w-3.5 text-muted-foreground" />}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {!c.intranet_user_id && (
                                <Button variant="outline" size="sm" className="h-7 text-xs" onClick={reprocessarVinculos} disabled={reprocessando}>
                                  Corrigir vínculo
                                </Button>
                              )}
                              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditColab({ id: c.id, nome: c.nome || "", whatsapp: c.whatsapp || "" })}>Editar</Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {colaboradores.length > activeColabs.length && (
                    <p className="text-xs text-muted-foreground">
                      {colaboradores.length - activeColabs.length} registro(s) ocultos (inativos no ADVBOX ou sem usuário ativo na Intranet). O histórico é preservado.
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          {isAdmin && <VinculoManualColaboradores colaboradores={colaboradores} />}

          {/* Relatório Semanal */}
          <Card>
            <CardContent className="p-4 space-y-4">
              <div>
                <p className="font-semibold text-foreground flex items-center gap-2"><MessageSquare className="h-4 w-4 text-primary" />Relatório de Tarefas via WhatsApp</p>
                <p className="text-xs text-muted-foreground mt-0.5">Relatório diário de tarefas atrasadas e pendentes dos colaboradores ativos, enviado ao grupo escolhido</p>
              </div>

              {/* Group selector */}
              <div className="space-y-2">
                <Label className="text-sm">Grupo do WhatsApp</Label>
                <div className="flex gap-2">
                  <Select value={reportGroupId} onValueChange={(v) => {
                    setReportGroupId(v);
                    const g = groups.find((g) => g.id === v);
                    setReportGroupName(g?.name || v);
                  }}>
                    <SelectTrigger className="flex-1 h-9 text-sm">
                      <SelectValue placeholder={reportGroupName || "Selecione um grupo"} />
                    </SelectTrigger>
                    <SelectContent>
                      {groups.map((g) => (
                        <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={fetchGroups} disabled={loadingGroups}>
                    {loadingGroups ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  </Button>
                </div>
                {reportGroupName && reportGroupId && (
                  <p className="text-xs text-muted-foreground">Grupo selecionado: <span className="font-medium text-foreground">{reportGroupName}</span></p>
                )}
              </div>

              {/* Envio automático */}
              <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
                <div className="flex items-center gap-3">
                  <Switch checked={autoEnabled} onCheckedChange={(v) => { setAutoEnabled(v); setReportEnabled(v); }} />
                  <Label className="text-sm">Envio automático diário</Label>
                  <Badge variant="outline" className="text-[10px]">America/Fortaleza</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm w-20">Horário</Label>
                  <Input type="time" value={sendTime} onChange={(e) => setSendTime(e.target.value)} className="h-9 w-[120px] text-sm" />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  No horário definido o sistema sincroniza colaboradores e tarefas, gera um relatório novo e envia ao grupo. Há trava para não enviar duas vezes no mesmo dia.
                </p>
              </div>

              <div className="flex gap-2">
                <Button size="sm" onClick={saveReportConfig} disabled={savingConfig || !reportGroupId}>
                  {savingConfig ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1.5 h-3.5 w-3.5" />}
                  Salvar configuração
                </Button>
                <Button variant="outline" size="sm" onClick={sendReportNow} disabled={sendingReport || !reportGroupId}>
                  {sendingReport ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                  Enviar agora
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Logs de Envio */}
          <Card>
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-foreground flex items-center gap-2"><Clock3 className="h-4 w-4 text-primary" />Logs de Envio</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Histórico dos relatórios enviados</p>
                </div>
                <Button variant="outline" size="sm" onClick={fetchReportLogs} disabled={loadingLogs}>
                  {loadingLogs ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </Button>
              </div>
              {reportLogs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhum envio registrado</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="text-xs">
                      <TableHead>Data</TableHead>
                      <TableHead>Grupo</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Atrasadas</TableHead>
                      <TableHead>A cumprir</TableHead>
                      <TableHead>Erro</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reportLogs.map((log: any) => (
                      <TableRow key={log.id} className="text-sm">
                        <TableCell className="text-xs">{log.sent_at ? format(new Date(log.sent_at), "dd/MM/yy HH:mm") : "—"}</TableCell>
                        <TableCell>{log.group_name || "—"}</TableCell>
                        <TableCell>
                          <Badge variant={log.status === "sent" ? "default" : "destructive"} className="text-xs">
                            {log.status === "sent" ? "Enviado" : "Falha"}
                          </Badge>
                        </TableCell>
                        <TableCell>{log.tasks_overdue ?? 0}</TableCell>
                        <TableCell>{log.tasks_upcoming ?? 0}</TableCell>
                        <TableCell className="text-xs text-destructive max-w-[200px] truncate">{log.error_message || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Diagnóstico de Envio WhatsApp */}
          <DiagnosticoEnvioWhatsapp
            colaboradores={activeColabs}
            allTasks={allTasks}
            findColabForTask={findColabForTask}
          />

          {/* Logs Individuais por Colaborador */}
          <EnviosPorColaboradorCard colaboradores={activeColabs} />
        </TabsContent>

      </Tabs>

      {/* ── Detail dialog ── */}
      <Dialog open={!!detailTask} onOpenChange={(o) => !o && setDetailTask(null)}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Detalhes da tarefa</DialogTitle><DialogDescription>Dados da ADVBOX</DialogDescription></DialogHeader>
          {detailTask && (
            <div className="space-y-3 text-sm">
              <DL label="Tarefa" value={show(detailTask.task)} bold />
              <DL label="Cliente" value={show(detailTask.customer)} />
              <DL label="Processo" value={show(detailTask.process)} mono />
              <DL label="Responsável" value={show(detailTask.responsible)} />
              <DL label="Autor" value={show(detailTask.author)} />
              <DL label="Criação" value={fmt(detailTask.created)} />
              <DL label="Início" value={fmt(detailTask.start)} />
              <DL label="Prazo" value={fmt(detailTask.deadline)} />
              <DL label="Local" value={show(detailTask.local)} />
              {detailTask.comments && (
                <div className="rounded-lg border border-border p-3 bg-muted/30">
                  <p className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1"><MessageSquare className="h-3 w-3" />Observações</p>
                  <p className="whitespace-pre-wrap text-foreground">{detailTask.comments}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" disabled={!detailTask || sendingId === detailTask?.id} onClick={() => detailTask && send(detailTask)}>
              <Send className="mr-1.5 h-3.5 w-3.5" />Enviar
            </Button>
            <Button variant="outline" size="sm" onClick={() => { if (detailTask) { setScheduleTask(detailTask); setScheduleMsg(buildMsg(detailTask)); setDetailTask(null); } }}>
              <Timer className="mr-1.5 h-3.5 w-3.5" />Agendar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Schedule dialog ── */}
      <Dialog open={!!scheduleTask} onOpenChange={(o) => !o && setScheduleTask(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Agendar envio</DialogTitle><DialogDescription>WhatsApp para o responsável</DialogDescription></DialogHeader>
          {scheduleTask && (
            <div className="space-y-3">
              <p className="text-sm font-medium">{show(scheduleTask.task)} → {show(scheduleTask.responsible)}</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1"><Label className="text-xs">Data</Label><Input type="date" className="h-9" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} /></div>
                <div className="space-y-1"><Label className="text-xs">Hora</Label><Input type="time" className="h-9" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} /></div>
              </div>
              <div className="space-y-1"><Label className="text-xs">Mensagem</Label><Textarea rows={5} className="text-sm" value={scheduleMsg} onChange={(e) => setScheduleMsg(e.target.value)} /></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setScheduleTask(null)}>Cancelar</Button>
            <Button size="sm" onClick={schedule}><Calendar className="mr-1.5 h-3.5 w-3.5" />Agendar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit colab dialog ── */}
      <Dialog open={!!editColab} onOpenChange={(o) => !o && setEditColab(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Editar colaborador</DialogTitle><DialogDescription>Número de WhatsApp</DialogDescription></DialogHeader>
          {editColab && (
            <div className="space-y-3">
              <p className="text-sm font-medium">{editColab.nome}</p>
              <div className="space-y-1">
                <Label className="text-xs">WhatsApp</Label>
                <Input className="h-9" placeholder="5511999999999" value={editColab.whatsapp} onChange={(e) => setEditColab({ ...editColab, whatsapp: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditColab(null)}>Cancelar</Button>
            <Button size="sm" onClick={() => {
              if (!editColab) return;
              updateColab.mutate({ id: editColab.id, whatsapp: editColab.whatsapp }, {
                onSuccess: () => { toast.success("Salvo"); setEditColab(null); },
                onError: (e) => toast.error(e.message),
              });
            }}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Send results dialog (per-task breakdown) ── */}
      <Dialog open={!!sendResults} onOpenChange={(o) => !o && setSendResults(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Resultado do envio</DialogTitle>
            <DialogDescription>
              Status técnico por tarefa. Clique em "Ver log" para ver payload, código HTTP e resposta da API.
            </DialogDescription>
          </DialogHeader>
          {sendResults && (() => {
            const ok = sendResults.filter((r) => r.status === "enviado").length;
            const fail = sendResults.filter((r) => r.status === "erro" || r.status === "telefone_invalido").length;
            const sem = sendResults.filter((r) => r.status === "sem_colab" || r.status === "sem_whatsapp").length;
            const dup = sendResults.filter((r) => r.status === "ignorado_dup").length;
            return (
              <div className="space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                  <div className="rounded-md border bg-emerald-500/10 p-2"><p className="text-xs text-muted-foreground">Enviadas</p><p className="text-lg font-semibold text-emerald-700 dark:text-emerald-400">{ok}</p></div>
                  <div className="rounded-md border bg-destructive/10 p-2"><p className="text-xs text-muted-foreground">Falhas API</p><p className="text-lg font-semibold text-destructive">{fail}</p></div>
                  <div className="rounded-md border bg-amber-500/10 p-2"><p className="text-xs text-muted-foreground">Sem WhatsApp/vínculo</p><p className="text-lg font-semibold text-amber-700 dark:text-amber-400">{sem}</p></div>
                  <div className="rounded-md border bg-muted/50 p-2"><p className="text-xs text-muted-foreground">Já enviadas hoje</p><p className="text-lg font-semibold">{dup}</p></div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow className="text-xs">
                      <TableHead>Usuário</TableHead>
                      <TableHead>Telefone</TableHead>
                      <TableHead>Tarefa</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Erro</TableHead>
                      <TableHead className="text-right">Log</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sendResults.map((r, i) => (
                      <TableRow key={i} className="text-sm">
                        <TableCell className="font-medium">{r.colabName}<div className="text-xs text-muted-foreground">resp: {r.responsible}</div></TableCell>
                        <TableCell className="font-mono text-xs">{r.phone}</TableCell>
                        <TableCell className="max-w-[260px] truncate">{r.task}<div className="text-xs text-muted-foreground truncate">{r.process}</div></TableCell>
                        <TableCell>
                          <Badge variant={r.status === "enviado" ? "default" : r.status === "ignorado_dup" ? "secondary" : "destructive"} className="text-xs">
                            {r.statusLabel}{r.httpStatus ? ` (${r.httpStatus})` : ""}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-destructive max-w-[260px]">
                          <span className="line-clamp-2">{r.errorMessage || (r.status === "enviado" ? "OK" : "—")}</span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setResultDetail(r)}>Ver log</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSendResults(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Full log detail ── */}
      <Dialog open={!!resultDetail} onOpenChange={(o) => !o && setResultDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Log completo</DialogTitle>
            <DialogDescription>Detalhes técnicos do envio</DialogDescription>
          </DialogHeader>
          {resultDetail && (
            <div className="space-y-3 text-sm">
              <DL label="Data/Hora" value={format(new Date(resultDetail.at), "dd/MM/yy HH:mm:ss")} />
              <DL label="Usuário" value={resultDetail.colabName} />
              <DL label="Telefone" value={resultDetail.phone} mono />
              <DL label="Tarefa" value={resultDetail.task} bold />
              <DL label="Processo" value={resultDetail.process} mono />
              <DL label="Cliente" value={resultDetail.customer} />
              <DL label="Status" value={resultDetail.statusLabel} />
              {resultDetail.httpStatus !== undefined && (
                <DL label="HTTP" value={`${resultDetail.httpStatus} ${resultDetail.httpStatusText || ""}`} mono />
              )}
              {resultDetail.errorMessage && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2">
                  <p className="text-xs font-medium text-destructive mb-1">Erro</p>
                  <p className="text-xs text-destructive whitespace-pre-wrap">{resultDetail.errorMessage}</p>
                </div>
              )}
              {resultDetail.payload && (
                <div className="rounded-md border bg-muted/30 p-2">
                  <p className="text-xs font-medium mb-1">Payload enviado</p>
                  <pre className="text-[11px] overflow-x-auto">{JSON.stringify(resultDetail.payload, null, 2)}</pre>
                </div>
              )}
              {resultDetail.response !== undefined && resultDetail.response !== null && (
                <div className="rounded-md border bg-muted/30 p-2">
                  <p className="text-xs font-medium mb-1">Resposta da API</p>
                  <pre className="text-[11px] overflow-x-auto">{typeof resultDetail.response === "string" ? resultDetail.response : JSON.stringify(resultDetail.response, null, 2)}</pre>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setResultDetail(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ── Diagnóstico de Envio WhatsApp ── */
function DiagnosticoEnvioWhatsapp({
  colaboradores, allTasks, findColabForTask,
}: { colaboradores: any[]; allTasks: Task[]; findColabForTask: (t: Task) => any }) {
  const stats = useMemo(() => {
    const totalColabs = colaboradores.length;
    const comWpp = colaboradores.filter((c) => validatePhone(c.whatsapp).ok).length;
    const semWpp = colaboradores.filter((c) => !validatePhone(c.whatsapp).ok);
    const totalTasks = allTasks.length;
    const semResp = allTasks.filter((t) => !t.responsible);
    const taskColabIssues = allTasks.map((t) => {
      const c = t.responsible ? findColabForTask(t) : null;
      if (!t.responsible) return { t, kind: "sem_resp" as const };
      if (!c) return { t, kind: "sem_vinculo" as const };
      if (!validatePhone(c.whatsapp).ok) return { t, kind: "sem_wpp" as const, c };
      return null;
    }).filter(Boolean) as Array<{ t: Task; kind: string; c?: any }>;
    // tasks-per-colaborador (for the audit table)
    const tasksPerColab = new Map<string, number>();
    allTasks.forEach((t) => {
      const c = t.responsible ? findColabForTask(t) : null;
      if (c) tasksPerColab.set(c.id, (tasksPerColab.get(c.id) || 0) + 1);
    });
    return { totalColabs, comWpp, semWpp, totalTasks, semResp, taskColabIssues, tasksPerColab };
  }, [colaboradores, allTasks, findColabForTask]);

  const { data: enviosStats } = useQuery({
    queryKey: ["diag-envios-stats"],
    queryFn: async () => {
      const since = new Date(); since.setDate(since.getDate() - 30);
      const { data, error } = await supabase
        .from("tarefas_whatsapp_envios" as any)
        .select("status_envio")
        .gte("sent_at", since.toISOString())
        .limit(5000);
      if (error) throw error;
      const arr = (data || []) as any[];
      return {
        enviadas: arr.filter((e) => e.status_envio === "enviado").length,
        falhas: arr.filter((e) => e.status_envio === "erro").length,
      };
    },
    staleTime: 60_000,
  });

  const kpis = [
    { k: "Colaboradores ADVBOX", v: stats.totalColabs },
    { k: "Usuários vinculados", v: stats.totalColabs },
    { k: "WhatsApps encontrados", v: stats.comWpp },
    { k: "WhatsApps ausentes", v: stats.semWpp.length, danger: stats.semWpp.length > 0 },
    { k: "Tarefas sincronizadas", v: stats.totalTasks },
    { k: "Tarefas sem responsável", v: stats.semResp.length, danger: stats.semResp.length > 0 },
    { k: "Enviadas (30d)", v: enviosStats?.enviadas ?? "…" },
    { k: "Falhas (30d)", v: enviosStats?.falhas ?? "…", danger: (enviosStats?.falhas ?? 0) > 0 },
  ];

  return (
    <>
      <Card>
        <CardContent className="p-4 space-y-3">
          <div>
            <p className="font-semibold text-foreground flex items-center gap-2"><Activity className="h-4 w-4 text-primary" />Diagnóstico de Envio WhatsApp</p>
            <p className="text-xs text-muted-foreground mt-0.5">Visão técnica da fila de envio e qualidade dos dados</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {kpis.map((it) => (
              <div key={it.k} className="rounded-md border border-border bg-muted/30 p-2.5">
                <p className="text-[11px] text-muted-foreground">{it.k}</p>
                <p className={`text-base font-semibold ${it.danger ? "text-destructive" : "text-foreground"}`}>{it.v}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 space-y-3">
          <p className="font-semibold text-foreground flex items-center gap-2"><Phone className="h-4 w-4 text-primary" />Usuários ADVBOX sem WhatsApp válido</p>
          {stats.semWpp.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">Todos os colaboradores possuem WhatsApp válido.</p>
          ) : (
            <Table>
              <TableHeader><TableRow className="text-xs">
                <TableHead>Nome</TableHead><TableHead>Email</TableHead><TableHead>ADVBOX ID</TableHead>
                <TableHead>Tarefas</TableHead><TableHead>Telefone</TableHead><TableHead>Status</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {stats.semWpp.map((c: any) => {
                  const reason = validatePhone(c.whatsapp).reason || "Não cadastrado";
                  return (
                    <TableRow key={c.id} className="text-sm">
                      <TableCell className="font-medium">{c.nome || "—"}</TableCell>
                      <TableCell className="text-xs">{c.email || "—"}</TableCell>
                      <TableCell className="text-xs font-mono">{c.advbox_user_id || c.advbox_id || "—"}</TableCell>
                      <TableCell>{stats.tasksPerColab.get(c.id) || 0}</TableCell>
                      <TableCell className="font-mono text-xs">{c.whatsapp || "—"}</TableCell>
                      <TableCell><Badge variant="destructive" className="text-xs">{reason}</Badge></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 space-y-3">
          <p className="font-semibold text-foreground flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-primary" />Tarefas sem responsável vinculado</p>
          {stats.taskColabIssues.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">Todas as tarefas possuem responsável vinculado a um colaborador ADVBOX.</p>
          ) : (
            <Table>
              <TableHeader><TableRow className="text-xs">
                <TableHead>ID</TableHead><TableHead>Tarefa</TableHead><TableHead>Cliente</TableHead>
                <TableHead>Processo</TableHead><TableHead>Responsável (origem)</TableHead><TableHead>Motivo</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {stats.taskColabIssues.slice(0, 100).map((it) => (
                  <TableRow key={it.t.id} className="text-sm">
                    <TableCell className="text-xs font-mono">{it.t.advboxTaskId || "—"}</TableCell>
                    <TableCell className="max-w-[220px] truncate">{it.t.task || "—"}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{it.t.customer || "—"}</TableCell>
                    <TableCell className="text-xs font-mono">{it.t.process || "—"}</TableCell>
                    <TableCell>{it.t.responsible || "—"}</TableCell>
                    <TableCell>
                      <Badge variant="destructive" className="text-xs">
                        {it.kind === "sem_resp" ? "Sem responsável" : it.kind === "sem_vinculo" ? "Sem vínculo ADVBOX" : "Sem WhatsApp"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {stats.taskColabIssues.length > 100 && (
            <p className="text-xs text-muted-foreground">Exibindo primeiras 100 de {stats.taskColabIssues.length} tarefas com problema.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

/* ── small sub-components ── */
function Metric({ label, value, icon, active, onClick }: { label: string; value: number; icon: React.ReactNode; active?: boolean; onClick?: () => void }) {
  return (
    <Card
      className={`transition cursor-pointer hover:border-primary/60 ${active ? "border-primary ring-1 ring-primary/30" : ""}`}
      onClick={onClick}
    >
      <CardContent className="flex items-center gap-3 p-3">
        {icon}
        <div>
          <p className="text-lg font-bold text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function DL({ label, value, bold, mono }: { label: string; value: string; bold?: boolean; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={`text-right text-foreground ${bold ? "font-semibold" : ""} ${mono ? "font-mono text-xs" : ""}`}>{value}</span>
    </div>
  );
}

function EnviosPorColaboradorCard({ colaboradores }: { colaboradores: any[] }) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [filterColab, setFilterColab] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [days, setDays] = useState("30");
  const [logDetail, setLogDetail] = useState<any | null>(null);

  const { data: envios = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["tarefas-envios-por-colab", days],
    queryFn: async () => {
      const since = new Date();
      since.setDate(since.getDate() - parseInt(days, 10));
      const { data, error } = await supabase
        .from("tarefas_whatsapp_envios" as any)
        .select("*")
        .gte("sent_at", since.toISOString())
        .order("sent_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return (data || []) as any[];
    },
    staleTime: 60_000,
  });

  const colabMap = useMemo(() => {
    const m = new Map<string, any>();
    colaboradores.forEach((c) => m.set(c.id, c));
    return m;
  }, [colaboradores]);

  const filtered = useMemo(() => {
    return envios.filter((e: any) => {
      if (filterColab !== "all" && e.colaborador_id !== filterColab) return false;
      if (statusFilter !== "all" && e.status_envio !== statusFilter) return false;
      return true;
    });
  }, [envios, filterColab, statusFilter]);

  const grouped = useMemo(() => {
    const g = new Map<string, { colab: any; items: any[]; ok: number; err: number; lastAt: string | null }>();
    for (const e of filtered) {
      const key = e.colaborador_id || "—";
      const cur = g.get(key) || { colab: colabMap.get(key) || null, items: [], ok: 0, err: 0, lastAt: null };
      cur.items.push(e);
      if (e.status_envio === "enviado") cur.ok++;
      else if (e.status_envio === "erro") cur.err++;
      if (!cur.lastAt || e.sent_at > cur.lastAt) cur.lastAt = e.sent_at;
      g.set(key, cur);
    }
    return Array.from(g.entries())
      .map(([k, v]) => ({ key: k, ...v }))
      .sort((a, b) => (b.lastAt || "").localeCompare(a.lastAt || ""));
  }, [filtered, colabMap]);

  const toggle = (k: string) => setExpanded((p) => {
    const n = new Set(p);
    n.has(k) ? n.delete(k) : n.add(k);
    return n;
  });

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <p className="font-semibold text-foreground flex items-center gap-2"><Send className="h-4 w-4 text-primary" />Logs individuais por colaborador</p>
            <p className="text-xs text-muted-foreground mt-0.5">Histórico de envios de tarefas via WhatsApp, agrupado por destinatário</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Select value={filterColab} onValueChange={setFilterColab}>
            <SelectTrigger className="w-[220px] h-9 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os colaboradores</SelectItem>
              {colaboradores.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome || "Sem nome"}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[140px] h-9 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos status</SelectItem>
              <SelectItem value="enviado">Enviado</SelectItem>
              <SelectItem value="erro">Erro</SelectItem>
            </SelectContent>
          </Select>
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="w-[140px] h-9 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Hoje</SelectItem>
              <SelectItem value="7">Últimos 7 dias</SelectItem>
              <SelectItem value="30">Últimos 30 dias</SelectItem>
              <SelectItem value="90">Últimos 90 dias</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : grouped.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">Nenhum envio no período</p>
        ) : (
          <div className="space-y-2">
            {grouped.map((g) => {
              const isOpen = expanded.has(g.key);
              const nome = g.colab?.nome || "Colaborador desconhecido";
              const wpp = g.colab?.whatsapp || g.items[0]?.numero_whatsapp || "—";
              return (
                <div key={g.key} className="rounded-md border border-border">
                  <button
                    type="button"
                    onClick={() => toggle(g.key)}
                    className="w-full flex items-center justify-between p-3 hover:bg-muted/40 transition text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isOpen ? <ChevronLeft className="h-4 w-4 rotate-[-90deg] text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">{nome}</p>
                        <p className="text-xs text-muted-foreground font-mono">{wpp}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline" className="text-xs">{g.items.length} envios</Badge>
                      <Badge className="text-xs bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">{g.ok} ok</Badge>
                      {g.err > 0 && <Badge variant="destructive" className="text-xs">{g.err} erro</Badge>}
                      <span className="text-xs text-muted-foreground hidden sm:inline">
                        {g.lastAt ? format(new Date(g.lastAt), "dd/MM/yy HH:mm") : "—"}
                      </span>
                    </div>
                  </button>
                  {isOpen && (
                    <div className="border-t border-border bg-muted/20">
                      <Table>
                        <TableHeader>
                          <TableRow className="text-xs">
                            <TableHead>Data</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Mensagem</TableHead>
                            <TableHead>Erro</TableHead>
                            <TableHead className="text-right">Log</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {g.items.map((e: any) => (
                            <TableRow key={e.id} className="text-sm">
                              <TableCell className="text-xs whitespace-nowrap">{e.sent_at ? format(new Date(e.sent_at), "dd/MM/yy HH:mm") : "—"}</TableCell>
                              <TableCell>
                                <Badge variant={e.status_envio === "enviado" ? "default" : "destructive"} className="text-xs">
                                  {e.status_envio === "enviado" ? "Enviado" : "Erro"}
                                </Badge>
                              </TableCell>
                              <TableCell className="max-w-[360px] text-xs">
                                <p className="line-clamp-2 text-muted-foreground">{e.mensagem || "—"}</p>
                              </TableCell>
                              <TableCell className="text-xs text-destructive max-w-[200px] truncate">{e.erro_envio || "—"}</TableCell>
                              <TableCell className="text-right">
                                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setLogDetail(e)}>Ver log</Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* Log completo (envio histórico) */}
      <Dialog open={!!logDetail} onOpenChange={(o) => !o && setLogDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Log completo do envio</DialogTitle>
            <DialogDescription>Detalhes técnicos persistidos no banco</DialogDescription>
          </DialogHeader>
          {logDetail && (
            <div className="space-y-3 text-sm">
              <DL label="Data/Hora" value={logDetail.sent_at ? format(new Date(logDetail.sent_at), "dd/MM/yy HH:mm:ss") : "—"} />
              <DL label="Colaborador" value={colabMap.get(logDetail.colaborador_id)?.nome || "—"} />
              <DL label="Telefone" value={logDetail.numero_whatsapp || "—"} mono />
              <DL label="ADVBOX Task ID" value={String(logDetail.advbox_post_id ?? "—")} mono />
              <DL label="Status" value={logDetail.status_envio || "—"} />
              {logDetail.erro_envio && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2">
                  <p className="text-xs font-medium text-destructive mb-1">Erro</p>
                  <p className="text-xs text-destructive whitespace-pre-wrap">{logDetail.erro_envio}</p>
                </div>
              )}
              {logDetail.mensagem && (
                <div className="rounded-md border bg-muted/30 p-2">
                  <p className="text-xs font-medium mb-1">Mensagem</p>
                  <pre className="text-[11px] whitespace-pre-wrap">{logDetail.mensagem}</pre>
                </div>
              )}
              {logDetail.retorno_api && (
                <div className="rounded-md border bg-muted/30 p-2">
                  <p className="text-xs font-medium mb-1">Retorno API (HTTP {logDetail.retorno_api?.status ?? "?"} {logDetail.retorno_api?.statusText ?? ""})</p>
                  <pre className="text-[11px] overflow-x-auto">{JSON.stringify(logDetail.retorno_api, null, 2)}</pre>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setLogDetail(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

