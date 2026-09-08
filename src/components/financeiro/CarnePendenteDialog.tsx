/**
 * "Imprimir 2ª via do carnê pendente".
 * Consulta somente leitura: lista as parcelas realmente pendentes/vencidas no
 * Asaas, permite desmarcar (sem cancelar nada) e junta as vias oficiais em um
 * único PDF. Nunca cria, altera cobrança nem envia mensagem ao cliente.
 */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Download, ExternalLink, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
} from "@/lib/asaas-conferencia";

const BRL = (v?: number | null) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v ?? 0));

function dataBR(iso?: string | null) {
  const s = String(iso ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "—";
  const [a, m, d] = s.split("-");
  return `${d}/${m}/${a}`;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  paymentId?: string | null;
  installmentId?: string | null;
  lancamentoId?: string | null;
  clienteNome?: string | null;
  modo?: "completo" | "pendente";
}

export default function CarnePendenteDialog({
  open,
  onOpenChange,
  paymentId,
  installmentId,
  lancamentoId,
  clienteNome,
  modo = "pendente",
}: Props) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [preview, setPreview] = useState<CarnePendentePreview | null>(null);
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [gerando, setGerando] = useState(false);
  const [acao, setAcao] = useState<"abrir" | "baixar" | "imprimir" | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    setPreview(null);
    try {
      const p = await preverCarnePendente({ paymentId, installmentId, lancamentoId, modo });
      setPreview(p);
      setSelecionadas(p.parcelas.filter((x) => x.incluir).map((x) => x.payment_id));
    } catch (e: any) {
      setErro(e?.message || "Não foi possível conferir o carnê no Asaas.");
    } finally {
      setCarregando(false);
    }
  }, [paymentId, installmentId, lancamentoId, modo]);

  useEffect(() => {
    if (open) void carregar();
    if (!open) {
      setPreview(null);
      setErro(null);
      setSelecionadas([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, paymentId, installmentId, modo]);

  const alternar = (id: string) =>
    setSelecionadas((atual) =>
      atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id],
    );

  const totalSelecionado = (preview?.parcelas ?? [])
    .filter((p) => selecionadas.includes(p.payment_id))
    .reduce((s, p) => s + Number(p.valor ?? 0), 0);

  const gerarPdf = async (tipo: "abrir" | "baixar" | "imprimir") => {
    if (selecionadas.length === 0 || gerando) return;
    setGerando(true);
    setAcao(tipo);
    try {
      await baixarCarnePendente({
        paymentId,
        installmentId: preview?.installment_id ?? installmentId,
        paymentIds: selecionadas,
        clienteNome: preview?.cliente_nome ?? clienteNome,
        lancamentoId,
        modo,
        acao: tipo,
      });
      toast.success(`${modo === "completo" ? "Carnê completo" : "Carnê pendente"} gerado com ${selecionadas.length} parcela(s). Nenhuma cobrança nova foi criada.`);
      if (tipo === "baixar") onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível gerar o carnê pendente agora.", {
        duration: 9000,
      });
    } finally {
      setGerando(false);
      setAcao(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{modo === "completo" ? "Imprimir carnê completo" : "Imprimir carnê pendente"}</DialogTitle>
          <DialogDescription>
            {carregando
              ? "Consultando as cobranças originais no Asaas. Nenhuma nova cobrança será criada."
              : modo === "completo"
                ? "Todas as parcelas válidas são conferidas pelo próprio ID no Asaas. Desmarcar não cancela nada."
                : "Somente parcelas pendentes e vencidas confirmadas no Asaas. Desmarcar não cancela nada."}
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
              <div className="text-muted-foreground">Contrato: {preview.contrato ?? "—"}</div>
              <div className="text-muted-foreground">
                {preview.total_parcelas} parcela(s) · {preview.qtd_pagas} paga(s) ·{" "}
                {preview.qtd_pendentes} pendente(s) · total pendente{" "}
                <strong className="text-foreground">{BRL(preview.valor_total_pendente)}</strong>
              </div>
            </div>

            {preview.parcelas.length === 0 ? (
              <p className="rounded-lg border border-border/60 p-3 text-sm text-muted-foreground">
                Nenhuma parcela elegível neste carnê — nada a imprimir.
              </p>
            ) : (
              <div className="max-h-72 space-y-1 overflow-y-auto">
                {preview.parcelas.map((p) => (
                  <label
                    key={p.payment_id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border border-border/50 px-3 py-2 text-sm hover:bg-muted/40"
                  >
                    <Checkbox
                      checked={selecionadas.includes(p.payment_id)}
                      onCheckedChange={() => alternar(p.payment_id)}
                      disabled={!p.incluir}
                    />
                    <span className="w-24 font-medium">
                      Parcela {p.parcela_numero ?? "—"}
                    </span>
                    <span className="w-28">{BRL(p.valor)}</span>
                    <span className="w-28 text-muted-foreground">{dataBR(p.vencimento)}</span>
                    <Badge variant={p.status === "OVERDUE" ? "destructive" : "secondary"}>
                      {p.status === "OVERDUE" ? "Vencida" : p.status === "PENDING" ? "Pendente" : p.status}
                    </Badge>
                    {!p.incluir && <span className="text-xs text-muted-foreground">não incluída</span>}
                    {!p.tem_boleto && (
                      <span className="text-xs text-amber-600">sem boleto (Pix/cartão)</span>
                    )}
                  </label>
                ))}
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Selecionadas: {selecionadas.length} · {BRL(totalSelecionado)}
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="outline" onClick={() => gerarPdf("abrir")} disabled={gerando || selecionadas.length === 0}>
            {acao === "abrir" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ExternalLink className="mr-1.5 h-4 w-4" />}
            Abrir
          </Button>
          <Button onClick={() => gerarPdf("baixar")} disabled={gerando || selecionadas.length === 0}>
            {acao === "baixar" ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-1.5 h-4 w-4" />
            )}
            {modo === "completo" ? "Baixar carnê completo" : "Baixar carnê pendente"}
          </Button>
          <Button variant="outline" onClick={() => gerarPdf("imprimir")} disabled={gerando || selecionadas.length === 0}>
            {acao === "imprimir" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Printer className="mr-1.5 h-4 w-4" />}
            Imprimir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
