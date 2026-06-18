import { useEffect, useMemo, useState } from "react";
import { Plus, CalendarIcon, Wallet, Upload, Loader2, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CurrencyInputBRL from "@/components/financeiro/CurrencyInputBRL";
import BoletoViewer, { type BoletoInfo } from "./BoletoViewer";
import { parseBRL } from "@/lib/currency-brl";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  useAdvboxBanks,
  useAdvboxCostCenters,
  useAdvboxCategories,
  useAdvboxCustomers,
  useAdvboxLawsuits,
  useAdvboxCreateTransaction,
} from "@/hooks/useAdvbox";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Tipo = "RECEITA" | "DESPESA" | "TRANSFERÊNCIA";

const todayDDMMYYYY = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};
const todayISO = () => new Date().toISOString().slice(0, 10);
const currentMMYYYY = () => {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

export default function NovoLancamentoAdvboxDialog({ open, onOpenChange }: Props) {
  const { user } = useAuth();
  const [tipo, setTipo] = useState<Tipo>("RECEITA");

  // Campos
  const [contaId, setContaId] = useState<string>("");
  const [contaSaiu, setContaSaiu] = useState<string>("");
  const [contaEntrou, setContaEntrou] = useState<string>("");
  const [centroCustoId, setCentroCustoId] = useState<string>("");
  const [categoriaId, setCategoriaId] = useState<string>("");
  const [pessoaId, setPessoaId] = useState<string>("");
  const [pessoaNome, setPessoaNome] = useState<string>("");
  const [pessoaSearch, setPessoaSearch] = useState<string>("");
  const [processoId, setProcessoId] = useState<string>("");
  const [processoSearch, setProcessoSearch] = useState<string>("");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [vencimento, setVencimento] = useState(todayISO());
  const [competencia, setCompetencia] = useState(currentMMYYYY());
  const [vencimentoFatura, setVencimentoFatura] = useState<string>("");
  const [pagamento, setPagamento] = useState("");
  const [isInternal, setIsInternal] = useState(false);

  // Repetição
  const [isRecurrent, setIsRecurrent] = useState(false);
  const [frequencia, setFrequencia] = useState("MENSAL");
  const [isInstallment, setIsInstallment] = useState(false);
  const [nParcelas, setNParcelas] = useState<number>(2);

  // Asaas
  const [enableTicket, setEnableTicket] = useState(false);
  const [billingType, setBillingType] = useState<"BOLETO" | "CREDIT_CARD">("BOLETO");
  const [gerarCarne, setGerarCarne] = useState(false);
  const [customerCpf, setCustomerCpf] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  // Anexos
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [boletosResult, setBoletosResult] = useState<BoletoInfo[]>([]);

  // Carregar lookups
  const { data: banksRes } = useAdvboxBanks();
  const { data: ccRes } = useAdvboxCostCenters();
  const { data: categoriesRes } = useAdvboxCategories(tipo === "RECEITA" ? "revenue" : tipo === "DESPESA" ? "expense" : undefined);
  const { data: customersRes } = useAdvboxCustomers(pessoaSearch ? { search: pessoaSearch, limit: "20" } : undefined);
  const { data: lawsuitsRes } = useAdvboxLawsuits(processoSearch ? { search: processoSearch, limit: "20" } : undefined);

  const banks: any[] = banksRes?.data ?? banksRes ?? [];
  const costCenters: any[] = ccRes?.data ?? ccRes ?? [];
  const categories: any[] = categoriesRes?.data ?? categoriesRes ?? [];
  const customers: any[] = customersRes?.data ?? [];
  const lawsuits: any[] = lawsuitsRes?.data ?? [];

  const selectedBank = useMemo(
    () => banks.find((b) => String(b.id) === contaId),
    [banks, contaId],
  );
  const isAsaasAccount = useMemo(() => {
    if (!selectedBank) return false;
    const name = String(selectedBank.name || selectedBank.bank_name || "").toUpperCase();
    return name.includes("ASAAS");
  }, [selectedBank]);
  const isCartaoCredito = useMemo(() => {
    if (!selectedBank) return false;
    const t = String(selectedBank.type || selectedBank.kind || "").toLowerCase();
    const name = String(selectedBank.name || "").toLowerCase();
    return t.includes("credit") || name.includes("cartão") || name.includes("cartao");
  }, [selectedBank]);

  const valorTotal = parseBRL(valor);
  const valorPorParcela =
    isInstallment && nParcelas > 0 ? valorTotal / nParcelas : 0;

  const podeMostrarAsaas =
    tipo === "RECEITA" && isAsaasAccount && !isInternal;
  const podeMostrarCarne = podeMostrarAsaas && isInstallment && enableTicket && billingType === "BOLETO";

  const createAdvbox = useAdvboxCreateTransaction();

  function resetForm() {
    setTipo("RECEITA");
    setContaId(""); setContaSaiu(""); setContaEntrou("");
    setCentroCustoId(""); setCategoriaId("");
    setPessoaId(""); setPessoaNome(""); setPessoaSearch("");
    setProcessoId(""); setProcessoSearch("");
    setDescricao(""); setValor("");
    setVencimento(todayISO());
    setCompetencia(currentMMYYYY());
    setVencimentoFatura(""); setPagamento("");
    setIsInternal(false);
    setIsRecurrent(false); setFrequencia("MENSAL");
    setIsInstallment(false); setNParcelas(2);
    setEnableTicket(false); setBillingType("BOLETO"); setGerarCarne(false);
    setCustomerCpf(""); setCustomerEmail(""); setCustomerPhone("");
    setFiles([]); setBoletosResult([]);
  }

  useEffect(() => {
    setCategoriaId("");
  }, [tipo]);

  function isoToDDMMYYYY(iso: string): string {
    if (!iso) return "";
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    if (tipo === "TRANSFERÊNCIA") {
      if (!contaSaiu || !contaEntrou) {
        toast.error("Selecione conta de origem e destino");
        return;
      }
    } else {
      if (!contaId || !centroCustoId || !categoriaId || valorTotal <= 0) {
        toast.error("Preencha conta, centro de custo, categoria e valor");
        return;
      }
    }

    setSubmitting(true);
    try {
      // 1) Cria no ADVBOX
      const payload: any = {
        type: tipo,
        amount: valorTotal,
        date_due: isoToDDMMYYYY(vencimento),
        competence: competencia,
        description: descricao || undefined,
        is_internal: isInternal,
        is_recurrent: isRecurrent,
        installment: isInstallment,
        number_of_installments: isInstallment ? nParcelas : null,
      };
      if (tipo === "TRANSFERÊNCIA") {
        payload.debit_account = Number(contaSaiu);
        payload.credit_account = Number(contaEntrou);
      } else {
        payload.debit_account = Number(contaId);
        payload.cost_centers_id = Number(centroCustoId);
        if (tipo === "RECEITA") payload.categories_revenue = Number(categoriaId);
        else payload.categories_expense = Number(categoriaId);
        if (pessoaId) payload.customers_id = Number(pessoaId);
        if (processoId) payload.lawsuits_id = Number(processoId);
        if (pagamento) payload.date_payment = isoToDDMMYYYY(pagamento);
        if (isCartaoCredito && vencimentoFatura) payload.due_day = Number(vencimentoFatura);
        if (podeMostrarAsaas && enableTicket) {
          payload.enable_ticket = true;
          payload.billing_type = billingType;
        }
      }

      const adv = await createAdvbox.mutateAsync(payload).catch((e) => {
        throw new Error(`ADVBOX: ${e.message || e}`);
      });
      const advboxTxId =
        adv?.data?.id ?? adv?.id ?? adv?.transaction?.id ?? null;

      // 2) Replica em fin_lancamentos (idempotente)
      try {
        await supabase.from("fin_lancamentos").insert({
          tipo: tipo === "RECEITA" ? "receita" : tipo === "DESPESA" ? "despesa" : "transferencia",
          descricao: descricao || (pessoaNome ? `${tipo === "RECEITA" ? "Receita" : "Despesa"} - ${pessoaNome}` : tipo),
          valor: valorTotal,
          data_vencimento: vencimento || null,
          data_pagamento: pagamento || null,
          status: pagamento ? "pago" : "pendente",
          origem: "advbox",
          cliente_nome: pessoaNome || null,
          advbox_transaction_id: advboxTxId ? String(advboxTxId) : null,
          created_by: user?.id,
        } as any);
      } catch (e) {
        console.warn("[novo-lanc] fin_lancamentos insert falhou (ignorado):", e);
      }

      // 3) Asaas (se aplicável)
      let resultBoletos: BoletoInfo[] = [];
      if (podeMostrarAsaas && enableTicket) {
        if (!pessoaNome) {
          toast.warning("Sem cliente vinculado — cobrança Asaas pulada.");
        } else {
          const useInstallment = isInstallment && nParcelas > 1;
          const body: any = {
            customer_name: pessoaNome,
            customer_cpf_cnpj: customerCpf || undefined,
            customer_email: customerEmail || undefined,
            customer_phone: customerPhone || undefined,
            billing_type: billingType,
            value: useInstallment ? valorPorParcela : valorTotal,
            due_date: vencimento,
            description: descricao || `Lançamento ${tipo}`,
            external_reference: advboxTxId ? `advbox_${advboxTxId}` : undefined,
          };
          if (useInstallment) {
            body.installment_count = nParcelas;
            body.installment_value = valorPorParcela;
          }
          const { data: asaasRes, error: asaasErr } = await supabase.functions.invoke(
            "asaas-create-charge",
            { body },
          );
          if (asaasErr) {
            toast.error(`Asaas: ${asaasErr.message}`);
          } else if (asaasRes?.ok) {
            const c = asaasRes.charge;
            resultBoletos = [
              {
                id: c.asaas_id,
                invoiceUrl: c.invoice_url,
                bankSlipUrl: c.bank_slip_url,
                paymentBookUrl: gerarCarne ? c.payment_book_url : null,
                value: useInstallment ? valorPorParcela : valorTotal,
                dueDate: isoToDDMMYYYY(vencimento),
                status: c.status,
                parcela: useInstallment ? `1/${nParcelas}` : undefined,
              },
            ];
          }
        }
      }

      toast.success("Lançamento criado!");
      setBoletosResult(resultBoletos);
      if (!resultBoletos.length) {
        onOpenChange(false);
        resetForm();
      }
    } catch (e: any) {
      console.error("[novo-lanc] erro:", e);
      toast.error(e.message || "Erro ao salvar");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          resetForm();
        }
      }}
    >
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet size={18} className="text-primary" />
            Novo lançamento
          </DialogTitle>
        </DialogHeader>

        {boletosResult.length > 0 ? (
          <div className="space-y-4">
            <BoletoViewer boletos={boletosResult} />
            <Button
              className="w-full"
              onClick={() => {
                onOpenChange(false);
                resetForm();
              }}
            >
              Concluir
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Tipo */}
            <div>
              <Label>Tipo *</Label>
              <Tabs value={tipo} onValueChange={(v) => setTipo(v as Tipo)}>
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="RECEITA">Receita</TabsTrigger>
                  <TabsTrigger value="DESPESA">Despesa</TabsTrigger>
                  <TabsTrigger value="TRANSFERÊNCIA">Transferência</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            {tipo === "TRANSFERÊNCIA" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Saiu da conta *</Label>
                  <Select value={contaSaiu} onValueChange={setContaSaiu}>
                    <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                    <SelectContent>
                      {banks.map((b: any) => (
                        <SelectItem key={b.id} value={String(b.id)}>{b.name || b.bank_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Entrou na conta *</Label>
                  <Select value={contaEntrou} onValueChange={setContaEntrou}>
                    <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                    <SelectContent>
                      {banks.map((b: any) => (
                        <SelectItem key={b.id} value={String(b.id)}>{b.name || b.bank_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Conta/cartão *</Label>
                    <Select value={contaId} onValueChange={setContaId}>
                      <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                      <SelectContent>
                        {banks.map((b: any) => (
                          <SelectItem key={b.id} value={String(b.id)}>{b.name || b.bank_name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Centro de custo *</Label>
                    <Select value={centroCustoId} onValueChange={setCentroCustoId}>
                      <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                      <SelectContent>
                        {costCenters.map((c: any) => (
                          <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label>Categoria *</Label>
                  <Select value={categoriaId} onValueChange={setCategoriaId}>
                    <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                    <SelectContent>
                      {categories.map((c: any) => (
                        <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Pessoa</Label>
                    <Input
                      placeholder="Buscar cliente..."
                      value={pessoaSearch}
                      onChange={(e) => setPessoaSearch(e.target.value)}
                    />
                    {pessoaSearch && customers.length > 0 && !pessoaId && (
                      <div className="mt-1 max-h-40 overflow-y-auto rounded-md border bg-popover text-sm">
                        {customers.slice(0, 8).map((c: any) => (
                          <button
                            type="button"
                            key={c.id}
                            onClick={() => {
                              setPessoaId(String(c.id));
                              setPessoaNome(c.name || "");
                              setCustomerCpf(c.cpf_cnpj || c.cpfCnpj || "");
                              setCustomerEmail(c.email || "");
                              setCustomerPhone(c.phone || c.cellphone || "");
                              setPessoaSearch(c.name || "");
                            }}
                            className="block w-full px-2 py-1.5 text-left hover:bg-accent"
                          >
                            {c.name}
                          </button>
                        ))}
                      </div>
                    )}
                    {pessoaId && (
                      <p className="mt-1 text-xs text-muted-foreground flex items-center gap-1">
                        Selecionado: {pessoaNome}
                        <button
                          type="button"
                          onClick={() => { setPessoaId(""); setPessoaNome(""); setPessoaSearch(""); }}
                          className="ml-1 text-destructive"
                        >
                          <X size={12} />
                        </button>
                      </p>
                    )}
                  </div>
                  <div>
                    <Label>Processo</Label>
                    <Input
                      placeholder="Buscar processo..."
                      value={processoSearch}
                      onChange={(e) => setProcessoSearch(e.target.value)}
                    />
                    {processoSearch && lawsuits.length > 0 && !processoId && (
                      <div className="mt-1 max-h-40 overflow-y-auto rounded-md border bg-popover text-sm">
                        {lawsuits.slice(0, 8).map((l: any) => (
                          <button
                            type="button"
                            key={l.id}
                            onClick={() => {
                              setProcessoId(String(l.id));
                              setProcessoSearch(l.process_number || `Processo #${l.id}`);
                            }}
                            className="block w-full px-2 py-1.5 text-left hover:bg-accent"
                          >
                            {l.process_number || `Processo #${l.id}`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <Label>Descrição</Label>
                  <Input
                    placeholder="Identificação da cobrança"
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Valor *</Label>
                <CurrencyInputBRL value={valor} onChange={setValor} showHint={false} />
              </div>
              <div>
                <Label>Vencimento *</Label>
                <div className="relative">
                  <CalendarIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
                  <Input
                    type="date"
                    className="pl-9"
                    value={vencimento}
                    onChange={(e) => setVencimento(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Competência *</Label>
                <Input
                  placeholder="MM/AAAA"
                  value={competencia}
                  onChange={(e) => setCompetencia(e.target.value)}
                />
              </div>
              <div>
                <Label>Pagamento</Label>
                <Input
                  type="date"
                  value={pagamento}
                  onChange={(e) => setPagamento(e.target.value)}
                />
              </div>
            </div>

            {isCartaoCredito && (
              <div>
                <Label>Vencimento da fatura *</Label>
                <Select value={vencimentoFatura} onValueChange={setVencimentoFatura}>
                  <SelectTrigger><SelectValue placeholder="Dia do mês" /></SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <SelectItem key={d} value={String(d)}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {tipo !== "TRANSFERÊNCIA" && (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="is_internal"
                  checked={isInternal}
                  onCheckedChange={(c) => setIsInternal(c === true)}
                />
                <Label htmlFor="is_internal" className="cursor-pointer">Apenas registro interno</Label>
              </div>
            )}

            <Separator />

            {/* Repetir */}
            <div className="space-y-3 rounded-md border bg-muted/30 p-3">
              <p className="text-sm font-medium">Repetir lançamento</p>
              <div className="flex items-center justify-between">
                <Label htmlFor="recurrent" className="cursor-pointer">Recorrente</Label>
                <Switch
                  id="recurrent"
                  checked={isRecurrent}
                  onCheckedChange={(c) => { setIsRecurrent(c); if (c) setIsInstallment(false); }}
                />
              </div>
              {isRecurrent && (
                <Select value={frequencia} onValueChange={setFrequencia}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SEMANAL">Semanal</SelectItem>
                    <SelectItem value="MENSAL">Mensal</SelectItem>
                    <SelectItem value="ANUAL">Anual</SelectItem>
                  </SelectContent>
                </Select>
              )}
              <div className="flex items-center justify-between">
                <Label htmlFor="installment" className="cursor-pointer">Parcelado</Label>
                <Switch
                  id="installment"
                  checked={isInstallment}
                  onCheckedChange={(c) => { setIsInstallment(c); if (c) setIsRecurrent(false); }}
                />
              </div>
              {isInstallment && (
                <div className="space-y-1">
                  <Select value={String(nParcelas)} onValueChange={(v) => setNParcelas(Number(v))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className="max-h-60">
                      {Array.from({ length: 99 }, (_, i) => i + 2).map((n) => (
                        <SelectItem key={n} value={String(n)}>{n} parcelas</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {valorTotal > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Cada parcela:{" "}
                      <strong>
                        {valorPorParcela.toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })}
                      </strong>
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Asaas */}
            {podeMostrarAsaas && (
              <div className="space-y-3 rounded-md border border-primary/30 bg-primary/5 p-3">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="enable_ticket"
                    checked={enableTicket}
                    onCheckedChange={(c) => setEnableTicket(c === true)}
                  />
                  <Label htmlFor="enable_ticket" className="cursor-pointer font-medium">
                    Gerar cobrança no boleto ou cartão (Asaas)
                  </Label>
                </div>
                {enableTicket && (
                  <>
                    <div>
                      <Label>Como o cliente irá pagar?</Label>
                      <Select value={billingType} onValueChange={(v) => setBillingType(v as any)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="BOLETO">Boleto</SelectItem>
                          <SelectItem value="CREDIT_CARD">Cartão de Crédito</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        placeholder="CPF/CNPJ"
                        value={customerCpf}
                        onChange={(e) => setCustomerCpf(e.target.value)}
                      />
                      <Input
                        type="email"
                        placeholder="E-mail"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                      />
                    </div>
                    <Input
                      placeholder="Telefone (com DDD)"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                    />
                    {podeMostrarCarne && (
                      <div className="flex items-center justify-between rounded-md border bg-background p-2">
                        <Label htmlFor="carne" className="cursor-pointer">
                          Gerar carnê (todas parcelas em PDF)
                        </Label>
                        <Switch
                          id="carne"
                          checked={gerarCarne}
                          onCheckedChange={setGerarCarne}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Anexos */}
            <div>
              <Label>Anexos</Label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed bg-muted/30 p-3 text-sm text-muted-foreground hover:bg-muted/50">
                <Upload size={14} />
                {files.length ? `${files.length} arquivo(s) selecionado(s)` : "Clique para anexar"}
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                />
              </label>
            </div>

            <DialogFooter>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting && <Loader2 size={14} className="animate-spin" />}
                Salvar dados
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
