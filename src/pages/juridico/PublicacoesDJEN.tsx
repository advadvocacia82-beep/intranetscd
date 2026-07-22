import { useState, useMemo } from "react";
import { Newspaper, Loader2, RefreshCw, Download, FileDown, Settings, Activity, Radio, ExternalLink, Copy, Check, X, ChevronLeft, ChevronRight, Search, Filter, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { format, subDays } from "date-fns";
import { AREAS_DIREITO, areaLabel, areaColor, calcularPrazo, REGIME_POR_AREA, type Regime } from "@/lib/djen-prazo";

// --------- Types ---------
interface Monitoramento {
  id: string;
  tipo: "oab" | "nome" | "processo";
  numero_oab?: string | null;
  uf_oab?: string | null;
  nome_advogado?: string | null;
  numero_processo?: string | null;
  apelido?: string | null;
  ativo: boolean;
  ultima_sincronizacao?: string | null;
}

interface Publicacao {
  id: string;
  id_djen: string;
  data_disponibilizacao: string;
  sigla_tribunal?: string | null;
  nome_orgao?: string | null;
  tipo_comunicacao?: string | null;
  tipo_documento?: string | null;
  nome_classe?: string | null;
  numero_processo?: string | null;
  numero_processo_mascara?: string | null;
  texto_html?: string | null;
  texto_limpo?: string | null;
  link?: string | null;
  destinatarios?: any;
  advogados?: any;
  area_direito?: string | null;
  status: "nova" | "lida" | "prazo_gerado" | "sem_prazo" | "arquivada";
  processo_id?: string | null;
  prazo_id?: string | null;
  responsavel_id?: string | null;
  observacao?: string | null;
  created_at: string;
}

interface SyncLog {
  id: string;
  executado_em: string;
  origem: string;
  monitoramentos_processados: number;
  total_encontradas: number;
  total_novas: number;
  duracao_ms: number;
  erros: any;
}

// --------- Hooks ---------
function useMonitoramentos() {
  return useQuery({
    queryKey: ["djen-monitoramentos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("djen_monitoramentos" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as Monitoramento[];
    },
    staleTime: 60_000,
  });
}

function usePublicacoes(filters: any) {
  return useQuery({
    queryKey: ["djen-publicacoes", filters],
    queryFn: async () => {
      let q = supabase.from("djen_publicacoes" as any).select("*", { count: "exact" }).order("data_disponibilizacao", { ascending: false }).limit(500);
      if (filters.status && filters.status !== "todas") q = q.eq("status", filters.status);
      if (filters.area && filters.area !== "todas") q = q.eq("area_direito", filters.area);
      if (filters.tribunal && filters.tribunal !== "todos") q = q.eq("sigla_tribunal", filters.tribunal);
      if (filters.monitoramentoId && filters.monitoramentoId !== "todos") q = q.eq("monitoramento_id", filters.monitoramentoId);
      if (filters.dataInicio) q = q.gte("data_disponibilizacao", filters.dataInicio);
      if (filters.dataFim) q = q.lte("data_disponibilizacao", filters.dataFim);
      if (filters.comProcesso === "sim") q = q.not("processo_id", "is", null);
      if (filters.comProcesso === "nao") q = q.is("processo_id", null);
      if (filters.busca) q = q.ilike("texto_limpo", `%${filters.busca}%`);
      const { data, error, count } = await q;
      if (error) throw error;
      return { data: (data || []) as unknown as Publicacao[], count: count || 0 };
    },
    staleTime: 30_000,
  });
}

function useSyncLogs() {
  return useQuery({
    queryKey: ["djen-sync-logs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("djen_sync_logs" as any).select("*").order("executado_em", { ascending: false }).limit(50);
      if (error) throw error;
      return (data || []) as unknown as SyncLog[];
    },
  });
}

// --------- Componente principal ---------
export default function PublicacoesDJEN() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("publicacoes");
  const [filtros, setFiltros] = useState<any>({
    status: "todas", area: "todas", tribunal: "todos", monitoramentoId: "todos",
    dataInicio: format(subDays(new Date(), 30), "yyyy-MM-dd"),
    dataFim: format(new Date(), "yyyy-MM-dd"),
    comProcesso: "todos", busca: "",
  });
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [prazoDialogOpen, setPrazoDialogOpen] = useState(false);
  const [confirmArquivar, setConfirmArquivar] = useState<Publicacao | null>(null);

  const { data: monitoramentos } = useMonitoramentos();
  const { data: pubData, isLoading } = usePublicacoes(filtros);
  const { data: logs } = useSyncLogs();
  const publicacoes = pubData?.data || [];

  const activeMonitor = (monitoramentos || []).some((m) => m.ativo);

  const kpis = useMemo(() => {
    const novas = publicacoes.filter((p) => p.status === "nova").length;
    const aguardando = publicacoes.filter((p) => p.status === "nova" || p.status === "lida").length;
    const seteDiasAtras = subDays(new Date(), 7).toISOString().slice(0, 10);
    const prazosGerados = publicacoes.filter((p) => p.status === "prazo_gerado" && p.data_disponibilizacao >= seteDiasAtras).length;
    const ultimoLog = (logs || [])[0];
    return { novas, aguardando, prazosGerados, ultimaSync: ultimoLog ? new Date(ultimoLog.executado_em) : null };
  }, [publicacoes, logs]);

  const tribunais = useMemo(() => Array.from(new Set(publicacoes.map((p) => p.sigla_tribunal).filter(Boolean))) as string[], [publicacoes]);

  // ----- Ações -----
  const sincronizar = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("djen-sync", { body: { origem: "manual" } });
      if (error) throw error;
      return data;
    },
    onSuccess: (r: any) => {
      toast.success(`Sincronização concluída: ${r?.total_novas || 0} novas de ${r?.total_encontradas || 0} encontradas`);
      queryClient.invalidateQueries({ queryKey: ["djen-publicacoes"] });
      queryClient.invalidateQueries({ queryKey: ["djen-sync-logs"] });
      queryClient.invalidateQueries({ queryKey: ["djen-monitoramentos"] });
      queryClient.invalidateQueries({ queryKey: ["djen-novas-count"] });
    },
    onError: (e: any) => toast.error(`Falha ao sincronizar: ${e?.message || e}`),
  });

  const atualizarPublicacao = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Publicacao> }) => {
      const { error } = await supabase.from("djen_publicacoes" as any).update(patch as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["djen-publicacoes"] });
      queryClient.invalidateQueries({ queryKey: ["djen-novas-count"] });
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao atualizar"),
  });

  const exportar = (formato: "csv" | "pdf") => {
    if (!publicacoes.length) { toast.error("Nada para exportar."); return; }
    if (formato === "csv") {
      const cols = ["data_disponibilizacao","sigla_tribunal","nome_orgao","tipo_comunicacao","numero_processo_mascara","area_direito","status"];
      const csv = [cols.join(","), ...publicacoes.map((p) => cols.map((c) => `"${String((p as any)[c] || "").replace(/"/g, '""')}"`).join(","))].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `publicacoes-djen-${format(new Date(),"yyyyMMdd")}.csv`; a.click();
    } else {
      window.print();
    }
  };

  const selected = selectedIdx !== null ? publicacoes[selectedIdx] : null;

  return (
    <div className="max-w-[1400px] mx-auto p-4 md:p-6 space-y-6">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary shrink-0"><Newspaper size={24} /></div>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-display font-bold text-foreground">Publicações (DJEN)</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Captura automática de publicações e intimações do DJEN</p>
          {/* Actions row */}
          <div className="flex flex-wrap gap-2 mt-3">
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => sincronizar.mutate()} disabled={sincronizar.isPending}>
              {sincronizar.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
              Sincronizar agora
            </Button>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => setTab("monitoramentos")}>
              <Radio className="w-4 h-4 mr-2" />
              Monitoramentos
              {activeMonitor && <Badge className="ml-2 bg-emerald-500/15 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/20" variant="outline">Ativo</Badge>}
            </Button>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => setTab("configuracoes")}>
              <Settings className="w-4 h-4 mr-2" /> Sincronização automática
            </Button>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => exportar("csv")}>
              <Download className="w-4 h-4 mr-2" /> CSV
            </Button>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => exportar("pdf")}>
              <FileDown className="w-4 h-4 mr-2" /> PDF
            </Button>
          </div>
        </div>
      </motion.div>

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="w-full md:w-auto overflow-x-auto flex justify-start">
          <TabsTrigger value="publicacoes">Publicações</TabsTrigger>
          <TabsTrigger value="prazos">Prazos gerados</TabsTrigger>
          <TabsTrigger value="monitoramentos">Monitoramentos</TabsTrigger>
          <TabsTrigger value="diagnostico">Diagnóstico</TabsTrigger>
          <TabsTrigger value="configuracoes">Configurações</TabsTrigger>
        </TabsList>

        {/* ============ PUBLICAÇÕES ============ */}
        <TabsContent value="publicacoes" className="space-y-4 mt-4">
          {/* KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard label="Novas" value={kpis.novas} accent="text-red-500" />
            <KpiCard label="Aguardando triagem" value={kpis.aguardando} accent="text-amber-500" />
            <KpiCard label="Prazos gerados (7d)" value={kpis.prazosGerados} accent="text-emerald-500" />
            <KpiCard label="Última sincronização" value={kpis.ultimaSync ? format(kpis.ultimaSync, "dd/MM HH:mm") : "—"} accent="text-primary" small />
          </div>

          {/* Filtros */}
          <Card>
            <CardContent className="p-4 grid grid-cols-2 md:grid-cols-6 gap-2">
              <div className="col-span-2 md:col-span-2 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Buscar no inteiro teor..." value={filtros.busca} onChange={(e) => setFiltros({ ...filtros, busca: e.target.value })} />
              </div>
              <Input type="date" value={filtros.dataInicio} onChange={(e) => setFiltros({ ...filtros, dataInicio: e.target.value })} />
              <Input type="date" value={filtros.dataFim} onChange={(e) => setFiltros({ ...filtros, dataFim: e.target.value })} />
              <Select value={filtros.status} onValueChange={(v) => setFiltros({ ...filtros, status: v })}>
                <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todos status</SelectItem>
                  <SelectItem value="nova">Nova</SelectItem>
                  <SelectItem value="lida">Lida</SelectItem>
                  <SelectItem value="prazo_gerado">Prazo gerado</SelectItem>
                  <SelectItem value="sem_prazo">Sem prazo</SelectItem>
                  <SelectItem value="arquivada">Arquivada</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filtros.area} onValueChange={(v) => setFiltros({ ...filtros, area: v })}>
                <SelectTrigger><SelectValue placeholder="Área" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas áreas</SelectItem>
                  {AREAS_DIREITO.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filtros.tribunal} onValueChange={(v) => setFiltros({ ...filtros, tribunal: v })}>
                <SelectTrigger><SelectValue placeholder="Tribunal" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos tribunais</SelectItem>
                  {tribunais.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filtros.comProcesso} onValueChange={(v) => setFiltros({ ...filtros, comProcesso: v })}>
                <SelectTrigger><SelectValue placeholder="Processo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Com/sem processo</SelectItem>
                  <SelectItem value="sim">Com processo vinculado</SelectItem>
                  <SelectItem value="nao">Sem processo vinculado</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filtros.monitoramentoId} onValueChange={(v) => setFiltros({ ...filtros, monitoramentoId: v })}>
                <SelectTrigger><SelectValue placeholder="Monitoramento" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos monitoramentos</SelectItem>
                  {(monitoramentos || []).map((m) => <SelectItem key={m.id} value={m.id}>{m.apelido || `${m.tipo} • ${m.numero_oab || m.nome_advogado || m.numero_processo}`}</SelectItem>)}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {/* Lista */}
          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-4 space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
              ) : publicacoes.length === 0 ? (
                <EmptyState hasMonitor={activeMonitor} />
              ) : (
                <div className="divide-y divide-border">
                  {publicacoes.map((p, i) => (
                    <button key={p.id} onClick={() => { setSelectedIdx(i); if (p.status === "nova") atualizarPublicacao.mutate({ id: p.id, patch: { status: "lida" } }); }} className={`w-full text-left p-3 md:p-4 hover:bg-accent/40 transition-colors ${p.status === "nova" ? "bg-red-500/[0.03] border-l-2 border-l-red-500" : ""}`}>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-xs text-muted-foreground">{format(new Date(p.data_disponibilizacao + "T12:00:00"), "dd/MM/yyyy")}</span>
                        {p.sigla_tribunal && <Badge variant="outline" className="text-[10px]">{p.sigla_tribunal}</Badge>}
                        {p.area_direito && <Badge variant="outline" className={`text-[10px] ${areaColor(p.area_direito)}`}>{areaLabel(p.area_direito)}</Badge>}
                        <StatusBadge status={p.status} />
                        {p.numero_processo_mascara && <span className="text-xs font-mono text-muted-foreground">{p.numero_processo_mascara}</span>}
                      </div>
                      <div className="text-sm text-foreground line-clamp-2">{p.tipo_comunicacao ? `${p.tipo_comunicacao} — ` : ""}{p.texto_limpo?.slice(0, 220) || "(sem texto)"}</div>
                      {p.nome_orgao && <div className="text-[11px] text-muted-foreground mt-1">{p.nome_orgao}</div>}
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <p className="text-[11px] text-muted-foreground text-center">Prazo calculado automaticamente. Confira sempre a contagem no andamento do processo antes de peticionar.</p>
        </TabsContent>

        {/* ============ PRAZOS GERADOS ============ */}
        <TabsContent value="prazos" className="mt-4">
          <PrazosGeradosTab />
        </TabsContent>

        {/* ============ MONITORAMENTOS ============ */}
        <TabsContent value="monitoramentos" className="mt-4">
          <MonitoramentosTab monitoramentos={monitoramentos || []} />
        </TabsContent>

        {/* ============ DIAGNÓSTICO ============ */}
        <TabsContent value="diagnostico" className="mt-4">
          <DiagnosticoTab logs={logs || []} />
        </TabsContent>

        {/* ============ CONFIGURAÇÕES ============ */}
        <TabsContent value="configuracoes" className="mt-4">
          <Card>
            <CardHeader><CardTitle>Configurações</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p><strong>Cron automático:</strong> dias úteis às 06:30 e 14:00 (America/Sao_Paulo). Agendamento gerenciado pelo administrador via pg_cron.</p>
              <p><strong>Janela padrão:</strong> últimos 7 dias — captura republicações e retificações.</p>
              <p><strong>Notificações:</strong> a cada lote com novas publicações, o sistema notifica os administradores. Responsáveis por processo recebem alerta ao vincular a publicação.</p>
              <p><strong>Regime padrão por área:</strong> {Object.entries(REGIME_POR_AREA).map(([k, v]) => `${k} → ${v.base}`).join(" · ")}</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ============ MODAL DE INTEIRO TEOR ============ */}
      <Dialog open={selected !== null} onOpenChange={(o) => !o && setSelectedIdx(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {selected.sigla_tribunal && <Badge variant="outline">{selected.sigla_tribunal}</Badge>}
                    <span className="font-mono text-xs">{selected.numero_processo_mascara || "—"}</span>
                    <span className="text-xs text-muted-foreground">{format(new Date(selected.data_disponibilizacao + "T12:00:00"), "dd/MM/yyyy")}</span>
                    {selected.tipo_comunicacao && <Badge variant="secondary" className="text-[10px]">{selected.tipo_comunicacao}</Badge>}
                  </div>
                  {selected.nome_orgao && <div className="text-xs text-muted-foreground font-normal mt-1">{selected.nome_orgao}</div>}
                </DialogTitle>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto py-2">
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed max-w-[75ch]">{selected.texto_limpo || "(sem texto)"}</pre>
              </div>

              {/* Ações rápidas */}
              <div className="border-t pt-3 space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  <div>
                    <Label className="text-xs">Área do direito</Label>
                    <Select value={selected.area_direito || ""} onValueChange={(v) => atualizarPublicacao.mutate({ id: selected.id, patch: { area_direito: v } })}>
                      <SelectTrigger className="h-9"><SelectValue placeholder="Definir" /></SelectTrigger>
                      <SelectContent>
                        {AREAS_DIREITO.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <Label className="text-xs">Observação interna</Label>
                    <Input defaultValue={selected.observacao || ""} onBlur={(e) => { if (e.target.value !== (selected.observacao || "")) atualizarPublicacao.mutate({ id: selected.id, patch: { observacao: e.target.value } }); }} className="h-9" />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(selected.texto_limpo || ""); toast.success("Texto copiado"); }}>
                    <Copy className="w-4 h-4 mr-1" /> Copiar texto
                  </Button>
                  {selected.link && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={selected.link} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4 mr-1" />Abrir no Comunica</a>
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setPrazoDialogOpen(true)}>
                    <Plus className="w-4 h-4 mr-1" /> Transformar em prazo
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => atualizarPublicacao.mutate({ id: selected.id, patch: { status: "sem_prazo" } })}>
                    <Check className="w-4 h-4 mr-1" /> Sem prazo
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirmArquivar(selected)}>
                    <Trash2 className="w-4 h-4 mr-1" /> Arquivar
                  </Button>
                  <div className="flex-1" />
                  <Button variant="ghost" size="icon" disabled={selectedIdx === null || selectedIdx <= 0} onClick={() => setSelectedIdx((selectedIdx || 0) - 1)}><ChevronLeft className="w-4 h-4" /></Button>
                  <Button variant="ghost" size="icon" disabled={selectedIdx === null || selectedIdx >= publicacoes.length - 1} onClick={() => setSelectedIdx((selectedIdx || 0) + 1)}><ChevronRight className="w-4 h-4" /></Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Prazo Dialog */}
      <PrazoDialog
        open={prazoDialogOpen}
        onOpenChange={setPrazoDialogOpen}
        publicacao={selected}
        onSaved={() => {
          setPrazoDialogOpen(false);
          queryClient.invalidateQueries({ queryKey: ["djen-publicacoes"] });
        }}
      />

      {/* Confirmar arquivar */}
      <AlertDialog open={!!confirmArquivar} onOpenChange={(o) => !o && setConfirmArquivar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Arquivar publicação?</AlertDialogTitle>
            <AlertDialogDescription>Ela sairá da triagem. Você poderá encontrá-la filtrando por status "Arquivada".</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirmArquivar) atualizarPublicacao.mutate({ id: confirmArquivar.id, patch: { status: "arquivada" } }); setConfirmArquivar(null); }}>Arquivar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// --------- Sub-componentes ---------
function KpiCard({ label, value, accent, small }: { label: string; value: any; accent?: string; small?: boolean }) {
  return (
    <Card><CardContent className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`${small ? "text-lg" : "text-2xl"} font-bold ${accent || ""}`}>{value}</div>
    </CardContent></Card>
  );
}

function StatusBadge({ status }: { status: Publicacao["status"] }) {
  const map: Record<string, string> = {
    nova: "bg-red-500/10 text-red-600 border-red-500/30",
    lida: "bg-blue-500/10 text-blue-600 border-blue-500/30",
    prazo_gerado: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
    sem_prazo: "bg-muted text-muted-foreground border-border",
    arquivada: "bg-slate-500/10 text-slate-500 border-slate-500/30",
  };
  const label: Record<string, string> = { nova: "Nova", lida: "Lida", prazo_gerado: "Prazo gerado", sem_prazo: "Sem prazo", arquivada: "Arquivada" };
  return <Badge variant="outline" className={`text-[10px] ${map[status]}`}>{label[status]}</Badge>;
}

function EmptyState({ hasMonitor }: { hasMonitor: boolean }) {
  return (
    <div className="p-10 text-center">
      <Newspaper className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
      <h3 className="font-medium mb-1">Nenhuma publicação no período</h3>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">
        {hasMonitor ? "Nenhuma publicação corresponde aos filtros. Ajuste o intervalo ou clique em Sincronizar agora." : "Cadastre um monitoramento (OAB, nome do advogado ou número do processo) na aba Monitoramentos para começar."}
      </p>
    </div>
  );
}

// ---- Prazo Dialog ----
function PrazoDialog({ open, onOpenChange, publicacao, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; publicacao: Publicacao | null; onSaved: () => void }) {
  const { user } = useAuth();
  const [titulo, setTitulo] = useState("");
  const [dias, setDias] = useState(15);
  const [area, setArea] = useState<string>("civel");
  const [regime, setRegime] = useState<Regime>("dias_uteis_cpc");
  const [dobro, setDobro] = useState(false);
  const [recesso, setRecesso] = useState(false);
  const [suspIni, setSuspIni] = useState("");
  const [suspFim, setSuspFim] = useState("");

  useMemo(() => {
    if (publicacao?.area_direito) {
      const r = REGIME_POR_AREA[publicacao.area_direito]?.regime || "dias_uteis_cpc";
      setArea(publicacao.area_direito); setRegime(r);
      setTitulo(publicacao.tipo_comunicacao || "Prazo processual");
    }
  }, [publicacao?.id]);

  const calc = useMemo(() => {
    if (!publicacao) return null;
    try {
      return calcularPrazo({
        dataDisponibilizacao: publicacao.data_disponibilizacao,
        diasPrazo: dias, regime, dobro,
        suspensao2012A2001: recesso,
        suspensaoPortariaInicio: suspIni || undefined,
        suspensaoPortariaFim: suspFim || undefined,
      });
    } catch { return null; }
  }, [publicacao, dias, regime, dobro, recesso, suspIni, suspFim]);

  const salvar = useMutation({
    mutationFn: async () => {
      if (!publicacao || !calc) throw new Error("Dados incompletos");
      const { data: prazoIns, error } = await supabase.from("prazos_processuais" as any).insert({
        titulo,
        descricao: `Origem: Publicação DJEN de ${publicacao.data_disponibilizacao} — ${publicacao.sigla_tribunal || ""} — ${publicacao.tipo_comunicacao || ""}. ${publicacao.observacao || ""}`.trim(),
        data_prazo: calc.dataFinal,
        tipo_prazo: publicacao.tipo_comunicacao || "publicacao_djen",
        status: "pendente",
        responsavel_id: user?.id,
        processo_id: publicacao.processo_id || null,
      } as any).select("id").single();
      if (error) throw error;
      await supabase.from("djen_publicacoes" as any).update({ status: "prazo_gerado", prazo_id: (prazoIns as any).id, area_direito: area } as any).eq("id", publicacao.id);
    },
    onSuccess: () => { toast.success("Prazo criado e vinculado à publicação"); onSaved(); },
    onError: (e: any) => toast.error(e?.message || "Erro ao criar prazo"),
  });

  if (!publicacao) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Transformar em prazo</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Título</Label>
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div>
              <Label>Dias do prazo</Label>
              <Input type="number" min={1} value={dias} onChange={(e) => setDias(parseInt(e.target.value) || 0)} />
            </div>
            <div>
              <Label>Área</Label>
              <Select value={area} onValueChange={(v) => { setArea(v); const r = REGIME_POR_AREA[v]?.regime; if (r) setRegime(r); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{AREAS_DIREITO.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label>Regime de contagem</Label>
              <Select value={regime} onValueChange={(v) => setRegime(v as Regime)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="dias_uteis_cpc">Dias úteis (art. 219 CPC)</SelectItem>
                  <SelectItem value="dias_uteis_clt">Dias úteis (art. 775 CLT)</SelectItem>
                  <SelectItem value="dias_corridos_cpp">Dias corridos (art. 798 CPP)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={dobro} onCheckedChange={(v) => setDobro(!!v)} /> Prazo em dobro</label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={recesso} disabled={regime === "dias_corridos_cpp"} onCheckedChange={(v) => setRecesso(!!v)} />
              Suspensão 20/12 a 20/01
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Suspensão local — início</Label>
              <Input type="date" value={suspIni} onChange={(e) => setSuspIni(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Suspensão local — fim</Label>
              <Input type="date" value={suspFim} onChange={(e) => setSuspFim(e.target.value)} />
            </div>
          </div>

          {calc && (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm space-y-1">
              <div><strong>Disponibilizado em</strong> {format(new Date(calc.dataDisponibilizacao + "T12:00"), "dd/MM/yyyy")} · <strong>Publicado em</strong> {format(new Date(calc.dataPublicacao + "T12:00"), "dd/MM/yyyy")}</div>
              <div><strong>Início</strong> {format(new Date(calc.dataInicio + "T12:00"), "dd/MM/yyyy")} · <strong>Vence em</strong> <span className="text-emerald-600 font-semibold">{format(new Date(calc.dataFinal + "T12:00"), "dd/MM/yyyy")}</span> — {calc.diasEfetivos} {regime === "dias_corridos_cpp" ? "dias corridos" : "dias úteis"}</div>
              {calc.feriadosConsiderados.length > 0 && <div className="text-xs text-muted-foreground">Feriados considerados: {calc.feriadosConsiderados.join(", ")}</div>}
              <div className="text-xs text-muted-foreground">Regime: {REGIME_POR_AREA[area]?.base} · Área: {areaLabel(area)}</div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button onClick={() => salvar.mutate()} disabled={salvar.isPending || !calc}>
              {salvar.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Salvar prazo
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---- Prazos gerados ----
function PrazosGeradosTab() {
  const { data, isLoading } = useQuery({
    queryKey: ["djen-prazos-gerados"],
    queryFn: async () => {
      const { data, error } = await supabase.from("djen_publicacoes" as any)
        .select("*")
        .eq("status", "prazo_gerado")
        .order("data_disponibilizacao", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data || []) as unknown as Publicacao[];
    },
  });
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (!data?.length) return <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Nenhum prazo gerado a partir de publicações ainda.</CardContent></Card>;
  return (
    <Card><CardContent className="p-0"><div className="divide-y">
      {data.map((p) => (
        <div key={p.id} className="p-3 flex items-center gap-3">
          <Badge variant="outline" className={areaColor(p.area_direito)}>{areaLabel(p.area_direito)}</Badge>
          <span className="text-xs font-mono">{p.numero_processo_mascara}</span>
          <span className="text-sm flex-1 truncate">{p.tipo_comunicacao || "—"} · {p.sigla_tribunal}</span>
          <span className="text-xs text-muted-foreground">{format(new Date(p.data_disponibilizacao + "T12:00"), "dd/MM/yy")}</span>
        </div>
      ))}
    </div></CardContent></Card>
  );
}

// ---- Monitoramentos ----
function MonitoramentosTab({ monitoramentos }: { monitoramentos: Monitoramento[] }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [novo, setNovo] = useState<Partial<Monitoramento>>({ tipo: "oab", ativo: true });

  const criar = useMutation({
    mutationFn: async () => {
      const payload: any = { ...novo, created_by: user?.id };
      const { error } = await supabase.from("djen_monitoramentos" as any).insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Monitoramento criado"); qc.invalidateQueries({ queryKey: ["djen-monitoramentos"] }); setNovo({ tipo: "oab", ativo: true }); },
    onError: (e: any) => toast.error(e?.message || "Erro ao criar"),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase.from("djen_monitoramentos" as any).update({ ativo } as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["djen-monitoramentos"] }),
  });

  const remover = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("djen_monitoramentos" as any).delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Removido"); qc.invalidateQueries({ queryKey: ["djen-monitoramentos"] }); },
  });

  const testar = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.functions.invoke("djen-sync", { body: { monitoramento_id: id } });
      if (error) throw error; return data;
    },
    onSuccess: (r: any) => toast.success(`Teste OK — encontradas ${r?.total_encontradas || 0}, novas ${r?.total_novas || 0}`),
    onError: (e: any) => toast.error(e?.message || "Falha no teste"),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Novo monitoramento</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-6 gap-2">
          <Select value={novo.tipo} onValueChange={(v: any) => setNovo({ ...novo, tipo: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="oab">OAB</SelectItem>
              <SelectItem value="nome">Nome do advogado</SelectItem>
              <SelectItem value="processo">Nº do processo</SelectItem>
            </SelectContent>
          </Select>
          {novo.tipo === "oab" && (<>
            <Input placeholder="Nº OAB" value={novo.numero_oab || ""} onChange={(e) => setNovo({ ...novo, numero_oab: e.target.value })} />
            <Input placeholder="UF" maxLength={2} value={novo.uf_oab || ""} onChange={(e) => setNovo({ ...novo, uf_oab: e.target.value.toUpperCase() })} />
          </>)}
          {novo.tipo === "nome" && (
            <Input className="col-span-2" placeholder="Nome completo" value={novo.nome_advogado || ""} onChange={(e) => setNovo({ ...novo, nome_advogado: e.target.value })} />
          )}
          {novo.tipo === "processo" && (
            <Input className="col-span-2" placeholder="Número do processo (CNJ)" value={novo.numero_processo || ""} onChange={(e) => setNovo({ ...novo, numero_processo: e.target.value })} />
          )}
          <Input className="col-span-2" placeholder="Apelido (opcional)" value={novo.apelido || ""} onChange={(e) => setNovo({ ...novo, apelido: e.target.value })} />
          <Button onClick={() => criar.mutate()} disabled={criar.isPending}><Plus className="w-4 h-4 mr-1" />Cadastrar</Button>
        </CardContent>
      </Card>
      <Card><CardContent className="p-0"><div className="divide-y">
        {monitoramentos.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">Nenhum monitoramento cadastrado.</div> :
          monitoramentos.map((m) => (
            <div key={m.id} className="p-3 flex flex-wrap items-center gap-3">
              <Badge variant="outline">{m.tipo.toUpperCase()}</Badge>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{m.apelido || (m.tipo === "oab" ? `OAB ${m.numero_oab}/${m.uf_oab}` : m.nome_advogado || m.numero_processo)}</div>
                <div className="text-[11px] text-muted-foreground">Última sync: {m.ultima_sincronizacao ? format(new Date(m.ultima_sincronizacao), "dd/MM/yyyy HH:mm") : "nunca"}</div>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={m.ativo} onCheckedChange={(v) => toggle.mutate({ id: m.id, ativo: v })} />
                <Button variant="outline" size="sm" onClick={() => testar.mutate(m.id)} disabled={testar.isPending}>Testar</Button>
                <Button variant="ghost" size="icon" onClick={() => { if (confirm("Remover monitoramento?")) remover.mutate(m.id); }}><Trash2 className="w-4 h-4 text-red-500" /></Button>
              </div>
            </div>
          ))
        }
      </div></CardContent></Card>
    </div>
  );
}

// ---- Diagnóstico ----
function DiagnosticoTab({ logs }: { logs: SyncLog[] }) {
  const testar = useMutation({
    mutationFn: async () => {
      const t0 = Date.now();
      const res = await fetch("https://comunicaapi.pje.jus.br/api/v1/comunicacao?itensPorPagina=1", { method: "GET" });
      return { status: res.status, ms: Date.now() - t0 };
    },
    onSuccess: (r) => toast.success(`API DJEN — HTTP ${r.status} em ${r.ms}ms`),
    onError: (e: any) => toast.error(`Falha na conexão: ${e?.message || e}`),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => testar.mutate()} disabled={testar.isPending}>
          {testar.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Activity className="w-4 h-4 mr-2" />}
          Testar conexão com a API do DJEN
        </Button>
      </div>
      <Card><CardContent className="p-0"><div className="divide-y">
        {logs.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">Nenhuma execução registrada.</div> :
          logs.map((l) => (
            <div key={l.id} className="p-3 grid grid-cols-2 md:grid-cols-6 gap-2 text-sm items-center">
              <div className="text-xs text-muted-foreground">{format(new Date(l.executado_em), "dd/MM HH:mm:ss")}</div>
              <Badge variant="outline" className="w-fit text-[10px]">{l.origem}</Badge>
              <div>Monitor: {l.monitoramentos_processados}</div>
              <div>Encontradas: {l.total_encontradas}</div>
              <div className="text-emerald-600">Novas: {l.total_novas}</div>
              <div className="text-xs text-muted-foreground">{l.duracao_ms}ms {l.erros ? <span className="text-red-500 ml-2">com erros</span> : null}</div>
            </div>
          ))
        }
      </div></CardContent></Card>
    </div>
  );
}
