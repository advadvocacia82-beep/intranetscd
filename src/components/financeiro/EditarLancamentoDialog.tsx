import { emitirNotaDaBaixaAgora } from "@/lib/nfse-baixa-agora";
import { hojeFortaleza } from "@/lib/inadimplencia";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useCentrosCusto } from "@/hooks/useFinanceiro";
import CurrencyInputBRL from "@/components/financeiro/CurrencyInputBRL";
import { parseBRL, formatBRL } from "@/lib/currency-brl";

interface AdvboxMappedOption {
  nome: string;
  advbox_id: number | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lancamento: any | null;
}

export default function EditarLancamentoDialog({ open, onOpenChange, lancamento }: Props) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);

  const [tipo, setTipo] = useState<"receita" | "despesa">("receita");
  const [valor, setValor] = useState("");
  const [dataVenc, setDataVenc] = useState("");
  const [dataPag, setDataPag] = useState("");
  const [status, setStatus] = useState<"pago" | "pendente" | "atrasado" | "cancelado">("pendente");
  const [categoria, setCategoria] = useState("");
  const [categoriaAdvboxId, setCategoriaAdvboxId] = useState<number | null>(null);
  const [clienteNome, setClienteNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [formaPagamento, setFormaPagamento] = useState<string>("pix");
  const [centroCustoId, setCentroCustoId] = useState<string>("__none__");
  const [centroCustoAdvboxId, setCentroCustoAdvboxId] = useState<number | null>(null);
  const [contaOrigemId, setContaOrigemId] = useState<string>("__none__");

  // Inline create
  const [showNewCentro, setShowNewCentro] = useState(false);
  const [newCentroNome, setNewCentroNome] = useState("");
  const [showNewConta, setShowNewConta] = useState(false);
  const [newContaNome, setNewContaNome] = useState("");

  const { data: centros = [] } = useCentrosCusto();

  const { data: centrosAdvbox = [] } = useQuery<AdvboxMappedOption[]>({
    queryKey: ["advbox_cc_edit_map"],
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

  const { data: contas = [] } = useQuery({
    queryKey: ["fin_contas_ativas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("fin_contas").select("id, nome").eq("ativo", true).order("nome");
      if (error) throw error;
      return data ?? [];
    },
    enabled: open,
  });

  const { data: categoriasOptions = [] } = useQuery({
    queryKey: ["fin_categorias_edit_map", tipo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_categories_map")
        .select("nome, advbox_type")
        .order("nome", { ascending: true });
      if (error) throw error;
      const expected = tipo === "receita" ? "CRÉDITO" : "DÉBITO";
      const fromMap = (data ?? [])
        .filter((r: any) => !r.advbox_type || String(r.advbox_type).toUpperCase() === expected)
        .map((r: any) => (r.nome ?? "").trim())
        .filter(Boolean);
      // mescla com locais do tipo
      const { data: locais } = await supabase
        .from("fin_categorias")
        .select("nome")
        .eq("tipo", tipo);
      const set = new Set<string>(fromMap);
      (locais ?? []).forEach((c: any) => c.nome && set.add(c.nome));
      return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const centrosOptions = Array.from(
    new Set<string>([
      ...centrosAdvbox.map((c) => c.nome),
      ...centros.map((c: any) => c.nome),
    ]),
  ).sort((a, b) => a.localeCompare(b, "pt-BR"));

  useEffect(() => {
    if (!lancamento) return;
    setTipo(lancamento.tipo);
    setValor(lancamento.valor != null ? formatBRL(Number(lancamento.valor)) : "");
    setDataVenc(lancamento.data_vencimento ?? "");
    setDataPag(lancamento.data_pagamento ?? "");
    setStatus(lancamento.status);
    setCategoria(lancamento.categoria ?? "");
    setCategoriaAdvboxId(lancamento.advbox_category_id ?? null);
    setClienteNome(lancamento.cliente_nome ?? "");
    setDescricao(lancamento.descricao ?? "");
    setObservacoes(lancamento.observacoes ?? "");
    setFormaPagamento(lancamento.forma_pagamento ?? "pix");
    setCentroCustoId(lancamento.centro_custo_id ?? "__none__");
    setCentroCustoAdvboxId(lancamento.advbox_cost_center_id ?? null);
    setContaOrigemId(lancamento.conta_origem_id ?? "__none__");
    setShowNewCentro(false); setNewCentroNome("");
    setShowNewConta(false); setNewContaNome("");
  }, [lancamento]);

  useEffect(() => {
    const match = centrosAdvbox.find((item) => item.advbox_id === centroCustoAdvboxId);
    if (!match || centroCustoId !== "__none__") return;
    const local = centros.find((item: any) => item.nome === match.nome);
    if (local?.id) setCentroCustoId(local.id);
  }, [centroCustoAdvboxId, centrosAdvbox, centros, centroCustoId]);

  useEffect(() => {
    const match = centrosAdvbox.find((item) => item.nome === centros.find((c: any) => c.id === centroCustoId)?.nome);
    if (match) setCentroCustoAdvboxId(match.advbox_id ?? null);
  }, [centroCustoId, centros, centrosAdvbox]);

  useEffect(() => {
    const match = categoria ? categoriasOptions.find((item) => item === categoria) : null;
    if (!match) return;
    supabase
      .from("advbox_categories_map")
      .select("advbox_id")
      .eq("nome", categoria)
      .maybeSingle()
      .then(({ data }) => setCategoriaAdvboxId(data?.advbox_id ?? null));
  }, [categoria, categoriasOptions]);

  async function createCentroInline() {
    if (!newCentroNome.trim() || !user) return;
    try {
      const { data, error } = await supabase
        .from("centros_custo")
        .insert({ nome: newCentroNome.trim(), created_by: user.id } as any)
        .select("id")
        .single();
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["centros_custo"] });
      if (data?.id) setCentroCustoId(data.id);
      setShowNewCentro(false); setNewCentroNome("");
      toast.success("Centro de custo criado!");
    } catch (e: any) {
      toast.error(e.message || "Erro ao criar centro de custo");
    }
  }

  async function createContaInline() {
    if (!newContaNome.trim()) return;
    try {
      const { data, error } = await supabase
        .from("fin_contas")
        .insert({ nome: newContaNome.trim(), ativo: true } as any)
        .select("id")
        .single();
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["fin_contas_ativas"] });
      if (data?.id) setContaOrigemId(data.id);
      setShowNewConta(false); setNewContaNome("");
      toast.success("Conta bancária criada!");
    } catch (e: any) {
      toast.error(e.message || "Erro ao criar conta");
    }
  }

  async function submit() {
    if (!lancamento) return;
    const v = parseBRL(valor);
    if (!v || v <= 0) { toast.error("Informe um valor válido"); return; }
    if (!descricao.trim()) { toast.error("Informe uma descrição"); return; }

    setSaving(true);
    try {
      // Resolve conta: se não escolheu, usa a default (Asaas)
      let contaIdFinal: string | null = contaOrigemId === "__none__" ? null : contaOrigemId;
      if (!contaIdFinal) {
        const { data: def } = await supabase
          .from("fin_contas").select("id").eq("is_default", true).maybeSingle();
        contaIdFinal = def?.id ?? null;
      }

      // Só re-sincroniza com ADVBox se o lançamento já veio de lá (tem advbox_transaction_id).
      // Para lançamentos locais/Asaas, não faz sentido empurrar para o ADVBox nem mostrar aviso
      // de mapeamento pendente toda vez que o usuário edita.
      const isFromAdvbox = Boolean(lancamento.advbox_transaction_id);
      const updates: any = {
        tipo,
        valor: v,
        data_vencimento: dataVenc || null,
        data_pagamento: status === "pago" ? (dataPag || null) : null,
        status,
        categoria: categoria || null,
        advbox_category_id: categoriaAdvboxId,
        cliente_nome: clienteNome || null,
        descricao,
        observacoes: observacoes || null,
        forma_pagamento: formaPagamento,
        centro_custo_id: centroCustoId === "__none__" ? null : centroCustoId,
        advbox_cost_center_id: centroCustoAdvboxId,
        conta_origem_id: contaIdFinal,
        pendente_sync_advbox: isFromAdvbox,
      };

      const { error } = await supabase.from("fin_lancamentos").update(updates).eq("id", lancamento.id);
      if (error) throw error;

      toast.success("Lançamento atualizado!");

      // Propaga para Asaas se este lançamento veio de uma cobrança Asaas
      const asaasId: string | null = lancamento.asaas_charge_id ?? null;
      if (asaasId) {
        try {
          const billingMap: Record<string, string> = {
            boleto: "BOLETO",
            pix: "PIX",
            carne: "BOLETO",
            cartao_credito: "CREDIT_CARD",
            dinheiro: "UNDEFINED",
            transferencia: "UNDEFINED",
          };
          const payload: any = {
            asaas_id: asaasId,
            value: v,
            due_date: dataVenc || undefined,
            description: descricao,
            billing_type: billingMap[formaPagamento] || undefined,
          };
          // Se mudou para pago, dispara baixa manual no Asaas (receiveInCash)
          if (status === "pago") {
            payload.status = "RECEIVED";
            payload.payment_date = dataPag || hojeFortaleza();
          }
          const { data: au, error: aerr } = await supabase.functions.invoke("asaas-update-charge", {
            body: payload,
          });
          if (aerr) toast.warning(`Asaas: ${aerr.message}`);
          else if (au?.error) toast.warning(`Asaas: ${au.error}`);
          else if (au?.received_in_cash) toast.success("Baixa manual registrada no Asaas.");
          else toast.success("Sincronizado com Asaas.");
        } catch (err: any) {
          toast.warning(`Asaas: ${err?.message || "erro ao sincronizar"}`);
        }
      }

      // Auto-sync com ADVBox APENAS quando o registro já existe lá (evita avisos de
      // mapeamento pendente em lançamentos locais/Asaas que não precisam ir para o ADVBox).
      if (isFromAdvbox) {
        try {
          const { data, error: e2 } = await supabase.functions.invoke("push-advbox-transaction", {
            body: { lancamento_ids: [lancamento.id] },
          });
          if (e2) toast.warning(`ADVBox: ${e2.message}`);
          else if (data?.pending > 0) {
            const m = (data?.missing_summary ?? []).slice(0, 3).join(" • ");
            toast.warning(`Pendente no ADVBox. ${m ? "Faltando: " + m : ""} Configure em Sync ADVBox › Mapeamento.`, { duration: 8000 });
          } else if ((data?.pushed ?? 0) > 0 || (data?.updated ?? 0) > 0) {
            toast.success(data.updated > 0 ? "Atualizado no ADVBox." : "Sincronizado com ADVBox.");
          }
        } catch (err: any) {
          toast.warning(`ADVBox: ${err?.message || "erro ao sincronizar"}`);
        }
      }

      // Baixa como pago: a nota fiscal (se a opção estiver ligada) é emitida na hora, sem segurar a tela.
      void emitirNotaDaBaixaAgora(updates.status);

      await Promise.all([
        qc.invalidateQueries({ queryKey: ["fin_lancamentos"] }),
        qc.invalidateQueries({ queryKey: ["visao_cliente_movs"] }),
        qc.invalidateQueries({ queryKey: ["transacoes_internal"] }),
        qc.invalidateQueries({ queryKey: ["transacoes_asaas"] }),
      ]);
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e.message || "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Pencil className="h-5 w-5" /> Editar Lançamento</DialogTitle>
          <DialogDescription>Ao salvar, o lançamento é automaticamente sincronizado com o ADVBox.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Tipo</Label>
            <Select value={tipo} onValueChange={(v) => setTipo(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="receita">Receita</SelectItem>
                <SelectItem value="despesa">Despesa</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Valor (R$)</Label>
            <CurrencyInputBRL value={valor} onChange={setValor} />
            <p className="mt-1 text-xs text-muted-foreground">
              Valor a salvar: <span className="font-semibold text-foreground">R$ {formatBRL(parseBRL(valor))}</span>
            </p>
          </div>
          <div>
            <Label>Vencimento</Label>
            <Input type="date" value={dataVenc} onChange={(e) => setDataVenc(e.target.value)} />
          </div>
          <div>
            <Label>Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="atrasado">Atrasado</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {status === "pago" && (
            <div>
              <Label>Data do pagamento</Label>
              <Input type="date" value={dataPag} onChange={(e) => setDataPag(e.target.value)} />
            </div>
          )}
          <div>
            <Label>Forma de pagamento</Label>
            <Select value={formaPagamento} onValueChange={setFormaPagamento}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pix">PIX</SelectItem>
                <SelectItem value="boleto">Boleto</SelectItem>
                <SelectItem value="carne">Carnê</SelectItem>
                <SelectItem value="cartao_credito">Cartão</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="transferencia">Transferência</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="col-span-2">
            <Label>Pessoa</Label>
            <Input value={clienteNome} onChange={(e) => setClienteNome(e.target.value)} />
          </div>

          <div className="col-span-2">
            <Label>Categoria</Label>
            {categoriasOptions.length > 0 ? (
              <Select value={categoria || "__none__"} onValueChange={(v) => setCategoria(v === "__none__" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">— Sem categoria —</SelectItem>
                  {categoriasOptions.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="ex: HONORÁRIOS" />
            )}
          </div>

          {/* Centro de Custo */}
          <div>
            <Label>Centro de Custo</Label>
            {!showNewCentro ? (
              <div className="flex gap-1">
                <Select value={centroCustoId} onValueChange={(v) => v === "__new__" ? setShowNewCentro(true) : setCentroCustoId(v)}>
                  <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— Nenhum —</SelectItem>
                    {centros.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                    ))}
                    <SelectItem value="__new__"><span className="flex items-center gap-1"><Plus className="h-3 w-3" /> Criar novo...</span></SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="flex gap-1">
                <Input value={newCentroNome} onChange={(e) => setNewCentroNome(e.target.value)} placeholder="Nome do centro" />
                <Button type="button" size="sm" onClick={createCentroInline}>OK</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setShowNewCentro(false); setNewCentroNome(""); }}>X</Button>
              </div>
            )}
          </div>

          {/* Conta Bancária */}
          <div>
            <Label>Conta Bancária</Label>
            {!showNewConta ? (
              <div className="flex gap-1">
                <Select value={contaOrigemId} onValueChange={(v) => v === "__new__" ? setShowNewConta(true) : setContaOrigemId(v)}>
                  <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— Nenhuma —</SelectItem>
                    {contas.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                    ))}
                    <SelectItem value="__new__"><span className="flex items-center gap-1"><Plus className="h-3 w-3" /> Criar nova...</span></SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="flex gap-1">
                <Input value={newContaNome} onChange={(e) => setNewContaNome(e.target.value)} placeholder="Nome da conta" />
                <Button type="button" size="sm" onClick={createContaInline}>OK</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setShowNewConta(false); setNewContaNome(""); }}>X</Button>
              </div>
            )}
          </div>

          <div className="col-span-2">
            <Label>Descrição</Label>
            <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </div>
          <div className="col-span-2">
            <Label>Observações</Label>
            <Textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Salvar e Sincronizar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
