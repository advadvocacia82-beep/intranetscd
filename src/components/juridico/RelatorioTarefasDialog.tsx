import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { Loader2, Download, Printer, Send, RefreshCw } from "lucide-react";
import { hojeLocalISO } from "@/lib/tarefas/prioridades";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import {
  montarLinhas, filtrarLinhas, indicadores, mensagemWhatsapp, periodoAno, periodoMes, situacao,
  ROTULO_SITUACAO, type FiltroStatus, type Periodo,
} from "@/lib/tarefas/relatorioTarefas";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const br = (d: string | null) => (d ? d.split("-").reverse().join("/") : "Sem prazo");

async function paginar(tabela: "advbox_tasks" | "advbox_tarefas_cache", cols: string) {
  const out: any[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from(tabela).select(cols).range(de, de + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export default function RelatorioTarefasDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const hoje = hojeLocalISO();
  const [anoAtual, mesAtual] = hoje.split("-").map(Number);
  const [colab, setColab] = useState("__all__");
  const [status, setStatus] = useState<FiltroStatus>("todas");
  const [tipoPeriodo, setTipoPeriodo] = useState<"tudo" | "mes" | "ano" | "custom">("tudo");
  const [mes, setMes] = useState(mesAtual);
  const [ano, setAno] = useState(anoAtual);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [grupo, setGrupo] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);

  const dados = useQuery({
    queryKey: ["relatorio-tarefas-dados"],
    enabled: open,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [cache, historico, colabs] = await Promise.all([
        paginar("advbox_tarefas_cache", "advbox_task_id, task, customers_display, process_number, date_deadline, created_at_advbox, status, synced_at, responsible_user_ids"),
        paginar("advbox_tasks", "advbox_id, title, raw"),
        supabase.from("colaboradores_advbox").select("advbox_user_id, nome").not("advbox_user_id", "is", null),
      ]);
      const nomes = new Map<number, string>();
      for (const c of colabs.data ?? []) if (c.advbox_user_id) nomes.set(Number(c.advbox_user_id), c.nome || `ID ${c.advbox_user_id}`);
      return montarLinhas(cache, historico, nomes);
    },
  });

  const grupos = useQuery({
    queryKey: ["relatorio-tarefas-grupos-comercial"],
    enabled: open,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("zapi-list-groups", { body: { sector: "comercial" } });
      if (error) throw new Error(await getEdgeFunctionErrorMessage(error, "Não foi possível carregar os grupos"));
      return data as { connected: boolean; groups: { group_id: string; group_name: string }[] };
    },
  });

  const colaboradores = useMemo(() => {
    const m = new Map<number, string>();
    for (const l of dados.data ?? []) m.set(l.colaboradorId, l.colaborador);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [dados.data]);

  const periodo: Periodo = tipoPeriodo === "mes" ? periodoMes(ano, mes)
    : tipoPeriodo === "ano" ? periodoAno(ano)
    : tipoPeriodo === "custom" ? { de: de || null, ate: ate || null }
    : { de: null, ate: null };

  const linhas = useMemo(() => filtrarLinhas(dados.data ?? [], {
    colaboradorId: colab === "__all__" ? null : Number(colab), status, periodo,
  }, hoje), [dados.data, colab, status, periodo.de, periodo.ate, hoje]);

  const ind = indicadores(linhas, hoje);
  const nomeColab = colab === "__all__" ? "Toda a equipe" : colaboradores.find(([id]) => String(id) === colab)?.[1] ?? "";
  const descPeriodo = tipoPeriodo === "mes" ? `${MESES[mes - 1]}/${ano}` : tipoPeriodo === "ano" ? String(ano)
    : tipoPeriodo === "custom" ? `${br(periodo.de)} a ${br(periodo.ate)}` : "Histórico completo";
  const titulo = `Relatório de tarefas — ${nomeColab} — ${descPeriodo}${status !== "todas" ? ` — ${({ pendentes: "Pendentes", atrasadas: "Atrasadas", concluidas: "Concluídas", sem_prazo: "Sem prazo" } as any)[status]}` : ""}`;

  useEffect(() => { setMensagem(mensagemWhatsapp(linhas, titulo, hoje)); }, [linhas, titulo, hoje]);

  const tabela = linhas.map((l) => [l.colaborador, l.cliente || "—", l.tarefa, l.responsaveis || "—", br(l.prazo), ROTULO_SITUACAO[situacao(l, hoje)]]);
  const cab = ["Colaborador", "Cliente", "Tarefa", "Responsável", "Prazo", "Status"];
  const nomeArq = `relatorio-tarefas-${hoje}`;

  const exportarExcel = () => {
    const wb = XLSX.utils.book_new();
    const resumo = [["Relatório", titulo], ["Gerado em", br(hoje)], [], ["Indicador", "Quantidade"],
      ["Total", ind.total], ["Concluídas", ind.concluidas], ["Pendentes", ind.pendentes], ["Atrasadas", ind.atrasadas], ["Sem prazo", ind.sem_prazo]];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resumo), "Resumo");
    const ws = XLSX.utils.aoa_to_sheet([cab, ...tabela]);
    ws["!cols"] = [{ wch: 28 }, { wch: 30 }, { wch: 40 }, { wch: 30 }, { wch: 12 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, ws, "Tarefas");
    XLSX.writeFile(wb, `${nomeArq}.xlsx`);
  };

  const exportarPdf = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(13); doc.text(titulo, 14, 14);
    doc.setFontSize(9);
    doc.text(`Gerado em ${br(hoje)} — Total ${ind.total} | Concluídas ${ind.concluidas} | Pendentes ${ind.pendentes} | Atrasadas ${ind.atrasadas} | Sem prazo ${ind.sem_prazo}`, 14, 21);
    autoTable(doc, { head: [cab], body: tabela, startY: 26, styles: { fontSize: 8 }, headStyles: { fillColor: [30, 64, 175] } });
    doc.save(`${nomeArq}.pdf`);
  };

  const enviar = async () => {
    const g = grupos.data?.groups.find((x) => x.group_id === grupo);
    if (!g) { toast.error("Escolha o grupo de WhatsApp"); return; }
    setEnviando(true);
    try {
      const { data, error } = await supabase.functions.invoke("tarefas-relatorio-enviar", {
        body: { groupId: g.group_id, groupName: g.group_name, message: mensagem, atrasadas: ind.atrasadas, pendentes: ind.pendentes },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast.success(`Relatório enviado para "${g.group_name}" pelo WhatsApp Comercial`);
    } catch (e) {
      toast.error(await getEdgeFunctionErrorMessage(e, "Falha ao enviar o relatório"));
    } finally { setEnviando(false); }
  };

  const anos = Array.from({ length: 4 }, (_, i) => anoAtual - i);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Relatório de tarefas</DialogTitle>
          <DialogDescription>Escolha o colaborador, o período e a situação. Confira a prévia antes de exportar ou enviar.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 md:grid-cols-4">
          <div className="space-y-1">
            <Label>Colaborador</Label>
            <Select value={colab} onValueChange={setColab}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Toda a equipe</SelectItem>
                {colaboradores.map(([id, n]) => <SelectItem key={id} value={String(id)}>{n}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Situação</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as FiltroStatus)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as tarefas</SelectItem>
                <SelectItem value="pendentes">Pendentes</SelectItem>
                <SelectItem value="atrasadas">Atrasadas</SelectItem>
                <SelectItem value="concluidas">Concluídas</SelectItem>
                <SelectItem value="sem_prazo">Sem prazo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Período</Label>
            <Select value={tipoPeriodo} onValueChange={(v) => setTipoPeriodo(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mes">Mês</SelectItem>
                <SelectItem value="ano">Ano</SelectItem>
                <SelectItem value="custom">Período personalizado</SelectItem>
                <SelectItem value="tudo">Histórico completo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2 items-end">
            {tipoPeriodo === "mes" && (
              <Select value={String(mes)} onValueChange={(v) => setMes(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{MESES.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
              </Select>
            )}
            {(tipoPeriodo === "mes" || tipoPeriodo === "ano") && (
              <Select value={String(ano)} onValueChange={(v) => setAno(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{anos.map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
              </Select>
            )}
            {tipoPeriodo === "custom" && (
              <>
                <Input type="date" value={de} onChange={(e) => setDe(e.target.value)} aria-label="De" />
                <Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Até" />
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Badge variant="secondary">Total {ind.total}</Badge>
          <Badge variant="secondary">Concluídas {ind.concluidas}</Badge>
          <Badge variant="secondary">Pendentes {ind.pendentes}</Badge>
          <Badge variant="destructive">Atrasadas {ind.atrasadas}</Badge>
          <Badge variant="outline">Sem prazo {ind.sem_prazo}</Badge>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" onClick={exportarExcel} disabled={!linhas.length}><Download className="h-3.5 w-3.5 mr-1" />Excel</Button>
            <Button size="sm" variant="outline" onClick={exportarPdf} disabled={!linhas.length}><Printer className="h-3.5 w-3.5 mr-1" />PDF</Button>
          </div>
        </div>

        <div className="rounded-xl border max-h-72 overflow-auto">
          {dados.isLoading ? (
            <div className="p-6 text-center text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin inline mr-2" />Carregando tarefas...</div>
          ) : dados.error ? (
            <p className="p-4 text-sm text-destructive">{(dados.error as Error).message}</p>
          ) : linhas.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Nenhuma tarefa encontrada com esses filtros.</p>
          ) : (
            <Table>
              <TableHeader><TableRow>{cab.map((c) => <TableHead key={c}>{c}</TableHead>)}</TableRow></TableHeader>
              <TableBody>
                {tabela.slice(0, 300).map((r, i) => (
                  <TableRow key={i}>{r.map((v, j) => <TableCell key={j} className="text-xs">{v}</TableCell>)}</TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
        {tabela.length > 300 && <p className="text-xs text-muted-foreground">Mostrando 300 de {tabela.length}. A exportação traz todas.</p>}

        <div className="space-y-2">
          <Label>Prévia da mensagem do WhatsApp</Label>
          <Textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} rows={8} className="font-mono text-xs" />
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1 flex-1 min-w-[240px]">
            <Label>Grupo de destino (WhatsApp Comercial)</Label>
            <Select value={grupo} onValueChange={setGrupo} disabled={!grupos.data?.groups?.length}>
              <SelectTrigger>
                <SelectValue placeholder={grupos.isLoading ? "Carregando grupos..." : grupos.data && !grupos.data.connected ? "WhatsApp Comercial desconectado" : "Escolha o grupo"} />
              </SelectTrigger>
              <SelectContent>
                {(grupos.data?.groups ?? []).map((g) => <SelectItem key={g.group_id} value={g.group_id}>{g.group_name}</SelectItem>)}
              </SelectContent>
            </Select>
            {grupos.error && <p className="text-xs text-destructive">{(grupos.error as Error).message}</p>}
          </div>
          <Button variant="outline" size="icon" onClick={() => grupos.refetch()} disabled={grupos.isFetching} title="Recarregar grupos">
            <RefreshCw className={`h-4 w-4 ${grupos.isFetching ? "animate-spin" : ""}`} />
          </Button>
          <Button onClick={enviar} disabled={enviando || !grupo || !linhas.length}>
            {enviando ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
            Enviar para o grupo
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
