// Novo lançamento (Painel ADVBOX) — usa cache local + busca em tempo real.
// Suporta cobrança Asaas: Não gerar / Boleto / Cartão / Pix + carnê.

import { useEffect, useMemo, useState } from "react";
import { CalendarIcon, Loader2, X, TrendingUp, TrendingDown, ArrowLeftRight, FileText, CreditCard, QrCode, Ban, CheckCircle2, Copy, Mail, Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import CurrencyInputAdvbox from "./CurrencyInputAdvbox";
import BoletoViewer, { type BoletoInfo } from "./BoletoViewer";
import ComboboxCache from "./ComboboxCache";
import { parseBRL } from "@/lib/currency-brl";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAdvboxCreateTransaction } from "@/hooks/useAdvbox";
import { useQueryClient } from "@tanstack/react-query";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import {
  useAdvboxAccountsCache,
  useAdvboxCostCentersCache,
  useAdvboxCategoriesCache,
  useAdvboxPeopleCache,
  type AdvboxPersonCache,
} from "@/hooks/useAdvboxCache";
import { toast } from "sonner";

interface Props { open: boolean; onOpenChange: (open: boolean) => void; }

type Tipo = "RECEITA" | "DESPESA" | "TRANSFERÊNCIA";
type BillingChoice = "NONE" | "BOLETO" | "CREDIT_CARD" | "PIX";
type LoadingStep = "idle" | "saving" | "charging" | "opening";

const todayISO = () => new Date().toISOString().slice(0, 10);
const BRL = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const currentMMYYYY = () => {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};
function isoToDDMMYYYY(iso: string) {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}
function addMonths(iso: string, months: number) {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export default function NovoLancamentoAdvboxDialog({ open, onOpenChange }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<Tipo>("RECEITA");

  // Cadastros (busca em tempo real)
  const [contaSearch, setContaSearch] = useState("");
  const [contaSaiuSearch, setContaSaiuSearch] = useState("");
  const [contaEntrouSearch, setContaEntrouSearch] = useState("");
  const [ccSearch, setCcSearch] = useState("");
  const [catSearch, setCatSearch] = useState("");
  const [pessoaSearch, setPessoaSearch] = useState("");

  const { data: accounts = [] } = useAdvboxAccountsCache(contaSearch);
  const { data: accountsSaiu = [] } = useAdvboxAccountsCache(contaSaiuSearch);
  const { data: accountsEntrou = [] } = useAdvboxAccountsCache(contaEntrouSearch);
  const { data: costCenters = [] } = useAdvboxCostCentersCache(ccSearch);
  const catTipo = tipo === "RECEITA" ? "receita" : tipo === "DESPESA" ? "despesa" : undefined;
  const { data: categories = [] } = useAdvboxCategoriesCache(catTipo, catSearch);
  const { data: people = [] } = useAdvboxPeopleCache(pessoaSearch);

  // Form
  const [contaId, setContaId] = useState("");
  const [contaSaiu, setContaSaiu] = useState("");
  const [contaEntrou, setContaEntrou] = useState("");
  const [centroCustoId, setCentroCustoId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [pessoa, setPessoa] = useState<AdvboxPersonCache | null>(null);
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [vencimento, setVencimento] = useState(todayISO());
  const [competencia, setCompetencia] = useState(currentMMYYYY());
  const [vencimentoFatura, setVencimentoFatura] = useState("");
  const [pagamento, setPagamento] = useState("");
  const [isInternal, setIsInternal] = useState(false);

  // Repetição
  const [isRecurrent, setIsRecurrent] = useState(false);
  const [frequencia, setFrequencia] = useState("MENSAL");
  const [isInstallment, setIsInstallment] = useState(false);
  const [nParcelas, setNParcelas] = useState(2);

  // Cobrança
  const [billingChoice, setBillingChoice] = useState<BillingChoice>("NONE");
  const [submitBillingChoice, setSubmitBillingChoice] = useState<BillingChoice | null>(null);
  const [gerarCarne, setGerarCarne] = useState(false);
  const [cpfCnpjManual, setCpfCnpjManual] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [loadingStep, setLoadingStep] = useState<LoadingStep>("idle");
  const [boletosResult, setBoletosResult] = useState<BoletoInfo[]>([]);
  const [asaasErrorPayload, setAsaasErrorPayload] = useState<unknown>(null);
  const [lastDiag, setLastDiag] = useState<{
    lancamentoId?: string | null;
    advboxTxId?: string | null;
    asaasChargeId?: string | null;
    externalReference?: string | null;
    duplicadosRemovidos: number;
    valorDigitado?: number;
    valorAsaasEnviado?: number;
    valorAsaasRetornado?: number;
    lancamentosPorCobranca?: number;
  } | null>(null);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.advbox_id === contaId),
    [accounts, contaId],
  );
  const isAsaasAccount = !!selectedAccount?.is_asaas;
  const isCartaoCredito = selectedAccount?.tipo === "cartao";

  const podeMostrarCobranca =
    tipo === "RECEITA" && isAsaasAccount && !isInternal;
  const billingActive = podeMostrarCobranca && billingChoice !== "NONE";
  const podeMostrarCarne =
    billingActive && billingChoice === "BOLETO" && isInstallment;

  const valorTotal = parseBRL(valor);
  const valorPorParcela = isInstallment && nParcelas > 0 ? valorTotal / nParcelas : 0;

  // Preview de parcelas
  const previewParcelas = useMemo(() => {
    if (!isInstallment || !vencimento) return [];
    return Array.from({ length: nParcelas }, (_, i) => ({
      n: i + 1,
      vencimento: addMonths(vencimento, i),
      valor: valorPorParcela,
    }));
  }, [isInstallment, vencimento, nParcelas, valorPorParcela]);

  const createAdvbox = useAdvboxCreateTransaction();

  function resetForm() {
    setTipo("RECEITA");
    setContaId(""); setContaSaiu(""); setContaEntrou("");
    setCentroCustoId(""); setCategoriaId("");
    setPessoa(null); setPessoaSearch("");
    setContaSearch(""); setCcSearch(""); setCatSearch("");
    setDescricao(""); setValor("");
    setVencimento(todayISO()); setCompetencia(currentMMYYYY());
    setVencimentoFatura(""); setPagamento("");
    setIsInternal(false);
    setIsRecurrent(false); setFrequencia("MENSAL");
    setIsInstallment(false); setNParcelas(2);
    setBillingChoice("NONE"); setSubmitBillingChoice(null); setGerarCarne(false);
    setCpfCnpjManual("");
    setBoletosResult([]);
    setAsaasErrorPayload(null);
    setLastDiag(null);
    setLoadingStep("idle");
  }

  useEffect(() => { setCategoriaId(""); }, [tipo]);
  useEffect(() => { if (!podeMostrarCobranca) setBillingChoice("NONE"); }, [podeMostrarCobranca]);

  // Extrai CPF/CNPJ do cache ADVBOX (campo direto + dados_json em vários formatos)
  function extrairDocPessoa(p: AdvboxPersonCache | null): string {
    if (!p) return "";
    const direto = (p.cpf_cnpj || "").toString();
    if (direto) return direto.replace(/\D/g, "");
    const dj: any = p.dados_json || {};
    const candidatos = [
      dj.cpf_cnpj, dj.cpfCnpj, dj.cpf, dj.cnpj, dj.document, dj.documento,
      dj.cpf_cnpj_format, dj.tax_id, dj.taxId, dj.federal_tax_id,
      dj.person?.cpf, dj.person?.cnpj, dj.customer?.cpf_cnpj,
    ].filter(Boolean);
    const first = candidatos.find((v: any) => typeof v === "string" || typeof v === "number");
    return first ? String(first).replace(/\D/g, "") : "";
  }
  const docPessoaAuto = useMemo(() => extrairDocPessoa(pessoa), [pessoa]);
  // Quando pessoa muda, pré-preenche manual com o auto (mas permite edição)
  useEffect(() => { setCpfCnpjManual(docPessoaAuto); }, [docPessoaAuto]);
  const docFinal = (cpfCnpjManual || docPessoaAuto || "").replace(/\D/g, "");


  function upsertLancamentoCache(row: any) {
    qc.setQueriesData({ queryKey: ["fin_lancamentos"] }, (old: any) => {
      if (!Array.isArray(old)) return old;
      const merged = [row, ...old.filter((item: any) => item.id !== row.id)];
      const seen = new Set<string>();
      return merged.filter((item: any) => {
        const keys = [
          item.id && `id:${item.id}`,
          item.advbox_transaction_id && `adv:${item.advbox_transaction_id}`,
          item.asaas_charge_id && `asaas:${item.asaas_charge_id}`,
          item.external_reference && `ext:${item.external_reference}`,
        ].filter(Boolean) as string[];
        const duplicate = keys.some((key) => seen.has(key));
        keys.forEach((key) => seen.add(key));
        return !duplicate;
      });
    });
    qc.setQueriesData({ queryKey: ["painel-advbox-unificado"] }, (old: any) => {
      if (!Array.isArray(old)) return old;
      return [row, ...old.filter((item: any) => item.id !== row.id && item.asaas_charge_id !== row.asaas_charge_id && item.advbox_transaction_id !== row.advbox_transaction_id)];
    });
  }

  function openBoletoNow(url: string) {
    setLoadingStep("opening");
    let popup: Window | null = null;
    try { popup = window.open(url, "_blank", "noopener,noreferrer"); }
    catch (e) { console.warn("[novo-lanc] popup error:", e); }
    if (!popup) {
      toast.info("Popup bloqueado — clique para abrir o boleto", {
        action: { label: "Abrir boleto", onClick: () => window.open(url, "_blank", "noopener,noreferrer") },
        duration: 10000,
      });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const effectiveBillingChoice = submitBillingChoice ?? billingChoice;
    const effectiveBillingActive = podeMostrarCobranca && effectiveBillingChoice !== "NONE";

    if (tipo === "TRANSFERÊNCIA") {
      if (!contaSaiu || !contaEntrou) { toast.error("Selecione conta de origem e destino"); return; }
    } else {
      if (!contaId || !centroCustoId || !categoriaId || valorTotal <= 0) {
        toast.error("Preencha conta, centro de custo, categoria e valor"); return;
      }
    }

    setSubmitting(true);
    setAsaasErrorPayload(null);
    setLoadingStep("saving");
    try {
      // 1) ADVBOX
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
        if (pessoa) payload.customers_id = Number(pessoa.advbox_id);
        if (pagamento) payload.date_payment = isoToDDMMYYYY(pagamento);
        if (isCartaoCredito && vencimentoFatura) payload.due_day = Number(vencimentoFatura);
        if (effectiveBillingActive) {
          payload.enable_ticket = true;
          payload.billing_type = effectiveBillingChoice;
        }
      }

      const adv = await createAdvbox.mutateAsync(payload).catch((err) => {
        throw new Error(`ADVBOX: ${err.message || err}`);
      });
      const advboxTxId = adv?.data?.id ?? adv?.id ?? adv?.transaction?.id ?? null;

      // 2) fin_lancamentos (idempotente — pré-check evita 23505 do índice de dedupe)
      let lancamentoLocalId: string | null = null;
      let optimisticRow: any = null;
      try {
        const finPayload = {
            tipo: tipo === "RECEITA" ? "receita" : tipo === "DESPESA" ? "despesa" : "transferencia",
            descricao: descricao || (pessoa?.nome ? `${tipo} - ${pessoa.nome}` : tipo),
            valor: valorTotal,
            data_vencimento: vencimento || null,
            data_pagamento: pagamento || null,
            competencia: competencia ? `${competencia.split("/")[1]}-${competencia.split("/")[0]}-01` : null,
            status: pagamento ? "pago" : "pendente",
            origem: "advbox",
            cliente_nome: pessoa?.nome || null,
            cliente_advbox_id: pessoa ? Number(pessoa.advbox_id) : null,
            advbox_transaction_id: advboxTxId ? String(advboxTxId) : null,
            advbox_cost_center_id: centroCustoId ? Number(centroCustoId) : null,
            advbox_category_id: categoriaId ? Number(categoriaId) : null,
            created_by: user?.id,
          } as any;

        async function buscarExistente() {
          if (finPayload.advbox_transaction_id) {
            const { data } = await supabase.from("fin_lancamentos").select("*")
              .eq("advbox_transaction_id", finPayload.advbox_transaction_id).maybeSingle();
            if (data) return data;
          }
          const base = supabase.from("fin_lancamentos").select("*")
            .eq("tipo", finPayload.tipo)
            .eq("valor", finPayload.valor)
            .eq("descricao", finPayload.descricao);
          const { data } = finPayload.data_vencimento
            ? await base.eq("data_vencimento", finPayload.data_vencimento).limit(1)
            : await base.is("data_vencimento", null).limit(1);
          return data?.[0] || null;
        }

        let existing = await buscarExistente();
        if (existing) {
          const patch: any = {};
          if (finPayload.advbox_transaction_id && !existing.advbox_transaction_id) patch.advbox_transaction_id = finPayload.advbox_transaction_id;
          if (finPayload.cliente_advbox_id && !existing.cliente_advbox_id) patch.cliente_advbox_id = finPayload.cliente_advbox_id;
          if (finPayload.cliente_nome && !existing.cliente_nome) patch.cliente_nome = finPayload.cliente_nome;
          if (Object.keys(patch).length) {
            const { data: upd } = await supabase.from("fin_lancamentos").update(patch).eq("id", existing.id).select("*").maybeSingle();
            existing = upd || existing;
          }
          lancamentoLocalId = existing.id;
          optimisticRow = { ...existing };
          toast.info("Lançamento já existia — reaproveitado.");
        } else {
          const { data: inserted, error: insErr } = await supabase
            .from("fin_lancamentos").insert(finPayload).select("*").maybeSingle();
          if (insErr) {
            if ((insErr as any)?.code === "23505") {
              const dup = await buscarExistente();
              if (dup) {
                lancamentoLocalId = dup.id;
                optimisticRow = { ...dup };
                toast.info("Este lançamento já existe.");
              } else {
                throw new Error("Este lançamento já existe.");
              }
            } else {
              throw insErr;
            }
          } else {
            lancamentoLocalId = (inserted as any)?.id ?? null;
            optimisticRow = { ...finPayload, ...(inserted as any), id: lancamentoLocalId ?? `temp-${Date.now()}` };
          }
        }
        optimisticRow = {
          ...optimisticRow,
          created_at: optimisticRow?.created_at ?? new Date().toISOString(),
          updated_at: optimisticRow?.updated_at ?? new Date().toISOString(),
          status: optimisticRow?.status ?? (pagamento ? "pago" : "pendente"),
        };
        upsertLancamentoCache(optimisticRow);
      } catch (err: any) {
        console.warn("[novo-lanc] fin_lancamentos:", err);
        const friendly = err?.code === "23505" || /duplicate key/i.test(err?.message || "")
          ? "Este lançamento já existe."
          : (err?.message || String(err));
        throw new Error(friendly);
      }

      // 3) Asaas (se cobrança escolhida)
      let resultBoletos: BoletoInfo[] = [];
      let asaasChargeIdSalvo: string | null = null;
      let externalRef: string | null = null;
      let duplicadosRemovidos = 0;
      let valorAsaasEnviado: number | undefined;
      let valorAsaasRetornado: number | undefined;
      let lancamentosPorCobranca: number | undefined;
      if (effectiveBillingActive) {
        if (!pessoa?.nome) {
          toast.warning("Vincule uma pessoa para gerar a cobrança Asaas.");
        } else if (!docFinal || (docFinal.length !== 11 && docFinal.length !== 14)) {
          toast.error("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido para gerar a cobrança no Asaas.");
          throw new Error("CPF/CNPJ ausente ou inválido para gerar a cobrança.");
        } else {
          setLoadingStep("charging");
          const useInstallment = isInstallment && nParcelas > 1 && effectiveBillingChoice === "BOLETO";
          externalRef = advboxTxId ? `advbox_${advboxTxId}` : lancamentoLocalId ? `lanc_${lancamentoLocalId}` : null;
          valorAsaasEnviado = useInstallment ? valorPorParcela : valorTotal;
          // Timestamp ANTES de criar a cobrança — usado p/ dedupe ampliado
          const tBefore = new Date(Date.now() - 5000).toISOString();
          const body: any = {
            customer_name: pessoa.nome,
            customer_cpf_cnpj: docFinal,
            customer_email: pessoa.email || undefined,
            customer_phone: pessoa.telefone || undefined,
            billing_type: effectiveBillingChoice,
            value: valorAsaasEnviado,
            due_date: vencimento,
            description: descricao || `Lançamento ${tipo}`,
            external_reference: externalRef || undefined,
          };
          if (useInstallment) {
            body.installment_count = nParcelas;
            body.installment_value = valorPorParcela;
          }
          console.log("[novo-lanc] → Asaas payload:", body);
          const { data: asaasRes, error: asaasErr } = await supabase.functions.invoke("asaas-create-charge", { body });
          console.log("[novo-lanc] ← Asaas response:", asaasRes, asaasErr);
          if (asaasErr) {
            const message = await getEdgeFunctionErrorMessage(asaasErr, "Falha ao gerar cobrança no Asaas");
            setAsaasErrorPayload((asaasErr as any)?.context ?? asaasErr);
            throw new Error(`Asaas: ${message}`);
          } else if ((asaasRes as any)?.ok) {
            const c = (asaasRes as any).charge;
            asaasChargeIdSalvo = c?.asaas_id ?? c?.id ?? null;
            const bankSlipUrl = c?.bank_slip_url ?? c?.bankSlipUrl ?? null;
            const invoiceUrl = c?.invoice_url ?? c?.invoiceUrl ?? null;
            valorAsaasRetornado = Number(c?.value ?? 0);
            // ANTI-DUPLICIDADE AMPLIADA
            if (asaasChargeIdSalvo) {
              try {
                // (a) duplicatas com o mesmo asaas_charge_id
                const { data: dupA } = await supabase
                  .from("fin_lancamentos")
                  .select("id")
                  .eq("asaas_charge_id", asaasChargeIdSalvo)
                  .eq("origem", "asaas");
                // (b) espelhos criados pelo trigger no mesmo intervalo p/ mesmo cliente+valor (sem charge_id ainda)
                const { data: dupB } = await supabase
                  .from("fin_lancamentos")
                  .select("id")
                  .eq("origem", "asaas")
                  .eq("valor", valorAsaasEnviado)
                  .eq("cliente_nome", pessoa.nome)
                  .gte("created_at", tBefore);
                const ids = Array.from(new Set([
                  ...(dupA || []).map((d: any) => d.id),
                  ...(dupB || []).map((d: any) => d.id),
                ]));
                if (ids.length) {
                  await supabase.from("fin_lancamentos").delete().in("id", ids);
                  duplicadosRemovidos = ids.length;
                }
              } catch (e) { console.warn("[novo-lanc] dedupe asaas:", e); }
              // Vincula o asaas_charge_id ao lançamento + marca origem 'asaas' (boleto vem do Asaas)
              const updatePatch: any = {
                asaas_charge_id: asaasChargeIdSalvo,
                forma_pagamento: effectiveBillingChoice,
                origem: "asaas",
              };
              if (advboxTxId) {
                await supabase.from("fin_lancamentos")
                  .update(updatePatch)
                  .eq("advbox_transaction_id", String(advboxTxId));
              } else if (lancamentoLocalId) {
                await supabase.from("fin_lancamentos")
                  .update(updatePatch)
                  .eq("id", lancamentoLocalId);
              }
              optimisticRow = {
                ...optimisticRow,
                asaas_charge_id: asaasChargeIdSalvo,
                forma_pagamento: effectiveBillingChoice,
                origem: "asaas",
                boleto_url: bankSlipUrl || invoiceUrl,
                external_reference: externalRef,
              };
              upsertLancamentoCache(optimisticRow);
              // Validação final: conta quantos lançamentos existem para essa cobrança
              try {
                const { count } = await supabase
                  .from("fin_lancamentos")
                  .select("id", { count: "exact", head: true })
                  .eq("asaas_charge_id", asaasChargeIdSalvo);
                lancamentosPorCobranca = count ?? undefined;
              } catch (e) { console.warn("[novo-lanc] count check:", e); }
            }
            resultBoletos = [{
              id: asaasChargeIdSalvo ?? c?.id,
              invoiceUrl,
              bankSlipUrl,
              paymentBookUrl: gerarCarne ? c.payment_book_url : null,
              pixPayload: c.pix_payload ?? c.pix_qr_code ?? null,
              pixImage: c.pix_image ?? c.pix_qr_image ?? null,
              value: useInstallment ? valorPorParcela : valorTotal,
              dueDate: isoToDDMMYYYY(vencimento),
              status: c.status,
              billingType: effectiveBillingChoice,
              parcela: useInstallment ? `1/${nParcelas}` : undefined,
            }];
            const boletoUrl = bankSlipUrl || invoiceUrl;
            if (boletoUrl) {
              openBoletoNow(boletoUrl);
            } else if (effectiveBillingChoice === "BOLETO") {
              setAsaasErrorPayload(c);
              toast.warning("Cobrança criada, mas o Asaas não retornou link do boleto.");
            }
          }
        }
      }

      setLastDiag({
        lancamentoId: lancamentoLocalId,
        advboxTxId: advboxTxId ? String(advboxTxId) : null,
        asaasChargeId: asaasChargeIdSalvo,
        externalReference: externalRef,
        duplicadosRemovidos,
        valorDigitado: valorTotal,
        valorAsaasEnviado,
        valorAsaasRetornado,
        lancamentosPorCobranca,
      });
      toast.success("Lançamento criado!");
      setBoletosResult(resultBoletos);
      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      qc.invalidateQueries({ queryKey: ["painel-advbox-unificado"] });
      if (!resultBoletos.length) { onOpenChange(false); resetForm(); }
    } catch (err: any) {
      console.error("[novo-lanc] erro:", err);
      toast.error(err.message || "Erro ao salvar");
    } finally {
      setSubmitting(false);
      setSubmitBillingChoice(null);
      setLoadingStep("idle");
    }
  }

  const tipoMeta = tipo === "RECEITA"
    ? { label: "Nova Receita", Icon: TrendingUp, color: "text-emerald-600", bg: "bg-emerald-500/10" }
    : tipo === "DESPESA"
    ? { label: "Nova Despesa", Icon: TrendingDown, color: "text-rose-600", bg: "bg-rose-500/10" }
    : { label: "Nova Transferência", Icon: ArrowLeftRight, color: "text-sky-600", bg: "bg-sky-500/10" };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) resetForm(); }}>
      <DialogContent className="w-[95vw] max-w-3xl max-h-[92vh] overflow-y-auto overflow-x-hidden p-0">
        <DialogHeader className="border-b p-5 pb-4">
          <DialogTitle className="flex items-center gap-3">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tipoMeta.bg}`}>
              <tipoMeta.Icon size={20} className={tipoMeta.color} />
            </span>
            <div className="flex flex-col">
              <span className="text-base font-semibold">{tipoMeta.label}</span>
              <span className="text-xs font-normal text-muted-foreground">Painel ADVBOX · lançamento integrado</span>
            </div>
          </DialogTitle>
          <DialogDescription>
            Salve o lançamento e gere boleto, Pix ou cartão com atualização imediata na tabela.
          </DialogDescription>
        </DialogHeader>
        <div className="p-5">

        {boletosResult.length > 0 ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-background text-success">
                  <CheckCircle2 size={22} />
                </span>
                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    <p className="text-base font-semibold">Boleto gerado com sucesso</p>
                    <p className="text-sm text-muted-foreground">Cobrança criada com sucesso e lançamento atualizado na tabela.</p>
                  </div>
                  <div className="grid gap-2 rounded-lg border bg-background/80 p-3 text-sm sm:grid-cols-2">
                    <div><span className="text-muted-foreground">ID da cobrança</span><p className="font-mono text-xs">{boletosResult[0].id}</p></div>
                    <div><span className="text-muted-foreground">Status</span><p className="font-medium">{boletosResult[0].status || "PENDING"}</p></div>
                    <div><span className="text-muted-foreground">Valor</span><p className="font-mono font-semibold">{BRL(Number(boletosResult[0].value || 0))}</p></div>
                    <div><span className="text-muted-foreground">Vencimento</span><p className="font-medium">{boletosResult[0].dueDate || "—"}</p></div>
                  </div>
                  {boletosResult[0]?.bankSlipUrl || boletosResult[0]?.invoiceUrl ? (
                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                      <Button
                        type="button" variant="default" className="gap-2"
                        onClick={() => openBoletoNow((boletosResult[0].bankSlipUrl || boletosResult[0].invoiceUrl)!)}
                      >
                        <FileText size={14} /> Abrir boleto
                      </Button>
                      <Button
                        type="button" variant="outline" className="gap-2"
                        onClick={async () => {
                          await navigator.clipboard.writeText((boletosResult[0].bankSlipUrl || boletosResult[0].invoiceUrl)!);
                          toast.success("Link copiado");
                        }}
                      >
                        <Copy size={14} /> Copiar link
                      </Button>
                      <Button
                        type="button" variant="outline" className="gap-2"
                        onClick={() => {
                          const u = (boletosResult[0].bankSlipUrl || boletosResult[0].invoiceUrl)!;
                          const w = window.open(u, "_blank", "noopener,noreferrer");
                          setTimeout(() => { try { w?.print(); } catch {} }, 1200);
                        }}
                      >
                        <Printer size={14} /> Imprimir
                      </Button>
                      <Button
                        type="button" variant="outline" className="gap-2"
                        onClick={() => {
                          const u = (boletosResult[0].bankSlipUrl || boletosResult[0].invoiceUrl)!;
                          window.location.href = `mailto:?subject=${encodeURIComponent("Boleto Asaas")}&body=${encodeURIComponent(u)}`;
                        }}
                      >
                        <Mail size={14} /> Enviar por e-mail
                      </Button>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                      <p className="font-medium text-destructive">Cobrança criada mas o Asaas não retornou link do boleto.</p>
                      <p className="mt-1 text-xs text-muted-foreground">ID da cobrança: {boletosResult[0].id}</p>
                      {asaasErrorPayload ? <pre className="mt-2 max-h-28 overflow-auto rounded bg-background p-2 text-[11px]">{JSON.stringify(asaasErrorPayload, null, 2)}</pre> : null}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <BoletoViewer boletos={boletosResult} />
            {lastDiag && (
              <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1 font-mono">
                <p className="font-sans font-medium text-sm mb-1">Diagnóstico</p>
                <p>Duplicados removidos: <strong>{lastDiag.duplicadosRemovidos}</strong></p>
                <p>Lançamentos por cobrança: <strong className={lastDiag.lancamentosPorCobranca === 1 ? "text-success" : "text-destructive"}>
                  {lastDiag.lancamentosPorCobranca ?? "—"} {lastDiag.lancamentosPorCobranca === 1 ? "✓" : ""}
                </strong></p>
                {lastDiag.valorDigitado != null && (
                  <p>Valor digitado: <strong>R$ {lastDiag.valorDigitado.toFixed(2)}</strong></p>
                )}
                {lastDiag.valorAsaasEnviado != null && (
                  <p>Enviado Asaas: <strong>R$ {lastDiag.valorAsaasEnviado.toFixed(2)}</strong></p>
                )}
                {lastDiag.valorAsaasRetornado != null && (
                  <p>Retornado Asaas: <strong className={
                    Math.abs((lastDiag.valorAsaasRetornado ?? 0) - (lastDiag.valorAsaasEnviado ?? 0)) < 0.01
                      ? "text-success" : "text-destructive"
                  }>R$ {lastDiag.valorAsaasRetornado.toFixed(2)}</strong></p>
                )}
                <p>ID local: {lastDiag.lancamentoId ?? "—"}</p>
                <p>ID ADVBOX: {lastDiag.advboxTxId ?? "—"}</p>
                <p>ID Asaas: {lastDiag.asaasChargeId ?? "—"}</p>
                <p>External Reference: {lastDiag.externalReference ?? "—"}</p>
              </div>
            )}
            <Button className="w-full" variant="secondary" onClick={() => { onOpenChange(false); resetForm(); }}>Concluir</Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {submitting && (
              <div className="flex items-center gap-2 rounded-lg border bg-primary/5 px-3 py-2 text-sm font-medium text-primary">
                <Loader2 size={15} className="animate-spin" />
                {loadingStep === "saving" && "Salvando lançamento..."}
                {loadingStep === "charging" && "Gerando cobrança no Asaas..."}
                {loadingStep === "opening" && "Abrindo boleto..."}
                {loadingStep === "idle" && "Processando..."}
              </div>
            )}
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
                  <ComboboxCache
                    value={contaSaiu}
                    onChange={(v) => setContaSaiu(v)}
                    items={accountsSaiu.map((a) => ({ value: a.advbox_id, label: a.nome, sub: a.tipo ?? undefined }))}
                    onSearchChange={setContaSaiuSearch}
                  />
                </div>
                <div>
                  <Label>Entrou na conta *</Label>
                  <ComboboxCache
                    value={contaEntrou}
                    onChange={(v) => setContaEntrou(v)}
                    items={accountsEntrou.map((a) => ({ value: a.advbox_id, label: a.nome, sub: a.tipo ?? undefined }))}
                    onSearchChange={setContaEntrouSearch}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Conta/cartão *</Label>
                    <ComboboxCache
                      value={contaId}
                      onChange={(v) => setContaId(v)}
                      items={accounts.map((a) => ({
                        value: a.advbox_id,
                        label: a.nome,
                        sub: a.is_asaas ? "Asaas" : a.tipo ?? undefined,
                      }))}
                      onSearchChange={setContaSearch}
                      placeholder="Buscar conta…"
                    />
                  </div>
                  <div>
                    <Label>Centro de custo *</Label>
                    <ComboboxCache
                      value={centroCustoId}
                      onChange={(v) => setCentroCustoId(v)}
                      items={costCenters.map((c) => ({ value: c.advbox_id, label: c.nome }))}
                      onSearchChange={setCcSearch}
                    />
                  </div>
                </div>

                <div>
                  <Label>Categoria *</Label>
                  <ComboboxCache
                    value={categoriaId}
                    onChange={(v) => setCategoriaId(v)}
                    items={categories.map((c) => ({ value: c.advbox_id, label: c.nome, sub: c.tipo }))}
                    onSearchChange={setCatSearch}
                    placeholder={`Categoria de ${tipo.toLowerCase()}…`}
                  />
                </div>

                <div>
                  <Label>Pessoa</Label>
                  <ComboboxCache
                    value={pessoa?.advbox_id ?? ""}
                    onChange={(_v, item) => {
                      const p = people.find((x) => x.advbox_id === item?.value) ?? null;
                      setPessoa(p);
                    }}
                    items={people.map((p) => ({
                      value: p.advbox_id,
                      label: p.nome,
                      sub: [p.cpf_cnpj, p.email].filter(Boolean).join(" • "),
                      raw: p,
                    }))}
                    onSearchChange={setPessoaSearch}
                    placeholder="Buscar pessoa por nome, CPF/CNPJ ou e-mail…"
                  />
                  {pessoa && (
                    <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="truncate">
                        {pessoa.cpf_cnpj && <>CPF/CNPJ: {pessoa.cpf_cnpj} • </>}
                        {pessoa.email && <>{pessoa.email}</>}
                      </span>
                      <button type="button" onClick={() => setPessoa(null)} className="text-destructive">
                        <X size={12} />
                      </button>
                    </p>
                  )}
                  <div className="mt-2">
                    <Label className="text-xs">
                      CPF/CNPJ do cliente{" "}
                      {billingActive ? (
                        <span className="text-destructive">*obrigatório p/ Asaas</span>
                      ) : (
                        <span className="text-muted-foreground">(opcional)</span>
                      )}
                    </Label>
                    <Input
                      value={cpfCnpjManual}
                      onChange={(e) => setCpfCnpjManual(e.target.value.replace(/\D/g, "").slice(0, 14))}
                      placeholder="Somente números (11 p/ CPF ou 14 p/ CNPJ)"
                      inputMode="numeric"
                      className={
                        billingActive && (!docFinal || (docFinal.length !== 11 && docFinal.length !== 14))
                          ? "border-destructive"
                          : ""
                      }
                    />
                    {billingActive && !docPessoaAuto && (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        A pessoa selecionada não tem CPF/CNPJ no cache do ADVBOX. Informe aqui para gerar o boleto.
                      </p>
                    )}
                  </div>
                </div>


                <div>
                  <Label>Descrição</Label>
                  <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Identificação" />
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Valor *</Label>
                <CurrencyInputAdvbox value={valor} onChange={setValor} />
              </div>
              <div>
                <Label>Vencimento *</Label>
                <div className="relative">
                  <CalendarIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={14} />
                  <Input type="date" className="pl-9" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Competência *</Label>
                <Input placeholder="MM/AAAA" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
              </div>
              <div>
                <Label>Pagamento</Label>
                <Input type="date" value={pagamento} onChange={(e) => setPagamento(e.target.value)} />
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
                <Checkbox id="is_internal" checked={isInternal} onCheckedChange={(c) => setIsInternal(c === true)} />
                <Label htmlFor="is_internal" className="cursor-pointer">Apenas registro interno</Label>
              </div>
            )}

            <Separator />

            {/* Repetir / Parcelar */}
            <div className="space-y-3 rounded-md border bg-muted/30 p-3">
              <p className="text-sm font-medium">Repetir lançamento</p>
              <div className="flex items-center justify-between">
                <Label htmlFor="recurrent" className="cursor-pointer">Recorrente</Label>
                <Switch id="recurrent" checked={isRecurrent} onCheckedChange={(c) => { setIsRecurrent(c); if (c) setIsInstallment(false); }} />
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
                <Switch id="installment" checked={isInstallment} onCheckedChange={(c) => { setIsInstallment(c); if (c) setIsRecurrent(false); }} />
              </div>
              {isInstallment && (
                <div className="space-y-2">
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
                      Cada parcela: <strong>{valorPorParcela.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong>
                    </p>
                  )}
                  {previewParcelas.length > 0 && (
                    <div className="max-h-32 overflow-y-auto rounded-md border bg-background p-2 text-xs">
                      {previewParcelas.map((p) => (
                        <div key={p.n} className="flex justify-between border-b py-1 last:border-0">
                          <span>Parcela {p.n}/{nParcelas} — {isoToDDMMYYYY(p.vencimento)}</span>
                          <span className="tabular-nums">{p.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Gerar cobrança — cards clicáveis */}
            {podeMostrarCobranca && (
              <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Gerar cobrança</p>
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Asaas
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {[
                    { v: "NONE", l: "Não gerar", Icon: Ban },
                    { v: "BOLETO", l: "Boleto", Icon: FileText },
                    { v: "PIX", l: "Pix", Icon: QrCode },
                    { v: "CREDIT_CARD", l: "Cartão", Icon: CreditCard },
                  ].map((o) => {
                    const active = billingChoice === (o.v as BillingChoice);
                    return (
                      <button
                        key={o.v}
                        type="button"
                        onClick={() => setBillingChoice(o.v as BillingChoice)}
                        className={[
                          "flex flex-col items-center justify-center gap-1 rounded-lg border p-3 text-xs transition",
                          active
                            ? "border-primary bg-primary text-primary-foreground shadow-sm"
                            : "border-border bg-background hover:border-primary/50 hover:bg-primary/5",
                        ].join(" ")}
                      >
                        <o.Icon size={18} />
                        <span className="font-medium">{o.l}</span>
                      </button>
                    );
                  })}
                </div>
                {!pessoa && billingChoice !== "NONE" && (
                  <p className="text-xs text-destructive">Selecione uma pessoa para gerar a cobrança.</p>
                )}
                {podeMostrarCarne && (
                  <div className="flex items-center justify-between rounded-md border bg-background p-2">
                    <Label htmlFor="carne" className="cursor-pointer">Gerar carnê (todas parcelas em PDF)</Label>
                    <Switch id="carne" checked={gerarCarne} onCheckedChange={setGerarCarne} />
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="sticky bottom-0 -mx-5 mt-2 flex-row gap-2 border-t bg-background/95 px-5 py-3 backdrop-blur">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={submitting}
                onClick={() => { onOpenChange(false); resetForm(); }}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                disabled={submitting}
                onClick={(e) => {
                  setSubmitBillingChoice("NONE");
                  const form = (e.currentTarget as HTMLButtonElement).closest("form");
                  setTimeout(() => form?.requestSubmit(), 0);
                }}
              >
                {submitting && <Loader2 size={14} className="mr-1 animate-spin" />}
                Salvar sem cobrança
              </Button>
              {podeMostrarCobranca && (
                <>
                  {([
                    ["BOLETO", "Salvar e gerar boleto"],
                    ["PIX", "Salvar e gerar Pix"],
                    ["CREDIT_CARD", "Salvar e gerar cartão"],
                  ] as const).map(([choice, label]) => (
                    <Button
                      key={choice}
                      type="button"
                      className="flex-1"
                      disabled={submitting}
                      onClick={(e) => {
                        setBillingChoice(choice);
                        setSubmitBillingChoice(choice);
                        const form = (e.currentTarget as HTMLButtonElement).closest("form");
                        setTimeout(() => form?.requestSubmit(), 0);
                      }}
                    >
                      {submitting && <Loader2 size={14} className="mr-1 animate-spin" />}
                      {label}
                    </Button>
                  ))}
                </>
              )}
            </DialogFooter>
          </form>
        )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
