import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Loader2, Receipt, ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCentrosCusto } from "@/hooks/useFinanceiro";
import { useAdvboxClientsLocal, useAdvboxLawsuitsLocal } from "@/hooks/useAdvboxLocal";

type Tipo = "receita" | "despesa";
type FormaPagamento = "pix" | "boleto" | "cartao_credito" | "dinheiro" | "transferencia";
type Conta = "asaas" | "advbox" | "dinheiro" | "cartao";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultTipo?: Tipo;
}

export default function NovoLancamentoDialog({ open, onOpenChange, defaultTipo = "despesa" }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const [tipo, setTipo] = useState<Tipo>(defaultTipo);
  const [conta, setConta] = useState<Conta>("asaas");
  const [centroCustoId, setCentroCustoId] = useState<string>("__none__");
  const [categoria, setCategoria] = useState<string>("");
  const [pessoaSearch, setPessoaSearch] = useState("");
  const [pessoaNome, setPessoaNome] = useState<string>("");
  const [processoId, setProcessoId] = useState<string>("__none__");
  const [valor, setValor] = useState("");
  const [vencimento, setVencimento] = useState(() => new Date().toISOString().slice(0, 10));
  const [competencia, setCompetencia] = useState(() => new Date().toISOString().slice(0, 10));
  const [descricao, setDescricao] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [adicionarJuros, setAdicionarJuros] = useState(false);
  const [jurosPct, setJurosPct] = useState("1");
  const [multaPct, setMultaPct] = useState("2");
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("pix");
  const [repetir, setRepetir] = useState(false);
  const [repetirMeses, setRepetirMeses] = useState("3");
  const [submitting, setSubmitting] = useState(false);
  const [gerarCobrancaAsaas, setGerarCobrancaAsaas] = useState(true);

  // Reset on close
  useEffect(() => {
    if (!open) {
      setTimeout(() => {
        setTipo(defaultTipo);
        setValor("");
        setDescricao("");
        setObservacoes("");
        setPessoaSearch("");
        setPessoaNome("");
        setProcessoId("__none__");
        setCentroCustoId("__none__");
        setCategoria("");
        setAdicionarJuros(false);
        setRepetir(false);
        setSubmitting(false);
      }, 200);
    } else {
      setTipo(defaultTipo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTipo]);

  const { data: centros = [] } = useCentrosCusto();

  const { data: categoriasData = [] } = useQuery({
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

  const { data: clientes } = useAdvboxClientsLocal({ search: pessoaSearch, pageSize: 20 });
  const { data: lawsuits } = useAdvboxLawsuitsLocal({ pageSize: 50 });

  const valorComJuros = useMemo(() => {
    const v = parseFloat(valor.replace(",", ".")) || 0;
    if (!adicionarJuros) return { total: v, juros: 0 };
    const j = (v * (parseFloat(jurosPct) || 0)) / 100;
    const m = (v * (parseFloat(multaPct) || 0)) / 100;
    return { total: v + j + m, juros: j + m };
  }, [valor, adicionarJuros, jurosPct, multaPct]);

  const precisaCobrancaAsaas =
    tipo === "receita" && conta === "asaas" && (formaPagamento === "pix" || formaPagamento === "boleto") && gerarCobrancaAsaas;

  async function submit() {
    if (!user) return;
    if (!valor || parseFloat(valor.replace(",", ".")) <= 0) {
      toast.error("Informe um valor válido");
      return;
    }
    if (!descricao.trim()) {
      toast.error("Informe uma descrição");
      return;
    }
    setSubmitting(true);
    try {
      const valorBase = parseFloat(valor.replace(",", "."));
      const repetirN = repetir ? Math.max(1, parseInt(repetirMeses) || 1) : 1;

      const baseRow = {
        tipo,
        valor: valorComJuros.total,
        valor_juros: valorComJuros.juros,
        juros_percent: adicionarJuros ? parseFloat(jurosPct) || 0 : 0,
        multa_percent: adicionarJuros ? parseFloat(multaPct) || 0 : 0,
        data_vencimento: vencimento,
        competencia,
        status: "pendente" as const,
        categoria: categoria || null,
        cliente_nome: pessoaNome || null,
        processo_id: processoId === "__none__" ? null : processoId,
        centro_custo_id: centroCustoId === "__none__" ? null : centroCustoId,
        descricao,
        observacoes: observacoes || null,
        forma_pagamento: formaPagamento,
        origem: "manual" as const,
        pendente_sync_advbox: true, // sempre marca para sync futura
        repetir_meses: repetirN,
        created_by: user.id,
      };

      // Insere o lançamento principal (e parcelas se repetir)
      const rows = [baseRow];
      if (repetirN > 1) {
        const venc = new Date(vencimento);
        const comp = new Date(competencia);
        for (let i = 1; i < repetirN; i++) {
          const v = new Date(venc); v.setMonth(v.getMonth() + i);
          const c = new Date(comp); c.setMonth(c.getMonth() + i);
          rows.push({
            ...baseRow,
            data_vencimento: v.toISOString().slice(0, 10),
            competencia: c.toISOString().slice(0, 10),
          });
        }
      }

      const { data: inserted, error: insErr } = await supabase
        .from("fin_lancamentos")
        .insert(rows)
        .select("id");
      if (insErr) throw insErr;

      // Se for receita via Asaas (PIX/Boleto), gera cobrança
      if (precisaCobrancaAsaas && inserted && inserted.length > 0) {
        const billingType = formaPagamento === "pix" ? "PIX" : "BOLETO";
        const { data: charge, error: chErr } = await supabase.functions.invoke("asaas-create-charge", {
          body: {
            customer_name: pessoaNome || "Cliente",
            billing_type: billingType,
            value: valorComJuros.total,
            due_date: vencimento,
            description: descricao,
            interest_percent: adicionarJuros ? parseFloat(jurosPct) : undefined,
            fine_percent: adicionarJuros ? parseFloat(multaPct) : undefined,
          },
        });
        if (chErr) {
          toast.warning("Lançamento salvo, mas cobrança Asaas falhou: " + chErr.message);
        } else if (charge?.charge?.asaas_id) {
          await supabase
            .from("fin_lancamentos")
            .update({ asaas_charge_id: charge.charge.asaas_id, origem: "asaas" })
            .eq("id", inserted[0].id);
          toast.success("Lançamento criado e cobrança Asaas gerada!");
        }
      } else {
        toast.success(`Lançamento de ${tipo} criado${repetirN > 1 ? ` (${repetirN}x)` : ""}!`);
      }

      qc.invalidateQueries({ queryKey: ["fin_lancamentos"] });
      onOpenChange(false);
    } catch (e: any) {
      console.error("[NovoLancamentoDialog] erro:", e);
      toast.error(e.message || "Erro ao criar lançamento");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5" />
            Novo Lançamento
          </DialogTitle>
          <DialogDescription>
            Registre na Intranet, gere cobrança no Asaas e sincronize com o ADVBox.
          </DialogDescription>
        </DialogHeader>

        {/* Tipo */}
        <Tabs value={tipo} onValueChange={(v) => setTipo(v as Tipo)}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="receita" className="gap-2">
              <ArrowUpCircle className="h-4 w-4 text-green-600" /> Receita
            </TabsTrigger>
            <TabsTrigger value="despesa" className="gap-2">
              <ArrowDownCircle className="h-4 w-4 text-red-600" /> Despesa
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
          {/* Conta/Cartão */}
          <div className="space-y-2">
            <Label>Conta/cartão *</Label>
            <Select value={conta} onValueChange={(v) => setConta(v as Conta)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="asaas">ASAAS</SelectItem>
                <SelectItem value="advbox">DV Box (ADVBox)</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="cartao">Cartão</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Centro de Custo */}
          <div className="space-y-2">
            <Label>Centro de custo</Label>
            <Select value={centroCustoId} onValueChange={setCentroCustoId}>
              <SelectTrigger><SelectValue placeholder="Selecione o centro de custo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— Nenhum —</SelectItem>
                {centros.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Categoria */}
          <div className="space-y-2">
            <Label>Categoria *</Label>
            <Select value={categoria} onValueChange={setCategoria}>
              <SelectTrigger><SelectValue placeholder="Selecione a categoria" /></SelectTrigger>
              <SelectContent>
                {categoriasData.map((c: any) => (
                  <SelectItem key={c.id} value={c.nome}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Pessoa (ADVBox customers) */}
          <div className="space-y-2">
            <Label>Pessoa</Label>
            <Input
              placeholder="Buscar cliente..."
              value={pessoaSearch}
              onChange={(e) => setPessoaSearch(e.target.value)}
            />
            {pessoaSearch && clientes?.data && clientes.data.length > 0 && !pessoaNome && (
              <div className="border rounded-md max-h-40 overflow-y-auto bg-popover">
                {clientes.data.slice(0, 10).map((c: any) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => { setPessoaNome(c.name); setPessoaSearch(c.name); }}
                    className="block w-full text-left px-3 py-2 hover:bg-muted text-sm"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
            {pessoaNome && (
              <button type="button" onClick={() => { setPessoaNome(""); setPessoaSearch(""); }} className="text-xs text-muted-foreground hover:text-foreground">
                Limpar pessoa
              </button>
            )}
          </div>

          {/* Processo (ADVBox lawsuits) */}
          <div className="space-y-2 md:col-span-2">
            <Label>Processo</Label>
            <Select value={processoId} onValueChange={setProcessoId}>
              <SelectTrigger><SelectValue placeholder="Selecione um processo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">— Nenhum —</SelectItem>
                {(lawsuits?.data ?? []).slice(0, 100).map((l: any) => (
                  <SelectItem key={l.id} value={String(l.advbox_id ?? l.id)}>
                    {l.process_number || l.folder || `Processo ${l.advbox_id}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Valor / Vencimento / Competência */}
          <div className="space-y-2">
            <Label>Valor *</Label>
            <Input type="number" step="0.01" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Vencimento *</Label>
            <Input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Competência</Label>
            <Input type="date" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
          </div>

          {/* Forma de pagamento */}
          <div className="space-y-2">
            <Label>Forma de pagamento *</Label>
            <Select value={formaPagamento} onValueChange={(v) => setFormaPagamento(v as FormaPagamento)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">PIX</SelectItem>
                <SelectItem value="boleto">Boleto</SelectItem>
                <SelectItem value="cartao_credito">Cartão de Crédito</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="transferencia">Transferência</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Descrição */}
          <div className="space-y-2 md:col-span-2">
            <Label>Descrição *</Label>
            <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Descrição do lançamento" />
          </div>

          {/* Juros */}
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
                  Valor com juros e multa: <span className="font-semibold text-foreground">
                    R$ {valorComJuros.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Repetir */}
          <div className="md:col-span-2 border rounded-lg p-3 space-y-3 bg-muted/30">
            <div className="flex items-center justify-between">
              <Label className="cursor-pointer">Repetir lançamento mensalmente</Label>
              <Switch checked={repetir} onCheckedChange={setRepetir} />
            </div>
            {repetir && (
              <div className="space-y-1">
                <Label className="text-xs">Quantidade de meses</Label>
                <Input type="number" min="2" max="60" value={repetirMeses} onChange={(e) => setRepetirMeses(e.target.value)} />
              </div>
            )}
          </div>

          {/* Gerar cobrança Asaas */}
          {tipo === "receita" && conta === "asaas" && (formaPagamento === "pix" || formaPagamento === "boleto") && (
            <div className="md:col-span-2 border border-primary/30 rounded-lg p-3 bg-primary/5">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="cursor-pointer">Gerar cobrança no Asaas automaticamente</Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Cria a cobrança {formaPagamento === "pix" ? "PIX" : "Boleto"} no Asaas e vincula ao lançamento.
                  </p>
                </div>
                <Switch checked={gerarCobrancaAsaas} onCheckedChange={setGerarCobrancaAsaas} />
              </div>
            </div>
          )}

          <div className="space-y-2 md:col-span-2">
            <Label>Observações</Label>
            <Textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancelar</Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Salvar dados
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
