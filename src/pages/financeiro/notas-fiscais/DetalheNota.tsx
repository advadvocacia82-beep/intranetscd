/** Detalhe da nota em painel lateral: tomador, serviço, cobrança, envio ao cliente e histórico em português. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Ban, Clock, Copy, RotateCw, Download, FileCode2, FileText, Printer, RefreshCw, Replace, Send, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { classificarCobrancaAsaas } from "@/lib/inadimplencia";
import {
  AVISO_BAIXA_DESFEITA, baixaDesfeitaAposEmissao, filtrarHistorico, mensagemDoEvento, pendenciaDeEndereco, podeTentarDeNovo, orientacaoDoErro, rotuloEnvio, rotuloStatus, traduzirEvento,
} from "../../../../supabase/functions/_shared/nfse-regras";
import { ROTULO_IMPOSTO, Selo, StatusBadge, chamar, dataDaNota, fmtBRL, fmtDH, fmtData, hojeISO, invalidarNotas, sbAny } from "./comum";

export interface AcoesNota {
  imprimir: (n: any) => void; baixar: (n: any) => void; enviar: (n: any) => void;
  cancelar: (n: any, modo: "cancelar" | "substituir") => void; substituta: (n: any) => void; abrir: (n: any) => void; tentar: (n: any) => void; endereco: (n: any) => void;
}
const CLASSE_COBRANCA: Record<string, string> = { paga: "Paga", atrasada: "Atrasada", pendente: "Em aberto", morta: "Cancelada ou estornada" };

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border p-4 space-y-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h3>{children}</section>;
}
function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return <div><p className="text-xs text-muted-foreground">{rotulo}</p><div className="text-sm break-words">{children}</div></div>;
}

export default function DetalheNota({ nota, nome, todas, podeEditar, podeGerir, acoes, onClose }: {
  nota: any; nome: string | null; todas: any[]; podeEditar: boolean; podeGerir: boolean; acoes: AcoesNota; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [ocupado, setOcupado] = useState(false);
  const clienteId = nota.asaas_customer_id ?? nota.payload?.customer ?? null;
  const { data: eventos = [] } = useQuery({
    queryKey: ["nf-eventos", nota.id],
    queryFn: async () => (await sbAny.from("fin_notas_fiscais_eventos").select("*").eq("nota_id", nota.id).order("created_at", { ascending: false }).limit(100)).data ?? [],
  });
  const { data: cliente } = useQuery({
    queryKey: ["nf-clientes", "detalhe", clienteId], enabled: !!clienteId,
    queryFn: async () => (await sbAny.from("asaas_customers").select("asaas_id, name, cpf_cnpj, phone, mobile_phone, raw_payload, nf_envio_bloqueado").eq("asaas_id", clienteId).maybeSingle()).data ?? null,
  });
  const { data: cobranca } = useQuery({
    queryKey: ["nf-cobranca", nota.asaas_payment_id], enabled: !!nota.asaas_payment_id,
    queryFn: async () => (await sbAny.from("asaas_charges").select("asaas_id, due_date, value, status").eq("asaas_id", nota.asaas_payment_id).maybeSingle()).data ?? null,
  });

  const acao = async (action: "consultar" | "emitir_agora") => {
    setOcupado(true);
    try {
      const r = await chamar("asaas-invoices", { action, nota_id: nota.id });
      toast.success(action === "emitir_agora" ? `Emissão enviada à prefeitura. Status: ${rotuloStatus(r.status)}` : `Status: ${rotuloStatus(r.status)}`);
      invalidarNotas(qc, nota.id);
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };
  const bloquear = async (bloqueado: boolean) => {
    setOcupado(true);
    try {
      await chamar("asaas-invoices", { action: "bloquear_cliente", customer: clienteId, bloqueado, nota_id: nota.id });
      toast.success(bloqueado ? "Este cliente não receberá notas automaticamente." : "Envio automático liberado para este cliente.");
      invalidarNotas(qc, nota.id);
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };

  const autorizada = nota.status === "AUTHORIZED";
  const semDoc = "Disponível só para nota autorizada";
  const end = cliente?.raw_payload ?? {};
  const endereco = [end.address, end.addressNumber, end.complement, end.province, end.cityName, end.state, end.postalCode].filter(Boolean).join(", ");
  const telefone = nota.envio_telefone ?? cliente?.mobile_phone ?? cliente?.phone ?? null;
  const impostos = nota.impostos ?? {};
  const aliquotas = Object.keys(ROTULO_IMPOSTO).filter((k) => Number(impostos[k]) > 0);
  const antiga = nota.substitui_nota_id ? todas.find((n) => n.id === nota.substitui_nota_id) : null;
  const nova = todas.find((n) => n.substitui_nota_id === nota.id);
  const orientacao = orientacaoDoErro(nota.status);
  const historico = filtrarHistorico(eventos as any[]);
  const cancelavel = ["AUTHORIZED", "SCHEDULED", "SYNCHRONIZED", "CANCELLATION_DENIED"].includes(nota.status);
  const substituivel = ["CANCELED", "PROCESSING_CANCELLATION"].includes(nota.status) && !nova;

  const BotaoDoc = ({ rotulo, icone, onClick }: { rotulo: string; icone: React.ReactNode; onClick: () => void }) => (
    <Tooltip><TooltipTrigger asChild><span>
      <Button size="sm" variant="outline" disabled={!autorizada} onClick={onClick}>{icone}{rotulo}</Button>
    </span></TooltipTrigger>{!autorizada && <TooltipContent>{semDoc}</TooltipContent>}</Tooltip>
  );

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto space-y-4">
        <SheetHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <SheetTitle>{nota.numero ? `NFS-e nº ${nota.numero}` : "NFS-e sem número"}</SheetTitle>
            <StatusBadge s={nota.status} />
            {!nota.asaas_payment_id && <Selo cor="cinza">Avulsa</Selo>}
            {nota.origem === "automatica" && <Selo cor="cinza">Emitida automaticamente</Selo>}
            {nota.origem === "baixa_manual" && <Selo cor="cinza">Baixa manual</Selo>}
          </div>
          <SheetDescription className="sr-only">Detalhes da nota fiscal</SheetDescription>
          <p className="text-3xl font-bold text-foreground">{fmtBRL(nota.valor)}</p>
          <p className="text-sm text-muted-foreground">{nome ?? "Cliente não identificado"} · {fmtData(dataDaNota(nota))}</p>
        </SheetHeader>

        <div className="flex flex-wrap gap-2">
          <BotaoDoc rotulo="Imprimir" icone={<Printer className="h-4 w-4 mr-1" />} onClick={() => acoes.imprimir(nota)} />
          <BotaoDoc rotulo="Baixar PDF" icone={<Download className="h-4 w-4 mr-1" />} onClick={() => acoes.baixar(nota)} />
          {nota.xml_url && autorizada
            ? <Button asChild size="sm" variant="outline"><a href={nota.xml_url} target="_blank" rel="noreferrer"><FileCode2 className="h-4 w-4 mr-1" />XML</a></Button>
            : <BotaoDoc rotulo="XML" icone={<FileCode2 className="h-4 w-4 mr-1" />} onClick={() => undefined} />}
          {podeEditar && <BotaoDoc rotulo={nota.envio_status === "enviada" ? "Reenviar ao cliente" : "Enviar ao cliente"} icone={<Send className="h-4 w-4 mr-1" />} onClick={() => acoes.enviar(nota)} />}
        </div>
        <div className="flex flex-wrap gap-2">
          {podeEditar && nota.asaas_invoice_id && <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => acao("consultar")}><RefreshCw className="h-4 w-4 mr-1" />Atualizar status</Button>}
          {podeGerir && nota.asaas_invoice_id && (nota.status === "SCHEDULED" || nota.status === "ERROR") && !podeTentarDeNovo(nota) &&
            <Button size="sm" disabled={ocupado} onClick={() => acao("emitir_agora")}><FileText className="h-4 w-4 mr-1" />{nota.status === "ERROR" ? "Reenviar à prefeitura" : "Emitir agora"}</Button>}
          {podeGerir && nota.asaas_invoice_id && cancelavel && <>
            <Button size="sm" variant="destructive" onClick={() => acoes.cancelar(nota, "cancelar")}><Ban className="h-4 w-4 mr-1" />Cancelar nota</Button>
            <Button size="sm" variant="outline" onClick={() => acoes.cancelar(nota, "substituir")}><Replace className="h-4 w-4 mr-1" />Cancelar e emitir nova</Button>
          </>}
          {podeEditar && substituivel && <Button size="sm" onClick={() => acoes.substituta(nota)}><Replace className="h-4 w-4 mr-1" />Emitir a nota substituta</Button>}
        </div>

        {nota.origem === "baixa_manual" && nota.baixa_em && (
          <p className="flex items-start gap-1.5 rounded-2xl border p-3 text-sm">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <span>Baixa manual dada em {fmtDH(nota.baixa_em)}.{nota.status === "AGENDADA_BAIXA" ? " A nota está sendo emitida agora." : ""}</span>
          </p>
        )}
        {baixaDesfeitaAposEmissao(nota) && (
          <div className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm" data-testid="baixa-desfeita">
            <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4" />Baixa desfeita em {fmtDH(nota.baixa_desfeita_em)}</p>
            <p>{AVISO_BAIXA_DESFEITA}</p>
          </div>
        )}
        {podeEditar && (pendenciaDeEndereco(nota) || podeTentarDeNovo(nota)) && (
          <div className="flex flex-wrap gap-2">
            {pendenciaDeEndereco(nota) && clienteId && <Button size="sm" variant="outline" onClick={() => acoes.endereco(nota)}><MapPin className="h-4 w-4 mr-1" />Completar endereço</Button>}
            {podeTentarDeNovo(nota) && <Button size="sm" onClick={() => acoes.tentar(nota)}><RotateCw className="h-4 w-4 mr-1" />Tentar de novo</Button>}
          </div>
        )}
        {(nota.erro || orientacao) && (
          <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm space-y-1">
            <p className="flex items-center gap-1.5 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />{rotuloStatus(nota.status)}</p>
            {orientacao && <p>{orientacao}{nota.status === "CANCELLATION_DENIED" ? "." : ""}</p>}
            {nota.erro && <p className="break-words text-muted-foreground">Motivo informado: {mensagemDoEvento(nota.erro)}</p>}
          </div>
        )}
        {(antiga || nova || nota.motivo_cancelamento) && (
          <div className="rounded-2xl border p-4 text-sm space-y-1">
            {antiga && <p>Substitui a nota nº <button type="button" className="font-medium text-primary underline" onClick={() => acoes.abrir(antiga)}>{antiga.numero ?? "sem número"}</button></p>}
            {nova && <p>Substituída pela nota nº <button type="button" className="font-medium text-primary underline" onClick={() => acoes.abrir(nova)}>{nova.numero ?? "em emissão"}</button></p>}
            {nota.motivo_cancelamento && <p><span className="text-muted-foreground">Motivo do cancelamento:</span> {nota.motivo_cancelamento}{nota.cancelada_em ? ` · cancelada em ${fmtDH(nota.cancelada_em)}` : ""}</p>}
          </div>
        )}

        <Bloco titulo="Tomador">
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Nome">{nome ?? "—"}</Campo>
            <Campo rotulo="CPF/CNPJ">{cliente?.cpf_cnpj ?? "—"}</Campo>
            <div className="col-span-2"><Campo rotulo="Endereço">{endereco || "—"}</Campo></div>
            <Campo rotulo="Telefone usado no envio">{telefone ?? "—"}</Campo>
          </div>
        </Bloco>

        <Bloco titulo="Serviço">
          <Campo rotulo="Descrição"><span className="whitespace-pre-wrap">{nota.descricao_servico ?? "—"}</span></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Código do serviço">{nota.municipal_service_code ?? "—"}</Campo>
            <Campo rotulo="Código NBS">{impostos.nbsCode ?? "—"}</Campo>
            <Campo rotulo="Data de competência">{fmtData(nota.data_efetiva)}</Campo>
            <Campo rotulo="Código de verificação">{nota.codigo_verificacao ?? "—"}</Campo>
            <Campo rotulo="ISS retido">{impostos.retainIss ? "Sim" : "Não"}</Campo>
            {aliquotas.map((k) => <Campo key={k} rotulo={ROTULO_IMPOSTO[k]}>{String(impostos[k]).replace(".", ",")}%</Campo>)}
          </div>
        </Bloco>

        {nota.asaas_payment_id && (
          <Bloco titulo="Cobrança vinculada">
            <div className="grid grid-cols-3 gap-3">
              <Campo rotulo="Vencimento">{fmtData(cobranca?.due_date)}</Campo>
              <Campo rotulo="Valor">{cobranca ? fmtBRL(cobranca.value) : "—"}</Campo>
              <Campo rotulo="Situação">{cobranca ? CLASSE_COBRANCA[classificarCobrancaAsaas(cobranca.status, cobranca.due_date, hojeISO())] : "—"}</Campo>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <Link to="/financeiro/transacoes" className="text-primary underline">Ver cobrança em Transações</Link>
              <Tooltip><TooltipTrigger asChild>
                <button type="button" className="inline-flex items-center gap-1 text-xs text-muted-foreground" aria-label="Copiar o código da cobrança"
                  onClick={() => { void navigator.clipboard?.writeText(nota.asaas_payment_id); toast.success("Código da cobrança copiado."); }}>
                  <Copy className="h-3.5 w-3.5" />Copiar código
                </button>
              </TooltipTrigger><TooltipContent>{nota.asaas_payment_id}</TooltipContent></Tooltip>
            </div>
          </Bloco>
        )}

        <Bloco titulo="Envio ao cliente">
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Situação">{nota.envio_status === "nao_enviar" ? "Não enviada" : rotuloEnvio(nota.envio_status)}</Campo>
            <Campo rotulo="Data e hora">{fmtDH(nota.enviada_em)}</Campo>
            <Campo rotulo="Telefone">{nota.envio_telefone ?? "—"}</Campo>
            <Campo rotulo="Impressa em">{fmtDH(nota.impressa_em)}</Campo>
          </div>
          {nota.envio_erro && <p className="text-sm text-destructive break-words">{nota.envio_erro}</p>}
          {nota.envio_mensagem && <Campo rotulo="Texto enviado"><p className="whitespace-pre-wrap rounded-xl bg-muted/60 p-3">{nota.envio_mensagem}</p></Campo>}
          {clienteId && (
            <div className="flex items-center gap-2 pt-1">
              <Switch id="nf-bloq" disabled={!podeGerir || ocupado || !cliente} checked={!!cliente?.nf_envio_bloqueado} onCheckedChange={bloquear} />
              <Label htmlFor="nf-bloq" className="text-sm font-normal">Não enviar notas automaticamente para este cliente</Label>
            </div>
          )}
        </Bloco>

        <section>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Histórico</h3>
          {historico.length === 0 && <p className="text-sm text-muted-foreground">Sem registros.</p>}
          <ol className="relative ml-2 space-y-4 border-l pl-5">
            {historico.map((e: any) => {
              const msg = mensagemDoEvento(e.mensagem);
              return (
                <li key={e.id} className="relative text-sm">
                  <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary" />
                  <p className="font-medium">{traduzirEvento(e.tipo)}{e.status_novo && e.status_novo !== e.status_anterior && <span className="font-normal text-muted-foreground"> → {rotuloStatus(e.status_novo)}</span>}</p>
                  <p className="text-xs text-muted-foreground">{fmtDH(e.created_at)}</p>
                  {msg && <p className="mt-0.5 break-words text-muted-foreground">{msg}</p>}
                </li>
              );
            })}
          </ol>
        </section>
      </SheetContent>
    </Sheet>
  );
}
