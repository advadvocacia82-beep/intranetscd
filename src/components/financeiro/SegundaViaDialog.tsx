/**
 * Janela "Confirme a cobrança" da 2ª via.
 * Só consulta: a cobrança é buscada no Asaas pelo payment_id exato e nada é
 * criado, alterado ou enviado ao cliente. Divergência bloqueia a emissão.
 */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { conferirCobranca, type ConferenciaCobranca } from "@/lib/asaas-conferencia";
import {
  CobrancaBloqueadaError,
  openAsaasBankSlipPdf,
  previewPdfFromEdgeFunction,
  printPdfFromEdgeFunction,
} from "@/lib/asaas-pdf";
import { nomeArquivoParcela } from "@/lib/asaas-parcela";

const BRL = (v?: number | null) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v ?? 0));

function dataBR(iso?: string | null) {
  const s = String(iso ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "—";
  const [a, m, d] = s.split("-");
  return `${d}/${m}/${a}`;
}

const ROTULO_STATUS: Record<string, string> = {
  PENDING: "Pendente",
  OVERDUE: "Vencida",
  RECEIVED: "Paga",
  CONFIRMED: "Paga (confirmada)",
  RECEIVED_IN_CASH: "Recebida em dinheiro",
  REFUNDED: "Estornada",
  REFUND_REQUESTED: "Estorno solicitado",
  DELETED: "Cancelada/excluída",
  CHARGEBACK: "Chargeback",
  CHARGEBACK_REQUESTED: "Chargeback solicitado",
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  paymentId: string;
  lancamentoId?: string | null;
  clienteNome?: string | null;
  expect?: { due_date?: string | null; value?: number | null } | null;
}

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/50 py-1.5 text-sm last:border-0">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="text-right font-medium">{valor}</span>
    </div>
  );
}

export default function SegundaViaDialog({
  open,
  onOpenChange,
  paymentId,
  lancamentoId,
  clienteNome,
  expect,
}: Props) {
  const [conferindo, setConferindo] = useState(false);
  const [dados, setDados] = useState<ConferenciaCobranca | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [imprimindo, setImprimindo] = useState(false);

  const conferir = useCallback(async () => {
    setConferindo(true);
    setErro(null);
    setDados(null);
    try {
      const d = await conferirCobranca({ paymentId, lancamentoId, expect });
      setDados(d);
    } catch (e: any) {
      setErro(e?.message || "Não foi possível consultar esta cobrança no Asaas.");
    } finally {
      setConferindo(false);
    }
  }, [paymentId, lancamentoId, expect]);

  useEffect(() => {
    if (open && paymentId) void conferir();
    if (!open) {
      setDados(null);
      setErro(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, paymentId]);

  const divergente = (dados?.divergencias?.length ?? 0) > 0;
  const podeEmitir = Boolean(dados?.pode_emitir) && !divergente;

  const baixarPdf = async () => {
    if (!podeEmitir || baixando) return;
    setBaixando(true);
    try {
      await openAsaasBankSlipPdf({
        paymentId,
        clienteNome: dados?.cliente_nome ?? clienteNome,
        vencimento: dados?.vencimento,
        lancamentoId,
        expect: dados?.vencimento ? { due_date: dados.vencimento, value: dados.valor } : null,
      });
      toast.success("Boleto desta parcela baixado. Nenhuma cobrança nova foi criada.");
      onOpenChange(false);
    } catch (e: any) {
      if (e instanceof CobrancaBloqueadaError) {
        toast.error(e.message, { duration: 9000 });
      } else {
        toast.error(e?.message || "Não foi possível baixar o boleto agora.", { duration: 9000 });
      }
    } finally {
      setBaixando(false);
    }
  };

  const pdfBody = () => ({
    payment_id: paymentId,
    lancamento_id: lancamentoId ?? null,
    expect: dados?.vencimento ? { due_date: dados.vencimento, value: dados.valor } : undefined,
    filename: nomeArquivoParcela(dados?.cliente_nome ?? clienteNome, dados?.vencimento),
  });

  const abrirSegundaVia = async () => {
    if (!podeEmitir || abrindo) return;
    setAbrindo(true);
    try {
      const filename = nomeArquivoParcela(dados?.cliente_nome ?? clienteNome, dados?.vencimento);
      await previewPdfFromEdgeFunction("asaas-bank-slip-pdf", pdfBody(), filename);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Não foi possível abrir a segunda via.");
    } finally {
      setAbrindo(false);
    }
  };

  const imprimirPdf = async () => {
    if (!podeEmitir || imprimindo) return;
    setImprimindo(true);
    try {
      const filename = nomeArquivoParcela(dados?.cliente_nome ?? clienteNome, dados?.vencimento);
      await printPdfFromEdgeFunction("asaas-bank-slip-pdf", pdfBody(), filename);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Não foi possível imprimir a segunda via.");
    } finally {
      setImprimindo(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Confirme a cobrança</DialogTitle>
          <DialogDescription>
            {conferindo
              ? "Consultando cobrança original no Asaas. Nenhuma nova cobrança será criada."
              : "Consulta somente leitura: nada é criado, alterado ou enviado ao cliente."}
          </DialogDescription>
        </DialogHeader>

        {conferindo && (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Consultando cobrança original no Asaas…
          </div>
        )}

        {!conferindo && erro && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertTriangle className="mb-1 inline h-4 w-4" /> {erro}
          </div>
        )}

        {!conferindo && dados && (
          <div className="space-y-1">
            <Linha rotulo="Cliente" valor={dados.cliente_nome ?? clienteNome ?? "—"} />
            <Linha rotulo="CPF/CNPJ" valor={dados.cliente_cpf_mascarado ?? "—"} />
            <Linha rotulo="Contrato" valor={dados.contrato ?? "—"} />
            <Linha
              rotulo="Parcela"
              valor={
                dados.parcela_numero
                  ? `${dados.parcela_numero}${dados.parcela_total ? ` de ${dados.parcela_total}` : ""}`
                  : "—"
              }
            />
            <Linha rotulo="Valor" valor={BRL(dados.valor)} />
            <Linha rotulo="Vencimento original" valor={dataBR(dados.vencimento)} />
            <Linha
              rotulo="Situação no Asaas"
              valor={
                <Badge variant={podeEmitir ? "secondary" : "destructive"}>
                  {ROTULO_STATUS[String(dados.status_gateway)] ?? dados.status_gateway ?? "—"}
                </Badge>
              }
            />

            {divergente && (
              <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                Esta cobrança apresenta divergência entre a intranet e o Asaas (
                {dados.divergencias.join(", ")}). Nenhum boleto foi criado ou alterado. O registro
                foi enviado para Inconsistências.
              </p>
            )}

            {!divergente && !dados.pode_emitir && (
              <p className="mt-3 rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                {dados.mensagem ?? "Esta parcela não permite 2ª via."}
              </p>
            )}

            {podeEmitir && dados.status_gateway === "OVERDUE" && (
              <p className="mt-3 rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                Parcela vencida: o vencimento original ({dataBR(dados.vencimento)}) permanece
                inalterado. O documento oficial do Asaas pode exibir uma data-limite de pagamento
                mais recente, com juros e multa próprios do provedor — isso não altera a cobrança
                nem cria outra.
              </p>
            )}

            {podeEmitir && !divergente && (
              <p className="mt-3 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Cobrança conferida. Cliente, valor e vencimento correspondem.
              </p>
            )}

            {dados.paga && dados.comprovante_url && (
              <Button
                variant="link"
                className="px-0 text-xs"
                onClick={() => window.open(dados.comprovante_url!, "_blank", "noopener,noreferrer")}
              >
                Ver comprovante de pagamento
              </Button>
            )}
          </div>
        )}

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          {dados?.invoice_url && (
            <Button
              variant="outline"
              onClick={() => window.open(dados.invoice_url!, "_blank", "noopener,noreferrer")}
              title="Abre a página desta cobrança no Asaas, apenas para conferência"
            >
              <ExternalLink className="mr-1.5 h-4 w-4" /> Conferir no Asaas
            </Button>
          )}
          <Button
            variant="outline"
            onClick={abrirSegundaVia}
            disabled={!podeEmitir || abrindo || !dados?.tem_boleto}
            title="Abre a 2ª via oficial desta mesma cobrança"
          >
            {abrindo ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ExternalLink className="mr-1.5 h-4 w-4" />} Abrir segunda via
          </Button>
          <Button onClick={baixarPdf} disabled={!podeEmitir || baixando || !dados?.tem_boleto}>
            {baixando ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-1.5 h-4 w-4" />
            )}
            Baixar PDF
          </Button>
          <Button variant="outline" onClick={imprimirPdf} disabled={!podeEmitir || imprimindo || !dados?.tem_boleto}>
            {imprimindo ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Printer className="mr-1.5 h-4 w-4" />}
            Imprimir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
