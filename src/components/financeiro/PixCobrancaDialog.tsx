/**
 * Janela "Pix da cobrança".
 * Ao abrir, busca um QR Code novo no Asaas para a cobrança que já existe
 * (não cria cobrança e não dá baixa: o pagamento continua entrando pelo aviso do Asaas).
 */
import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ChevronDown, Copy, Loader2, MessageCircle, Printer, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { enviarPixWhatsApp, gerarPix, montarBoletoMaisPix, montarFolhaPix, type FormatoFolha, type PixCobranca } from "@/lib/pix-cobranca";
import { imprimirPdf } from "@/pages/financeiro/notas-fiscais/pdf";
import { dataBR, moedaBR, validadeBR, valorPorExtenso } from "../../../supabase/functions/_shared/pix-regras";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asaasId: string | null | undefined;
  lancamentoId?: string | null;
  clienteNome?: string | null;
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/50 py-1.5 text-sm last:border-0">
      <span className="shrink-0 text-muted-foreground">{rotulo}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

export default function PixCobrancaDialog({ open, onOpenChange, asaasId, lancamentoId, clienteNome }: Props) {
  const qc = useQueryClient();
  const [carregando, setCarregando] = useState(false);
  const [pix, setPix] = useState<PixCobranca | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [imprimindo, setImprimindo] = useState(false);
  const [zapAberto, setZapAberto] = useState(false);
  const [telefone, setTelefone] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);

  const gerar = useCallback(async () => {
    if (!asaasId) return;
    setCarregando(true); setErro(null);
    try {
      const p = await gerarPix(String(asaasId));
      setPix(p);
      setTelefone((t) => t || p.cliente_telefone || "");
      qc.invalidateQueries({ queryKey: ["asaas_charge", String(asaasId)] });
    } catch (e: any) {
      setPix(null);
      setErro(e?.message || "Não foi possível gerar o Pix desta cobrança.");
    } finally {
      setCarregando(false);
    }
  }, [asaasId, qc]);

  useEffect(() => {
    if (open && asaasId) void gerar();
    if (!open) { setPix(null); setErro(null); setZapAberto(false); setTelefone(""); setEnviadoPara(null); setCopiado(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, asaasId]);

  const copiar = async () => {
    if (!pix) return;
    try {
      await navigator.clipboard.writeText(pix.payload);
      setCopiado(true); toast.success("Pix Copia e Cola copiado!");
      window.setTimeout(() => setCopiado(false), 2500);
    } catch { toast.error("Não foi possível copiar. Selecione o código e copie manualmente."); }
  };

  const imprimir = async (tipo: FormatoFolha | "boleto") => {
    if (!pix || imprimindo) return;
    setImprimindo(true);
    try {
      imprimirPdf(tipo === "boleto" ? await montarBoletoMaisPix(pix, lancamentoId) : await montarFolhaPix(pix, tipo));
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível preparar a impressão.", { duration: 9000 });
    } finally {
      setImprimindo(false);
    }
  };

  const enviar = async () => {
    if (!pix || enviando) return;
    setEnviando(true);
    try {
      const r = await enviarPixWhatsApp(pix.asaas_id, telefone);
      if (r.pix?.payload) setPix(r.pix);
      setEnviadoPara(r.telefone);
      setZapAberto(false);
      toast.success("Pix colocado na fila do WhatsApp do escritório.");
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível enviar o Pix pelo WhatsApp.", { duration: 9000 });
    } finally {
      setEnviando(false);
    }
  };

  const validade = validadeBR(pix?.validade);
  const nome = pix?.cliente_nome || clienteNome || "—";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Pix da cobrança</DialogTitle>
          <DialogDescription>
            Código gerado agora no Asaas para a cobrança que já existe. Nenhuma cobrança nova é criada.
          </DialogDescription>
        </DialogHeader>

        {carregando && !pix && (
          <div className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-7 w-7 animate-spin" /> Gerando o Pix no Asaas…
          </div>
        )}

        {erro && !carregando && (
          <div className="space-y-3">
            <div role="alert" className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{erro}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
              <Button onClick={gerar}><RefreshCw className="mr-2 h-4 w-4" /> Tentar de novo</Button>
            </div>
          </div>
        )}

        {pix && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[auto,1fr]">
              <div className="mx-auto rounded-2xl border bg-white p-3">
                <img src={`data:image/png;base64,${pix.qr_image}`} alt="QR Code do Pix" className="h-56 w-56 sm:h-60 sm:w-60" />
              </div>
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{pix.valor_atualizado ? "Valor atualizado" : "Valor"}</p>
                <p className="text-3xl font-semibold tabular-nums">{moedaBR(pix.valor)}</p>
                <p className="mb-2 text-xs text-muted-foreground">{valorPorExtenso(pix.valor)}</p>
                {pix.valor_atualizado && (
                  <p className="mb-2 rounded-lg bg-warning/10 px-2 py-1 text-xs text-warning">
                    Valor original {moedaBR(pix.valor_original)}
                    {pix.valor_estimado ? ` + multa e juros de ${pix.dias_atraso} dia(s) de atraso (estimativa; o banco mostra o valor exato ao ler o código).` : "."}
                  </p>
                )}
                <Linha rotulo="Cliente">{nome}</Linha>
                {pix.descricao && <Linha rotulo="Descrição">{pix.descricao}</Linha>}
                <Linha rotulo="Vencimento">
                  {dataBR(pix.vencimento)}{pix.dias_atraso > 0 && <span className="ml-1 text-destructive">· vencida há {pix.dias_atraso} dia(s)</span>}
                </Linha>
                <Linha rotulo="Validade do código">{validade ?? "Não informada pelo Asaas"}</Linha>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pix-copia-cola">Pix Copia e Cola</Label>
              <div className="flex gap-2">
                <textarea
                  id="pix-copia-cola" readOnly value={pix.payload} rows={3}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 resize-none break-all rounded-xl border bg-muted/40 p-2 font-mono text-xs"
                />
                <Button variant="outline" className="h-auto shrink-0" onClick={copiar}>
                  {copiado ? <Check className="mr-2 h-4 w-4 text-success" /> : <Copy className="mr-2 h-4 w-4" />} Copiar
                </Button>
              </div>
            </div>

            {zapAberto && (
              <div className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-3">
                <Label htmlFor="pix-telefone">Telefone do cliente (WhatsApp, com DDD)</Label>
                <div className="flex flex-wrap gap-2">
                  <Input id="pix-telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(98) 99999-9999" className="h-10 max-w-[220px]" inputMode="tel" />
                  <Button onClick={enviar} disabled={enviando || telefone.replace(/\D/g, "").length < 10}>
                    {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageCircle className="mr-2 h-4 w-4" />} Confirmar envio
                  </Button>
                  <Button variant="ghost" onClick={() => setZapAberto(false)} disabled={enviando}>Voltar</Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Sai pelo WhatsApp do escritório: a imagem do QR Code com a mensagem e o Copia e Cola. Só uma vez por dia para cada cobrança.
                </p>
              </div>
            )}
            {enviadoPara && (
              <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
                Pix na fila de envio para {enviadoPara}. A mensagem sai pelo WhatsApp do escritório assim que a fila liberar (respeita o intervalo e o horário de envio).
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <Button variant="ghost" size="sm" onClick={gerar} disabled={carregando}>
                {carregando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} Gerar novo código
              </Button>
              <div className="flex flex-wrap gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" disabled={imprimindo}>
                      {imprimindo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />} Imprimir <ChevronDown className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56 rounded-xl">
                    <DropdownMenuItem onClick={() => imprimir("a4")}>Folha A4</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => imprimir("meia")}>Meia folha</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => imprimir("boleto")} disabled={!pix.tem_boleto}>
                      Boleto + Pix{!pix.tem_boleto && " (cobrança sem boleto)"}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button onClick={() => setZapAberto(true)} disabled={zapAberto || !!enviadoPara} className="bg-emerald-600 text-white hover:bg-emerald-700">
                  <MessageCircle className="mr-2 h-4 w-4" /> Enviar no WhatsApp
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
