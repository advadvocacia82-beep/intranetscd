/**
 * Janela única de impressão de cobranças Asaas (Carnê e 2ª via).
 *
 * Somente leitura: parte do payment_id da linha, o servidor descobre no Asaas
 * o parcelamento (installment) a que ele pertence e lista TODAS as parcelas
 * daquele mesmo parcelamento — nunca agrupa por nome do cliente. Nada é
 * criado, alterado ou enviado; os PDFs são as vias oficiais já existentes.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, ExternalLink, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  baixarCarnePendente,
  preverCarnePendente,
  type CarnePendentePreview,
  type ParcelaPendente,
} from "@/lib/asaas-conferencia";
import {
  openPdfFromEdgeFunction,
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

const PAGAS = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"]);
const CANCELADAS = new Set(["DELETED", "REFUNDED", "REFUND_REQUESTED", "CHARGEBACK", "CHARGEBACK_REQUESTED", "CANCELLED"]);
const ABERTAS = new Set(["PENDING", "OVERDUE"]);

export function statusParcela(s?: string | null) {
  const st = String(s ?? "").toUpperCase();
  if (PAGAS.has(st)) return { label: "PAGO", cls: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" };
  if (st === "OVERDUE") return { label: "VENCIDO", cls: "border-destructive/40 bg-destructive/10 text-destructive" };
  if (st === "PENDING") return { label: "PENDENTE", cls: "border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" };
  if (CANCELADAS.has(st)) return { label: "CANCELADO", cls: "border-border bg-muted text-muted-foreground" };
  return { label: st || "—", cls: "border-border bg-muted text-muted-foreground" };
}

type Modo = "carne" | "segunda_via";
const COMPLETO = "__completo__";
const OUTRA = "__outra__";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  modo: Modo;
  paymentId: string;
  lancamentoId?: string | null;
  clienteNome?: string | null;
}

export default function ParcelasCobrancaDialog({
  open,
  onOpenChange,
  modo,
  paymentId,
  lancamentoId,
  clienteNome,
}: Props) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [preview, setPreview] = useState<CarnePendentePreview | null>(null);
  // "__completo__" | payment_id específico | "__outra__" (2ª via → escolher)
  const [escolha, setEscolha] = useState<string>("");
  const [outra, setOutra] = useState<string>("");
  const [acao, setAcao] = useState<"abrir" | "baixar" | "imprimir" | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    setPreview(null);
    try {
      const p = await preverCarnePendente({ paymentId, lancamentoId, modo: "completo" });
      setPreview(p);
    } catch (e: any) {
      setErro(e?.message || "Não foi possível consultar as parcelas no Asaas.");
    } finally {
      setCarregando(false);
    }
  }, [paymentId, lancamentoId]);

  useEffect(() => {
    if (open && paymentId) {
      setEscolha(modo === "segunda_via" ? paymentId : COMPLETO);
      setOutra("");
      void carregar();
    }
    if (!open) {
      setPreview(null);
      setErro(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, paymentId, modo]);

  const parcelas = preview?.parcelas ?? [];
  const ehCarne = !!preview?.installment_id && parcelas.length > 1;
  const total = parcelas.length;
  const atual = parcelas.find((p) => p.payment_id === paymentId) ?? null;

  // Se a cobrança não é parcelada, só existe a opção individual.
  useEffect(() => {
    if (preview && !ehCarne) setEscolha(paymentId);
  }, [preview, ehCarne, paymentId]);

  const parcelaAlvo: ParcelaPendente | null = useMemo(() => {
    if (escolha === COMPLETO) return null;
    const id = escolha === OUTRA ? outra : escolha;
    return parcelas.find((p) => p.payment_id === id) ?? null;
  }, [escolha, outra, parcelas]);

  const idsCarne = parcelas.filter((p) => p.incluir).map((p) => p.payment_id);

  const bloqueioIndividual = (p: ParcelaPendente | null): string | null => {
    if (!p) return escolha === OUTRA ? "Escolha a parcela na lista." : null;
    const st = String(p.status ?? "").toUpperCase();
    if (PAGAS.has(st)) return "Esta parcela já está paga — não há boleto a emitir.";
    if (CANCELADAS.has(st)) return "Esta parcela está cancelada no Asaas.";
    if (!ABERTAS.has(st)) return `Situação ${st} não permite emissão.`;
    if (!p.tem_boleto) return "Esta cobrança não possui boleto (Pix/cartão).";
    return null;
  };

  const motivoBloqueio =
    escolha === COMPLETO
      ? idsCarne.length === 0
        ? "Nenhuma parcela deste carnê tem boleto disponível."
        : null
      : bloqueioIndividual(parcelaAlvo);

  const executar = async (tipo: "abrir" | "baixar" | "imprimir") => {
    if (acao || motivoBloqueio || !preview) return;
    setAcao(tipo);
    try {
      if (escolha === COMPLETO) {
        await baixarCarnePendente({
          paymentId,
          installmentId: preview.installment_id,
          paymentIds: idsCarne,
          clienteNome: preview.cliente_nome ?? clienteNome,
          lancamentoId,
          modo: "completo",
          acao: tipo,
        });
        toast.success(`Carnê completo com ${idsCarne.length} parcela(s). Nenhuma cobrança nova foi criada.`);
      } else if (parcelaAlvo) {
        const filename = nomeArquivoParcela(preview.cliente_nome ?? clienteNome, parcelaAlvo.vencimento);
        const body = {
          payment_id: parcelaAlvo.payment_id,
          lancamento_id: parcelaAlvo.payment_id === paymentId ? lancamentoId ?? null : null,
          expect: { due_date: parcelaAlvo.vencimento, value: parcelaAlvo.valor },
          filename,
        };
        const fn = tipo === "abrir" ? previewPdfFromEdgeFunction : tipo === "imprimir" ? printPdfFromEdgeFunction : openPdfFromEdgeFunction;
        await fn("asaas-bank-slip-pdf", body, filename);
        toast.success(`Boleto da parcela ${parcelaAlvo.parcela_numero ?? ""} emitido. Nenhuma cobrança nova foi criada.`);
      }
      if (tipo === "baixar") onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível gerar o documento agora.", { duration: 9000 });
    } finally {
      setAcao(null);
    }
  };

  const LinhaParcela = ({ p, value }: { p: ParcelaPendente; value: string }) => {
    const st = statusParcela(p.status);
    return (
      <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border/50 px-3 py-2 text-sm hover:bg-muted/40">
        <RadioGroupItem value={value} />
        <span className="w-32 font-medium">
          Parcela {p.parcela_numero ?? "—"}{total ? ` de ${total}` : ""}
        </span>
        <span className="w-24">{BRL(p.valor)}</span>
        <span className="w-24 text-muted-foreground">{dataBR(p.vencimento)}</span>
        <Badge variant="outline" className={`text-[10px] ${st.cls}`}>{st.label}</Badge>
        {p.payment_id === paymentId && <span className="text-[10px] text-muted-foreground">(esta linha)</span>}
      </label>
    );
  };

  const titulo = modo === "carne" ? "Carnê do cliente" : "Segunda via";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            {carregando
              ? "Consultando as cobranças originais no Asaas. Nenhuma nova cobrança será criada."
              : "Usa somente os boletos já existentes no Asaas — nada é criado, alterado ou enviado ao cliente."}
          </DialogDescription>
        </DialogHeader>

        {carregando && (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Conferindo parcelas no Asaas…
          </div>
        )}

        {!carregando && erro && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertTriangle className="mb-1 inline h-4 w-4" /> {erro}
          </div>
        )}

        {!carregando && preview && (
          <div className="space-y-3">
            <div className="grid gap-1 rounded-lg border border-border/60 bg-muted/30 p-3 text-sm">
              <div>
                <span className="text-muted-foreground">Cliente: </span>
                <strong>{preview.cliente_nome ?? clienteNome ?? "—"}</strong>
                {preview.cliente_cpf_mascarado ? (
                  <span className="text-muted-foreground"> · {preview.cliente_cpf_mascarado}</span>
                ) : null}
              </div>
              <div className="text-muted-foreground">Contrato/Referência: {preview.contrato ?? "—"}</div>
              {ehCarne ? (
                <div className="text-muted-foreground">
                  Parcelamento com {total} parcela(s) · {preview.qtd_pagas} paga(s) · {preview.qtd_pendentes} em aberto
                </div>
              ) : (
                <div className="text-muted-foreground">Cobrança individual (não faz parte de carnê).</div>
              )}
            </div>

            <RadioGroup value={escolha} onValueChange={setEscolha} className="gap-1">
              {modo === "segunda_via" && ehCarne ? (
                <>
                  {atual && <LinhaParcela p={atual} value={paymentId} />}
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border/50 px-3 py-2 text-sm hover:bg-muted/40">
                    <RadioGroupItem value={OUTRA} /> <span className="font-medium">Escolher outra parcela</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border/50 px-3 py-2 text-sm hover:bg-muted/40">
                    <RadioGroupItem value={COMPLETO} />
                    <span className="font-medium">Carnê completo</span>
                    <span className="text-xs text-muted-foreground">todas as parcelas; pagas aparecem como quitadas</span>
                  </label>
                </>
              ) : ehCarne ? (
                <>
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border/50 px-3 py-2 text-sm hover:bg-muted/40">
                    <RadioGroupItem value={COMPLETO} />
                    <span className="font-medium">Carnê completo</span>
                    <span className="text-xs text-muted-foreground">{idsCarne.length} boleto(s) em ordem de parcela</span>
                  </label>
                  <div className="max-h-72 space-y-1 overflow-y-auto">
                    {parcelas.map((p) => (
                      <LinhaParcela key={p.payment_id} p={p} value={p.payment_id} />
                    ))}
                  </div>
                </>
              ) : (
                atual && <LinhaParcela p={atual} value={paymentId} />
              )}
            </RadioGroup>

            {escolha === OUTRA && (
              <RadioGroup value={outra} onValueChange={setOutra} className="max-h-60 gap-1 overflow-y-auto pl-4">
                {parcelas.map((p) => (
                  <LinhaParcela key={p.payment_id} p={p} value={p.payment_id} />
                ))}
              </RadioGroup>
            )}

            {motivoBloqueio && (
              <p className="rounded-lg border border-amber-400/50 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                {motivoBloqueio}
              </p>
            )}
          </div>
        )}

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button variant="outline" onClick={() => executar("abrir")} disabled={!preview || !!acao || !!motivoBloqueio}>
            {acao === "abrir" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ExternalLink className="mr-1.5 h-4 w-4" />}
            Visualizar
          </Button>
          <Button variant="outline" onClick={() => executar("baixar")} disabled={!preview || !!acao || !!motivoBloqueio}>
            {acao === "baixar" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}
            Baixar PDF
          </Button>
          <Button onClick={() => executar("imprimir")} disabled={!preview || !!acao || !!motivoBloqueio}>
            {acao === "imprimir" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Printer className="mr-1.5 h-4 w-4" />}
            Imprimir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
