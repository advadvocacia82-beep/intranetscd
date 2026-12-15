import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Printer, FileText, Copy, Plus, Loader2, ExternalLink, QrCode } from "lucide-react";
import { toast } from "sonner";
import { useAsaasCharge, useGerarCobrancaParaLancamento } from "@/hooks/useAsaasCharge";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { openAsaasBankSlipPdf } from "@/lib/asaas-pdf";
import SegundaViaDialog from "@/components/financeiro/SegundaViaDialog";
import CarnePendenteDialog from "@/components/financeiro/CarnePendenteDialog";
import GerarPixButton from "@/components/financeiro/GerarPixButton";
import { selecionarParcelaDoMes } from "@/lib/asaas-parcela";
import { obterCobrancaParaImpressao } from "@/lib/asaas-cobranca";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { useQueryClient } from "@tanstack/react-query";
import { addMonthsISO } from "@/lib/parcelas";

interface Props {
  row: {
    id: string;
    tipo: "receita" | "despesa";
    asaas_charge_id?: string | null;
    valor: number;
    data_vencimento: string;
    descricao?: string | null;
    cliente_nome?: string | null;
    advbox_customer_id?: number | null;
    forma_pagamento?: string | null;
    repetir_meses?: number | null;
    parent_lancamento_id?: string | null;
    status?: string | null;
  };
}

type AsaasRawPayload = {
  installment?: string | null;
};

// Máscara simples CPF/CNPJ (apenas dígitos no estado, exibição formatada)
function maskCpfCnpj(v: string) {
  const digits = (v || "").replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export default function AsaasChargeActions({ row }: Props) {
  const [forma, setForma] = useState<"pix" | "boleto" | "boleto_pix" | "carne" | "credito" | "link">("boleto");
  const [popOpen, setPopOpen] = useState(false);
  const [segundaViaOpen, setSegundaViaOpen] = useState(false);
  const [carnePendenteOpen, setCarnePendenteOpen] = useState(false);
  const [carneCompletoOpen, setCarneCompletoOpen] = useState(false);
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [nome, setNome] = useState(row.cliente_nome || "");
  const [multaPct, setMultaPct] = useState("");
  const [jurosPct, setJurosPct] = useState("");
  // Carnê
  const [carneTotal, setCarneTotal] = useState<string>(String(row.valor ?? ""));
  const [carneQtd, setCarneQtd] = useState<string>("2");
  const [carnePrimeiroVenc, setCarnePrimeiroVenc] = useState<string>(row.data_vencimento || "");
  const [confirmando, setConfirmando] = useState(false);
  const [loadingAdvbox, setLoadingAdvbox] = useState(false);
  const [printingSlip, setPrintingSlip] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const qc = useQueryClient();
  const { data: charge, isLoading } = useAsaasCharge(row.asaas_charge_id ?? undefined);
  const gerar = useGerarCobrancaParaLancamento();
  const isCarne = row.forma_pagamento === "carne" || (row.repetir_meses ?? 1) > 1;

  const { data: linkedRows = [] } = useQuery({
    queryKey: ["fin_lancamentos_carne", row.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fin_lancamentos")
        .select("id, asaas_charge_id, data_vencimento, valor, descricao")
        .or(`id.eq.${row.id},parent_lancamento_id.eq.${row.id}`)
        .order("data_vencimento", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: isCarne,
    staleTime: 60_000,
  });

  const carneCharges = useMemo(
    () => linkedRows.filter((item: any) => item.asaas_charge_id),
    [linkedRows],
  );

  // Auto-preenche dados a partir do cliente ADVBox vinculado quando o popover abre
  useEffect(() => {
    if (!popOpen || !row.advbox_customer_id) return;
    let cancelled = false;
    (async () => {
      setLoadingAdvbox(true);
      try {
        const { data, error } = await supabase
          .from("advbox_clients")
          .select("name, document, email, phone")
          .eq("advbox_id", row.advbox_customer_id as number)
          .maybeSingle();
        if (cancelled || error || !data) return;
        if (data.name && !nome) setNome(data.name);
        if (data.document && !cpfCnpj) setCpfCnpj(maskCpfCnpj(String(data.document)));
        if (data.email && !email) setEmail(String(data.email));
        if (data.phone && !phone) setPhone(String(data.phone));
      } finally {
        if (!cancelled) setLoadingAdvbox(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popOpen, row.advbox_customer_id]);

  // Despesa: nada
  if (row.tipo !== "receita") {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  // Parcela já paga/cancelada e SEM cobrança: não oferece "Gerar no Asaas". Era o que
  // permitia criar uma cobrança nova depois que o cliente já tinha pago.
  if (
    !row.asaas_charge_id &&
    ["pago", "recebido", "cancelado"].includes(String(row.status ?? "").toLowerCase())
  ) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  // Cobrança vinculada → menu de impressão (parcela do mês ou carnê completo)
  if (isCarne && carneCharges.length > 0) {
    // Competência sempre em America/Fortaleza: na virada do mês o botão continua
    // apontando para a parcela certa (a do mês, senão a próxima a vencer).
    const escolha = selecionarParcelaDoMes(
      carneCharges.map((p: any) => ({
        asaas_charge_id: p.asaas_charge_id,
        data_vencimento: p.data_vencimento,
        valor: p.valor,
        id: p.id,
      })) as any[],
    );
    const parcelaDoMes: any = escolha.parcela;

    const rootChargeId =
      row.asaas_charge_id ?? parcelaDoMes?.asaas_charge_id ?? carneCharges[0]?.asaas_charge_id ?? null;
    const busy = printingSlip;
    return (
      <div className="flex items-center justify-end gap-1">
        {parcelaDoMes?.asaas_charge_id && (
          <GerarPixButton
            asaasId={String(parcelaDoMes.asaas_charge_id)}
            lancamentoId={parcelaDoMes.id ?? row.id}
            clienteNome={row.cliente_nome}
            className="h-8 rounded-xl"
          />
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 gap-1 rounded-xl border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300" disabled={busy}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
              <span className="text-xs">Imprimir carnê</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72 rounded-xl border-border/70">
            <DropdownMenuLabel className="text-xs">
              Carnê com {carneCharges.length} parcela(s)
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => setSegundaViaOpen(true)}
              disabled={busy || !parcelaDoMes?.asaas_charge_id}
            >
              <Printer className="h-4 w-4 mr-2" />
              <div className="flex flex-col">
                <span>
                  {escolha.motivo === "mes_atual"
                    ? "2ª via da parcela do mês atual"
                    : escolha.motivo === "proxima"
                    ? "2ª via da próxima parcela"
                    : "2ª via da última parcela vencida"}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {parcelaDoMes
                    ? `Vence ${new Date(parcelaDoMes.data_vencimento + "T00:00:00").toLocaleDateString("pt-BR")}`
                    : "Nenhuma parcela disponível"}
                </span>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setCarnePendenteOpen(true)} disabled={busy || !rootChargeId}>
              <FileText className="h-4 w-4 mr-2" />
              <div className="flex flex-col">
                <span>Imprimir 2ª via do carnê pendente</span>
                <span className="text-[10px] text-muted-foreground">
                  Somente parcelas em aberto conferidas no Asaas
                </span>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setCarneCompletoOpen(true)} disabled={busy || !rootChargeId}>
              <FileText className="h-4 w-4 mr-2" />
              <div className="flex flex-col">
                <span>Imprimir carnê completo</span>
                <span className="text-[10px] text-muted-foreground">
                  PDF único com todas as parcelas, inclusive as pagas
                </span>
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {parcelaDoMes?.asaas_charge_id && (
          <SegundaViaDialog
            open={segundaViaOpen}
            onOpenChange={setSegundaViaOpen}
            paymentId={String(parcelaDoMes.asaas_charge_id)}
            lancamentoId={parcelaDoMes.id ?? row.id}
            clienteNome={row.cliente_nome}
          />
        )}
        <CarnePendenteDialog
          open={carnePendenteOpen}
          onOpenChange={setCarnePendenteOpen}
          paymentId={rootChargeId}
          lancamentoId={row.id}
          clienteNome={row.cliente_nome}
          modo="pendente"
        />
        <CarnePendenteDialog
          open={carneCompletoOpen}
          onOpenChange={setCarneCompletoOpen}
          paymentId={rootChargeId}
          lancamentoId={row.id}
          clienteNome={row.cliente_nome}
          modo="completo"
        />
      </div>
    );

  }

  if (row.asaas_charge_id) {
    if (isLoading) {
      return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />;
    }
    if (!charge) {
      return <span className="text-xs text-muted-foreground">—</span>;
    }

    // Nunca abrimos o link salvo direto: confirmamos a cobrança no Asaas e
    // usamos o endereço oficial devolvido na hora.
    const abrirFaturaValidada = async () => {
      if (!row.asaas_charge_id || printingSlip) return;
      setPrintingSlip(true);
      try {
        const { url } = await obterCobrancaParaImpressao(String(row.asaas_charge_id), row.id);
        window.open(url, "_blank", "noopener,noreferrer");
      } catch (e: any) {
        toast.error(e?.message || "Não foi possível confirmar esta cobrança no Asaas.", {
          duration: 9000,
        });
      } finally {
        setPrintingSlip(false);
      }
    };

    const copiarPix = async () => {
      if (!charge.pix_qr_code) return;
      try {
        await navigator.clipboard.writeText(charge.pix_qr_code);
        toast.success("Código PIX copiado!");
      } catch {
        toast.error("Não foi possível copiar");
      }
    };

    const copiarBarcode = async () => {
      if (!charge.bank_slip_barcode) return;
      try {
        await navigator.clipboard.writeText(charge.bank_slip_barcode);
        toast.success("Linha digitável copiada!");
      } catch {
        toast.error("Não foi possível copiar");
      }
    };


    const imprimirBoletoPdf = async () => {
      if (!row.asaas_charge_id) return;
      setPrintingSlip(true);
      try {
        await openAsaasBankSlipPdf({
          paymentId: row.asaas_charge_id,
          clienteNome: row.cliente_nome,
          vencimento: row.data_vencimento,
          lancamentoId: row.id,
        });
        toast.success("Boleto confirmado no Asaas e baixado.");
      } catch (e: any) {
        toast.error(e?.message || "Não foi possível abrir o boleto.", { duration: 9000 });
      } finally {
        setPrintingSlip(false);
      }
    };

    const atualizarStatus = async () => {
      if (!row.asaas_charge_id) return;
      setSyncing(true);
      try {
        const { data, error } = await supabase.functions.invoke("asaas-sync-charges", {
          body: { payment_ids: [row.asaas_charge_id] },
        });
        if (error) throw new Error(await getEdgeFunctionErrorMessage(error, "Falha ao atualizar status"));
        if ((data as any)?.rate_limited) {
          toast.warning("Limite temporário da API Asaas atingido. Estamos exibindo os últimos dados salvos.");
        } else {
          toast.success("Status atualizado.");
        }
        qc.invalidateQueries({ queryKey: ["asaas_charge", row.asaas_charge_id] });
        qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      } catch (e: any) {
        toast.error(e?.message || "Falha ao atualizar status");
      } finally {
        setSyncing(false);
      }
    };

    return (
      <div className="flex items-center justify-end gap-1">
      <GerarPixButton
        asaasId={String(row.asaas_charge_id)}
        status={charge.status}
        lancamentoId={row.id}
        clienteNome={row.cliente_nome}
        className="h-8 rounded-xl"
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 gap-1 rounded-xl border-border/70 bg-background/80 hover:bg-muted/60">
            {printingSlip || syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
            <span className="text-xs">Boleto/PIX</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 rounded-xl border-border/70">
          <DropdownMenuLabel className="text-xs">
            Cobrança Asaas • {charge.status}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {charge.bank_slip_url && (
            <DropdownMenuItem onClick={imprimirBoletoPdf} disabled={printingSlip}>
              <Printer className="h-4 w-4 mr-2" />
              Imprimir boleto (PDF)
            </DropdownMenuItem>
          )}
          {charge.invoice_url && (
            <DropdownMenuItem onClick={abrirFaturaValidada} disabled={printingSlip}>
              <ExternalLink className="h-4 w-4 mr-2" />
              Abrir fatura online (confirmada)
            </DropdownMenuItem>
          )}
          {charge.pix_qr_code && (
            <DropdownMenuItem onClick={copiarPix}>
              <QrCode className="h-4 w-4 mr-2" />
              Copiar código PIX
            </DropdownMenuItem>
          )}
          {charge.bank_slip_barcode && (
            <DropdownMenuItem onClick={copiarBarcode}>
              <Copy className="h-4 w-4 mr-2" />
              Copiar linha digitável
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={atualizarStatus} disabled={syncing}>
            <Loader2 className={`h-4 w-4 mr-2 ${syncing ? "animate-spin" : "opacity-0"}`} />
            Atualizar status Asaas
          </DropdownMenuItem>
          {!charge.bank_slip_url && !charge.invoice_url && !charge.pix_qr_code && (
            <DropdownMenuItem disabled>
              <FileText className="h-4 w-4 mr-2" />
              Sem links disponíveis
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      </div>
    );
  }

  // Validação CPF/CNPJ (somente quantidade de dígitos)
  const cpfCnpjDigits = cpfCnpj.replace(/\D/g, "");
  const cpfCnpjValido = cpfCnpjDigits.length === 11 || cpfCnpjDigits.length === 14;

  // Sem cobrança → botão para gerar
  return (
    <Popover open={popOpen} onOpenChange={setPopOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs">
          <Plus className="h-3.5 w-3.5" />
          {isCarne ? "Gerar carnê" : "Gerar boleto/PIX"}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <div className="flex items-center justify-between">
            <div className="text-sm font-medium">{isCarne ? "Gerar carnê Asaas" : "Nova cobrança Asaas"}</div>
          {loadingAdvbox && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Cliente</Label>
          <Input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome do cliente"
            className="h-9"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">
            CPF / CNPJ <span className="text-destructive">*</span>
          </Label>
          <Input
            value={cpfCnpj}
            onChange={(e) => setCpfCnpj(maskCpfCnpj(e.target.value))}
            placeholder="000.000.000-00"
            className="h-9"
          />
          {!cpfCnpjValido && cpfCnpj.length > 0 && (
            <p className="text-[10px] text-destructive">CPF/CNPJ inválido</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label className="text-xs">E-mail</Label>
            <Input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@exemplo.com"
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Telefone</Label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(99) 99999-9999"
              className="h-9"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Forma de pagamento</Label>
          <Select value={forma} onValueChange={(v) => setForma(v as any)}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pix">PIX</SelectItem>
              <SelectItem value="boleto">Boleto</SelectItem>
              <SelectItem value="boleto_pix">Boleto + Pix (cliente escolhe)</SelectItem>
              <SelectItem value="credito">Cartão de crédito</SelectItem>
              <SelectItem value="link">Link de pagamento</SelectItem>
              <SelectItem value="carne">Carnê</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {forma === "carne" && (() => {
          const totalNum = parseFloat(carneTotal.replace(",", ".")) || 0;
          const qtdNum = Math.max(0, parseInt(carneQtd) || 0);
          const valorParcela = qtdNum > 0 ? totalNum / qtdNum : 0;
          const baseOk = /^\d{4}-\d{2}-\d{2}$/.test(carnePrimeiroVenc || "");
          const previews = qtdNum > 0 && baseOk
            ? Array.from({ length: Math.min(qtdNum, 12) }, (_, i) => ({
                n: i + 1,
                // sem estourar o mês (dia 31 + 1 mês = último dia do mês curto)
                data: addMonthsISO(carnePrimeiroVenc, i).split("-").reverse().join("/"),
                valor: valorParcela,
              }))
            : [];
          return (
            <div className="space-y-2 rounded-md border border-dashed p-2.5 bg-muted/30">
              <div className="text-xs font-medium">Configurar carnê</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[10px]">Valor total (R$)</Label>
                  <Input
                    value={carneTotal}
                    onChange={(e) => setCarneTotal(e.target.value)}
                    placeholder="0,00"
                    inputMode="decimal"
                    className="h-9"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px]">Nº de parcelas</Label>
                  <Input
                    type="number"
                    min={2}
                    value={carneQtd}
                    onChange={(e) => setCarneQtd(e.target.value)}
                    className="h-9"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[10px]">1º vencimento</Label>
                  <Input
                    type="date"
                    value={carnePrimeiroVenc}
                    onChange={(e) => setCarnePrimeiroVenc(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px]">Valor por parcela</Label>
                  <Input
                    value={valorParcela.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    readOnly
                    className="h-9 bg-muted"
                  />
                </div>
              </div>
              {previews.length > 0 && (
                <div className="space-y-0.5 max-h-32 overflow-y-auto rounded border bg-background p-2">
                  {previews.map((p) => (
                    <div key={p.n} className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">
                        Parcela {p.n}/{qtdNum} · {p.data}
                      </span>
                      <span className="font-medium">
                        R$ {p.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                  {qtdNum > previews.length && (
                    <div className="text-[10px] text-muted-foreground italic">
                      +{qtdNum - previews.length} parcelas (intervalo mensal)
                    </div>
                  )}
                </div>
              )}
              <p className="text-[10px] text-muted-foreground">
                Intervalo mensal · O Asaas gera automaticamente um boleto por parcela.
              </p>
            </div>
          );
        })()}

        {/* Multa e juros (opcional) — Asaas calcula após o vencimento */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label className="text-xs">Multa (%)</Label>
            <Input
              value={multaPct}
              onChange={(e) => setMultaPct(e.target.value)}
              placeholder="2,00"
              inputMode="decimal"
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Juros ao mês (%)</Label>
            <Input
              value={jurosPct}
              onChange={(e) => setJurosPct(e.target.value)}
              placeholder="1,00"
              inputMode="decimal"
              className="h-9"
            />
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground -mt-1">
          Aplicados pelo Asaas após o vencimento.
        </p>

        <Button
          className="w-full"
          size="sm"
          disabled={gerar.isPending || confirmando || !cpfCnpjValido || !nome.trim()}
          onClick={async () => {
            if (isCarne || forma === "carne") {
              const totalNum = parseFloat(carneTotal.replace(",", ".")) || 0;
              const qtdNum = parseInt(carneQtd) || 0;
              if (qtdNum < 2) {
                toast.error("Carnê precisa de pelo menos 2 parcelas.");
                return;
              }
              if (totalNum <= 0) {
                toast.error("Informe o valor total do carnê.");
                return;
              }
              if (!carnePrimeiroVenc) {
                toast.error("Informe a data do primeiro vencimento.");
                return;
              }
              const valorParcela = totalNum / qtdNum;
              const ok = window.confirm(
                `Serão gerados ${qtdNum} boletos no valor de R$ ${valorParcela.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} cada, totalizando R$ ${totalNum.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}. Deseja continuar?`
              );
              if (!ok) return;
              setConfirmando(true);
              try {
                const result = await gerar.mutateAsync({
                  lancamento_id: row.id,
                  forma_pagamento: "carne",
                  valor: Number(valorParcela.toFixed(2)),
                  valor_total: Number(totalNum.toFixed(2)),
                  vencimento: carnePrimeiroVenc,
                  descricao: row.descricao || "Cobrança parcelada",
                  cliente_nome: nome.trim() || "Cliente",
                  cliente_cpf_cnpj: cpfCnpjDigits,
                  cliente_email: email.trim() || undefined,
                  cliente_phone: phone.replace(/\D/g, "") || undefined,
                  parcelas: qtdNum,
                  multa_percent: parseFloat(multaPct.replace(",", ".")) || undefined,
                  juros_percent: parseFloat(jurosPct.replace(",", ".")) || undefined,
                });
                if (result?.installmentId) toast.success("Carnê criado. Use Imprimir carnê para conferir as parcelas antes do PDF.");
                setPopOpen(false);
              } finally {
                setConfirmando(false);
              }
              return;
            }

            await gerar.mutateAsync({
              lancamento_id: row.id,
              forma_pagamento: forma,
              valor: Number(row.valor),
              vencimento: row.data_vencimento,
              descricao: row.descricao || "Cobrança",
              cliente_nome: nome.trim() || "Cliente",
              cliente_cpf_cnpj: cpfCnpjDigits,
              cliente_email: email.trim() || undefined,
              cliente_phone: phone.replace(/\D/g, "") || undefined,
              multa_percent: parseFloat(multaPct.replace(",", ".")) || undefined,
              juros_percent: parseFloat(jurosPct.replace(",", ".")) || undefined,
            });
            setPopOpen(false);
          }}
        >
          {(gerar.isPending || confirmando) ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
          {isCarne || forma === "carne" ? `Gerar carnê (${carneQtd || 0}x) no Asaas` : "Gerar no Asaas"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
