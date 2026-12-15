// Detalhe da NFS-e em painel lateral: tomador, serviço, cobrança, envio ao cliente e histórico em português.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Ban, Copy, Download, FileCode2, FileText, Loader2, Printer, RefreshCw, Replace, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  dataDaNota, enderecoCompleto, eventosRelevantes, explicarErro, impostosComValor, mensagemLegivel, rotuloStatus,
  situacaoEnvio, traduzirEvento, type NotaLike,
} from "@/lib/nfse";
import { chamar, fmtBRL, fmtData, fmtDH, sbAny, Etiqueta, StatusBadge } from "./comum";

const STATUS_COBRANCA: Record<string, string> = {
  RECEIVED: "Paga", CONFIRMED: "Paga", RECEIVED_IN_CASH: "Paga em dinheiro", PENDING: "Em aberto", OVERDUE: "Vencida",
  REFUNDED: "Estornada", DELETED: "Removida",
};
const fone = (t?: string | null) => {
  const d = String(t ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t || null;
};

function Bloco({ titulo, children, acao }: { titulo: string; children: React.ReactNode; acao?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h3>
        {acao}
      </div>
      <div className="space-y-1.5 text-sm">{children}</div>
    </section>
  );
}
function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-2">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  );
}

export interface DetalheAcoes {
  imprimir: (n: NotaLike) => void;
  baixar: (n: NotaLike) => void;
  enviar: (n: NotaLike) => void;
  cancelar: (n: NotaLike, substituir: boolean) => void;
  emitirSubstituta: (n: NotaLike) => void;
  abrirNota: (id: string) => void;
}

export default function NotaDetalheSheet({
  nota, nomeCliente, notas, podeEditar, podeCancelar, ocupadoPdf, acoes, onClose,
}: {
  nota: NotaLike; nomeCliente: string | null; notas: NotaLike[]; podeEditar: boolean; podeCancelar: boolean;
  ocupadoPdf: boolean; acoes: DetalheAcoes; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [ocupado, setOcupado] = useState(false);
  const autorizada = nota.status === "AUTHORIZED";

  const { data: eventos = [] } = useQuery({
    queryKey: ["nf-eventos", nota.id],
    queryFn: async () => (await sbAny.from("fin_notas_fiscais_eventos").select("*").eq("nota_id", nota.id).order("created_at", { ascending: false }).limit(100)).data ?? [],
  });
  const { data: cliente } = useQuery({
    queryKey: ["nf-cliente", nota.asaas_customer_id], enabled: !!nota.asaas_customer_id,
    queryFn: async () => (await sbAny.from("asaas_customers").select("asaas_id, name, cpf_cnpj, mobile_phone, phone, raw_payload, nf_envio_bloqueado").eq("asaas_id", nota.asaas_customer_id).maybeSingle()).data ?? null,
  });
  const { data: cobranca } = useQuery({
    queryKey: ["nf-cobranca", nota.asaas_payment_id], enabled: !!nota.asaas_payment_id,
    queryFn: async () => (await sbAny.from("asaas_charges").select("asaas_id, value, due_date, status").eq("asaas_id", nota.asaas_payment_id).maybeSingle()).data ?? null,
  });

  const historico = useMemo(() => eventosRelevantes(eventos as any[]), [eventos]);
  const erro = explicarErro(nota);
  const envio = situacaoEnvio(nota);
  const impostos = impostosComValor(nota.impostos ?? nota.payload?.taxes);
  const issRetido = !!(nota.impostos?.retainIss ?? nota.payload?.taxes?.retainIss);
  const nbs = nota.impostos?.nbsCode ?? nota.payload?.taxes?.nbsCode ?? null;
  const substituida = nota.substitui_nota_id ? notas.find((n) => n.id === nota.substitui_nota_id) ?? null : null;
  const substituta = notas.find((n) => n.substitui_nota_id === nota.id) ?? null;
  const endereco = enderecoCompleto(cliente?.raw_payload);
  const telefoneEnvio = nota.envio_telefone || cliente?.mobile_phone || cliente?.phone || null;
  const motivoSemPdf = autorizada ? null : "Só nota autorizada tem PDF oficial para imprimir ou baixar.";

  const acao = async (action: "consultar" | "emitir_agora") => {
    setOcupado(true);
    try {
      const r = await chamar("asaas-invoices", { action, nota_id: nota.id });
      toast.success(action === "emitir_agora" ? `Enviada à prefeitura. Status: ${rotuloStatus(r.status)}` : `Status: ${rotuloStatus(r.status)}`);
      qc.invalidateQueries({ queryKey: ["notas-fiscais"] }); qc.invalidateQueries({ queryKey: ["nf-eventos", nota.id] });
    } catch (e: any) { toast.error(e.message); qc.invalidateQueries({ queryKey: ["nf-eventos", nota.id] }); } finally { setOcupado(false); }
  };
  const bloquearCliente = async (bloqueado: boolean) => {
    if (!nota.asaas_customer_id) return;
    setOcupado(true);
    try {
      await chamar("asaas-invoices", { action: "bloquear_envio_cliente", customer: nota.asaas_customer_id, bloqueado });
      toast.success(bloqueado ? "Este cliente não receberá notas automaticamente." : "Este cliente volta a receber notas automaticamente.");
      qc.invalidateQueries({ queryKey: ["nf-cliente", nota.asaas_customer_id] });
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };
  const copiar = async (texto: string) => {
    try { await navigator.clipboard.writeText(texto); toast.success("Copiado."); } catch { toast.error("Não foi possível copiar."); }
  };
  const BotaoPdf = ({ rotulo, icone: Icone, onClick }: { rotulo: string; icone: any; onClick: () => void }) => {
    const b = <Button size="sm" variant="outline" disabled={!autorizada || ocupadoPdf} onClick={onClick}><Icone className="h-4 w-4 mr-1" />{rotulo}</Button>;
    return motivoSemPdf ? <Tooltip><TooltipTrigger asChild><span tabIndex={0}>{b}</span></TooltipTrigger><TooltipContent>{motivoSemPdf}</TooltipContent></Tooltip> : b;
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto p-0">
        <SheetHeader className="sticky top-0 z-10 border-b bg-background p-5 pr-12 text-left space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="text-lg">{nota.numero ? `NFS-e nº ${nota.numero}` : "NFS-e sem número"}</SheetTitle>
            <StatusBadge s={nota.status} />
            {nota.origem === "automatica" && <Etiqueta tom="cinza">Emitida automaticamente</Etiqueta>}
            {!nota.asaas_payment_id && <Etiqueta tom="cinza">Avulsa</Etiqueta>}
          </div>
          <SheetDescription className="text-foreground">
            <span className="block text-2xl font-bold tracking-tight">{fmtBRL(nota.valor)}</span>
            <span className="text-sm text-muted-foreground">{nomeCliente ?? "Cliente não identificado"} · {fmtData(dataDaNota(nota))}</span>
          </SheetDescription>
          <div className="flex flex-wrap gap-2 pt-1">
            <BotaoPdf rotulo="Imprimir" icone={Printer} onClick={() => acoes.imprimir(nota)} />
            <BotaoPdf rotulo="Baixar PDF" icone={Download} onClick={() => acoes.baixar(nota)} />
            {nota.xml_url && autorizada && <Button asChild size="sm" variant="outline"><a href={nota.xml_url} target="_blank" rel="noreferrer"><FileCode2 className="h-4 w-4 mr-1" />XML</a></Button>}
            {podeEditar && autorizada && (
              <Button size="sm" onClick={() => acoes.enviar(nota)} disabled={nota.envio_status === "na_fila"}>
                <Send className="h-4 w-4 mr-1" />{nota.envio_status === "enviada" ? "Reenviar ao cliente" : "Enviar ao cliente"}
              </Button>
            )}
          </div>
        </SheetHeader>

        <div className="space-y-3 p-5">
          {erro && (
            <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
              <p className="font-semibold text-destructive">{erro.titulo}</p>
              {erro.detalhe && <p className="mt-1 break-words">{erro.detalhe}</p>}
              {erro.oQueFazer && <p className="mt-2"><b>O que fazer:</b> {erro.oQueFazer}</p>}
            </div>
          )}

          {(substituida || substituta || nota.status === "CANCELED") && (
            <div className="rounded-2xl border p-4 text-sm space-y-1.5">
              {substituida && <p>Substitui a nota <button type="button" className="text-primary underline" onClick={() => acoes.abrirNota(substituida.id)}>nº {substituida.numero ?? "sem número"}</button>.</p>}
              {substituta && <p>Substituída pela nota <button type="button" className="text-primary underline" onClick={() => acoes.abrirNota(substituta.id)}>nº {substituta.numero ?? "em emissão"}</button>.</p>}
              {nota.status === "CANCELED" && (
                <>
                  <p className="text-muted-foreground">Cancelada{nota.cancelada_em ? ` em ${fmtDH(nota.cancelada_em)}` : ""}{nota.motivo_cancelamento ? ` — ${nota.motivo_cancelamento}` : "."}</p>
                  {!substituta && podeEditar && <Button size="sm" variant="outline" onClick={() => acoes.emitirSubstituta(nota)}><Replace className="h-4 w-4 mr-1" />Emitir a nota substituta</Button>}
                </>
              )}
            </div>
          )}
          {nota.status === "PROCESSING_CANCELLATION" && podeEditar && (
            <div className="rounded-2xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/20 p-4 text-sm space-y-2">
              <p>A prefeitura está analisando o cancelamento{nota.motivo_cancelamento ? ` (motivo: ${nota.motivo_cancelamento})` : ""}.</p>
              <Button size="sm" variant="outline" onClick={() => acoes.emitirSubstituta(nota)}><Replace className="h-4 w-4 mr-1" />Preparar a nota substituta</Button>
            </div>
          )}

          <Bloco titulo="Tomador">
            <Linha rotulo="Nome">{nomeCliente ?? "—"}</Linha>
            <Linha rotulo="CPF/CNPJ">{cliente?.cpf_cnpj ?? "—"}</Linha>
            <Linha rotulo="Endereço">{endereco ?? "Não cadastrado"}</Linha>
            <Linha rotulo="Telefone do envio">{fone(telefoneEnvio) ?? "Sem telefone no cadastro"}</Linha>
            {nota.asaas_customer_id && (
              <div className="flex items-center gap-2 pt-2">
                <Switch id="nf-bloq" disabled={!podeCancelar || ocupado || !cliente} checked={!!cliente?.nf_envio_bloqueado} onCheckedChange={bloquearCliente} />
                <Label htmlFor="nf-bloq" className="font-normal">Não enviar notas automaticamente para este cliente</Label>
              </div>
            )}
          </Bloco>

          <Bloco titulo="Serviço">
            <p className="whitespace-pre-wrap">{nota.descricao_servico ?? "—"}</p>
            <Linha rotulo="Código do serviço">{[nota.municipal_service_code, nota.municipal_service_name].filter(Boolean).join(" — ") || "—"}</Linha>
            <Linha rotulo="Código NBS">{nbs ?? "—"}</Linha>
            <Linha rotulo="Competência">{fmtData(dataDaNota(nota))}</Linha>
            <Linha rotulo="Cód. de verificação">{nota.codigo_verificacao ?? "—"}</Linha>
            <Linha rotulo="ISS retido">{issRetido ? "Sim" : "Não"}</Linha>
            {impostos.length > 0 && <Linha rotulo="Impostos">{impostos.map((i) => `${i.nome} ${String(i.aliquota).replace(".", ",")}%`).join(" · ")}</Linha>}
          </Bloco>

          {nota.asaas_payment_id && (
            <Bloco titulo="Cobrança vinculada" acao={
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button size="icon" variant="ghost" className="h-6 w-6" aria-label="Copiar o código da cobrança no Asaas" onClick={() => copiar(String(nota.asaas_payment_id))}><Copy className="h-3.5 w-3.5" /></Button>
                </TooltipTrigger>
                <TooltipContent>Código no Asaas: {nota.asaas_payment_id} (clique para copiar)</TooltipContent>
              </Tooltip>
            }>
              <Linha rotulo="Vencimento">{fmtData(cobranca?.due_date)}</Linha>
              <Linha rotulo="Valor">{cobranca ? fmtBRL(cobranca.value) : "—"}</Linha>
              <Linha rotulo="Situação">{cobranca ? STATUS_COBRANCA[cobranca.status] ?? cobranca.status : "Cobrança não encontrada na intranet"}</Linha>
              <Link to="/financeiro/cobrancas" className="inline-block text-primary underline text-sm pt-1">Abrir Boletos &amp; Cobranças</Link>
            </Bloco>
          )}

          {autorizada && (
            <Bloco titulo="Envio ao cliente">
              <Linha rotulo="Situação">
                {envio.tom ? <Etiqueta tom={envio.tom}>{envio.label}</Etiqueta> : nota.envio_status === "nao_enviar" ? "Não enviada (envio automático desligado ou cliente bloqueado)" : "Ainda não tratada"}
              </Linha>
              {nota.enviada_em && <Linha rotulo="Enviada em">{fmtDH(nota.enviada_em)}</Linha>}
              <Linha rotulo="Telefone">{fone(telefoneEnvio) ?? "—"}</Linha>
              {nota.envio_erro && <p className="text-destructive break-words">{nota.envio_erro}</p>}
              {nota.envio_mensagem && <div className="rounded-xl bg-muted/60 p-3 whitespace-pre-wrap break-words">{nota.envio_mensagem}</div>}
              <Linha rotulo="Impressão">{nota.impressa_em ? `Impressa em ${fmtDH(nota.impressa_em)}` : "Ainda não impressa"}</Linha>
            </Bloco>
          )}

          {(podeEditar || podeCancelar) && nota.asaas_invoice_id && (
            <div className="flex flex-wrap gap-2">
              {podeEditar && <Button size="sm" variant="outline" disabled={ocupado} onClick={() => acao("consultar")}>{ocupado ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}Atualizar status</Button>}
              {podeCancelar && (nota.status === "SCHEDULED" || nota.status === "ERROR") && <Button size="sm" disabled={ocupado} onClick={() => acao("emitir_agora")}><FileText className="h-4 w-4 mr-1" />{nota.status === "ERROR" ? "Reenviar à prefeitura" : "Emitir agora"}</Button>}
              {podeCancelar && ["AUTHORIZED", "SCHEDULED", "SYNCHRONIZED", "CANCELLATION_DENIED"].includes(nota.status) && (
                <>
                  <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" disabled={ocupado} onClick={() => acoes.cancelar(nota, false)}><Ban className="h-4 w-4 mr-1" />Cancelar nota</Button>
                  {autorizada && <Button size="sm" variant="outline" disabled={ocupado} onClick={() => acoes.cancelar(nota, true)}><Replace className="h-4 w-4 mr-1" />Cancelar e emitir nova</Button>}
                </>
              )}
            </div>
          )}

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Histórico</h3>
            {historico.length === 0 ? <p className="text-sm text-muted-foreground">Sem registros.</p> : (
              <ol className="relative border-l border-border ml-1.5 space-y-4">
                {historico.map((e: any) => {
                  const msg = mensagemLegivel(e.mensagem);
                  return (
                    <li key={e.id} className="ml-4">
                      <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-primary/70" aria-hidden />
                      <p className="text-sm font-medium">
                        {traduzirEvento(e.tipo)}
                        {e.status_novo && e.status_novo !== e.status_anterior && <span className="font-normal text-muted-foreground"> → {rotuloStatus(e.status_novo)}</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">{fmtDH(e.created_at)}</p>
                      {msg && <p className="text-sm mt-0.5 break-words">{msg}</p>}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
