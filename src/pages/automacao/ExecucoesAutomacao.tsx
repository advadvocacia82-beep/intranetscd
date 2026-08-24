/**
 * /automacao/execucoes — todos os processos que estão passando pelos fluxos.
 *
 * A paginação, a busca e os filtros acontecem NO SERVIDOR (RPC `flow_execucoes_listar`),
 * porque a tela precisa aguentar milhares de execuções sem travar o navegador.
 * Quem vê o quê é decidido pelo banco: administração e coordenação veem tudo;
 * os demais veem apenas as execuções em que são responsáveis por alguma tarefa.
 */

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Download,
  Eye,
  Filter,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TimelineExecucao } from "@/components/automacao/TimelineExecucao";
import { useFluxosLista } from "@/hooks/useAutomacaoFluxos";
import {
  carregarTodasExecucoes,
  useExecucoes,
  usePausarExecucoes,
  type ExecucaoFiltros,
  type ExecucaoLinha,
} from "@/hooks/useAutomacaoExecucoes";
import { useUserRole } from "@/hooks/useUserRole";

const TODOS = "__all__";

const STATUS_ROTULO: Record<string, { texto: string; variante: "default" | "secondary" | "outline" | "destructive" }> = {
  ativo: { texto: "Em andamento", variante: "default" },
  concluido: { texto: "Concluído", variante: "secondary" },
  pausado: { texto: "Pausado", variante: "outline" },
  em_excecao: { texto: "Com pendência", variante: "destructive" },
  cancelado: { texto: "Cancelado", variante: "outline" },
};

function dataCurta(valor?: string | null): string {
  if (!valor) return "—";
  const d = new Date(valor.length <= 10 ? `${valor}T12:00:00` : valor);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR");
}

function atrasado(linha: ExecucaoLinha): boolean {
  const hoje = new Date().toISOString().slice(0, 10);
  if (linha.task_status === "concluida") return false;
  return !!(
    (linha.prazo_interno && linha.prazo_interno < hoje) ||
    (linha.prazo_final && linha.prazo_final < hoje)
  );
}

export default function ExecucoesAutomacao() {
  const { isAdmin, role } = useUserRole();
  const podeOperar = isAdmin || role === "advogado";

  const [filtros, setFiltros] = useState<ExecucaoFiltros>({
    pagina: 1,
    tamanho: 25,
    ordenar: "prazo",
    direcao: "asc",
    busca: "",
  });
  const [buscaTexto, setBuscaTexto] = useState("");
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [detalhe, setDetalhe] = useState<ExecucaoLinha | null>(null);
  const [acaoMassa, setAcaoMassa] = useState<"pausar" | "retomar" | null>(null);
  const [justificativa, setJustificativa] = useState("");
  const [exportando, setExportando] = useState(false);

  const { data, isLoading, error, refetch, isFetching } = useExecucoes(filtros);
  const { data: fluxos } = useFluxosLista();
  const pausar = usePausarExecucoes();

  const areas = useMemo(
    () => Array.from(new Set((fluxos ?? []).map((f) => f.area).filter(Boolean))) as string[],
    [fluxos],
  );

  const total = data?.total ?? 0;
  const linhas = data?.linhas ?? [];
  const paginas = Math.max(1, Math.ceil(total / filtros.tamanho));

  function patch(p: Partial<ExecucaoFiltros>) {
    setFiltros((f) => ({ ...f, pagina: 1, ...p }));
    setSelecionadas([]);
  }

  function aplicarBusca() {
    patch({ busca: buscaTexto });
  }

  async function exportar() {
    setExportando(true);
    try {
      const todas = await carregarTodasExecucoes(filtros);
      if (todas.length === 0) {
        toast.info("Nada para exportar com os filtros atuais.");
        return;
      }
      const planilha = todas.map((l) => ({
        Cliente: l.cliente_nome ?? "",
        Processo: l.processo_numero ?? "",
        Fluxo: l.fluxo_nome ?? "",
        Versão: l.numero_versao ?? "",
        Área: l.area ?? "",
        Situação: STATUS_ROTULO[l.status]?.texto ?? l.status,
        "Etapa atual": l.current_step_key ?? "",
        Responsável: l.responsavel_nome ?? "",
        "Prazo interno": dataCurta(l.prazo_interno),
        "Prazo final": dataCurta(l.prazo_final),
        "Pendências abertas": l.excecoes_abertas,
        "Iniciado em": dataCurta(l.iniciado_em),
        "Concluído em": dataCurta(l.concluido_em),
      }));
      const ws = XLSX.utils.json_to_sheet(planilha);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Execuções");
      XLSX.writeFile(wb, `execucoes-automacao-${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success(`${todas.length} execução(ões) exportada(s).`);
    } catch (e: any) {
      toast.error(e?.message ?? "Não foi possível exportar agora.");
    } finally {
      setExportando(false);
    }
  }

  function confirmarMassa() {
    if (!acaoMassa) return;
    pausar.mutate(
      { ids: selecionadas, pausar: acaoMassa === "pausar", justificativa },
      {
        onSuccess: () => {
          setAcaoMassa(null);
          setJustificativa("");
          setSelecionadas([]);
        },
      },
    );
  }

  const todasMarcadas = linhas.length > 0 && selecionadas.length === linhas.length;

  return (
    <div className="space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Execuções</h1>
          <p className="text-sm text-muted-foreground">
            Cada linha é um processo caminhando por um fluxo. Clique em ver histórico para
            acompanhar tudo o que já aconteceu.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="gap-1" onClick={() => refetch()}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button size="sm" variant="outline" className="gap-1" onClick={exportar} disabled={exportando}>
            {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Exportar Excel
          </Button>
        </div>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Não foi possível carregar as execuções agora. Clique em Atualizar para tentar de novo.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[220px] flex-1 space-y-1">
              <Label className="text-xs">Buscar por cliente ou número do processo</Label>
              <div className="flex gap-2">
                <Input
                  value={buscaTexto}
                  onChange={(e) => setBuscaTexto(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && aplicarBusca()}
                  placeholder="Ex.: Maria ou 0801234-56.2024.8.10.0001"
                  className="h-9"
                />
                <Button size="sm" variant="secondary" className="h-9 gap-1" onClick={aplicarBusca}>
                  <Search className="h-4 w-4" />
                  Buscar
                </Button>
              </div>
            </div>

            <div className="w-[180px] space-y-1">
              <Label className="text-xs">Fluxo</Label>
              <Select
                value={filtros.flowId ?? TODOS}
                onValueChange={(v) => patch({ flowId: v === TODOS ? null : v })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos os fluxos</SelectItem>
                  {(fluxos ?? []).map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-[150px] space-y-1">
              <Label className="text-xs">Área</Label>
              <Select
                value={filtros.area ?? TODOS}
                onValueChange={(v) => patch({ area: v === TODOS ? null : v })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todas</SelectItem>
                  {areas.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-[160px] space-y-1">
              <Label className="text-xs">Situação</Label>
              <Select
                value={filtros.status ?? TODOS}
                onValueChange={(v) => patch({ status: v === TODOS ? null : v })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todas</SelectItem>
                  {Object.entries(STATUS_ROTULO).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v.texto}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-[150px] space-y-1">
              <Label className="text-xs">Início de</Label>
              <Input
                type="date"
                className="h-9"
                value={filtros.de ?? ""}
                onChange={(e) => patch({ de: e.target.value || null })}
              />
            </div>
            <div className="w-[150px] space-y-1">
              <Label className="text-xs">Início até</Label>
              <Input
                type="date"
                className="h-9"
                value={filtros.ate ?? ""}
                onChange={(e) => patch({ ate: e.target.value || null })}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t pt-3">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Filter className="h-3 w-3" />
              Atalhos:
            </span>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={!!filtros.atrasadas}
                onCheckedChange={(c) => patch({ atrasadas: !!c })}
              />
              Só com prazo estourado
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={!!filtros.emExcecao}
                onCheckedChange={(c) => patch({ emExcecao: !!c })}
              />
              Só com pendência aberta
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={filtros.paradasDias === 7}
                onCheckedChange={(c) => patch({ paradasDias: c ? 7 : null })}
              />
              Paradas há mais de 7 dias
            </label>
            <div className="ml-auto flex items-center gap-2">
              <Label className="text-xs">Ordenar por</Label>
              <Select
                value={`${filtros.ordenar}:${filtros.direcao}`}
                onValueChange={(v) => {
                  const [ordenar, direcao] = v.split(":") as [ExecucaoFiltros["ordenar"], "asc" | "desc"];
                  patch({ ordenar, direcao });
                }}
              >
                <SelectTrigger className="h-8 w-[210px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="prazo:asc">Prazo mais próximo primeiro</SelectItem>
                  <SelectItem value="prazo:desc">Prazo mais distante primeiro</SelectItem>
                  <SelectItem value="atualizacao:desc">Movimentação mais recente</SelectItem>
                  <SelectItem value="atualizacao:asc">Movimentação mais antiga</SelectItem>
                  <SelectItem value="status:asc">Situação</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {podeOperar && selecionadas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-3">
          <span className="text-sm">{selecionadas.length} selecionada(s)</span>
          <Button size="sm" variant="outline" className="gap-1" onClick={() => setAcaoMassa("pausar")}>
            <PauseCircle className="h-4 w-4" />
            Pausar
          </Button>
          <Button size="sm" variant="outline" className="gap-1" onClick={() => setAcaoMassa("retomar")}>
            <PlayCircle className="h-4 w-4" />
            Retomar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelecionadas([])}>
            Limpar seleção
          </Button>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {podeOperar && (
                    <TableHead className="w-10">
                      <Checkbox
                        checked={todasMarcadas}
                        onCheckedChange={(c) =>
                          setSelecionadas(c ? linhas.map((l) => l.id) : [])
                        }
                        aria-label="Selecionar todas desta página"
                      />
                    </TableHead>
                  )}
                  <TableHead>Cliente e processo</TableHead>
                  <TableHead>Fluxo</TableHead>
                  <TableHead>Etapa atual</TableHead>
                  <TableHead>Responsável</TableHead>
                  <TableHead>Prazos</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead className="text-right">Histórico</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={podeOperar ? 8 : 7}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}

                {!isLoading && linhas.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={podeOperar ? 8 : 7}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      Nenhuma execução encontrada com esses filtros.
                    </TableCell>
                  </TableRow>
                )}

                {linhas.map((l) => {
                  const st = STATUS_ROTULO[l.status] ?? { texto: l.status, variante: "outline" as const };
                  return (
                    <TableRow key={l.id} className={atrasado(l) ? "bg-destructive/5" : undefined}>
                      {podeOperar && (
                        <TableCell>
                          <Checkbox
                            checked={selecionadas.includes(l.id)}
                            onCheckedChange={(c) =>
                              setSelecionadas((s) =>
                                c ? [...s, l.id] : s.filter((x) => x !== l.id),
                              )
                            }
                            aria-label="Selecionar execução"
                          />
                        </TableCell>
                      )}
                      <TableCell>
                        <p className="font-medium">{l.cliente_nome || "Cliente não informado"}</p>
                        <p className="text-xs text-muted-foreground">{l.processo_numero || "—"}</p>
                      </TableCell>
                      <TableCell className="text-sm">
                        {l.fluxo_nome ?? "—"}
                        {l.numero_versao ? (
                          <span className="text-muted-foreground"> v{l.numero_versao}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-sm">{l.current_step_key ?? "—"}</TableCell>
                      <TableCell className="text-sm">{l.responsavel_nome ?? "—"}</TableCell>
                      <TableCell className="text-xs">
                        <span className={atrasado(l) ? "font-medium text-destructive" : ""}>
                          Interno {dataCurta(l.prazo_interno)}
                        </span>
                        <br />
                        Final {dataCurta(l.prazo_final)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge variant={st.variante}>{st.texto}</Badge>
                          {l.excecoes_abertas > 0 && (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              {l.excecoes_abertas}
                            </Badge>
                          )}
                          {atrasado(l) && (
                            <Badge variant="outline" className="gap-1 text-destructive">
                              <Clock className="h-3 w-3" />
                              atrasada
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" className="gap-1" onClick={() => setDetalhe(l)}>
                          <Eye className="h-4 w-4" />
                          Ver
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {total} execução(ões) · página {filtros.pagina} de {paginas}
        </p>
        <div className="flex items-center gap-2">
          <Select
            value={String(filtros.tamanho)}
            onValueChange={(v) => patch({ tamanho: Number(v) })}
          >
            <SelectTrigger className="h-8 w-[130px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="25">25 por página</SelectItem>
              <SelectItem value="50">50 por página</SelectItem>
              <SelectItem value="100">100 por página</SelectItem>
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            disabled={filtros.pagina <= 1}
            onClick={() => setFiltros((f) => ({ ...f, pagina: f.pagina - 1 }))}
          >
            Anterior
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={filtros.pagina >= paginas}
            onClick={() => setFiltros((f) => ({ ...f, pagina: f.pagina + 1 }))}
          >
            Próxima
          </Button>
        </div>
      </div>

      <TimelineExecucao execucao={detalhe} onClose={() => setDetalhe(null)} />

      <Dialog open={!!acaoMassa} onOpenChange={(o) => !o && setAcaoMassa(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {acaoMassa === "pausar" ? "Pausar execuções" : "Retomar execuções"}
            </DialogTitle>
            <DialogDescription>
              {acaoMassa === "pausar"
                ? "Enquanto pausada, a execução não cria novas tarefas no ADVBOX. Nada do que já existe é apagado."
                : "A execução volta a andar do ponto onde parou."}{" "}
              O motivo fica registrado na auditoria e na linha do tempo.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs">Motivo (obrigatório)</Label>
            <Textarea
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              placeholder="Ex.: cliente pediu suspensão do andamento"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAcaoMassa(null)}>
              Cancelar
            </Button>
            <Button
              onClick={confirmarMassa}
              disabled={justificativa.trim().length < 3 || pausar.isPending}
            >
              {pausar.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
