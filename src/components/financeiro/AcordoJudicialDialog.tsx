// Cadastro / edição de Acordo Judicial (Financeiro). Só controle: não gera lançamento,
// boleto nem nada no ADVBox. O cliente é escolhido da base já sincronizada (nunca criado aqui).
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Loader2, UserSearch } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { maskBRLInput, parseBRL, formatBRL } from "@/lib/currency-brl";
import { usePrecatorioClienteBusca, mascararDoc } from "@/hooks/usePrecatorioClienteBusca";
import { useAcordoMutations, type ParcelaNova } from "@/hooks/useAcordosJudiciais";
import { gerarParcelas, STATUS_ACORDO_LABEL, type AcordoJudicial, type StatusAcordo } from "@/lib/acordosJudiciais";
import { hojeFortaleza } from "@/lib/asaas-parcela";

const FORMAS = ["Depósito judicial", "PIX", "Transferência bancária", "Boleto", "Alvará", "Outros"];
const SEM_PROCESSO = "__manual__";
const brl = (v: number) => `R$ ${formatBRL(v)}`;

interface Form {
  cliente_nome: string;
  cliente_advbox_id: number | null;
  cliente_documento: string;
  lawsuit_advbox_id: number | null;
  numero_processo: string;
  parte_contraria: string;
  vara: string;
  data_acordo: string;
  valor_total: string;
  honorarios_percentual: string;
  honorarios_valor: string;
  forma_pagamento: string;
  status: StatusAcordo;
  observacoes: string;
  num_parcelas: string;
  primeiro_vencimento: string;
}

const vazio = (): Form => ({
  cliente_nome: "", cliente_advbox_id: null, cliente_documento: "", lawsuit_advbox_id: null,
  numero_processo: "", parte_contraria: "", vara: "", data_acordo: hojeFortaleza(), valor_total: "",
  honorarios_percentual: "", honorarios_valor: "", forma_pagamento: "", status: "ativo", observacoes: "",
  num_parcelas: "1", primeiro_vencimento: "",
});

const doAcordo = (a: AcordoJudicial): Form => ({
  cliente_nome: a.cliente_nome, cliente_advbox_id: a.cliente_advbox_id, cliente_documento: a.cliente_documento ?? "",
  lawsuit_advbox_id: a.lawsuit_advbox_id, numero_processo: a.numero_processo ?? "", parte_contraria: a.parte_contraria ?? "",
  vara: a.vara ?? "", data_acordo: a.data_acordo ?? "", valor_total: formatBRL(a.valor_total),
  honorarios_percentual: a.honorarios_percentual == null ? "" : String(a.honorarios_percentual).replace(".", ","),
  honorarios_valor: a.honorarios_valor == null ? "" : formatBRL(a.honorarios_valor),
  forma_pagamento: a.forma_pagamento ?? "", status: a.status, observacoes: a.observacoes ?? "",
  num_parcelas: "1", primeiro_vencimento: "",
});

function Campo({ id, label, erro, children, className }: { id: string; label: string; erro?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label htmlFor={id} className="text-[12px] text-muted-foreground">{label}</Label>
      {children}
      {erro && <p className="text-[11px] text-destructive">{erro}</p>}
    </div>
  );
}

export default function AcordoJudicialDialog({
  open, onOpenChange, acordo,
}: { open: boolean; onOpenChange: (v: boolean) => void; acordo?: AcordoJudicial | null }) {
  const editando = !!acordo;
  const { criar, atualizar } = useAcordoMutations();
  const [f, setF] = useState<Form>(vazio());
  const [parcelas, setParcelas] = useState<ParcelaNova[]>([]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [buscaCliente, setBuscaCliente] = useState("");
  const [clientePopover, setClientePopover] = useState(false);

  useEffect(() => {
    if (!open) return;
    setF(acordo ? doAcordo(acordo) : vazio());
    setParcelas([]);
    setErros({});
    setBuscaCliente("");
  }, [open, acordo]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  const busca = usePrecatorioClienteBusca(buscaCliente, open && clientePopover);

  const { data: processos = [] } = useQuery({
    queryKey: ["acordo-judicial-processos", f.cliente_advbox_id],
    enabled: !!f.cliente_advbox_id && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_lawsuits")
        .select("advbox_id, number, court, name")
        .eq("customer_id", f.cliente_advbox_id!)
        .limit(50);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  function selecionarCliente(c: any) {
    setF((p) => ({
      ...p,
      cliente_nome: c.name ?? "",
      cliente_advbox_id: c.advbox_id ?? null,
      cliente_documento: String(c.cpf || c.cnpj || c.document || "").replace(/\D/g, ""),
      lawsuit_advbox_id: null,
      numero_processo: "",
    }));
    setClientePopover(false);
  }

  function selecionarProcesso(valor: string) {
    if (valor === SEM_PROCESSO) { setF((p) => ({ ...p, lawsuit_advbox_id: null })); return; }
    const proc = processos.find((x) => String(x.advbox_id) === valor);
    if (!proc) return;
    setF((p) => ({ ...p, lawsuit_advbox_id: Number(proc.advbox_id), numero_processo: proc.number ?? "", vara: p.vara || proc.court || "" }));
  }

  // As parcelas são recalculadas quando valor, quantidade ou 1º vencimento mudam;
  // depois disso cada linha pode ser ajustada à mão (datas e valores diferentes).
  useEffect(() => {
    if (editando) return;
    setParcelas(gerarParcelas(f.valor_total ? parseBRL(f.valor_total) : 0, Number(f.num_parcelas), f.primeiro_vencimento));
  }, [editando, f.valor_total, f.num_parcelas, f.primeiro_vencimento]);

  const valorTotal = f.valor_total ? parseBRL(f.valor_total) : 0;
  const somaParcelas = useMemo(() => parcelas.reduce((s, p) => s + Math.round((Number(p.valor) || 0) * 100), 0) / 100, [parcelas]);
  const diferenca = Math.round((valorTotal - somaParcelas) * 100) / 100;

  function validar() {
    const e: Record<string, string> = {};
    if (!f.cliente_nome.trim()) e.cliente = "Escolha o cliente";
    if (!(valorTotal > 0)) e.valor_total = "Informe o valor do acordo";
    const pct = f.honorarios_percentual ? Number(f.honorarios_percentual.replace(",", ".")) : null;
    if (pct != null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) e.honorarios_percentual = "Entre 0 e 100";
    if (!editando) {
      const n = Number(f.num_parcelas);
      if (!Number.isInteger(n) || n < 1 || n > 360) e.num_parcelas = "De 1 a 360";
      if (!f.primeiro_vencimento) e.primeiro_vencimento = "Informe o 1º vencimento";
      if (!e.num_parcelas && !e.primeiro_vencimento && !e.valor_total) {
        if (parcelas.some((p) => !p.data_vencimento || !(Number(p.valor) > 0))) e.parcelas = "Toda parcela precisa de vencimento e valor";
        else if (diferenca !== 0) e.parcelas = `A soma das parcelas (${brl(somaParcelas)}) é diferente do valor do acordo (${brl(valorTotal)})`;
      }
    }
    setErros(e);
    return Object.keys(e).length === 0;
  }

  function salvar() {
    if (!validar()) return;
    const dados = {
      cliente_nome: f.cliente_nome.trim(),
      cliente_advbox_id: f.cliente_advbox_id,
      cliente_documento: f.cliente_documento || null,
      lawsuit_advbox_id: f.lawsuit_advbox_id,
      numero_processo: f.numero_processo.trim() || null,
      parte_contraria: f.parte_contraria.trim() || null,
      vara: f.vara.trim() || null,
      data_acordo: f.data_acordo || null,
      valor_total: valorTotal,
      honorarios_percentual: f.honorarios_percentual ? Number(f.honorarios_percentual.replace(",", ".")) : null,
      honorarios_valor: f.honorarios_valor ? parseBRL(f.honorarios_valor) : null,
      forma_pagamento: f.forma_pagamento || null,
      status: f.status,
      observacoes: f.observacoes.trim() || null,
    };
    const fim = { onSuccess: () => onOpenChange(false) };
    if (acordo) atualizar.mutate({ id: acordo.id, acordo: dados }, fim);
    else criar.mutate({ acordo: dados, parcelas }, fim);
  }

  const salvando = criar.isPending || atualizar.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editando ? "Editar acordo judicial" : "Novo acordo judicial"}</DialogTitle>
          <DialogDescription>
            Controle do acordo e das parcelas. Não gera lançamento em Transações, boleto nem registro no ADVBox.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Campo id="aj-cliente" label="Cliente *" erro={erros.cliente} className="sm:col-span-2">
            <Popover open={clientePopover} onOpenChange={setClientePopover}>
              <PopoverTrigger asChild>
                <Button id="aj-cliente" variant="outline" role="combobox" className="w-full justify-between font-normal">
                  <span className="truncate flex items-center gap-2">
                    <UserSearch className="w-4 h-4 text-muted-foreground shrink-0" />
                    {f.cliente_nome || "Buscar por nome, CPF ou nº do processo"}
                  </span>
                  <ChevronsUpDown className="w-4 h-4 opacity-50 shrink-0" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
                <Command shouldFilter={false}>
                  <CommandInput placeholder="Digite ao menos 2 letras…" value={buscaCliente} onValueChange={setBuscaCliente} />
                  <CommandList>
                    {busca.isFetching && (
                      <div className="p-3 text-xs text-muted-foreground flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Buscando…</div>
                    )}
                    {!busca.isFetching && (
                      <CommandEmpty>{busca.termoAtivo ? "Nenhum cliente encontrado." : "Digite para buscar na base de clientes."}</CommandEmpty>
                    )}
                    <CommandGroup>
                      {busca.clientes.map((c) => (
                        <CommandItem key={c.advbox_id} value={String(c.advbox_id)} onSelect={() => selecionarCliente(c)}>
                          <Check className={`w-4 h-4 mr-2 ${f.cliente_advbox_id === c.advbox_id ? "opacity-100" : "opacity-0"}`} />
                          <div className="min-w-0">
                            <p className="text-sm truncate">{c.name}</p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {[mascararDoc(c.cpf || c.cnpj || c.document), c.processo].filter(Boolean).join(" • ") || "sem documento"}
                            </p>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </Campo>

          <Campo id="aj-data" label="Data do acordo">
            <Input id="aj-data" type="date" value={f.data_acordo} onChange={(e) => set("data_acordo", e.target.value)} />
          </Campo>

          {processos.length > 0 && (
            <Campo id="aj-proc-sel" label="Processo do cliente" className="sm:col-span-2">
              <Select value={f.lawsuit_advbox_id ? String(f.lawsuit_advbox_id) : SEM_PROCESSO} onValueChange={selecionarProcesso}>
                <SelectTrigger id="aj-proc-sel"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_PROCESSO}>Outro (digitar o número)</SelectItem>
                  {processos.map((p) => (
                    <SelectItem key={p.advbox_id} value={String(p.advbox_id)}>
                      {[p.number || "sem número", p.court].filter(Boolean).join(" — ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Campo>
          )}

          <Campo id="aj-proc" label="Nº do processo">
            <Input id="aj-proc" value={f.numero_processo} onChange={(e) => setF((p) => ({ ...p, numero_processo: e.target.value, lawsuit_advbox_id: null }))} />
          </Campo>
          <Campo id="aj-parte" label="Parte contrária (quem paga)">
            <Input id="aj-parte" value={f.parte_contraria} onChange={(e) => set("parte_contraria", e.target.value)} />
          </Campo>
          <Campo id="aj-vara" label="Vara / Juízo">
            <Input id="aj-vara" value={f.vara} onChange={(e) => set("vara", e.target.value)} />
          </Campo>

          <Campo id="aj-valor" label="Valor total do acordo *" erro={erros.valor_total}>
            <Input id="aj-valor" inputMode="numeric" placeholder="R$ 0,00" value={f.valor_total} onChange={(e) => set("valor_total", maskBRLInput(e.target.value))} />
          </Campo>
          <Campo id="aj-hon-pct" label="Honorários (%)" erro={erros.honorarios_percentual}>
            <Input id="aj-hon-pct" inputMode="decimal" placeholder="ex.: 30" value={f.honorarios_percentual} onChange={(e) => set("honorarios_percentual", e.target.value.replace(/[^\d.,]/g, ""))} />
          </Campo>
          <Campo id="aj-hon-val" label="Honorários (R$)">
            <Input id="aj-hon-val" inputMode="numeric" placeholder="se for valor fixo" value={f.honorarios_valor} onChange={(e) => set("honorarios_valor", maskBRLInput(e.target.value))} />
          </Campo>

          <Campo id="aj-forma" label="Forma de pagamento">
            <Select value={f.forma_pagamento || "__nenhuma__"} onValueChange={(v) => set("forma_pagamento", v === "__nenhuma__" ? "" : v)}>
              <SelectTrigger id="aj-forma"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__nenhuma__">Não informada</SelectItem>
                {FORMAS.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}
              </SelectContent>
            </Select>
          </Campo>

          {editando ? (
            <Campo id="aj-status" label="Situação do acordo">
              <Select value={f.status} onValueChange={(v) => set("status", v as StatusAcordo)}>
                <SelectTrigger id="aj-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(STATUS_ACORDO_LABEL) as StatusAcordo[]).map((s) => <SelectItem key={s} value={s}>{STATUS_ACORDO_LABEL[s]}</SelectItem>)}
                </SelectContent>
              </Select>
            </Campo>
          ) : (
            <>
              <Campo id="aj-n" label="Nº de parcelas *" erro={erros.num_parcelas}>
                <Input id="aj-n" type="number" min={1} max={360} value={f.num_parcelas} onChange={(e) => set("num_parcelas", e.target.value)} />
              </Campo>
              <Campo id="aj-venc" label="1º vencimento *" erro={erros.primeiro_vencimento}>
                <Input id="aj-venc" type="date" value={f.primeiro_vencimento} onChange={(e) => set("primeiro_vencimento", e.target.value)} />
              </Campo>
            </>
          )}

          <Campo id="aj-obs" label="Observações" className="sm:col-span-2 lg:col-span-3">
            <Textarea id="aj-obs" rows={2} value={f.observacoes} onChange={(e) => set("observacoes", e.target.value)} />
          </Campo>
        </div>

        {!editando && parcelas.length > 0 && (
          <div className="rounded-xl border border-border/60 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium">Parcelas (ajuste datas e valores se forem diferentes)</p>
              <p className={`text-xs ${diferenca === 0 ? "text-muted-foreground" : "text-destructive font-medium"}`}>
                Soma: {brl(somaParcelas)}{diferenca !== 0 ? ` • diferença de ${brl(Math.abs(diferenca))}` : ""}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
              {parcelas.map((p, i) => (
                <div key={p.numero} className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground w-8 shrink-0">{p.numero}ª</span>
                  <Input
                    type="date" aria-label={`Vencimento da parcela ${p.numero}`} className="h-8 text-xs" value={p.data_vencimento}
                    onChange={(e) => setParcelas((ps) => ps.map((x, j) => (j === i ? { ...x, data_vencimento: e.target.value } : x)))}
                  />
                  <Input
                    inputMode="numeric" aria-label={`Valor da parcela ${p.numero}`} className="h-8 text-xs" value={formatBRL(p.valor)}
                    onChange={(e) => setParcelas((ps) => ps.map((x, j) => (j === i ? { ...x, valor: parseBRL(maskBRLInput(e.target.value)) } : x)))}
                  />
                </div>
              ))}
            </div>
            {erros.parcelas && <p className="text-[11px] text-destructive">{erros.parcelas}</p>}
          </div>
        )}
        {editando && (
          <p className="text-[11px] text-muted-foreground">As parcelas são alteradas na tela do acordo (vencimento, valor, baixa, incluir ou remover).</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={salvando}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando}>
            {salvando && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
            {editando ? "Salvar alterações" : "Cadastrar acordo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
