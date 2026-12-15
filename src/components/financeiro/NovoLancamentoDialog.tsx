import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { Loader2, Receipt, ArrowDownCircle, ArrowUpCircle, Zap, FileText, Search, Check, ChevronsUpDown, Plus, ShieldCheck, WalletCards } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCentrosCusto } from "@/hooks/useFinanceiro";
import { SUBTIPO_RECEITA_LABELS, SUBTIPO_DESPESA_LABELS, type SubtipoReceita, type SubtipoDespesa } from "@/hooks/useFinanceiroLocal";
import { useAdvboxClientsLocal, useAdvboxLawsuitsLocal } from "@/hooks/useAdvboxLocal";
import CurrencyInputBRL from "@/components/financeiro/painel/CurrencyInputAdvbox";
import HelpTip from "@/components/ui/HelpTip";
import { parseBRL, formatBRL } from "@/lib/currency-brl";
import { montarPlano, hojeFortaleza, type ParcelaPlano } from "@/lib/parcelas";
import { normalizarCliente } from "@/lib/faturamentoContratos";
import { validateDoc, formatCpfCnpj, onlyDigits } from "@/lib/br-doc";

type Tipo = "receita" | "despesa";
type FormaPagamento = "pix" | "boleto" | "boleto_pix" | "carne" | "cartao_credito" | "dinheiro" | "transferencia";
type Conta = "asaas" | "advbox" | "dinheiro" | "cartao";


interface SelectedClient {
  name: string;
  advbox_id?: number | null;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
}

interface AdvboxMappedOption {
  nome: string;
  advbox_id: number | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultTipo?: Tipo;
  onSaved?: () => void;
}

export default function NovoLancamentoDialog({ open, onOpenChange, defaultTipo = "despesa", onSaved }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [tipo, setTipo] = useState<Tipo>(defaultTipo);
  const [aReceber, setAReceber] = useState(false); // exclusivo de receita
  const [aPagar, setAPagar] = useState(false);     // exclusivo de despesa
  const [conta, setConta] = useState<Conta>("asaas");
  const [centroCustoNome, setCentroCustoNome] = useState<string>("__none__"); // value: nome (string) or "__none__"/"__new__"
  const [categoria, setCategoria] = useState<string>("");
  const [categoriaAdvboxId, setCategoriaAdvboxId] = useState<number | null>(null);
  const [subtipoReceita, setSubtipoReceita] = useState<SubtipoReceita | "">("");
  const [subtipoDespesa, setSubtipoDespesa] = useState<SubtipoDespesa | "">("");
  const [reembolsavel, setReembolsavel] = useState(false);
  const [repasseCliente, setRepasseCliente] = useState(false); // saída: dinheiro devolvido/repassado ao cliente
  const [funcionarioNome, setFuncionarioNome] = useState("");
  const [centroCustoAdvboxId, setCentroCustoAdvboxId] = useState<number | null>(null);
  const [pessoaSearch, setPessoaSearch] = useState("");
  const [selectedClient, setSelectedClient] = useState<SelectedClient | null>(null);
  const [processoSearch, setProcessoSearch] = useState("");
  const [processoId, setProcessoId] = useState<string>("__none__");
  const [valor, setValor] = useState("");
  const [parcelar, setParcelar] = useState(false);
  const [parcelas, setParcelas] = useState("2");
  // Entrada + parcelas (receita parcelada): a entrada é um lançamento próprio.
  const [entradaAtiva, setEntradaAtiva] = useState(false);
  const [entradaValor, setEntradaValor] = useState("");
  const [entradaVenc, setEntradaVenc] = useState(() => hojeFortaleza());
  // Contrato de honorários (opcional) ao qual os lançamentos serão vinculados.
  const [contratoId, setContratoId] = useState<string>("");
  const [vencimento, setVencimento] = useState(() => hojeFortaleza());
  const [competencia, setCompetencia] = useState(() => hojeFortaleza());
  const [dataPagamentoDespesa, setDataPagamentoDespesa] = useState<string>("");
  const [descricao, setDescricao] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [adicionarJuros, setAdicionarJuros] = useState(false);
  const [jurosPct, setJurosPct] = useState("1");
  const [multaPct, setMultaPct] = useState("2");
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("pix");
  const [submitting, setSubmitting] = useState(false);

  // Inline create
  const [showNewCentro, setShowNewCentro] = useState(false);
  const [newCentroNome, setNewCentroNome] = useState("");
  const [creatingCentro, setCreatingCentro] = useState(false);
  const [showNewCategoria, setShowNewCategoria] = useState(false);
  const [newCategoriaNome, setNewCategoriaNome] = useState("");
  const [creatingCategoria, setCreatingCategoria] = useState(false);
  const [centroOpen, setCentroOpen] = useState(false);
  const [categoriaOpen, setCategoriaOpen] = useState(false);
  const [processoOpen, setProcessoOpen] = useState(false);

  // Reset on close
  useEffect(() => {
    if (open) {
      setTipo(defaultTipo);
    } else {
      const t = setTimeout(() => {
        setValor(""); setDescricao(""); setObservacoes("");
        setPessoaSearch(""); setSelectedClient(null);
        setProcessoSearch(""); setProcessoId("__none__");
        setCentroCustoNome("__none__"); setCategoria("");
        setCategoriaAdvboxId(null); setCentroCustoAdvboxId(null);
        setSubtipoReceita(""); setSubtipoDespesa("");
        setReembolsavel(false); setRepasseCliente(false); setFuncionarioNome("");
        setAdicionarJuros(false);
        setParcelar(false); setParcelas("2");
        setEntradaAtiva(false); setEntradaValor(""); setEntradaVenc(hojeFortaleza());
        setContratoId("");
        setDataPagamentoDespesa("");
        setSubmitting(false);
        setShowNewCentro(false); setShowNewCategoria(false);
        setNewCentroNome(""); setNewCategoriaNome("");
        setAReceber(false); setAPagar(false);
      }, 200);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // ---- LISTAS ADVBox + locais ----
  const { data: centrosLocais = [] } = useCentrosCusto();

  // Centros vindos do MAPEAMENTO OFICIAL ADVBox (advbox_cost_centers_map)
  const { data: centrosAdvbox = [] } = useQuery<AdvboxMappedOption[]>({
    queryKey: ["advbox_centros_custo_map"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_cost_centers_map")
        .select("nome, advbox_id")
        .order("nome", { ascending: true });
      if (error) throw error;
      return (data ?? [])
        .map((r: any) => ({ nome: (r.nome ?? "").trim(), advbox_id: r.advbox_id ?? null }))
        .filter((r: AdvboxMappedOption) => Boolean(r.nome));
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  // Categorias vindas do MAPEAMENTO OFICIAL ADVBox, filtradas pelo tipo
  // (CRÉDITO = receita, DÉBITO = despesa)
  const { data: categoriasAdvbox = [] } = useQuery<AdvboxMappedOption[]>({
    queryKey: ["advbox_categorias_map", tipo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_categories_map")
        .select("nome, advbox_id, advbox_type")
        .order("nome", { ascending: true });
      if (error) throw error;
      const expected = tipo === "receita" ? "CRÉDITO" : "DÉBITO";
      return (data ?? [])
        .filter((r: any) => {
          if (!r.advbox_type) return true; // sem tipo conhecido, mostra
          return String(r.advbox_type).toUpperCase() === expected;
        })
        .map((r: any) => ({ nome: (r.nome ?? "").trim(), advbox_id: r.advbox_id ?? null }))
        .filter((r: AdvboxMappedOption) => Boolean(r.nome));
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const { data: categoriasLocais = [] } = useQuery({
    queryKey: ["fin_categorias", tipo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fin_categorias")
        .select("id, nome, tipo")
        .eq("tipo", tipo)
        .order("nome");
      if (error) throw error;
      return data ?? [];
    },
    enabled: open,
  });

  // Mescla ADVBox + locais (sem duplicar nomes)
  const centrosOptions = useMemo(() => {
    const set = new Set<string>();
    centrosAdvbox.forEach((item) => set.add(item.nome));
    centrosLocais.forEach((c: any) => set.add(c.nome));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [centrosAdvbox, centrosLocais]);

  const categoriasOptions = useMemo(() => {
    const set = new Set<string>();
    categoriasAdvbox.forEach((item) => set.add(item.nome));
    categoriasLocais.forEach((c: any) => set.add(c.nome));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [categoriasAdvbox, categoriasLocais]);

  useEffect(() => {
    const current = categoriasAdvbox.find((item) => item.nome === categoria);
    setCategoriaAdvboxId(current?.advbox_id ?? null);
  }, [categoria, categoriasAdvbox]);

  useEffect(() => {
    const current = centrosAdvbox.find((item) => item.nome === centroCustoNome);
    setCentroCustoAdvboxId(current?.advbox_id ?? null);
  }, [centroCustoNome, centrosAdvbox]);

  // Parcelar -> vira Carnê automaticamente (somente receita). Editável depois.
  useEffect(() => {
    if (tipo !== "receita") return;
    if (parcelar && entradaAtiva) {
      // Com entrada, cada parcela é uma cobrança própria (carnê do Asaas só aceita parcelas iguais).
      if (formaPagamento === "carne") setFormaPagamento("boleto");
    } else if (parcelar && formaPagamento !== "carne") {
      setFormaPagamento("carne");
    } else if (!parcelar && formaPagamento === "carne") {
      setFormaPagamento("pix");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parcelar, tipo, entradaAtiva]);

  // Trocar de cliente invalida o contrato escolhido.
  useEffect(() => { setContratoId(""); }, [selectedClient?.advbox_id, selectedClient?.name]);

  const { data: clientes } = useAdvboxClientsLocal({ search: pessoaSearch, pageSize: 50 });
  const docValidation = validateDoc(selectedClient?.document ?? "");

  // Contratos de honorários ATIVOS do cliente selecionado (vínculo opcional).
  const { data: contratosCliente = [] } = useQuery({
    queryKey: ["fin_contratos_cliente_form", selectedClient?.advbox_id ?? null, selectedClient?.name ?? null],
    enabled: open && tipo === "receita" && !!selectedClient?.name,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("fin_contratos")
        .select("id, cliente_nome, cliente_advbox_id, descricao, valor_total, data_contrato, status")
        .is("deleted_at", null)
        .eq("status", "ativo")
        .order("data_contrato", { ascending: false });
      if (error) throw error;
      const nome = normalizarCliente(selectedClient?.name ?? "");
      return (data ?? []).filter(
        (c: any) =>
          (selectedClient?.advbox_id != null && c.cliente_advbox_id === selectedClient.advbox_id) ||
          normalizarCliente(c.cliente_nome) === nome,
      );
    },
  });

  // Busca processos: se cliente selecionado, traz TODOS dele; senão, busca textual ampla
  const { data: lawsuits } = useQuery({
    queryKey: ["novo_lancamento_lawsuits", selectedClient?.advbox_id ?? null, processoSearch],
    queryFn: async () => {
      let q = supabase
        .from("advbox_lawsuits")
        .select("advbox_id,number,name,area,status,customer_id,customer_name")
        .order("updated_at", { ascending: false })
        .limit(500);
      if (selectedClient?.advbox_id) {
        q = q.eq("customer_id", selectedClient.advbox_id);
      } else if (processoSearch.trim()) {
        const s = processoSearch.replace(/[%,]/g, "");
        q = q.or(`number.ilike.%${s}%,name.ilike.%${s}%,customer_name.ilike.%${s}%`);
      } else {
        q = q.limit(50);
      }
      const { data, error } = await q;
      if (error) throw error;
      return { data: data ?? [] };
    },
    enabled: open,
    staleTime: 60_000,
  });

  const filteredLawsuits = useMemo(() => {
    let all = lawsuits?.data ?? [];
    if (processoSearch.trim() && selectedClient?.advbox_id) {
      const q = processoSearch.toLowerCase();
      all = all.filter((l: any) =>
        (l.number || "").toLowerCase().includes(q) ||
        (l.name || "").toLowerCase().includes(q) ||
        (l.area || "").toLowerCase().includes(q)
      );
    }
    return all.slice(0, 300);
  }, [lawsuits, selectedClient, processoSearch]);

  const valorComJuros = useMemo(() => {
    const v = parseBRL(valor);
    if (!adicionarJuros) return { total: v, juros: 0 };
    const j = (v * (parseFloat(jurosPct) || 0)) / 100;
    const m = (v * (parseFloat(multaPct) || 0)) / 100;
    return { total: v + j + m, juros: j + m };
  }, [valor, adicionarJuros, jurosPct, multaPct]);

  const numParcelas = parcelar ? Math.max(2, parseInt(parcelas) || 2) : 1;
  const valorParcela = numParcelas > 1 ? valorComJuros.total / numParcelas : valorComJuros.total;
  // Plano real (entrada + parcelas, datas mês a mês, centavos fechando no total).
  const planoPreview = useMemo(() => {
    if (!parcelar) return null;
    return montarPlano({
      total: parseBRL(valor) || 0,
      parcelas: numParcelas,
      primeiroVencimento: vencimento,
      competencia,
      entrada: entradaAtiva ? { valor: parseBRL(entradaValor) || 0, vencimento: entradaVenc || vencimento } : null,
    });
  }, [parcelar, valor, numParcelas, vencimento, competencia, entradaAtiva, entradaValor, entradaVenc]);
  const valorParcelaExibida = planoPreview?.ok
    ? (planoPreview.itens.find((i) => !i.ehEntrada)?.valor ?? valorParcela)
    : valorParcela;

  async function ensureCentroCustoId(nome: string | null): Promise<string | null> {
    if (!nome || !user) return null;
    // tenta encontrar local
    const local = centrosLocais.find((c: any) => c.nome === nome);
    if (local) return local.id;
    // cria local com flag advbox
    const { data, error } = await supabase
      .from("centros_custo")
      .insert({ nome, created_by: user.id } as any)
      .select("id")
      .single();
    if (error) {
      console.warn("[ensureCentroCustoId]", error);
      return null;
    }
    return data?.id ?? null;
  }

  async function createCentroInline() {
    if (!newCentroNome.trim() || !user) return;
    setCreatingCentro(true);
    try {
      const { error } = await supabase
        .from("centros_custo")
        .insert({ nome: newCentroNome.trim(), created_by: user.id } as any);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["centros_custo"] });
      setCentroCustoNome(newCentroNome.trim());
      setShowNewCentro(false); setNewCentroNome("");
      toast.success("Centro de custo criado!");
    } catch (e: any) {
      toast.error(e.message || "Erro ao criar centro de custo");
    } finally { setCreatingCentro(false); }
  }

  async function createCategoriaInline() {
    if (!newCategoriaNome.trim()) return;
    setCreatingCategoria(true);
    try {
      const { error } = await supabase
        .from("fin_categorias")
        .insert({ nome: newCategoriaNome.trim(), tipo } as any);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["fin_categorias", tipo] });
      setCategoria(newCategoriaNome.trim());
      setShowNewCategoria(false); setNewCategoriaNome("");
      toast.success("Categoria criada!");
    } catch (e: any) {
      toast.error(e.message || "Erro ao criar categoria");
    } finally { setCreatingCategoria(false); }
  }

  // Resolve a conta_origem_id automaticamente baseado na escolha de "Conta/cartão"
  async function resolveContaOrigemId(): Promise<string | null> {
    const targetMap: Record<string, string> = {
      asaas: "ASAAS",
      advbox: "ADVBOX",
      dinheiro: "DINHEIRO",
      cartao: "CARTÃO",
    };
    const target = targetMap[conta] ?? "ASAAS";
    const { data: existing } = await supabase
      .from("fin_contas")
      .select("id")
      .ilike("nome", target)
      .maybeSingle();
    if (existing?.id) return existing.id;
    // fallback: conta default
    const { data: def } = await supabase
      .from("fin_contas")
      .select("id")
      .eq("is_default", true)
      .maybeSingle();
    if (def?.id) return def.id;
    // cria sob demanda
    const { data: created } = await supabase
      .from("fin_contas")
      .insert({ nome: target, ativo: true } as any)
      .select("id")
      .single();
    return created?.id ?? null;
  }

  type SaveMode = "only" | "charge" | "carne";

  /**
   * Monta a linha-base do lançamento (já com valor POR PARCELA quando parcelado).
   * Retorna null quando a validação falha (toast já exibido).
   */
  async function buildBaseRow(): Promise<{ baseRow: any; valorBase: number; totalParcelas: number; plano: ParcelaPlano[] } | null> {
    if (!user) return null;
    const valorNum = parseBRL(valor);
    if (!valor || !Number.isFinite(valorNum) || valorNum <= 0) {
      toast.error("Informe um valor válido maior que R$ 0,00.");
      return null;
    }
    if (Math.round(valorNum * 100) / 100 !== valorNum) {
      toast.error("O valor deve ter no máximo duas casas decimais.");
      return null;
    }
    if (!descricao.trim()) {
      toast.error("Informe uma descrição");
      return null;
    }

    const centroId = await ensureCentroCustoId(
      centroCustoNome === "__none__" || centroCustoNome === "__new__" ? null : centroCustoNome
    );
    const contaOrigemId = await resolveContaOrigemId();

    const valorBase = valorNum;
    // Plano de parcelas (entrada + parcelas mensais). Datas sem pular mês e valores
    // que fecham no centavo; cada linha carrega só o valor da própria parcela.
    let plano: ParcelaPlano[] = [];
    if (parcelar) {
      const r = montarPlano({
        total: valorNum,
        parcelas: numParcelas,
        primeiroVencimento: vencimento,
        competencia,
        entrada: entradaAtiva ? { valor: parseBRL(entradaValor) || 0, vencimento: entradaVenc || vencimento } : null,
      });
      if (!r.ok) {
        toast.error(r.erro || "Parcelamento inválido.");
        return null;
      }
      plano = r.itens;
    }
    const totalParcelas = plano.length > 1 ? plano.length : 1;
    // REGRA CRÍTICA: nunca gravar o valor total do parcelamento em um lançamento.
    const valorBasePorParcela = totalParcelas > 1 ? plano[0].valor : valorBase;

    if (tipo === "despesa" && repasseCliente && !selectedClient) {
      toast.error("Selecione o cliente que vai receber o repasse.");
      return null;
    }

    if (tipo === "despesa" && aPagar && !dataPagamentoDespesa) {
      toast.error("Informe a data do pagamento ou mude o status para Pendente / A pagar.");
      return null;
    }

    const baseStatus: "pago" | "pendente" =
      tipo === "despesa" && aPagar && dataPagamentoDespesa ? "pago" : "pendente";


    const baseRow: any = {
      tipo,
      valor: valorBasePorParcela,
      valor_juros: totalParcelas > 1 ? 0 : valorComJuros.juros,
      juros_percent: adicionarJuros ? parseFloat(jurosPct) || 0 : 0,
      multa_percent: adicionarJuros ? parseFloat(multaPct) || 0 : 0,
      data_vencimento: vencimento,
      data_pagamento: tipo === "despesa" && aPagar ? (dataPagamentoDespesa || null) : null,
      competencia,
      status: baseStatus,
      categoria: tipo === "despesa" && repasseCliente ? "Repasse ao cliente" : (categoria || null),
      advbox_category_id: tipo === "despesa" && repasseCliente ? null : categoriaAdvboxId,
      subtipo_receita: tipo === "receita" && subtipoReceita ? subtipoReceita : null,
      subtipo_despesa: tipo === "despesa" && subtipoDespesa ? subtipoDespesa : null,
      reembolsavel: tipo === "despesa" && !repasseCliente ? reembolsavel : false,
      funcionario_nome: tipo === "despesa" && subtipoDespesa === "salario" && funcionarioNome ? funcionarioNome : null,
      sigilo: tipo === "despesa" && subtipoDespesa === "retirada_socio",
      cliente_advbox_id: selectedClient?.advbox_id || null,
      cliente_nome: selectedClient?.name || null,
      advbox_customer_id: selectedClient?.advbox_id ?? null,
      processo_id: processoId === "__none__" ? null : processoId,
      centro_custo_id: centroId,
      advbox_cost_center_id: centroCustoAdvboxId,
      conta_origem_id: contaOrigemId,
      descricao,
      observacoes: observacoes || null,
      // "Boleto + Pix" é gravado como boleto no lançamento; a cobrança no Asaas sai com as duas opções.
      forma_pagamento: formaPagamento === "boleto_pix" ? "boleto" : formaPagamento,
      origem: "manual" as const,
      pendente_sync_advbox: true,
      repetir_meses: totalParcelas,
      created_by: user.id,
    };

    return { baseRow, valorBase, totalParcelas, plano };
  }

  /**
   * Insere o(s) lançamento(s) no banco interno conforme o modo.
   * Retorna o id "raiz" (primeiro lançamento) e todos os ids inseridos.
   *
   * - "only"/"charge": uma linha por parcela, cada uma com o valor da parcela.
   * - "carne": NÃO insere nada aqui. As parcelas são criadas a partir das
   *   cobranças reais do Asaas (uma por boleto), evitando gravar o valor cheio.
   */
  async function insertLancamentos(mode: SaveMode): Promise<{ rootId: string; ids: string[]; plano: ParcelaPlano[] } | null> {
    const built = await buildBaseRow();
    if (!built) return null;
    const { baseRow, plano } = built;

    // Uma linha por item do plano: [entrada] + parcelas, cada uma com seu valor e mês.
    const rows: any[] =
      plano.length > 1
        ? plano.map((p) => ({
            ...baseRow,
            valor: p.valor,
            descricao: p.ehEntrada ? `${descricao} (Entrada)` : `${descricao} (${p.rotulo})`,
            data_vencimento: p.vencimento,
            competencia: p.competencia,
          }))
        : [baseRow];

    const { data: inserted, error: insErr } = await supabase
      .from("fin_lancamentos")
      .insert(rows)
      .select("id, descricao");
    if (insErr) {
      // A trigger de proteção contra duplicidade agora lança mensagem clara.
      const msg = insErr.message || "Erro ao salvar o lançamento.";
      toast.error(msg, { duration: 8000 });
      return null;
    }

    // Casa cada id com a linha enviada pela DESCRIÇÃO (única no lote: "(Entrada)", "(1/3)"...),
    // sem depender da ordem em que o banco devolve as linhas. Assim a cobrança de uma
    // parcela nunca é ligada ao lançamento de outra.
    const idPorDescricao = new Map<string, string>((inserted ?? []).map((r: any) => [r.descricao, r.id]));
    const ids: string[] = rows.map((r) => idPorDescricao.get(r.descricao)).filter(Boolean) as string[];
    if (ids.length !== (inserted ?? []).length) {
      toast.error("Não foi possível identificar os lançamentos criados. Confira em Transações antes de tentar de novo.", { duration: 9000 });
      return null;
    }
    if (ids.length === 0) {
      toast.error(
        "Nenhum lançamento foi criado. Verifique se já existe um registro equivalente (mesmo cliente, vencimento e valor).",
        { duration: 8000 },
      );
      return null;
    }

    // Sincronização com ADVBox (best-effort, não bloqueia retorno)
    if (ids.length > 0) {
      supabase.functions
        .invoke("push-advbox-transaction", { body: { lancamento_ids: ids } })
        .then(({ data: syncData, error: syncErr }) => {
          if (syncErr) console.warn("[ADVBox sync]", syncErr);
          else if (syncData?.pending > 0) {
            const summary = (syncData?.missing_summary ?? []).slice(0, 3).join(" • ");
            toast.warning(
              `${syncData.pending} pendente(s) no ADVBox. ${summary ? "Faltando: " + summary : ""}`,
              { duration: 7000 },
            );
          }
        })
        .catch((e) => console.warn("[ADVBox sync] exceção:", e));
    }

    qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
    qc.invalidateQueries({ queryKey: ["transacoes_v_unif"] });
    qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"] });
    qc.invalidateQueries({ queryKey: ["fin_view_unificada"] });
    // Vínculo opcional com o contrato de honorários (mesma tabela da tela Contratos).
    if (contratoId && tipo === "receita") {
      const { error: linkErr } = await (supabase as any)
        .from("fin_contrato_lancamentos")
        .upsert(ids.map((id: string) => ({ lancamento_id: id, contrato_id: contratoId, modo: "manual" })), { onConflict: "lancamento_id" });
      if (linkErr) {
        toast.warning(`Lançamentos salvos, mas não foi possível vincular ao contrato: ${linkErr.message}`, { duration: 8000 });
      } else {
        qc.invalidateQueries({ queryKey: ["fin-contratos"] });
        qc.invalidateQueries({ queryKey: ["fin-contratos-lancs"] });
      }
    }
    return { rootId: ids[0], ids, plano };
  }

  // BOTÃO 1: somente salvar no banco interno
  async function handleSaveOnly() {
    setSubmitting(true);
    try {
      const result = await insertLancamentos("only");
      if (!result) return;
      toast.success(`Lançamento salvo${numParcelas > 1 ? ` (${numParcelas}x)` : ""}.`);
      onSaved?.();
      onOpenChange(false);
    } catch (e: any) {
      console.error("[NovoLancamentoDialog/saveOnly]", e);
      toast.error(e.message || "Erro ao salvar lançamento");
    } finally {
      setSubmitting(false);
    }
  }

  // BOTÃO 2: salvar + gerar boleto/PIX
  async function handleSaveAndCharge() {
    // Depois que os lançamentos foram gravados, um novo clique em "Salvar e gerar" criaria TUDO de
    // novo (parcelas em dobro). Por isso, se a cobrança falhar nesse ponto, o formulário é fechado.
    let lancamentosCriados = false;
    if (!selectedClient?.name) {
      toast.error("Selecione um cliente do ADVBox para gerar a cobrança.");
      return;
    }
    if (!selectedClient.document) {
      toast.error("Informe o CPF/CNPJ do cliente no campo acima para gerar a cobrança.");
      return;
    }
    if (docValidation.status !== "valid") {
      toast.error("Corrija o CPF/CNPJ antes de gerar cobrança. O Asaas rejeita documentos inválidos.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await insertLancamentos("charge");
      if (!result) return;
      lancamentosCriados = true;

      // Gera 1 cobrança por lançamento (entrada e cada parcela), com o MESMO valor e
      // vencimento gravados no lançamento — nunca recalculados aqui.
      const billingTypeAsaas = formaPagamento === "pix" ? "PIX" : formaPagamento === "boleto_pix" ? "UNDEFINED" : "BOLETO";
      const valorBase = parseBRL(valor);
      const itens = result.plano.length > 1 ? result.plano : null;
      const opened: string[] = [];
      let geradas = 0;
      const falha = (msg: string) =>
        new Error(
          geradas > 0 || result.ids.length > 1
            ? `${msg} (${geradas} de ${result.ids.length} cobranças geradas. Os lançamentos ficaram salvos: gere as restantes pela linha de cada parcela, sem duplicar.)`
            : msg,
        );

      for (let i = 0; i < result.ids.length; i++) {
        const item = itens ? itens[i] : null;
        const vencStr = item ? item.vencimento : vencimento;
        const valorCobranca = item ? item.valor : valorBase;
        const descCobranca = item
          ? item.ehEntrada ? `${descricao} (Entrada)` : `${descricao} (${item.rotulo})`
          : descricao;

        const { data, error } = await supabase.functions.invoke("asaas-create-charge", {
          body: {
            // lancamento_id ativa as travas do servidor: parcela já paga não gera cobrança
            // nova e uma cobrança pendente existente é reaproveitada (sem duplicar).
            lancamento_id: result.ids[i],
            customer_name: selectedClient.name,
            customer_cpf_cnpj: (selectedClient.document || "").replace(/\D/g, ""),
            customer_email: selectedClient.email || undefined,
            customer_phone: (selectedClient.phone || "").replace(/\D/g, "") || undefined,
            billing_type: billingTypeAsaas,
            value: valorCobranca,
            due_date: vencStr,
            description: descCobranca,
            fine_percent: adicionarJuros ? parseFloat(multaPct) || undefined : undefined,
            interest_percent: adicionarJuros ? parseFloat(jurosPct) || undefined : undefined,
          },
        });
        if (error) {
          const msg = await getEdgeFunctionErrorMessage(error, "Falha ao gerar cobrança no Asaas");
          if (/cota|quota|limite|requisi/i.test(msg)) {
            throw falha("Limite de requisições do Asaas atingido. Aguarde alguns minutos e tente novamente.");
          }
          throw falha(msg);
        }
        const asaasId = data?.charge?.asaas_id;
        const link = data?.charge?.bank_slip_url || data?.charge?.invoice_url;
        if (asaasId) {
          await supabase
            .from("fin_lancamentos")
            .update({ asaas_charge_id: asaasId, origem: "asaas" })
            .eq("id", result.ids[i]);
          geradas += 1;
        }
        if (link) opened.push(link);
      }

      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      qc.invalidateQueries({ queryKey: ["asaas_charge"] });
      qc.invalidateQueries({ queryKey: ["transacoes_v_unif"] });
      qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"] });
      qc.invalidateQueries({ queryKey: ["fin_view_unificada"] });
      toast.success(`Cobrança gerada! Abrindo ${opened.length} link(s)...`);
      opened.forEach((u) => window.open(u, "_blank", "noopener,noreferrer"));
      onSaved?.();
      onOpenChange(false);
    } catch (e: any) {
      console.error("[NovoLancamentoDialog/saveAndCharge]", e);
      toast.error(e.message || "Erro ao gerar cobrança", { duration: 10000 });
      if (lancamentosCriados) {
        toast.info("Os lançamentos foram salvos. Gere as cobranças que faltam pelo botão da própria parcela em Transações (não duplica).", { duration: 10000 });
        qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
        qc.invalidateQueries({ queryKey: ["transacoes_v_unif"] });
        qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"] });
        onSaved?.();
        onOpenChange(false);
      }
    } finally {
      setSubmitting(false);
    }
  }

  // BOTÃO 3: salvar + gerar carnê em UMA ÚNICA chamada Asaas + abrir PDF do carnê
  async function handleSaveAndCarne() {
    let lancamentosCriados = false;
    if (!selectedClient?.name) {
      toast.error("Selecione um cliente do ADVBox para gerar o carnê.");
      return;
    }
    if (!selectedClient.document) {
      toast.error("Informe o CPF/CNPJ do cliente no campo acima para gerar o carnê.");
      return;
    }
    if (docValidation.status !== "valid") {
      toast.error("Corrija o CPF/CNPJ antes de gerar cobrança. O Asaas rejeita documentos inválidos.");
      return;
    }
    if (numParcelas < 2) {
      toast.error("Carnê precisa de pelo menos 2 parcelas. Ative o parcelamento.");
      return;
    }

    setSubmitting(true);
    try {
      // 1) Grava TODAS as parcelas do carnê, cada uma no mês e na data certos (mesmo plano da
      //    pré-visualização). Depois o carnê é gerado a partir dessas mesmas parcelas.
      const result = await insertLancamentos("carne");
      if (!result) return;
      lancamentosCriados = true;

      const valorParcela = Number((parseBRL(valor) / numParcelas).toFixed(2));
      const cpfDigits = (selectedClient.document || "").replace(/\D/g, "");
      const phoneDigits = (selectedClient.phone || "").replace(/\D/g, "");

      // 2) 1 chamada só → Asaas devolve o carnê. O servidor liga cada boleto ao lançamento da
      //    sua parcela ANTES de o banco criar qualquer lançamento espelho (sem parcela em dobro).
      const { data: chargeData, error: chargeErr } = await supabase.functions.invoke(
        "asaas-create-charge",
        {
          body: {
            lancamento_id: result.ids[0],
            lancamento_ids: result.ids,
            customer_name: selectedClient.name,
            customer_cpf_cnpj: cpfDigits,
            customer_email: selectedClient.email || undefined,
            customer_phone: phoneDigits || undefined,
            billing_type: "BOLETO",
            value: valorParcela,
            due_date: vencimento,
            description: descricao,
            installment_count: numParcelas,
            installment_value: valorParcela,
            fine_percent: adicionarJuros ? parseFloat(multaPct) || undefined : undefined,
            interest_percent: adicionarJuros ? parseFloat(jurosPct) || undefined : undefined,
          },
        },
      );

      if (chargeErr) {
        const msg = await getEdgeFunctionErrorMessage(chargeErr, "Falha ao gerar carnê no Asaas");
        throw new Error(/cota|quota|limite|requisi/i.test(msg)
          ? "Limite de requisições do Asaas atingido. Aguarde alguns minutos e tente de novo pelo botão da parcela."
          : msg);
      }

      const parcelas: Array<{ asaas_id: string }> = chargeData?.installment_charges ?? [];
      if (parcelas.length !== result.ids.length) {
        throw new Error("O Asaas não devolveu todas as parcelas do carnê. Use 'Atualizar no Asaas' na linha para conferir.");
      }

      // Parcelas ficam como carnê (os dados de cada uma já foram gravados no passo 1).
      await supabase.from("fin_lancamentos").update({ forma_pagamento: "carne" }).in("id", result.ids);

      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      qc.invalidateQueries({ queryKey: ["asaas_charge"] });
      qc.invalidateQueries({ queryKey: ["transacoes_v_unif"] });
      qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"] });
      qc.invalidateQueries({ queryKey: ["fin_view_unificada"] });

      toast.success(
        `Carnê com ${parcelas.length} parcelas gerado, uma em cada mês. Use “Imprimir carnê” para conferir os vencimentos antes de baixar.`,
      );
      onSaved?.();
      onOpenChange(false);

    } catch (e: any) {
      console.error("[NovoLancamentoDialog/saveAndCarne]", e);
      toast.error(e?.message || "Erro ao gerar carnê", { duration: 10000 });
      if (lancamentosCriados) {
        // Fecha: tentar de novo aqui gravaria as parcelas outra vez (em dobro).
        toast.info("As parcelas foram salvas. Gere o carnê pela linha de uma das parcelas em Transações: ele usa essas mesmas parcelas, sem duplicar.", { duration: 10000 });
        qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
        qc.invalidateQueries({ queryKey: ["transacoes_v_unif"] });
        qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"] });
        onSaved?.();
        onOpenChange(false);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border-border/60 bg-card p-0 shadow-2xl">
        {/* Header fintech: faixa colorida por tipo */}
        <div
            className={cn(
              "px-6 pt-6 pb-5 border-b border-border/60 rounded-t-2xl bg-gradient-to-br",
              tipo === "receita"
                ? "from-primary/15 via-background to-background"
                : "from-accent/15 via-background to-background",
            )}
        >
          <DialogHeader className="space-y-2">
            <div className="flex items-center gap-3">
                <div className={cn(
                 "h-10 w-10 rounded-xl flex items-center justify-center",
                 tipo === "receita" ? "bg-primary/15 text-primary" : "bg-accent/15 text-accent",
               )}>
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-xl font-semibold tracking-tight">
                  Novo lançamento {tipo === "receita" ? "de receita" : "de despesa"}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Fluxo financeiro integrado com ADVBox e cobrança profissional via Asaas
                </DialogDescription>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border/70 bg-background/90 px-3 py-2">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <WalletCards className="h-3.5 w-3.5 text-primary" /> Conta financeira
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Crie receita, despesa, boleto, PIX ou carnê no mesmo fluxo.</p>
              </div>
              <div className="rounded-xl border border-border/70 bg-background/90 px-3 py-2">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Dados reais do cliente
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Cliente puxado do ADVBox com CPF, e-mail e telefone editáveis.</p>
              </div>
              <div className="rounded-xl border border-border/70 bg-background/90 px-3 py-2">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <FileText className="h-3.5 w-3.5 text-primary" /> PDF do carnê
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">A impressão agora sai do PDF oficial do carnê, sem depender do site externo.</p>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="px-6 py-5 space-y-5">

        <Tabs value={tipo} onValueChange={(v) => setTipo(v as Tipo)}>
          <TabsList className="grid w-full grid-cols-2 h-11 rounded-xl border border-border/70 bg-muted/40 p-1">
            <TabsTrigger value="receita" className="gap-2 rounded-lg data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
              <ArrowUpCircle className="h-4 w-4" /> Receita
            </TabsTrigger>
            <TabsTrigger value="despesa" className="gap-2 rounded-lg data-[state=active]:bg-accent/10 data-[state=active]:text-accent">
              <ArrowDownCircle className="h-4 w-4" /> Despesa
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Receita: opção "A receber" (desmarcada por padrão, exclusiva de receita) */}
        {tipo === "receita" && (
          <div className="border border-border/60 rounded-xl p-3.5 bg-muted/30 flex items-center gap-3">
            <Checkbox
              id="chk-a-receber"
              checked={aReceber}
              onCheckedChange={(v) => setAReceber(v === true)}
            />
            <Label htmlFor="chk-a-receber" className="cursor-pointer font-normal text-sm">
              <span className="font-medium">A receber</span>
              <span className="text-muted-foreground"> — marcar para gerar cobrança no Asaas (PIX, Boleto ou Carnê)</span>
            </Label>
          </div>
        )}

        {/* Despesa: status do lançamento (Pago ou Pendente/A pagar) */}
        {tipo === "despesa" && (
          <div className="border border-border/60 rounded-xl p-3.5 bg-muted/30 space-y-2">
            <Label className="flex items-center gap-2">
              Status da despesa *
              <HelpTip text="Escolha se a despesa já foi paga (informe a data do pagamento) ou se está pendente/a pagar (mantém o vencimento)." />
            </Label>
            <Select
              value={aPagar ? "pago" : "pendente"}
              onValueChange={(v) => {
                const pago = v === "pago";
                setAPagar(pago);
                if (pago && !dataPagamentoDespesa) {
                  setDataPagamentoDespesa(hojeFortaleza());
                }
                if (!pago) setDataPagamentoDespesa("");
              }}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pendente">Pendente / A pagar</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {aPagar
                ? "Será salva como Pago na data de pagamento informada abaixo."
                : "Será salva como Pendente, mantendo o vencimento. Você pode marcar como paga depois."}
            </p>
          </div>
        )}


        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              Conta/cartão *
              <HelpTip text="Onde o dinheiro entra ou sai: Asaas (boleto/PIX), ADVBox (conta interna), Dinheiro ou Cartão." />
            </Label>
            <Select value={conta} onValueChange={(v) => setConta(v as Conta)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="asaas">Asaas</SelectItem>
                <SelectItem value="advbox">ADVBox</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="cartao">Cartão</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Centro de Custo (ADVBox + local) — Combobox com busca */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              Centro de custo
              <Badge variant="outline" className="text-[10px]">ADVBox</Badge>
            </Label>
            {showNewCentro ? (
              <div className="flex gap-2">
                <Input
                  autoFocus
                  placeholder="Nome do centro de custo"
                  value={newCentroNome}
                  onChange={(e) => setNewCentroNome(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createCentroInline()}
                />
                <Button size="sm" onClick={createCentroInline} disabled={creatingCentro}>
                  {creatingCentro ? <Loader2 className="h-4 w-4 animate-spin" /> : "Criar"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setShowNewCentro(false); setNewCentroNome(""); }}>×</Button>
              </div>
            ) : (
              <Popover open={centroOpen} onOpenChange={setCentroOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className={cn("w-full justify-between font-normal", centroCustoNome === "__none__" && "text-muted-foreground")}
                  >
                    {centroCustoNome === "__none__" ? "Selecione ou digite para buscar..." : centroCustoNome}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Digite para buscar centro de custo..." />
                    <CommandList>
                      <CommandEmpty>Nenhum centro encontrado.</CommandEmpty>
                      <CommandGroup>
                        <CommandItem value="__none__" onSelect={() => { setCentroCustoNome("__none__"); setCentroOpen(false); }}>
                          <Check className={cn("mr-2 h-4 w-4", centroCustoNome === "__none__" ? "opacity-100" : "opacity-0")} />
                          — Nenhum —
                        </CommandItem>
                        {centrosOptions.map((nome) => (
                            <CommandItem key={nome} value={nome} onSelect={() => { setCentroCustoNome(nome); setCentroOpen(false); }}>
                            <Check className={cn("mr-2 h-4 w-4", centroCustoNome === nome ? "opacity-100" : "opacity-0")} />
                            {nome}
                          </CommandItem>
                        ))}
                        <CommandItem value="__new__" onSelect={() => { setCentroOpen(false); setShowNewCentro(true); }} className="text-primary font-medium">
                          <Plus className="mr-2 h-4 w-4" />
                          Novo centro de custo...
                        </CommandItem>
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            )}
            <p className="text-[11px] text-muted-foreground">
              Se deixar em branco, o lançamento será classificado como <strong>GERAL</strong> no ADVBox automaticamente.
            </p>
          </div>

          {/* Categoria (ADVBox + local) — Combobox com busca */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              Categoria *
              <Badge variant="outline" className="text-[10px]">ADVBox</Badge>
            </Label>
            {showNewCategoria ? (
              <div className="flex gap-2">
                <Input
                  autoFocus
                  placeholder={`Nome da categoria de ${tipo}`}
                  value={newCategoriaNome}
                  onChange={(e) => setNewCategoriaNome(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && createCategoriaInline()}
                />
                <Button size="sm" onClick={createCategoriaInline} disabled={creatingCategoria}>
                  {creatingCategoria ? <Loader2 className="h-4 w-4 animate-spin" /> : "Criar"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setShowNewCategoria(false); setNewCategoriaNome(""); }}>×</Button>
              </div>
            ) : (
              <Popover open={categoriaOpen} onOpenChange={setCategoriaOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className={cn("w-full justify-between font-normal", !categoria && "text-muted-foreground")}
                  >
                    {categoria || "Selecione ou digite para buscar..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Digite para buscar categoria..." />
                    <CommandList>
                      <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
                      <CommandGroup>
                        {categoriasOptions.map((nome) => (
                          <CommandItem key={nome} value={nome} onSelect={() => { setCategoria(nome); setCategoriaOpen(false); }}>
                            <Check className={cn("mr-2 h-4 w-4", categoria === nome ? "opacity-100" : "opacity-0")} />
                            {nome}
                          </CommandItem>
                        ))}
                        <CommandItem value="__new__" onSelect={() => { setCategoriaOpen(false); setShowNewCategoria(true); }} className="text-primary font-medium">
                          <Plus className="mr-2 h-4 w-4" />
                          Nova categoria...
                        </CommandItem>
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            )}
          </div>

          {/* Pessoa */}
          <div className="space-y-2">
            <Label>Pessoa (cliente ADVBox)</Label>
            <Input
              placeholder="Buscar cliente..."
              value={pessoaSearch}
              onChange={(e) => {
                setPessoaSearch(e.target.value);
                if (selectedClient && e.target.value !== selectedClient.name) {
                  setSelectedClient(null);
                  setProcessoId("__none__");
                }
              }}
            />
            {pessoaSearch && clientes?.data && clientes.data.length > 0 && !selectedClient && (
              <div className="border rounded-md max-h-64 overflow-y-auto bg-popover">
                {clientes.data.slice(0, 50).map((c: any) => {
                  const raw = (c.raw ?? {}) as Record<string, any>;
                  const rawDoc = c.document || c.cpf || c.cnpj || raw.document || raw.cpf || raw.cnpj || "";
                  const docV = validateDoc(rawDoc);
                  return (
                    <button
                      key={c.advbox_id ?? c.id ?? c.name}
                      type="button"
                      onClick={() => {
                        const email = c.email || raw.email || null;
                        const phone =
                          c.phone || raw.cellphone || raw.cell_phone || raw.mobile || raw.phone || null;
                        setSelectedClient({
                          name: c.name,
                          advbox_id: c.advbox_id ?? null,
                          // SANITIZAÇÃO: apenas dígitos (ADVBox às vezes retorna sujo com sufixo)
                          document: onlyDigits(rawDoc) || null,
                          email: email ? String(email) : null,
                          phone: phone ? String(phone) : null,
                        });
                        setPessoaSearch(c.name);
                        setProcessoId("__none__");
                      }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 hover:bg-muted text-sm text-left"
                    >
                      <span className="truncate">{c.name}</span>
                      {docV.status === "valid" ? (
                        <span className="text-[11px] text-muted-foreground font-mono">{docV.formatted}</span>
                      ) : docV.status === "empty" ? (
                        <span className="text-[11px] text-destructive">CPF pendente</span>
                      ) : (
                        <span className="text-[11px] text-destructive">CPF inválido</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {selectedClient && (
              <div className="space-y-2">
                <div className="rounded-md border bg-muted/30 p-3 text-sm space-y-1">
                  <div className="font-medium">{selectedClient.name}</div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">CPF/CNPJ:</span>
                    <span className="font-mono">
                      {docValidation.status === "empty" ? "—" : docValidation.formatted}
                    </span>
                    {docValidation.status === "valid" ? (
                      <Badge variant="outline" className="border-emerald-500/60 text-emerald-600 dark:text-emerald-400">válido</Badge>
                    ) : docValidation.status === "empty" ? (
                      <Badge variant="outline" className="border-destructive/60 text-destructive">faltando</Badge>
                    ) : (
                      <Badge variant="outline" className="border-destructive/60 text-destructive">inválido</Badge>
                    )}
                  </div>
                </div>

                {/* Campos editáveis vindos do ADVBox — usuário pode ajustar antes de gerar boleto/carnê */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">CPF/CNPJ</Label>
                    <Input
                      inputMode="numeric"
                      placeholder="Apenas números"
                      value={formatCpfCnpj(selectedClient.document ?? "")}
                      onChange={(e) => {
                        const d = onlyDigits(e.target.value).slice(0, 14);
                        setSelectedClient({ ...selectedClient, document: d || null });
                      }}
                      className={cn(
                        docValidation.status === "invalid_length" && "border-destructive focus-visible:ring-destructive",
                        docValidation.status === "invalid_digit" && "border-amber-500 focus-visible:ring-amber-500",
                      )}
                    />
                    {docValidation.status === "invalid_length" && (
                      <p className="text-[11px] text-destructive">
                        CPF/CNPJ inválido — corrija antes de gerar cobrança.
                      </p>
                    )}
                    {docValidation.status === "invalid_digit" && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        {docValidation.digits.length === 11
                          ? "CPF com dígito verificador inválido"
                          : "CNPJ com dígito verificador inválido"}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">E-mail</Label>
                    <Input
                      type="email"
                      placeholder="cliente@email.com"
                      value={selectedClient.email ?? ""}
                      onChange={(e) =>
                        setSelectedClient({ ...selectedClient, email: e.target.value || null })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Telefone</Label>
                    <Input
                      inputMode="tel"
                      placeholder="(00) 00000-0000"
                      value={selectedClient.phone ?? ""}
                      onChange={(e) =>
                        setSelectedClient({ ...selectedClient, phone: e.target.value || null })
                      }
                    />
                  </div>
                </div>

                {docValidation.status === "empty" && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    Informe o CPF/CNPJ para gerar boleto/carnê no Asaas.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => { setSelectedClient(null); setPessoaSearch(""); setProcessoId("__none__"); }}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Limpar pessoa
                </button>
              </div>
            )}
          </div>

          {/* Processo — Combobox com busca por CNJ/cliente/ação */}
          <div className="space-y-2 md:col-span-2">
            <Label className="flex items-center gap-2">
              Processo
              {selectedClient?.advbox_id && (
                <Badge variant="outline" className="text-xs">
                  Filtrado por {selectedClient.name}
                </Badge>
              )}
            </Label>
            <Popover open={processoOpen} onOpenChange={setProcessoOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  className={cn("w-full justify-between font-normal", processoId === "__none__" && "text-muted-foreground")}
                >
                  {processoId === "__none__"
                    ? "— Nenhum — (clique e digite o nome do cliente)"
                    : (() => {
                        const sel = (lawsuits?.data ?? []).find((l: any) => String(l.advbox_id) === processoId);
                        if (!sel) return processoId;
                        const cnj = sel.number || `#${sel.advbox_id}`;
                        const cli = sel.customer_name || "";
                        return `${cnj}${cli ? ` — ${cli}` : ""}`;
                      })()}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput
                    placeholder="Digite o nome do cliente, CNJ ou tipo de ação..."
                    value={processoSearch}
                    onValueChange={setProcessoSearch}
                  />
                  <CommandList className="max-h-80">
                    <CommandEmpty>Nenhum processo encontrado.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem value="__none__" onSelect={() => { setProcessoId("__none__"); setProcessoOpen(false); }}>
                        <Check className={cn("mr-2 h-4 w-4", processoId === "__none__" ? "opacity-100" : "opacity-0")} />
                        — Nenhum —
                      </CommandItem>
                      {filteredLawsuits.map((l: any) => {
                        const cnj = l.number || `#${l.advbox_id}`;
                        const cliente = l.customer_name || selectedClient?.name || "";
                        const acao = l.area || l.name || "";
                        const status = l.status || "";
                        const id = String(l.advbox_id);
                        return (
                          <CommandItem
                            key={l.advbox_id}
                            value={`${cnj} ${cliente} ${acao} ${status}`}
                            onSelect={() => { setProcessoId(id); setProcessoOpen(false); }}
                          >
                            <Check className={cn("mr-2 h-4 w-4", processoId === id ? "opacity-100" : "opacity-0")} />
                            <span className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs text-muted-foreground">{cnj}</span>
                              {cliente && <span className="font-medium">{cliente}</span>}
                              {acao && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-semibold uppercase tracking-wide">
                                  {acao}
                                </span>
                              )}
                              {status && <span className="text-xs text-muted-foreground">· {status}</span>}
                            </span>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          {/* Valor */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              {parcelar ? "Valor total (entrada + parcelas) *" : "Valor *"}
              <HelpTip text="Digite só os números. O sistema formata como R$ automaticamente. Ex.: digitar 250000 = R$ 2.500,00." />
            </Label>
            <CurrencyInputBRL value={valor} onChange={setValor} placeholder="0,00" />
            <p className="text-xs text-muted-foreground">
              Valor a salvar:{" "}
              <span className="font-semibold text-foreground">
                R$ {formatBRL(parseBRL(valor))}
              </span>
              {parcelar && numParcelas > 1 && (
                <> · {numParcelas}x de R$ {formatBRL(valorParcelaExibida)}</>
              )}
            </p>
          </div>


          {/* Parcelamento (logo abaixo do valor) */}
          <div className="space-y-2">
            <Label className="flex items-center justify-between">
              <span>Parcelamento</span>
              <Switch checked={parcelar} onCheckedChange={setParcelar} />
            </Label>
            {parcelar ? (
              <>
                <Input
                  type="number"
                  min={2}
                  max={36}
                  value={parcelas}
                  onChange={(e) => setParcelas(e.target.value)}
                  placeholder="Nº de parcelas"
                />
                <p className="text-xs text-muted-foreground">
                  {numParcelas}x de <span className="font-semibold text-foreground">
                    R$ {valorParcelaExibida.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  {tipo === "receita" && !entradaAtiva && (
                    <> · ativa <span className="font-semibold text-foreground">carnê no Asaas</span> automaticamente (você pode trocar a forma de pagamento abaixo)</>
                  )}
                </p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">À vista</p>
            )}
          </div>

          {/* Entrada + resumo real das parcelas (receita parcelada) */}
          {tipo === "receita" && parcelar && (
            <div className="md:col-span-2 border rounded-lg p-3 space-y-3 bg-muted/30">
              <div className="flex items-center justify-between">
                <Label className="cursor-pointer">Entrada + parcelas</Label>
                <Switch checked={entradaAtiva} onCheckedChange={setEntradaAtiva} />
              </div>
              {entradaAtiva && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Valor da entrada</Label>
                    <CurrencyInputBRL value={entradaValor} onChange={setEntradaValor} placeholder="0,00" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Vencimento da entrada</Label>
                    <Input type="date" value={entradaVenc} onChange={(e) => setEntradaVenc(e.target.value)} />
                  </div>
                  <p className="col-span-2 text-xs text-muted-foreground">
                    O valor total acima é dividido assim: entrada + o restante em {numParcelas} parcelas mensais,
                    a primeira no <strong>Vencimento</strong> abaixo. Cada parcela vira um lançamento próprio.
                  </p>
                </div>
              )}
              {planoPreview && !planoPreview.ok && parseBRL(valor) > 0 && (
                <p className="text-xs text-destructive">{planoPreview.erro}</p>
              )}
              {planoPreview?.ok && (
                <ul className="space-y-0.5 text-xs">
                  {planoPreview.itens.map((it) => (
                    <li key={it.numero} className="flex justify-between gap-3">
                      <span className="text-muted-foreground">
                        {it.ehEntrada ? "Entrada" : `Parcela ${it.rotulo}`} · vence {it.vencimento.split("-").reverse().join("/")}
                      </span>
                      <span className="font-semibold tabular-nums">R$ {formatBRL(it.valor)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              Vencimento *
              <HelpTip text="Data limite para pagar esta conta. Após essa data o lançamento entra como vencido." />
            </Label>
            <Input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              Competência
              <HelpTip text="Mês/ano a que este lançamento pertence nos relatórios, mesmo se for pago em outro mês." />
            </Label>
            <Input type="date" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
          </div>

          {/* Data de pagamento — apenas despesas com "A pagar" marcado */}
          {tipo === "despesa" && aPagar && (
            <div className="space-y-2 md:col-span-2">
              <Label className="flex items-center gap-2">
                Data de pagamento *
                <HelpTip text="Quando esta conta foi efetivamente paga. Só preencha se já foi paga." />
              </Label>
              <Input
                type="date"
                value={dataPagamentoDespesa}
                onChange={(e) => setDataPagamentoDespesa(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                A despesa será marcada como <strong>Pago</strong> nessa data.
              </p>
            </div>
          )}

          {/* Forma de pagamento */}
            <div className="space-y-2">
            <Label>Forma de pagamento *</Label>
            <Select value={formaPagamento} onValueChange={(v) => setFormaPagamento(v as FormaPagamento)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">PIX</SelectItem>
                <SelectItem value="boleto">Boleto</SelectItem>
                {tipo === "receita" && <SelectItem value="boleto_pix">Boleto + Pix (cliente escolhe)</SelectItem>}
                {tipo === "receita" && <SelectItem value="carne">Carnê (parcelado via Asaas)</SelectItem>}
                <SelectItem value="cartao_credito">Cartão de Crédito</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="transferencia">Transferência</SelectItem>
              </SelectContent>
            </Select>
              {tipo === "receita" && parcelar && formaPagamento !== "carne" && (
                <p className="text-xs text-warning">
                  Parcelamento está ativo. Para emitir PDF único do carnê, mantenha a forma como <strong>Carnê</strong>.
                </p>
              )}
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label>Descrição *</Label>
            <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Descrição do lançamento" />
          </div>

          <div className="md:col-span-2 border rounded-lg p-3 space-y-3 bg-muted/30">
            <div className="flex items-center justify-between">
              <Label className="cursor-pointer">Adicionar juros e multa</Label>
              <Switch checked={adicionarJuros} onCheckedChange={setAdicionarJuros} />
            </div>
            {adicionarJuros && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Juros (% ao mês)</Label>
                  <Input type="number" step="0.1" value={jurosPct} onChange={(e) => setJurosPct(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Multa (%)</Label>
                  <Input type="number" step="0.1" value={multaPct} onChange={(e) => setMultaPct(e.target.value)} />
                </div>
                <div className="col-span-2 text-sm text-muted-foreground">
                  Total com juros e multa: <span className="font-semibold text-foreground">
                    R$ {valorComJuros.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Bloco destacado: cobrança Asaas — somente Receita "a receber" */}
          {tipo === "receita" && aReceber && conta === "asaas" &&
            (formaPagamento === "pix" || formaPagamento === "boleto" || formaPagamento === "boleto_pix" || formaPagamento === "carne" || parcelar) && (
            <div className="md:col-span-2 rounded-xl border border-primary/30 bg-primary/5 p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-primary/10">
                    {formaPagamento === "pix" && !parcelar
                      ? <Zap className="h-5 w-5 text-primary" />
                      : <FileText className="h-5 w-5 text-primary" />}
                  </div>
                  <div>
                    <Label className="cursor-pointer flex items-center gap-2">
                      Gerar cobrança no Asaas
                      <Badge variant="default" className="text-xs">
                        {parcelar || formaPagamento === "carne"
                          ? `CARNÊ ${numParcelas}x`
                          : formaPagamento === "pix" ? "PIX" : formaPagamento === "boleto_pix" ? "BOLETO + PIX" : "BOLETO"}
                      </Badge>
                    </Label>
                    <p className="text-xs text-muted-foreground mt-1">
                      {parcelar || formaPagamento === "carne" ? (
                        <>Carnê de <span className="font-semibold text-foreground">{numParcelas}x de R$ {valorParcela.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span> · total R$ {valorComJuros.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.</>
                      ) : (
                        <>Cobrança {formaPagamento === "pix" ? "PIX" : formaPagamento === "boleto_pix" ? "Boleto + Pix" : "Boleto"} no valor de <span className="font-semibold text-foreground">R$ {valorComJuros.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>.</>
                      )}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="text-xs border-primary/30 bg-background/80">Após salvar</Badge>
              </div>
            </div>
          )}

          {/* Subtipo de Receita */}
          {tipo === "receita" && (
            <div className="space-y-2 md:col-span-2">
              <Label>Tipo de Receita</Label>
              <Select value={subtipoReceita || "__none__"} onValueChange={(v) => setSubtipoReceita(v === "__none__" ? "" : v as SubtipoReceita)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione (opcional, recomendado)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Não classificar</SelectItem>
                  {Object.entries(SUBTIPO_RECEITA_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Permite gráficos de receita por tipo no dashboard e relatórios.
              </p>
            </div>
          )}

          {/* Contrato de honorários (vínculo opcional) */}
          {tipo === "receita" && (
            <div className="space-y-2 md:col-span-2">
              <Label>Contrato de honorários</Label>
              <Select
                value={contratoId || "__none__"}
                onValueChange={(v) => setContratoId(v === "__none__" ? "" : v)}
                disabled={!selectedClient?.name}
              >
                <SelectTrigger>
                  <SelectValue placeholder={selectedClient?.name ? "Vincular a um contrato (opcional)" : "Selecione o cliente primeiro"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Sem contrato</SelectItem>
                  {contratosCliente.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>
                      {(c.descricao || "Contrato de honorários")} · {c.data_contrato?.split("-").reverse().join("/")}
                      {c.valor_total ? ` · R$ ${formatBRL(Number(c.valor_total))}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {selectedClient?.name && contratosCliente.length === 0
                  ? "Este cliente não tem contrato ativo. Cadastre em Financeiro → Contratos para poder vincular."
                  : "Todos os lançamentos criados (entrada e parcelas) ficam vinculados ao contrato escolhido."}
              </p>
            </div>
          )}

          {/* Subtipo de Despesa + Reembolsável */}
          {tipo === "despesa" && (
            <>
              <div className="space-y-2 md:col-span-2">
                <Label>Tipo de Despesa</Label>
                <Select value={subtipoDespesa || "__none__"} onValueChange={(v) => setSubtipoDespesa(v === "__none__" ? "" : v as SubtipoDespesa)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione (opcional, recomendado)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Não classificar</SelectItem>
                    {Object.entries(SUBTIPO_DESPESA_LABELS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {subtipoDespesa === "retirada_socio" && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    🔒 Retiradas de sócio entram com sigilo automaticamente — só admin verá este lançamento.
                  </p>
                )}
              </div>

              {subtipoDespesa === "salario" && (
                <div className="space-y-2 md:col-span-2">
                  <Label>Funcionário</Label>
                  <Input
                    placeholder="Nome do funcionário (ex: Suzane Pereira)"
                    value={funcionarioNome}
                    onChange={(e) => setFuncionarioNome(e.target.value)}
                  />
                </div>
              )}

              <div className="md:col-span-2 flex items-center justify-between p-3 border rounded-md bg-teal-50 dark:bg-teal-950/20">
                <div>
                  <Label className="cursor-pointer" htmlFor="repasse-cliente-switch">
                    Repasse para cliente{selectedClient ? ` (${selectedClient.name})` : ""}
                  </Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Dinheiro que pertence ao cliente e está sendo repassado a ele. Não conta como despesa do escritório e aparece na aba Repasse a clientes.
                    {!selectedClient && " Selecione o cliente acima."}
                  </p>
                </div>
                <Switch
                  id="repasse-cliente-switch"
                  checked={repasseCliente}
                  onCheckedChange={(v) => { setRepasseCliente(v); if (v) setReembolsavel(false); }}
                />
              </div>

              {selectedClient && !repasseCliente && (
                <div className="md:col-span-2 flex items-center justify-between p-3 border rounded-md bg-amber-50 dark:bg-amber-950/20">
                  <div>
                    <Label className="cursor-pointer" htmlFor="reembolsavel-switch">
                      Despesa será reembolsada por {selectedClient.name}?
                    </Label>
                    <p className="text-xs text-muted-foreground mt-1">
                      Marca este pagamento como reembolsável e cria pendência de cobrança no relatório do cliente.
                    </p>
                  </div>
                  <Switch
                    id="reembolsavel-switch"
                    checked={reembolsavel}
                    onCheckedChange={setReembolsavel}
                  />
                </div>
              )}
            </>
          )}

          <div className="space-y-2 md:col-span-2">
            <Label>Observações</Label>
            <Textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} />
          </div>
        </div>

        </div>

        <DialogFooter className="flex flex-col-reverse gap-2 rounded-b-2xl border-t border-border/60 bg-muted/30 px-6 py-4 sm:flex-row sm:justify-between">
          <div className="flex flex-col items-start gap-1 text-[11px] text-muted-foreground">
            <span>Lançamento profissional com cálculo real, cliente ADVBox e cobrança integrada.</span>
            <span className="text-sm font-semibold text-foreground">
              Valor a salvar: R$ {formatBRL(valorComJuros.total)}
              {numParcelas > 1 && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  ({entradaAtiva ? "entrada + " : ""}{numParcelas}x R$ {formatBRL(valorParcelaExibida)})
                </span>
              )}
            </span>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>

          {/* Botão 1: sempre disponível — apenas salva no banco interno */}
          <Button variant="outline" onClick={handleSaveOnly} disabled={submitting} className="rounded-xl">
            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Salvar lançamento
          </Button>

          {/* Botão 2: salvar + gerar boleto/PIX no Asaas (receita não-carnê e sem parcelamento) */}
          {tipo === "receita"
            && (!parcelar || entradaAtiva)
            && (formaPagamento === "boleto" || formaPagamento === "boleto_pix" || formaPagamento === "pix") && (
            <Button onClick={handleSaveAndCharge} disabled={submitting} className="rounded-xl gap-2">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
              Salvar e gerar {formaPagamento === "pix" ? "PIX" : formaPagamento === "boleto_pix" ? "boleto + Pix" : "boleto"}
            </Button>
          )}

          {/* Botão 3: gerar carnê em PDF (1 call no Asaas) */}
          {tipo === "receita" && !entradaAtiva && (parcelar || formaPagamento === "carne") && (
            <Button onClick={handleSaveAndCarne} disabled={submitting} className="rounded-xl gap-2">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Gerar carnê PDF ({numParcelas}x)
            </Button>
          )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
