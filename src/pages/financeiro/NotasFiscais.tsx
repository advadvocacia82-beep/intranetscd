/**
 * Financeiro → Notas Fiscais (NFS-e via Asaas).
 * Leitura pelo banco; toda emissão/consulta/cancelamento/envio/configuração passa pelas funções do servidor.
 * As regras de exibição (agrupamento por cobrança, "precisam de atenção", histórico) ficam em src/lib/nfse.ts.
 */
import { Fragment, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Ban, CheckCircle2, ChevronRight, Clock3, Download, FileCode2, FileText, Loader2, MoreHorizontal, Plus, Printer,
  RefreshCw, Replace, Search, Send, Settings2,
} from "lucide-react";
import { toast } from "sonner";
import ModulePage from "@/components/layout/ModulePage";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import {
  agruparPorCobranca, aguardandoLiberacao, dataDaNota, ENVIO_ROTULO, nomeDoCliente, paraImprimir, periodoAtalho, precisaDeAtencao,
  rotuloStatus, situacaoEnvio, STATUS_EM_ANDAMENTO, STATUS_NOTA, type GrupoNotas, type NotaLike,
} from "@/lib/nfse";
import { baixarBlob, buscarPdfs, imprimirPdf, juntarPdfs, montarZip, pdfBlob } from "@/lib/nfsePdf";
import { chamar, fmtBRL, fmtData, fmtDH, hojeISO, sbAny, Etiqueta, StatusBadge } from "@/components/financeiro/notas/comum";
import ConfiguracaoFiscal from "@/components/financeiro/notas/ConfiguracaoFiscal";
import EmitirNotaDialog from "@/components/financeiro/notas/EmitirNotaDialog";
import NotaDetalheSheet from "@/components/financeiro/notas/NotaDetalheSheet";
import CancelarNotaDialog from "@/components/financeiro/notas/CancelarNotaDialog";

type Cartao = "autorizadas" | "andamento" | "atencao" | "imprimir" | "liberacao";
type Periodo = "este_mes" | "mes_passado" | "tudo" | "personalizado";
const MOTIVO_SEM_PDF = "Só nota autorizada tem PDF oficial para imprimir ou baixar.";

/** Botão de ícone com explicação; desabilitado mostra o motivo. */
function IconeAcao({ rotulo, motivo, icone: Icone, onClick, ocupado }: { rotulo: string; motivo?: string | null; icone: any; onClick: () => void; ocupado?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={motivo ? 0 : -1} className="inline-flex">
          <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={rotulo} disabled={!!motivo || ocupado} onClick={(e) => { e.stopPropagation(); onClick(); }}>
            <Icone className="h-4 w-4" />
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{motivo ?? rotulo}</TooltipContent>
    </Tooltip>
  );
}

function EnvioCelula({ n }: { n: NotaLike }) {
  const e = situacaoEnvio(n);
  if (!e.tom) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <Etiqueta tom={e.tom}>{e.label}</Etiqueta>
      {e.quando && <span className="text-[11px] text-muted-foreground">{fmtDH(e.quando)}</span>}
    </span>
  );
}

export default function NotasFiscais() {
  const qc = useQueryClient();
  const { canEdit, canDelete } = useFinancialAccess();
  const mobile = useIsMobile();
  const hoje = hojeISO();

  const [busca, setBusca] = useState("");
  const [statusF, setStatusF] = useState("__all__");
  const [envioF, setEnvioF] = useState("__all__");
  const [periodo, setPeriodo] = useState<Periodo>("este_mes");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [cartao, setCartao] = useState<Cartao | null>(null);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());
  const [detalheId, setDetalheId] = useState<string | null>(null);
  const [emitir, setEmitir] = useState<{ substituir: NotaLike | null } | null>(null);
  const [cancelar, setCancelar] = useState<{ nota: NotaLike; substituir: boolean } | null>(null);
  const [enviar, setEnviar] = useState<NotaLike | null>(null);
  const [telefoneAlt, setTelefoneAlt] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);

  const { data: notasBrutas = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["notas-fiscais"],
    queryFn: async () => {
      const { data, error } = await sbAny.from("fin_notas_fiscais").select("*").order("created_at", { ascending: false }).limit(1000);
      if (error) throw error; return (data ?? []) as NotaLike[];
    },
    staleTime: 60_000,
  });
  const { data: cfg } = useQuery({
    queryKey: ["nf-config"], queryFn: async () => (await sbAny.from("fin_notas_config").select("*").eq("id", 1).maybeSingle()).data,
  });
  // Notas importadas do Asaas chegam sem nome: busca o nome no cadastro do cliente.
  const idsSemNome = useMemo(
    () => [...new Set(notasBrutas.filter((n) => !String(n.customer_name ?? "").trim()).map((n) => n.asaas_customer_id || n.payload?.customer).filter(Boolean).map(String))].sort(),
    [notasBrutas],
  );
  const { data: nomes } = useQuery({
    queryKey: ["nf-nomes-clientes", idsSemNome], enabled: idsSemNome.length > 0, staleTime: 5 * 60_000,
    queryFn: async () => {
      const m = new Map<string, string>();
      for (let i = 0; i < idsSemNome.length; i += 200) {
        const { data } = await sbAny.from("asaas_customers").select("asaas_id, name").in("asaas_id", idsSemNome.slice(i, i + 200));
        for (const c of data ?? []) if (c?.name) m.set(String(c.asaas_id), String(c.name));
      }
      return m;
    },
  });

  const notas = useMemo(() => notasBrutas.map((n) => ({ ...n, _nome: nomeDoCliente(n, nomes) })), [notasBrutas, nomes]);
  const porId = useMemo(() => new Map(notas.map((n) => [n.id, n])), [notas]);
  const grupos = useMemo(() => agruparPorCobranca(notas), [notas]);

  const intervalo = useMemo(() => {
    if (periodo === "tudo") return { de: "", ate: "" };
    if (periodo === "personalizado") return { de, ate };
    return periodoAtalho(periodo, hoje);
  }, [periodo, de, ate, hoje]);
  const noPeriodo = (n: NotaLike) => { const d = dataDaNota(n); return (!intervalo.de || d >= intervalo.de) && (!intervalo.ate || d <= intervalo.ate); };

  // Cartões: "Autorizadas" segue o período; os de trabalho (andamento, atenção, impressão, liberação)
  // olham TODAS as notas — uma pendência antiga não pode sumir por causa do filtro de mês.
  const principais = useMemo(() => grupos.map((g) => g.principal), [grupos]);
  const cartoes = useMemo(() => {
    const autorizadas = principais.filter((n) => n.status === "AUTHORIZED" && noPeriodo(n));
    return {
      autorizadas: { qtd: autorizadas.length, valor: autorizadas.reduce((s, n) => s + (Number(n.valor) || 0), 0) },
      andamento: principais.filter((n) => STATUS_EM_ANDAMENTO.includes(n.status)).length,
      atencao: principais.filter((n) => precisaDeAtencao(n, notas)).length,
      imprimir: principais.filter(paraImprimir),
      liberacao: principais.filter(aguardandoLiberacao).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [principais, notas, intervalo.de, intervalo.ate]);

  const combinaCartao = (n: NotaLike, c: Cartao) =>
    c === "autorizadas" ? n.status === "AUTHORIZED" && noPeriodo(n)
      : c === "andamento" ? STATUS_EM_ANDAMENTO.includes(n.status)
        : c === "atencao" ? precisaDeAtencao(n, notas)
          : c === "imprimir" ? paraImprimir(n)
            : aguardandoLiberacao(n);

  const visiveis = useMemo<GrupoNotas[]>(() => {
    const q = busca.trim().toLowerCase();
    return grupos.filter((g) => {
      const n = g.principal;
      if (cartao) { if (!combinaCartao(n, cartao)) return false; }
      else if (!noPeriodo(n)) return false;
      if (statusF !== "__all__" && n.status !== statusF && !g.falhas.some((f) => f.status === statusF)) return false;
      if (envioF !== "__all__" && !(n.status === "AUTHORIZED" && (envioF === "nenhum" ? !ENVIO_ROTULO[String(n.envio_status)] : n.envio_status === envioF))) return false;
      if (!q) return true;
      return [n, ...g.falhas].some((x) => `${x._nome ?? ""} ${x.numero ?? ""} ${x.descricao_servico ?? ""}`.toLowerCase().includes(q));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupos, cartao, statusF, envioF, busca, intervalo.de, intervalo.ate, notas]);

  const detalhe = detalheId ? porId.get(detalheId) ?? null : null;
  const selecionadasLista = useMemo(() => [...selecionadas].map((id) => porId.get(id)).filter(Boolean) as NotaLike[], [selecionadas, porId]);
  const selAutorizadas = selecionadasLista.filter((n) => n.status === "AUTHORIZED");
  const selLiberaveis = selecionadasLista.filter(aguardandoLiberacao);
  const todasVisiveisMarcadas = visiveis.length > 0 && visiveis.every((g) => selecionadas.has(g.principal.id));

  const atualizar = () => { qc.invalidateQueries({ queryKey: ["notas-fiscais"] }); };
  const alternar = (id: string) => setSelecionadas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const alternarTodas = () => setSelecionadas(todasVisiveisMarcadas ? new Set() : new Set(visiveis.map((g) => g.principal.id)));
  const clicarCartao = (c: Cartao) => { setCartao(cartao === c ? null : c); setSelecionadas(new Set()); };

  /* ───── PDF oficial: imprimir e baixar ───── */
  const avisarFalhas = (falhas: { nota_id: string; motivo: string }[]) => {
    if (!falhas.length) return;
    const primeira = porId.get(falhas[0].nota_id);
    toast.warning(`${falhas.length} nota(s) sem PDF disponível${primeira?.numero ? ` (ex.: nº ${primeira.numero})` : ""}: ${falhas[0].motivo}`);
  };
  const imprimirNotas = async (lista: NotaLike[]) => {
    const ids = lista.filter((n) => n.status === "AUTHORIZED").map((n) => n.id);
    if (!ids.length) return toast.error(MOTIVO_SEM_PDF);
    setOcupado("pdf");
    try {
      const r = await buscarPdfs(ids);
      avisarFalhas(r.falhas);
      if (!r.arquivos.length) return;
      await imprimirPdf(await juntarPdfs(r.arquivos));
      await chamar("asaas-invoices", { action: "marcar_impressa", nota_ids: r.arquivos.map((a) => a.nota_id) });
      toast.success(r.arquivos.length === 1 ? "Nota enviada para impressão." : `${r.arquivos.length} notas enviadas para impressão, num único documento.`);
      atualizar();
    } catch (e: any) { toast.error(e?.message || "Não foi possível imprimir."); } finally { setOcupado(null); }
  };
  const baixarNotas = async (lista: NotaLike[], nomeZip: string) => {
    const ids = lista.filter((n) => n.status === "AUTHORIZED").map((n) => n.id);
    if (!ids.length) return toast.error("Nenhuma nota autorizada para baixar.");
    setOcupado("pdf");
    try {
      const r = await buscarPdfs(ids);
      avisarFalhas(r.falhas);
      if (!r.arquivos.length) return;
      if (r.arquivos.length === 1) baixarBlob(pdfBlob(r.arquivos[0].bytes), r.arquivos[0].nome);
      else baixarBlob(await montarZip(r.arquivos), nomeZip);
      toast.success(r.arquivos.length === 1 ? "PDF baixado." : `${r.arquivos.length} notas baixadas em um arquivo .zip.`);
    } catch (e: any) { toast.error(e?.message || "Não foi possível baixar."); } finally { setOcupado(null); }
  };
  const nomeZipPeriodo = () => `NFSe_${intervalo.de || "inicio"}_a_${intervalo.ate || hoje}.zip`;

  /* ───── Ações por nota ───── */
  const consultar = async (n: NotaLike) => {
    setOcupado(n.id);
    try {
      const r = await chamar("asaas-invoices", { action: "consultar", nota_id: n.id });
      toast.success(`Status: ${rotuloStatus(r.status)}`); atualizar();
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(null); }
  };
  const confirmarEnvio = async () => {
    if (!enviar) return;
    setOcupado("envio");
    try {
      const r = await chamar("asaas-invoices", { action: "enviar_cliente", nota_id: enviar.id, telefone: telefoneAlt.trim() || null });
      toast.success(r?.agendada_para && new Date(r.agendada_para).getTime() > Date.now() + 60_000
        ? `Envio agendado para ${fmtDH(r.agendada_para)} (fora do horário de envio).` : "Nota colocada na fila de envio do WhatsApp.");
      setEnviar(null); setTelefoneAlt(""); atualizar();
    } catch (e: any) { toast.error(e.message); atualizar(); } finally { setOcupado(null); }
  };
  const liberar = async (lista: NotaLike[]) => {
    if (!lista.length) return;
    setOcupado("liberar");
    try {
      const r = await chamar("asaas-invoices", { action: "liberar_envio", nota_ids: lista.map((n) => n.id) });
      if (r?.liberadas) toast.success(`${r.liberadas} envio(s) liberado(s).`);
      if (r?.falhas?.length) toast.warning(`${r.falhas.length} não liberado(s): ${r.falhas[0].erro}`);
      setSelecionadas(new Set()); atualizar();
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(null); }
  };

  const acoesDetalhe = {
    imprimir: (n: NotaLike) => imprimirNotas([n]),
    baixar: (n: NotaLike) => baixarNotas([n], ""),
    enviar: (n: NotaLike) => { setTelefoneAlt(""); setEnviar(n); },
    cancelar: (n: NotaLike, substituir: boolean) => setCancelar({ nota: n, substituir }),
    emitirSubstituta: (n: NotaLike) => { setDetalheId(null); setEmitir({ substituir: n }); },
    abrirNota: (id: string) => setDetalheId(id),
  };

  const MenuAcoes = ({ n }: { n: NotaLike }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Mais ações" onClick={(e) => e.stopPropagation()}><MoreHorizontal className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem disabled={!canEdit || !n.asaas_invoice_id} onSelect={() => consultar(n)}><RefreshCw className="h-4 w-4 mr-2" />Atualizar status</DropdownMenuItem>
        <DropdownMenuItem disabled={!canEdit || n.status !== "AUTHORIZED" || n.envio_status === "na_fila"} onSelect={() => acoesDetalhe.enviar(n)}>
          <Send className="h-4 w-4 mr-2" />{n.envio_status === "enviada" ? "Reenviar ao cliente" : "Enviar ao cliente"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!canDelete || !n.asaas_invoice_id || !["AUTHORIZED", "SCHEDULED", "SYNCHRONIZED", "CANCELLATION_DENIED"].includes(n.status)} onSelect={() => acoesDetalhe.cancelar(n, false)}>
          <Ban className="h-4 w-4 mr-2" />Cancelar nota
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canDelete || !n.asaas_invoice_id || n.status !== "AUTHORIZED"} onSelect={() => acoesDetalhe.cancelar(n, true)}>
          <Replace className="h-4 w-4 mr-2" />Cancelar e emitir nova
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const Acoes = ({ n }: { n: NotaLike }) => {
    const motivo = n.status === "AUTHORIZED" ? null : MOTIVO_SEM_PDF;
    return (
      <div className="flex items-center justify-end">
        <IconeAcao rotulo="Imprimir" motivo={motivo} icone={Printer} ocupado={ocupado === "pdf"} onClick={() => imprimirNotas([n])} />
        <IconeAcao rotulo="Baixar PDF" motivo={motivo} icone={Download} ocupado={ocupado === "pdf"} onClick={() => baixarNotas([n], "")} />
        <IconeAcao rotulo="Abrir XML" motivo={n.status !== "AUTHORIZED" ? "Só nota autorizada tem XML." : !n.xml_url ? "XML ainda não disponível no Asaas." : null} icone={FileCode2}
          onClick={() => window.open(String(n.xml_url), "_blank", "noopener")} />
        <MenuAcoes n={n} />
      </div>
    );
  };
  const ClienteCelula = ({ n }: { n: NotaLike }) => (
    <span className="line-clamp-2 break-words">
      {n._nome ?? <span className="text-muted-foreground">Cliente não identificado</span>}
      {!n.asaas_payment_id && <Etiqueta tom="cinza" className="ml-1.5 align-middle px-1.5 text-[10px]">Avulsa</Etiqueta>}
    </span>
  );

  const CARTOES: { id: Cartao; rotulo: string; valor: string; detalhe?: string; icone: any; alerta?: boolean }[] = [
    { id: "autorizadas", rotulo: "Autorizadas no período", valor: String(cartoes.autorizadas.qtd), detalhe: fmtBRL(cartoes.autorizadas.valor), icone: CheckCircle2 },
    { id: "andamento", rotulo: "Em andamento", valor: String(cartoes.andamento), icone: Clock3 },
    { id: "atencao", rotulo: "Precisam de atenção", valor: String(cartoes.atencao), icone: AlertTriangle, alerta: cartoes.atencao > 0 },
    { id: "imprimir", rotulo: "Para imprimir", valor: String(cartoes.imprimir.length), icone: Printer },
    { id: "liberacao", rotulo: "Aguardando liberação", valor: String(cartoes.liberacao), icone: Send },
  ];
  const autorizadasVisiveis = visiveis.map((g) => g.principal).filter((n) => n.status === "AUTHORIZED");

  return (
    <ModulePage title="Notas Fiscais" description="Notas de serviço (NFS-e) emitidas pelo Asaas" icon={FileText}
      headerAction={canEdit ? <Button onClick={() => setEmitir({ substituir: null })}><Plus className="h-4 w-4 mr-1" />Emitir nota</Button> : undefined}>
      <Tabs defaultValue="notas">
        <TabsList><TabsTrigger value="notas">Notas</TabsTrigger><TabsTrigger value="config"><Settings2 className="h-4 w-4 mr-1" />Configuração fiscal</TabsTrigger></TabsList>
        <TabsContent value="notas" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {CARTOES.map((c) => (
              <button key={c.id} type="button" aria-pressed={cartao === c.id} onClick={() => clicarCartao(c.id)}
                className={cn("rounded-2xl border bg-card p-4 text-left shadow-sm transition-colors hover:bg-muted/50", cartao === c.id && "border-primary ring-1 ring-primary")}>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><c.icone className={cn("h-3.5 w-3.5", c.alerta && "text-destructive")} />{c.rotulo}</span>
                <span className={cn("block text-xl font-bold tracking-tight mt-1.5", c.alerta && "text-destructive")}>{c.valor}</span>
                {c.detalhe && <span className="block text-xs text-muted-foreground">{c.detalhe}</span>}
              </button>
            ))}
          </div>

          {cartao === "imprimir" && cartoes.imprimir.length > 0 && (
            <div className="rounded-2xl border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{cartoes.imprimir.length} nota(s) para imprimir, já com o PDF oficial guardado.</span>
              <Button size="sm" disabled={ocupado === "pdf"} onClick={() => imprimirNotas(cartoes.imprimir)}>
                {ocupado === "pdf" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Printer className="h-4 w-4 mr-1" />}Imprimir todas
              </Button>
            </div>
          )}

          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px]"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" aria-label="Buscar nota" placeholder="Cliente, número ou serviço" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
            <Select value={statusF} onValueChange={setStatusF}><SelectTrigger className="w-[168px]" aria-label="Status da nota"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="__all__">Todos os status</SelectItem>{Object.entries(STATUS_NOTA).map(([k, s]) => <SelectItem key={k} value={k}>{s.label}</SelectItem>)}</SelectContent></Select>
            <Select value={envioF} onValueChange={setEnvioF}><SelectTrigger className="w-[186px]" aria-label="Situação do envio"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="__all__">Qualquer envio</SelectItem>
                {Object.entries(ENVIO_ROTULO).map(([k, s]) => <SelectItem key={k} value={k}>{s.label}</SelectItem>)}
                <SelectItem value="nenhum">Não enviada</SelectItem></SelectContent></Select>
            <Select value={cartao && cartao !== "autorizadas" ? "tudo" : periodo} disabled={!!cartao && cartao !== "autorizadas"} onValueChange={(v) => setPeriodo(v as Periodo)}>
              <SelectTrigger className="w-[158px]" aria-label="Período"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="este_mes">Este mês</SelectItem><SelectItem value="mes_passado">Mês passado</SelectItem>
                <SelectItem value="tudo">Todo o período</SelectItem><SelectItem value="personalizado">Personalizado</SelectItem></SelectContent></Select>
            {periodo === "personalizado" && !(cartao && cartao !== "autorizadas") && (
              <>
                <Input type="date" aria-label="De" value={de} onChange={(e) => setDe(e.target.value)} className="w-[150px]" />
                <Input type="date" aria-label="Até" value={ate} onChange={(e) => setAte(e.target.value)} className="w-[150px]" />
              </>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <span><Button variant="outline" disabled={!autorizadasVisiveis.length || ocupado === "pdf"} onClick={() => baixarNotas(autorizadasVisiveis, nomeZipPeriodo())}>
                  <Download className="h-4 w-4 mr-1" />Baixar notas do período</Button></span>
              </TooltipTrigger>
              <TooltipContent>Baixa em .zip os PDFs das notas autorizadas que estão na lista (para a contabilidade).</TooltipContent>
            </Tooltip>
          </div>

          {selecionadas.size > 0 && (
            <div className="rounded-2xl border border-primary/40 bg-primary/5 p-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium mr-auto">{selecionadas.size} nota(s) selecionada(s)</span>
              <Button size="sm" variant="outline" disabled={!selAutorizadas.length || ocupado === "pdf"} onClick={() => imprimirNotas(selAutorizadas)}><Printer className="h-4 w-4 mr-1" />Imprimir selecionadas</Button>
              <Button size="sm" variant="outline" disabled={!selAutorizadas.length || ocupado === "pdf"} onClick={() => baixarNotas(selAutorizadas, `NFSe_selecionadas_${hoje}.zip`)}><Download className="h-4 w-4 mr-1" />Baixar selecionadas</Button>
              {canDelete && <Button size="sm" disabled={!selLiberaveis.length || ocupado === "liberar"} onClick={() => liberar(selLiberaveis)}><Send className="h-4 w-4 mr-1" />Liberar envio ({selLiberaveis.length})</Button>}
              <Button size="sm" variant="ghost" onClick={() => setSelecionadas(new Set())}>Limpar</Button>
            </div>
          )}

          {isError ? (
            <Card className="rounded-2xl p-8 text-sm text-destructive">Não foi possível carregar as notas. <Button size="sm" variant="outline" onClick={() => refetch()}>Tentar novamente</Button></Card>
          ) : mobile ? (
            <div className="space-y-2">
              {isLoading && <p className="text-center text-sm text-muted-foreground py-6">Carregando…</p>}
              {!isLoading && visiveis.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">Nenhuma nota neste filtro.</p>}
              {visiveis.map((g) => {
                const n = g.principal;
                return (
                  <Card key={g.chave} className="rounded-2xl p-3 text-sm space-y-2" onClick={() => setDetalheId(n.id)}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex items-center gap-2"><Checkbox checked={selecionadas.has(n.id)} onCheckedChange={() => alternar(n.id)} onClick={(e) => e.stopPropagation()} aria-label="Selecionar nota" /><StatusBadge s={n.status} /></span>
                      <span className="font-semibold">{fmtBRL(n.valor)}</span>
                    </div>
                    <p className="font-medium"><ClienteCelula n={n} /></p>
                    <p className="text-xs text-muted-foreground">{n.numero ? `Nº ${n.numero} · ` : ""}{fmtData(dataDaNota(n))}</p>
                    <div className="flex items-center justify-between"><EnvioCelula n={n} /><Acoes n={n} /></div>
                    {g.falhas.length > 0 && <p className="text-xs text-muted-foreground">{g.falhas.length} tentativa(s) com falha nesta cobrança</p>}
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="rounded-2xl overflow-hidden">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10"><Checkbox checked={todasVisiveisMarcadas} onCheckedChange={alternarTodas} aria-label="Selecionar todas as notas da lista" /></TableHead>
                    <TableHead className="w-[150px]">Status</TableHead>
                    <TableHead className="w-[84px]">Nº da nota</TableHead>
                    <TableHead className="w-[96px]">Data</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead className="w-[124px] text-right">Valor</TableHead>
                    <TableHead className="w-[160px]">Envio</TableHead>
                    <TableHead className="w-[150px] text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">Carregando…</TableCell></TableRow>}
                  {!isLoading && visiveis.length === 0 && (
                    <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      {notas.length === 0 ? "Nenhuma nota fiscal ainda." : "Nenhuma nota neste filtro."}
                    </TableCell></TableRow>
                  )}
                  {visiveis.map((g) => {
                    const n = g.principal;
                    const aberto = expandidos.has(g.chave);
                    return (
                      <Fragment key={g.chave}>
                        <TableRow className="cursor-pointer" data-state={selecionadas.has(n.id) ? "selected" : undefined} onClick={() => setDetalheId(n.id)}>
                          <TableCell onClick={(e) => e.stopPropagation()}><Checkbox checked={selecionadas.has(n.id)} onCheckedChange={() => alternar(n.id)} aria-label="Selecionar nota" /></TableCell>
                          <TableCell><StatusBadge s={n.status} /></TableCell>
                          <TableCell>{n.numero ?? "—"}</TableCell>
                          <TableCell>{fmtData(dataDaNota(n))}</TableCell>
                          <TableCell><ClienteCelula n={n} /></TableCell>
                          <TableCell className="text-right font-medium">{fmtBRL(n.valor)}</TableCell>
                          <TableCell><EnvioCelula n={n} /></TableCell>
                          <TableCell className="text-right"><Acoes n={n} /></TableCell>
                        </TableRow>
                        {g.falhas.length > 0 && (
                          <TableRow className="hover:bg-transparent">
                            <TableCell />
                            <TableCell colSpan={7} className="py-1.5">
                              <button type="button" aria-expanded={aberto} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                                onClick={() => setExpandidos((s) => { const x = new Set(s); if (x.has(g.chave)) x.delete(g.chave); else x.add(g.chave); return x; })}>
                                <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", aberto && "rotate-90")} />
                                {g.falhas.length} {g.falhas.length === 1 ? "tentativa com falha" : "tentativas com falha"}
                              </button>
                            </TableCell>
                          </TableRow>
                        )}
                        {aberto && g.falhas.map((f) => (
                          <TableRow key={f.id} className="cursor-pointer bg-muted/30" onClick={() => setDetalheId(f.id)}>
                            <TableCell />
                            <TableCell><StatusBadge s={f.status} /></TableCell>
                            <TableCell>{f.numero ?? "—"}</TableCell>
                            <TableCell>{fmtData(dataDaNota(f))}</TableCell>
                            <TableCell colSpan={3} className="text-xs text-muted-foreground"><span className="line-clamp-2 break-words">{f.erro ? String(f.erro) : "Tentativa sem detalhe do erro."}</span></TableCell>
                            <TableCell className="text-right text-xs">{fmtBRL(f.valor)}</TableCell>
                          </TableRow>
                        ))}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>
        <TabsContent value="config"><ConfiguracaoFiscal cfg={cfg} podeAlterar={!!canDelete} /></TabsContent>
      </Tabs>

      {emitir && <EmitirNotaDialog open onClose={() => setEmitir(null)} cfg={cfg} notas={notas} substituir={emitir.substituir} />}
      {detalhe && (
        <NotaDetalheSheet key={detalhe.id} nota={detalhe} nomeCliente={detalhe._nome ?? null} notas={notas} podeEditar={!!canEdit} podeCancelar={!!canDelete}
          ocupadoPdf={ocupado === "pdf"} acoes={acoesDetalhe} onClose={() => setDetalheId(null)} />
      )}
      {cancelar && (
        <CancelarNotaDialog nota={cancelar.nota} nomeCliente={cancelar.nota._nome ?? null} substituir={cancelar.substituir}
          onClose={() => setCancelar(null)}
          onCancelada={(status) => {
            const { nota, substituir } = cancelar;
            setCancelar(null);
            if (substituir) { setDetalheId(null); setEmitir({ substituir: { ...nota, status } }); }
          }} />
      )}

      <Dialog open={!!enviar} onOpenChange={(o) => { if (!o) setEnviar(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{enviar?.envio_status === "enviada" ? "Reenviar a nota ao cliente" : "Enviar a nota ao cliente"}</DialogTitle>
            <DialogDescription>O PDF oficial vai pelo WhatsApp do escritório, com a mensagem configurada.</DialogDescription>
          </DialogHeader>
          {enviar && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border p-3">
                <p className="font-medium">NFS-e nº {enviar.numero ?? "sem número"} · {fmtBRL(enviar.valor)}</p>
                <p>{enviar._nome ?? "Cliente não identificado"}</p>
                {enviar.envio_status === "enviada" && <p className="text-amber-700 dark:text-amber-400 mt-1">Esta nota já foi enviada em {fmtDH(enviar.enviada_em)}. O cliente vai receber de novo.</p>}
              </div>
              <div>
                <Label htmlFor="nf-tel">Enviar para outro telefone (opcional)</Label>
                <Input id="nf-tel" inputMode="tel" placeholder={enviar.envio_telefone ? `Padrão: ${enviar.envio_telefone}` : "DDD + número; em branco usa o do cadastro"} value={telefoneAlt} onChange={(e) => setTelefoneAlt(e.target.value)} />
                <p className="text-xs text-muted-foreground mt-1">O número é conferido no WhatsApp antes de entrar na fila.</p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEnviar(null)}>Voltar</Button>
            <Button onClick={confirmarEnvio} disabled={ocupado === "envio"}>{ocupado === "envio" && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}<Send className="h-4 w-4 mr-1" />Enviar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
