import { useEffect, useMemo, useState } from "react";
import { FileText, Search, RefreshCw, Download, Sparkles, Circle, CheckCircle2, Eye, AlertTriangle, Loader2, XCircle } from "lucide-react";

import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import ModulePage from "@/components/layout/ModulePage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { exportToCSV } from "@/lib/export-utils";
import AdvogadosMonitoradosDialog from "@/components/dje/AdvogadosMonitoradosDialog";
import HistoricoSyncPanel from "@/components/dje/HistoricoSyncPanel";

interface PublicacaoDJE {
  id: string;
  numero_processo?: string | null;
  tribunal?: string | null;
  siglatribunal?: string | null;
  tipo_comunicacao?: "CI" | "IN" | "NT" | null;
  data_disponibilizacao?: string | null;
  data_publicacao?: string | null;
  conteudo?: string | null;
  destinatario?: string | null;
  meio: "DataJud" | "ComunicaPJe";
  nome_advogado?: string | null;
  numero_comunicacao?: string | null;
  hash: string;
  raw_data?: any;
  created_at: string;
  updated_at: string;
  isRead?: boolean;
}

const TRIBUNAIS = [
  "TJMA", "TJSP", "TJMG", "TJRJ", "TJRS", "TJBA", "TJPR", "TJSC",
  "TRF1", "TRF2", "TRF3", "TRF4", "TRF5", "TRF6",
  "TRT16", "TRT1", "TRT2", "TRT3", "TRT4", "TRT5", "TRT6", "TRT7", "TRT8",
  "STJ", "STF", "TST",
];

const CACHE_KEY = "publicacoes_dje_cache";
const ALL = "__all__";

const tipoBadge = (t?: string | null) => {
  switch (t) {
    case "CI": return <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">CI · Citação</Badge>;
    case "IN": return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">IN · Intimação</Badge>;
    case "NT": return <Badge className="bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border border-zinc-500/30">NT · Notificação</Badge>;
    default: return <Badge variant="outline">{t ?? "-"}</Badge>;
  }
};

const fonteBadge = (m: string) => m === "ComunicaPJe"
  ? <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">PJe</Badge>
  : <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30">DataJud</Badge>;

function fmtCNJ(num?: string | null) {
  if (!num) return "-";
  const d = num.replace(/\D/g, "");
  if (d.length !== 20) return num;
  return `${d.slice(0,7)}-${d.slice(7,9)}.${d.slice(9,13)}.${d.slice(13,14)}.${d.slice(14,16)}.${d.slice(16,20)}`;
}

function fmtDate(s?: string | null) {
  if (!s) return "-";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString("pt-BR");
}

// Decodifica HTML do ComunicaPJe → texto legível
function decodeHtml(html?: string | null): string {
  if (!html) return "-";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/td>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&Iacute;/gi, "Í").replace(/&iacute;/gi, "í")
    .replace(/&Aacute;/gi, "Á").replace(/&aacute;/gi, "á")
    .replace(/&Eacute;/gi, "É").replace(/&eacute;/gi, "é")
    .replace(/&Oacute;/gi, "Ó").replace(/&oacute;/gi, "ó")
    .replace(/&Uacute;/gi, "Ú").replace(/&uacute;/gi, "ú")
    .replace(/&Atilde;/gi, "Ã").replace(/&atilde;/gi, "ã")
    .replace(/&Otilde;/gi, "Õ").replace(/&otilde;/gi, "õ")
    .replace(/&Ccedil;/gi, "Ç").replace(/&ccedil;/gi, "ç")
    .replace(/&ordm;/gi, "º").replace(/&ordf;/gi, "ª")
    .replace(/&#\d+;/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export default function PublicacoesDJE() {
  // Form state — defaults: Sueli Pereira Dias, OAB MA 6834, TJMA
  const [oab, setOab] = useState("6834");
  const [uf, setUf] = useState("MA");
  const [advogado, setAdvogado] = useState("Sueli Pereira Dias");
  const [numeroProcesso, setNumeroProcesso] = useState("");
  const [tribunal, setTribunal] = useState("TJMA");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [tipoComunicacao, setTipoComunicacao] = useState<string>(ALL);

  // Data
  const [items, setItems] = useState<PublicacaoDJE[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);

  // Client filters
  const [filtroTexto, setFiltroTexto] = useState("");
  const [filtroLeitura, setFiltroLeitura] = useState<string>(ALL);
  const [filtroPeriodo, setFiltroPeriodo] = useState<string>(ALL);
  const [filtroAdvogado, setFiltroAdvogado] = useState<string>(ALL);
  const [ordenacao, setOrdenacao] = useState<string>("recente");

  // Tabs
  const [tab, setTab] = useState<"ComunicaPJe" | "DataJud">("ComunicaPJe");

  // Detail dialog
  const [detail, setDetail] = useState<PublicacaoDJE | null>(null);

  // Verificação por tribunal após "Buscar no DataJud"
  type StatusTribunal = {
    tribunal: string;
    status: "pending" | "success" | "warning" | "error";
    novas?: number;
    cached?: number;
    processosTotal?: number;
    mensagem?: string;
  };
  const [verificacao, setVerificacao] = useState<StatusTribunal[] | null>(null);

  // Carrega cache + cache local revalida
  useEffect(() => {
    try {
      const c = localStorage.getItem(CACHE_KEY);
      if (c) setItems(JSON.parse(c));
    } catch {}
    void buscarLocal(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(items.slice(0, 1000))); } catch {}
  }, [items]);

  async function invocar(action: string, body: any) {
    return supabase.functions.invoke("pje-publicacoes", {
      body: { action, ...body },
    });
  }

  function mountFilters() {
    return {
      nomeAdvogado: advogado || undefined,
      numeroProcesso: numeroProcesso || undefined,
      tribunal: tribunal || undefined,
      dataInicio: dataInicio || undefined,
      dataFim: dataFim || undefined,
      tipoComunicacao: tipoComunicacao !== ALL ? tipoComunicacao : undefined,
    };
  }

  async function buscarDataJud() {
    setLoading(true);
    // Define lista de tribunais a verificar
    let tribunais: string[] = [];
    if (tribunal) {
      tribunais = [tribunal];
    } else {
      // Busca tribunais ativos dos advogados monitorados
      try {
        const { data: advs } = await (supabase as any)
          .from("dje_advogados_monitorados")
          .select("tribunais")
          .eq("ativo", true);
        const set = new Set<string>();
        (advs ?? []).forEach((a: any) => (a.tribunais ?? []).forEach((c: string) => set.add(c)));
        tribunais = Array.from(set);
      } catch {}
      if (!tribunais.length) tribunais = ["TJMA", "TRF1", "TRT16"];
    }

    // Inicializa painel com status "pending"
    setVerificacao(tribunais.map((t) => ({ tribunal: t, status: "pending" })));

    const baseFilters = mountFilters();
    const resultados: StatusTribunal[] = [];
    let totalNovas = 0;
    let totalErros = 0;

    for (const t of tribunais) {
      try {
        const { data, error } = await invocar("search-api", {
          filters: { ...baseFilters, tribunal: t },
        });
        if (error) {
          resultados.push({ tribunal: t, status: "error", mensagem: error.message ?? "Falha na chamada" });
          totalErros++;
        } else {
          mergeResults(data?.data ?? []);
          const errs: string[] = data?.errors ?? [];
          const novas = data?.novas ?? 0;
          const cached = data?.cached ?? 0;
          const processosTotal = data?.processosTotal ?? 0;
          totalNovas += novas;
          if (errs.length) {
            resultados.push({
              tribunal: t,
              status: "warning",
              novas, cached, processosTotal,
              mensagem: errs.slice(0, 1).join(" | "),
            });
          } else {
            resultados.push({
              tribunal: t,
              status: "success",
              novas, cached, processosTotal,
            });
          }
        }
      } catch (e: any) {
        resultados.push({ tribunal: t, status: "error", mensagem: e?.message ?? "Falha ao chamar a função" });
        totalErros++;
      }
      // Atualização incremental do painel
      setVerificacao([
        ...resultados,
        ...tribunais.slice(resultados.length).map((tt) => ({ tribunal: tt, status: "pending" as const })),
      ]);
    }

    if (totalErros && totalErros === tribunais.length) {
      toast.error(`DataJud: nenhum tribunal respondeu corretamente (${totalErros}/${tribunais.length})`);
    } else if (totalErros) {
      toast.warning(`DataJud: ${tribunais.length - totalErros}/${tribunais.length} tribunais OK · ${totalNovas} novas`);
    } else {
      toast.success(`DataJud: ${tribunais.length} tribunais verificados · ${totalNovas} novas publicações`);
    }

    try {
      const overall = totalErros === 0 ? "success" : (totalErros === tribunais.length ? "error" : "partial");
      await (supabase as any).from("dje_sync_historico").insert({
        origem: "datajud",
        trigger_type: "manual",
        status: overall,
        tribunais_resumo: resultados.map((r) => ({
          sigla: r.tribunal,
          status: r.status,
          novas: r.novas ?? 0,
          processos: r.processosTotal ?? 0,
          erro: r.mensagem,
        })),
        total_inserts: resultados.reduce((s, r) => s + (r.processosTotal ?? 0), 0),
        total_novas: totalNovas,
        total_erros: totalErros,
      });
    } catch (e) {
      console.warn("Falha ao registrar histórico:", e);
    }

    // Recarrega do cache local para garantir consistência das duas abas
    void buscarLocal(true);
    setLoading(false);
  }


  async function buscarPJe() {
    setLoading(true);
    try {
      const { data, error } = await invocar("search-comunicapje", { filters: mountFilters() });
      if (error) throw error;
      const recebidos = data?.data ?? [];
      mergeResults(recebidos);
      const encontradas = data?.encontradas ?? data?.totalEncontrados ?? recebidos.length;
      const salvas = data?.salvas ?? data?.total ?? 0;
      const novas = data?.novas ?? 0;
      const erros = data?.errors?.length ?? 0;
      const historicoLocal = recebidos.length;

      if (encontradas === 0 && historicoLocal === 0) {
        toast.info("Comunica PJe: nenhuma publicação encontrada para os filtros informados.");
      } else if (encontradas > 0 && historicoLocal === 0) {
        toast.warning(`Comunica PJe: encontradas ${encontradas}, mas não houve retorno legível agora. Verifique o histórico abaixo.`);
      } else {
        toast.success(`Comunica PJe: ${encontradas} encontradas · ${novas} novas · ${historicoLocal} em tela`);
      }
      if (erros) {
        const resumoErro = data.errors.slice(0, 2).join(" | ");
        if (historicoLocal > 0) {
          toast.warning(`Comunica PJe com falha parcial. Mantive ${historicoLocal} publicação(ões) salvas. ${resumoErro}`);
        } else {
          toast.warning(`Erros parciais: ${resumoErro}`);
        }
      }

      // Garante que tudo aparece (recarrega do cache local após upsert)
      void buscarLocal(true);

      // Histórico
      try {
        await (supabase as any).from("dje_sync_historico").insert({
          origem: "comunicapje",
          trigger_type: "manual",
          status: erros ? (recebidos.length > 0 ? "partial" : "error") : "success",
          tribunais_resumo: [{
            sigla: "ComunicaPJe",
            status: erros ? "warning" : "success",
            novas,
            processos: encontradas,
            erro: data?.errors?.[0],
          }],
          total_inserts: salvas,
          total_novas: novas,
          total_erros: erros,
        });
      } catch (e) { console.warn("Falha ao registrar histórico PJe:", e); }
    } catch (e: any) {
      toast.error(`Comunica PJe: ${e.message}`);
    } finally { setLoading(false); }
  }

  async function buscarLocal(silent = false) {
    setLoading(true);
    try {
      const { data, error } = await invocar("search-local", { page: 1, pageSize: 500, filters: mountFilters() });
      if (error) throw error;
      setItems(data?.data ?? []);
      setPage(1);
      if (!silent) toast.success(`${data?.totalCount ?? 0} publicações em cache`);
    } catch (e: any) {
      if (!silent) toast.error(`Cache local: ${e.message}`);
    } finally { setLoading(false); }
  }

  async function carregarMais() {
    const next = page + 1;
    setLoading(true);
    try {
      const { data, error } = await invocar("search-local", { page: next, pageSize: 500, filters: mountFilters() });
      if (error) throw error;
      setItems((prev) => [...prev, ...(data?.data ?? [])]);
      setPage(next);
    } catch (e: any) {
      toast.error(e.message);
    } finally { setLoading(false); }
  }

  function mergeResults(novos: PublicacaoDJE[]) {
    setItems((prev) => {
      const map = new Map(prev.map((p) => [p.id, p]));
      for (const n of novos) map.set(n.id, { ...map.get(n.id), ...n });
      return Array.from(map.values());
    });
  }

  async function toggleLido(p: PublicacaoDJE) {
    const action = p.isRead ? "mark-unread" : "mark-read";
    const { error } = await invocar(action, { publicacaoId: p.id });
    if (error) return toast.error(error.message);
    setItems((prev) => prev.map((x) => x.id === p.id ? { ...x, isRead: !p.isRead } : x));
  }

  async function enriquecer() {
    setLoading(true);
    try {
      const { data, error } = await invocar("enrich-existing", {});
      if (error) throw error;
      toast.success(`${data?.enriched ?? 0} registros enriquecidos`);
      void buscarLocal(true);
    } catch (e: any) {
      toast.error(e.message);
    } finally { setLoading(false); }
  }

  // Filtragem client-side
  const filtered = useMemo(() => {
    let arr = items;
    if (filtroTexto) {
      const t = filtroTexto.toLowerCase();
      arr = arr.filter((p) =>
        (p.numero_processo ?? "").toLowerCase().includes(t) ||
        (p.conteudo ?? "").toLowerCase().includes(t) ||
        (p.tribunal ?? "").toLowerCase().includes(t) ||
        (p.nome_advogado ?? "").toLowerCase().includes(t)
      );
    }
    if (filtroLeitura === "lidas") arr = arr.filter((p) => p.isRead);
    else if (filtroLeitura === "naolidas") arr = arr.filter((p) => !p.isRead);

    if (filtroPeriodo !== ALL) {
      const days = filtroPeriodo === "7" ? 7 : filtroPeriodo === "30" ? 30 : 90;
      const cutoff = Date.now() - days * 86400000;
      arr = arr.filter((p) => p.data_disponibilizacao && new Date(p.data_disponibilizacao).getTime() >= cutoff);
    }
    if (filtroAdvogado !== ALL) arr = arr.filter((p) => p.nome_advogado === filtroAdvogado);

    arr = [...arr].sort((a, b) => {
      if (ordenacao === "tribunal") return (a.tribunal ?? "").localeCompare(b.tribunal ?? "");
      const da = new Date(a.data_disponibilizacao ?? a.created_at).getTime();
      const db = new Date(b.data_disponibilizacao ?? b.created_at).getTime();
      return ordenacao === "antigo" ? da - db : db - da;
    });
    return arr;
  }, [items, filtroTexto, filtroLeitura, filtroPeriodo, filtroAdvogado, ordenacao]);

  const advogadosDisponiveis = useMemo(() => {
    const set = new Set(items.map((p) => p.nome_advogado).filter(Boolean) as string[]);
    return Array.from(set);
  }, [items]);

  const porFonte = useMemo(() => ({
    ComunicaPJe: filtered.filter((p) => p.meio === "ComunicaPJe"),
    DataJud: filtered.filter((p) => p.meio === "DataJud"),
  }), [filtered]);

  function exportar() {
    const visiveis = porFonte[tab];
    exportToCSV(
      visiveis.map((p) => ({
        tipo: p.tipo_comunicacao,
        meio: p.meio,
        processo: fmtCNJ(p.numero_processo),
        tribunal: p.tribunal,
        advogado: p.nome_advogado,
        destinatario: p.destinatario,
        data: fmtDate(p.data_disponibilizacao),
        conteudo: (p.conteudo ?? "").slice(0, 500),
      })),
      [
        { key: "tipo", label: "Tipo" },
        { key: "meio", label: "Fonte" },
        { key: "processo", label: "Processo" },
        { key: "tribunal", label: "Tribunal" },
        { key: "advogado", label: "Advogado" },
        { key: "destinatario", label: "Destinatário" },
        { key: "data", label: "Disponibilização" },
        { key: "conteudo", label: "Conteúdo" },
      ],
      `publicacoes-dje-${tab.toLowerCase()}-${new Date().toISOString().slice(0,10)}`
    );
  }

  // Aviso de sincronização parada: usa a última execução registrada em dje_sync_historico
  const [ultimaSync, setUltimaSync] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const { data } = await (supabase as any)
        .from("dje_sync_historico")
        .select("executado_em")
        .order("executado_em", { ascending: false })
        .limit(1)
        .maybeSingle();
      setUltimaSync(data?.executado_em ?? null);
    })();
  }, []);
  const horasDesdeSync = ultimaSync
    ? Math.floor((Date.now() - new Date(ultimaSync).getTime()) / 3_600_000)
    : null;
  const syncParada = horasDesdeSync !== null && horasDesdeSync >= 24;

  return (
    <ModulePage
      title="Publicações"
      description="Diário de Justiça Eletrônico — DJEN (Comunica PJe) + DataJud. Monitora publicações oficiais dos advogados do escritório e dispara alertas no menu lateral."
      icon={FileText}
    >
      {syncParada && (
        <Card className="p-3 rounded-2xl mb-4 border-amber-500/40 bg-amber-500/5">
          <div className="flex items-start gap-2 text-sm">
            <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <div className="flex-1">
              <div className="font-semibold text-amber-800 dark:text-amber-300">
                Sincronização automática parada há {horasDesdeSync}h
              </div>
              <div className="text-xs text-amber-700/80 dark:text-amber-300/70">
                Última execução: {new Date(ultimaSync!).toLocaleString("pt-BR")}. Clique em
                "Buscar no Comunica PJe" ou "Buscar no DataJud" para forçar uma nova sincronização.
                O cron oficial roda 06:30 e 14:00 BRT em dias úteis.
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Painel de busca */}
      <Card className="p-4 rounded-2xl mb-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <Label>OAB nº</Label>
            <Input value={oab} onChange={(e) => setOab(e.target.value)} />
          </div>
          <div>
            <Label>UF</Label>
            <Input value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} maxLength={2} />
          </div>
          <div className="md:col-span-2">
            <Label>Nome do advogado</Label>
            <Input value={advogado} onChange={(e) => setAdvogado(e.target.value)} />
          </div>
          <div>
            <Label>Nº do processo</Label>
            <Input value={numeroProcesso} onChange={(e) => setNumeroProcesso(e.target.value)} placeholder="Opcional" />
          </div>
          <div>
            <Label>Tribunal</Label>
            <Select value={tribunal} onValueChange={setTribunal}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TRIBUNAIS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Data início</Label>
            <Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
          </div>
          <div>
            <Label>Data fim</Label>
            <Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
          </div>
          <div>
            <Label>Tipo de comunicação</Label>
            <Select value={tipoComunicacao} onValueChange={setTipoComunicacao}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="CI">Citação (CI)</SelectItem>
                <SelectItem value="IN">Intimação (IN)</SelectItem>
                <SelectItem value="NT">Notificação (NT)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <Button onClick={buscarDataJud} disabled={loading}>
            <Search className="w-4 h-4" /> Buscar no DataJud
          </Button>
          <Button onClick={buscarPJe} disabled={loading} variant="secondary">
            <Search className="w-4 h-4" /> Buscar no Comunica PJe
          </Button>
          <Button onClick={() => buscarLocal(false)} disabled={loading} variant="outline">
            <RefreshCw className="w-4 h-4" /> Buscar no Cache Local
          </Button>
          <Button onClick={enriquecer} disabled={loading} variant="outline" className="ml-auto">
            <Sparkles className="w-4 h-4" /> Enriquecer
          </Button>
          <Button onClick={exportar} disabled={!filtered.length} variant="outline">
            <Download className="w-4 h-4" /> Exportar CSV
          </Button>
          <AdvogadosMonitoradosDialog />
        </div>
      </Card>

      <div className="mb-4">
        <HistoricoSyncPanel />
      </div>

      {/* Verificação por tribunal — feedback do "Buscar no DataJud" */}
      {verificacao && (
        <Card className="p-3 rounded-2xl mb-4 border-primary/20">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary" />
              Verificação da consulta DataJud
            </h3>
            <button
              onClick={() => setVerificacao(null)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Limpar
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {verificacao.map((v) => {
              const cfg = {
                pending: { Icon: Loader2, cls: "text-muted-foreground border-muted", label: "Consultando…", spin: true },
                success: { Icon: CheckCircle2, cls: "text-emerald-600 border-emerald-500/30 bg-emerald-500/5", label: "OK", spin: false },
                warning: { Icon: AlertTriangle, cls: "text-amber-600 border-amber-500/30 bg-amber-500/5", label: "Parcial", spin: false },
                error: { Icon: XCircle, cls: "text-red-600 border-red-500/30 bg-red-500/5", label: "Falhou", spin: false },
              }[v.status];
              const Icon = cfg.Icon;
              return (
                <div key={v.tribunal} className={`flex items-start gap-2 rounded-lg border p-2 ${cfg.cls}`}>
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.spin ? "animate-spin" : ""}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{v.tribunal}</span>
                      <span className="text-[10px] uppercase tracking-wider opacity-80">{cfg.label}</span>
                    </div>
                    {(v.status === "success" || v.status === "warning") && (
                      <div className="text-xs opacity-90 mt-0.5">
                        {v.processosTotal ?? 0} processos · {v.novas ?? 0} novas · {v.cached ?? 0} cache
                      </div>
                    )}
                    {v.mensagem && (
                      <div className="text-[11px] mt-1 opacity-80 line-clamp-2" title={v.mensagem}>
                        {v.mensagem}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Filtros client-side */}
      <Card className="p-3 rounded-2xl mb-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <Input placeholder="Buscar texto…" value={filtroTexto} onChange={(e) => setFiltroTexto(e.target.value)} />
          <Select value={filtroLeitura} onValueChange={setFiltroLeitura}>
            <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas</SelectItem>
              <SelectItem value="lidas">Lidas</SelectItem>
              <SelectItem value="naolidas">Não lidas</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filtroPeriodo} onValueChange={setFiltroPeriodo}>
            <SelectTrigger><SelectValue placeholder="Período" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              <SelectItem value="7">Últimos 7 dias</SelectItem>
              <SelectItem value="30">Últimos 30 dias</SelectItem>
              <SelectItem value="90">Últimos 90 dias</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filtroAdvogado} onValueChange={setFiltroAdvogado}>
            <SelectTrigger><SelectValue placeholder="Advogado" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              {advogadosDisponiveis.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={ordenacao} onValueChange={setOrdenacao}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="recente">Mais recente</SelectItem>
              <SelectItem value="antigo">Mais antigo</SelectItem>
              <SelectItem value="tribunal">Por tribunal</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
        <TabsList>
          <TabsTrigger value="ComunicaPJe">Comunica PJe ({porFonte.ComunicaPJe.length})</TabsTrigger>
          <TabsTrigger value="DataJud">DataJud ({porFonte.DataJud.length})</TabsTrigger>
        </TabsList>

        {(["ComunicaPJe", "DataJud"] as const).map((key) => (
          <TabsContent key={key} value={key} className="space-y-2 mt-3">
            {porFonte[key].length === 0 && (
              <Card className="p-8 text-center text-muted-foreground rounded-2xl">
                Nenhuma publicação encontrada nesta fonte. Use os botões de busca acima.
              </Card>
            )}
            {porFonte[key].map((p) => (
              <Card key={p.id} className="p-4 rounded-2xl hover:shadow-md transition-shadow">
                <div className="flex items-start gap-3">
                  <div className="pt-1">
                    {p.isRead
                      ? <CheckCircle2 className="w-4 h-4 text-muted-foreground" />
                      : <Circle className="w-4 h-4 text-blue-500 fill-blue-500" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      {tipoBadge(p.tipo_comunicacao)}
                      {fonteBadge(p.meio)}
                      <span className="font-mono text-sm">{fmtCNJ(p.numero_processo)}</span>
                      {p.tribunal && <Badge variant="outline">{p.siglatribunal ?? p.tribunal}</Badge>}
                    </div>
                    <div className="text-sm text-muted-foreground mb-1">
                      {p.nome_advogado && <span>{p.nome_advogado}</span>}
                      {p.destinatario && <span> · Cliente: {p.destinatario}</span>}
                      {" · "}
                      <span>{fmtDate(p.data_disponibilizacao)}</span>
                    </div>
                    <p className="text-sm line-clamp-2 whitespace-pre-wrap">{decodeHtml(p.conteudo).slice(0, 250)}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Button size="sm" variant="ghost" onClick={() => toggleLido(p)}>
                      {p.isRead ? "Marcar não lido" : "Marcar lido"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setDetail(p)}>
                      <Eye className="w-4 h-4" /> Detalhes
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
            {porFonte[key].length >= 500 && (
              <div className="flex justify-center pt-3">
                <Button variant="outline" onClick={carregarMais} disabled={loading}>
                  Carregar mais (500)
                </Button>
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {/* Dialog detalhes */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 flex-wrap">
              {detail && tipoBadge(detail.tipo_comunicacao)}
              {detail && fonteBadge(detail.meio)}
              <span className="font-mono">{fmtCNJ(detail?.numero_processo)}</span>
            </DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-muted-foreground">Tribunal:</span> {detail.tribunal ?? "-"}</div>
                <div><span className="text-muted-foreground">Sigla:</span> {detail.siglatribunal ?? "-"}</div>
                <div><span className="text-muted-foreground">Advogado:</span> {detail.nome_advogado ?? "-"}</div>
                <div><span className="text-muted-foreground">Destinatário:</span> {detail.destinatario ?? "-"}</div>
                <div><span className="text-muted-foreground">Disponibilização:</span> {fmtDate(detail.data_disponibilizacao)}</div>
                <div><span className="text-muted-foreground">Publicação:</span> {fmtDate(detail.data_publicacao)}</div>
                <div><span className="text-muted-foreground">Nº Comunicação:</span> {detail.numero_comunicacao ?? "-"}</div>
              </div>
              <div>
                <Label>Conteúdo integral</Label>
                <div className="mt-1 p-3 bg-muted rounded-lg whitespace-pre-wrap text-sm">{decodeHtml(detail.conteudo)}</div>
              </div>
              <details className="text-xs">
                <summary className="cursor-pointer text-muted-foreground">Raw data (JSON)</summary>
                <pre className="mt-2 p-3 bg-muted rounded-lg overflow-x-auto">{JSON.stringify(detail.raw_data, null, 2)}</pre>
              </details>
            </div>
          )}
          <DialogFooter>
            {detail && (
              <Button onClick={() => { toggleLido(detail); setDetail({ ...detail, isRead: !detail.isRead }); }}>
                {detail.isRead ? "Marcar como não lido" : "Marcar como lido"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
