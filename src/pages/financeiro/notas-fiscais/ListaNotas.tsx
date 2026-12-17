/** Lista de notas agrupada por cobrança: tabela no computador, cartões no celular. */
import { Fragment } from "react";
import { ChevronDown, ChevronRight, Download, FileCode2, MoreHorizontal, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { aguardandoLiberacao, pendenciaDeEndereco, podeTentarDeNovo, rotuloOrigem, type GrupoNotas } from "../../../../supabase/functions/_shared/nfse-regras";
import { EnvioInfo, Selo, StatusBadge, dataDaNota, fmtBRL, fmtData } from "./comum";
import type { AcoesNota } from "./DetalheNota";

export interface AcoesLista extends AcoesNota { atualizar: (n: any) => void; liberar: (n: any) => void }

interface Props {
  grupos: GrupoNotas<any>[]; carregando: boolean; celular: boolean; nomeDe: (n: any) => string | null;
  selecionadas: Set<string>; alternar: (id: string) => void; alternarTodas: () => void;
  abertos: Set<string>; alternarGrupo: (chave: string) => void; todosAbertos: boolean;
  podeEditar: boolean; podeGerir: boolean; acoes: AcoesLista;
}

const SEM_DOC = "Disponível só para nota autorizada";

function IconeAcao({ rotulo, ativo, motivo, onClick, children }: { rotulo: string; ativo: boolean; motivo?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip><TooltipTrigger asChild><span>
      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={rotulo} disabled={!ativo} onClick={(e) => { e.stopPropagation(); onClick(); }}>{children}</Button>
    </span></TooltipTrigger><TooltipContent>{ativo ? rotulo : motivo ?? SEM_DOC}</TooltipContent></Tooltip>
  );
}

function Acoes({ n, podeEditar, podeGerir, acoes, substituida }: { n: any; podeEditar: boolean; podeGerir: boolean; acoes: AcoesLista; substituida: boolean }) {
  const ok = n.status === "AUTHORIZED";
  const cancelavel = !!n.asaas_invoice_id && ["AUTHORIZED", "SCHEDULED", "SYNCHRONIZED", "CANCELLATION_DENIED"].includes(n.status);
  const substituivel = ["CANCELED", "PROCESSING_CANCELLATION"].includes(n.status) && !substituida;
  return (
    <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
      <IconeAcao rotulo="Imprimir" ativo={ok} onClick={() => acoes.imprimir(n)}><Printer className="h-4 w-4" /></IconeAcao>
      <IconeAcao rotulo="Baixar PDF" ativo={ok} onClick={() => acoes.baixar(n)}><Download className="h-4 w-4" /></IconeAcao>
      <IconeAcao rotulo="Abrir XML" ativo={ok && !!n.xml_url} motivo={ok ? "XML ainda não disponível" : SEM_DOC} onClick={() => window.open(n.xml_url, "_blank", "noopener")}><FileCode2 className="h-4 w-4" /></IconeAcao>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Mais ações"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => acoes.abrir(n)}>Ver detalhes</DropdownMenuItem>
          {podeEditar && pendenciaDeEndereco(n) && (n.asaas_customer_id ?? n.payload?.customer) && <DropdownMenuItem onSelect={() => acoes.endereco(n)}>Completar endereço</DropdownMenuItem>}
          {podeEditar && podeTentarDeNovo(n) && <DropdownMenuItem onSelect={() => acoes.tentar(n)}>Tentar de novo</DropdownMenuItem>}
          {podeEditar && <DropdownMenuItem disabled={!n.asaas_invoice_id} onSelect={() => acoes.atualizar(n)}>Atualizar status</DropdownMenuItem>}
          {podeEditar && <DropdownMenuItem disabled={!ok} onSelect={() => acoes.enviar(n)}>{n.envio_status === "enviada" ? "Reenviar ao cliente" : "Enviar ao cliente"}</DropdownMenuItem>}
          {podeGerir && aguardandoLiberacao(n) && <DropdownMenuItem onSelect={() => acoes.liberar(n)}>Liberar envio</DropdownMenuItem>}
          {podeEditar && substituivel && <DropdownMenuItem onSelect={() => acoes.substituta(n)}>Emitir a nota substituta</DropdownMenuItem>}
          {podeGerir && <>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!cancelavel} className="text-destructive" onSelect={() => acoes.cancelar(n, "cancelar")}>Cancelar nota</DropdownMenuItem>
            <DropdownMenuItem disabled={!cancelavel} onSelect={() => acoes.cancelar(n, "substituir")}>Cancelar e emitir nova</DropdownMenuItem>
          </>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

const rotuloTentativas = (g: GrupoNotas<any>) => [
  g.falhas.length ? `${g.falhas.length} ${g.falhas.length === 1 ? "tentativa com falha" : "tentativas com falha"}` : null,
  g.anteriores.length ? `${g.anteriores.length} ${g.anteriores.length === 1 ? "nota anterior" : "notas anteriores"}` : null,
].filter(Boolean).join(" · ");

export default function ListaNotas(p: Props) {
  const { grupos, nomeDe, acoes } = p;
  const principais = grupos.map((g) => g.principal.id);
  const todasMarcadas = principais.length > 0 && principais.every((id) => p.selecionadas.has(id));
  const substituidas = new Set(grupos.flatMap((g) => [g.principal, ...g.falhas, ...g.anteriores]).map((n) => n.substitui_nota_id).filter(Boolean));
  const aberto = (g: GrupoNotas<any>) => p.todosAbertos || p.abertos.has(g.chave);
  const Cliente = ({ n }: { n: any }) => (
    <span className="break-words">{nomeDe(n) ?? <span className="text-muted-foreground">Cliente não identificado</span>}
      {!n.asaas_payment_id && <Selo cor="cinza" className="ml-1.5 align-middle px-1.5 py-0 text-[10px]">Avulsa</Selo>}</span>
  );

  if (p.carregando) return <Card className="rounded-2xl p-8 text-center text-sm text-muted-foreground">Carregando…</Card>;
  if (grupos.length === 0) return <Card className="rounded-2xl p-8 text-center text-sm text-muted-foreground">Nenhuma nota fiscal neste filtro.</Card>;

  if (p.celular) {
    return (
      <div className="space-y-3">
        {grupos.map((g) => {
          const n = g.principal;
          return (
            <Card key={g.chave} className="rounded-2xl p-4 space-y-2" onClick={() => acoes.abrir(n)}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span onClick={(e) => e.stopPropagation()}><Checkbox aria-label="Selecionar nota" checked={p.selecionadas.has(n.id)} onCheckedChange={() => p.alternar(n.id)} /></span>
                  <StatusBadge s={n.status} />
                </div>
                <p className="text-base font-bold">{fmtBRL(n.valor)}</p>
              </div>
              <p className="text-sm font-medium"><Cliente n={n} /></p>
              <p className="text-xs text-muted-foreground">{n.numero ? `Nº ${n.numero}` : "Sem número"} · {fmtData(dataDaNota(n))} · Origem: {rotuloOrigem(n.origem)}</p>
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs"><EnvioInfo nota={n} /></div>
                <Acoes n={n} podeEditar={p.podeEditar} podeGerir={p.podeGerir} acoes={acoes} substituida={substituidas.has(n.id)} />
              </div>
              {(g.falhas.length > 0 || g.anteriores.length > 0) && (
                <div onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="flex items-center gap-1 text-xs text-muted-foreground" onClick={() => p.alternarGrupo(g.chave)}>
                    {aberto(g) ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{rotuloTentativas(g)}
                  </button>
                  {aberto(g) && [...g.falhas, ...g.anteriores].map((t) => (
                    <button key={t.id} type="button" onClick={() => acoes.abrir(t)} className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-xl bg-muted/50 p-2 text-left text-xs">
                      <span><StatusBadge s={t.status} /> <span className="ml-1 text-muted-foreground">{fmtData(dataDaNota(t))}</span></span><span>{fmtBRL(t.valor)}</span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <Card className="rounded-2xl overflow-hidden">
      <Table>
        <TableHeader><TableRow>
          <TableHead className="w-10"><Checkbox aria-label="Selecionar todas" checked={todasMarcadas} onCheckedChange={p.alternarTodas} /></TableHead>
          <TableHead className="w-[150px]">Status</TableHead><TableHead className="w-[72px]">Nº da nota</TableHead><TableHead className="w-[96px]">Data</TableHead>
          <TableHead>Cliente</TableHead><TableHead className="w-[110px]">Origem</TableHead><TableHead className="w-[120px] text-right">Valor</TableHead><TableHead className="w-[150px]">Envio</TableHead>
          <TableHead className="w-[160px] text-right">Ações</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {grupos.map((g) => {
            const n = g.principal;
            return (
              <Fragment key={g.chave}>
                <TableRow className="cursor-pointer" onClick={() => acoes.abrir(n)} data-state={p.selecionadas.has(n.id) ? "selected" : undefined}>
                  <TableCell onClick={(e) => e.stopPropagation()}><Checkbox aria-label="Selecionar nota" checked={p.selecionadas.has(n.id)} onCheckedChange={() => p.alternar(n.id)} /></TableCell>
                  <TableCell><StatusBadge s={n.status} /></TableCell>
                  <TableCell>{n.numero ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{fmtData(dataDaNota(n))}</TableCell>
                  <TableCell className="whitespace-normal"><Cliente n={n} /></TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{rotuloOrigem(n.origem)}</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-medium">{fmtBRL(n.valor)}</TableCell>
                  <TableCell><EnvioInfo nota={n} /></TableCell>
                  <TableCell><Acoes n={n} podeEditar={p.podeEditar} podeGerir={p.podeGerir} acoes={acoes} substituida={substituidas.has(n.id)} /></TableCell>
                </TableRow>
                {(g.falhas.length > 0 || g.anteriores.length > 0) && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell />
                    <TableCell colSpan={8} className="py-1.5">
                      <button type="button" aria-expanded={aberto(g)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => p.alternarGrupo(g.chave)}>
                        {aberto(g) ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{rotuloTentativas(g)}
                      </button>
                    </TableCell>
                  </TableRow>
                )}
                {aberto(g) && [...g.falhas, ...g.anteriores].map((t) => (
                  <TableRow key={t.id} className={cn("cursor-pointer bg-muted/30 text-muted-foreground")} onClick={() => acoes.abrir(t)}>
                    <TableCell />
                    <TableCell><StatusBadge s={t.status} /></TableCell>
                    <TableCell>{t.numero ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{fmtData(dataDaNota(t))}</TableCell>
                    <TableCell className="whitespace-normal break-words text-xs">{t.erro ? String(t.erro).slice(0, 160) : "Tentativa anterior"}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{rotuloOrigem(t.origem)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right">{fmtBRL(t.valor)}</TableCell>
                    <TableCell /><TableCell />
                  </TableRow>
                ))}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
