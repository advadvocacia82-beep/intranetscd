// Lançamento manual de Precatório / RPV / Alvará.
// Grava na mesma base dos registros importados (precat_sheet_registros) com
// origem = "manual", aparecendo na mesma listagem e com as mesmas ações.
import { useEffect, useMemo, useState } from "react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Loader2, Check, ChevronsUpDown, UserSearch } from "lucide-react";
import { maskBRLInput, parseBRL, formatBRL } from "@/lib/currency-brl";
import { formatCpfCnpj, validateDoc } from "@/lib/br-doc";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { usePrecatorioClienteBusca, mascararDoc } from "@/hooks/usePrecatorioClienteBusca";
import { CategoriaSheet, useSheetCreateManual } from "@/hooks/usePrecatoriosSheet";

export const STATUS_MANUAL = [
  { value: "aguardando_expedicao", label: "Aguardando expedição" },
  { value: "expedido", label: "Expedido" },
  { value: "aguardando_pagamento", label: "Aguardando pagamento" },
  { value: "disponivel_saque", label: "Disponível para saque" },
  { value: "pago", label: "Pago" },
  { value: "cancelado", label: "Cancelado" },
];

const CATEGORIA_LABEL: Record<CategoriaSheet, string> = {
  PRECATORIO: "Precatório", RPV: "RPV", ALVARA: "Alvará",
};

const FORMAS = ["Transferência bancária", "PIX", "Depósito judicial", "Saque em agência", "Outros"];

interface Form {
  categoria: CategoriaSheet;
  cliente: string;
  cpf: string;
  telefone: string;
  numero_processo: string;
  numero_documento: string;
  tribunal: string;
  vara: string;
  valor_bruto: string;
  honorarios_contratuais: string;
  honorarios_sucumbenciais: string;
  percentual_honorarios: string;
  valor_liquido: string;
  data_expedicao: string;
  data_vencimento: string;
  data_pagamento: string;
  status: string;
  banco: string;
  forma_recebimento: string;
  observacoes: string;
}

const vazio = (categoria: CategoriaSheet): Form => ({
  categoria,
  cliente: "", cpf: "", telefone: "", numero_processo: "", numero_documento: "",
  tribunal: "", vara: "", valor_bruto: "", honorarios_contratuais: "",
  honorarios_sucumbenciais: "", percentual_honorarios: "", valor_liquido: "",
  data_expedicao: "", data_vencimento: "", data_pagamento: "",
  status: "aguardando_expedicao", banco: "", forma_recebimento: "", observacoes: "",
});

export default function PrecatorioManualDialog({
  open, onOpenChange, categoriaPadrao,
}: { open: boolean; onOpenChange: (v: boolean) => void; categoriaPadrao: CategoriaSheet }) {
  const criar = useSheetCreateManual();
  const [f, setF] = useState<Form>(vazio(categoriaPadrao));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [buscaCliente, setBuscaCliente] = useState("");
  const [clientePopover, setClientePopover] = useState(false);
  const [clienteId, setClienteId] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setF(vazio(categoriaPadrao));
      setErros({});
      setBuscaCliente("");
      setClienteId(null);
    }
  }, [open, categoriaPadrao]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  // Busca no cadastro já existente — não cria cliente novo.
  // Usa a busca central (nome, parte do nome, CPF/CNPJ, processo interno e CNJ,
  // ignorando acentos e maiúsculas/minúsculas).
  const busca = usePrecatorioClienteBusca(buscaCliente, open && clientePopover);
  const clientes = busca.clientes;
  const isFetching = busca.isFetching;

  // Processos vinculados ao cliente selecionado.
  const { data: processos = [] } = useQuery({
    queryKey: ["precat-manual-processos", clienteId],
    enabled: !!clienteId && open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_lawsuits")
        .select("advbox_id, number, court, name, area")
        .eq("customer_id", clienteId!)
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  function selecionarCliente(c: any) {
    const doc = c.cpf || c.cnpj || c.document || "";
    setClienteId(c.advbox_id ?? null);
    setF((p) => ({
      ...p,
      cliente: c.name ?? "",
      cpf: doc ? formatCpfCnpj(doc) : "",
      telefone: c.phone ?? p.telefone,
    }));
    setClientePopover(false);
  }

  const liquidoCalculado = useMemo(() => {
    const b = f.valor_bruto ? parseBRL(f.valor_bruto) : 0;
    const hc = f.honorarios_contratuais ? parseBRL(f.honorarios_contratuais) : 0;
    const hs = f.honorarios_sucumbenciais ? parseBRL(f.honorarios_sucumbenciais) : 0;
    return Math.max(0, b - hc - hs);
  }, [f.valor_bruto, f.honorarios_contratuais, f.honorarios_sucumbenciais]);

  // Cálculo automático do líquido; o usuário pode sobrescrever manualmente depois.
  useEffect(() => {
    if (!f.valor_bruto) return;
    setF((p) => ({ ...p, valor_liquido: formatBRL(liquidoCalculado) }));
  }, [liquidoCalculado, f.valor_bruto]);

  function validar() {
    const e: Record<string, string> = {};
    if (!f.cliente.trim()) e.cliente = "Informe o cliente";
    if (f.cpf && validateDoc(f.cpf).status !== "valid") e.cpf = "CPF/CNPJ inválido";
    const bruto = f.valor_bruto ? parseBRL(f.valor_bruto) : null;
    if (bruto == null || bruto <= 0) e.valor_bruto = "Informe o valor bruto";
    if (f.status === "pago" && !f.data_pagamento) e.data_pagamento = "Informe a data do pagamento";
    setErros(e);
    return Object.keys(e).length === 0;
  }

  function salvar() {
    if (!validar()) return;
    const num = (s: string) => (s ? parseBRL(s) : null);
    criar.mutate(
      {
        categoria: f.categoria,
        cliente: f.cliente,
        cpf: f.cpf.replace(/\D/g, "") || null,
        telefone: f.telefone || null,
        numero_processo: f.numero_processo || null,
        numero_documento: f.numero_documento || null,
        tribunal: f.tribunal || null,
        vara: f.vara || null,
        valor_bruto: num(f.valor_bruto),
        honorarios_contratuais: num(f.honorarios_contratuais),
        honorarios_sucumbenciais: num(f.honorarios_sucumbenciais),
        percentual_honorarios: f.percentual_honorarios ? Number(f.percentual_honorarios.replace(",", ".")) : null,
        valor_liquido: num(f.valor_liquido),
        data_expedicao: f.data_expedicao || null,
        data_vencimento: f.data_vencimento || null,
        data_pagamento: f.data_pagamento || null,
        status: f.status,
        banco: f.banco || null,
        forma_recebimento: f.forma_recebimento || null,
        observacoes: f.observacoes || null,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  }

  const Campo = ({ id, label, erro, children, className }: { id: string; label: string; erro?: string; children: React.ReactNode; className?: string }) => (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label htmlFor={id} className="text-[12px] text-muted-foreground">{label}</Label>
      {children}
      {erro && <p className="text-[11px] text-destructive">{erro}</p>}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Lançamento manual</DialogTitle>
          <DialogDescription>
            Cadastre um recebimento ou previsão de recebimento de precatório, RPV ou alvará.
            O registro entra na mesma listagem, identificado como <strong>Origem: Manual</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Campo id="categoria" label="Tipo do lançamento">
            <Select value={f.categoria} onValueChange={(v) => set("categoria", v as CategoriaSheet)}>
              <SelectTrigger id="categoria"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(CATEGORIA_LABEL) as CategoriaSheet[]).map((c) => (
                  <SelectItem key={c} value={c}>{CATEGORIA_LABEL[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>

          <Campo id="cliente" label="Cliente" erro={erros.cliente} className="sm:col-span-2">
            <Popover open={clientePopover} onOpenChange={setClientePopover}>
              <PopoverTrigger asChild>
                <Button id="cliente" type="button" variant="outline" className="w-full justify-between font-normal">
                  <span className={f.cliente ? "" : "text-muted-foreground"}>
                    {f.cliente || "Buscar cliente no cadastro…"}
                  </span>
                  <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-[420px] p-0">
                <Command shouldFilter={false}>
                  <CommandInput placeholder="Nome, CPF/CNPJ ou nº do processo…" value={buscaCliente} onValueChange={setBuscaCliente} />
                  <CommandList>
                    {busca.termoCurto && (
                      <div className="px-3 py-2 text-[12px] text-muted-foreground">Digite ao menos 2 caracteres.</div>
                    )}
                    {busca.termoAtivo && isFetching && (
                      <div className="px-3 py-2 text-[12px] text-muted-foreground">Buscando clientes…</div>
                    )}
                    {busca.isError && (
                      <div className="px-3 py-2 text-[12px] text-destructive">
                        Não foi possível buscar os clientes. Tente novamente.
                      </div>
                    )}
                    {busca.termoAtivo && !isFetching && !busca.isError && clientes.length === 0 && (
                      <div className="px-3 py-3 text-[12px] text-muted-foreground">
                        Nenhum cliente encontrado. Você pode digitar o nome manualmente abaixo.
                      </div>
                    )}
                    <CommandGroup>
                      {clientes.map((c) => {
                        const doc = c.document || c.cpf || c.cnpj || "";
                        return (
                          <CommandItem key={c.advbox_id} value={String(c.advbox_id)} onSelect={() => selecionarCliente(c)}>
                            <Check className={`mr-2 h-4 w-4 ${clienteId === c.advbox_id ? "opacity-100" : "opacity-0"}`} />
                            <div className="min-w-0">
                              <div className="truncate">{c.name}</div>
                              <div className="text-[11px] text-muted-foreground">
                                {doc ? mascararDoc(doc) : <span className="text-destructive">CPF pendente</span>}
                                {c.processo ? ` · ${c.processo}` : " · sem processo"}
                                {c.processos_count > 1 ? ` (+${c.processos_count - 1})` : ""}
                              </div>
                            </div>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <Input className="mt-1.5" value={f.cliente} onChange={(e) => set("cliente", e.target.value)} placeholder="Nome do cliente" />
          </Campo>

          <Campo id="cpf" label="CPF do cliente" erro={erros.cpf}>
            <Input id="cpf" value={f.cpf} onChange={(e) => set("cpf", formatCpfCnpj(e.target.value))} placeholder="000.000.000-00" />
          </Campo>
          <Campo id="telefone" label="Telefone">
            <Input id="telefone" value={f.telefone} onChange={(e) => set("telefone", e.target.value)} placeholder="(00) 00000-0000" />
          </Campo>
          <Campo id="processo" label="Número do processo">
            {processos.length > 0 ? (
              <Select value={f.numero_processo} onValueChange={(v) => {
                const p: any = processos.find((x: any) => x.number === v);
                setF((prev) => ({ ...prev, numero_processo: v, tribunal: p?.court || prev.tribunal }));
              }}>
                <SelectTrigger id="processo"><SelectValue placeholder="Selecione o processo" /></SelectTrigger>
                <SelectContent>
                  {processos.filter((p: any) => p.number).map((p: any) => (
                    <SelectItem key={p.advbox_id} value={p.number}>{p.number}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input id="processo" value={f.numero_processo} onChange={(e) => set("numero_processo", e.target.value)} placeholder="0000000-00.0000.0.00.0000" />
            )}
          </Campo>

          <Campo id="documento" label="Nº do documento">
            <Input id="documento" value={f.numero_documento} onChange={(e) => set("numero_documento", e.target.value)} />
          </Campo>
          <Campo id="tribunal" label="Tribunal">
            <Input id="tribunal" value={f.tribunal} onChange={(e) => set("tribunal", e.target.value)} placeholder="TRF1, TJMA…" />
          </Campo>
          <Campo id="vara" label="Vara">
            <Input id="vara" value={f.vara} onChange={(e) => set("vara", e.target.value)} />
          </Campo>

          <Campo id="bruto" label="Valor bruto (R$)" erro={erros.valor_bruto}>
            <Input id="bruto" inputMode="numeric" value={f.valor_bruto} onChange={(e) => set("valor_bruto", maskBRLInput(e.target.value))} placeholder="0,00" />
          </Campo>
          <Campo id="hc" label="Honorários contratuais (R$)">
            <Input id="hc" inputMode="numeric" value={f.honorarios_contratuais} onChange={(e) => set("honorarios_contratuais", maskBRLInput(e.target.value))} placeholder="0,00" />
          </Campo>
          <Campo id="hs" label="Honorários sucumbenciais (R$)">
            <Input id="hs" inputMode="numeric" value={f.honorarios_sucumbenciais} onChange={(e) => set("honorarios_sucumbenciais", maskBRLInput(e.target.value))} placeholder="0,00" />
          </Campo>
          <Campo id="perc" label="Percentual de honorários (%)">
            <Input id="perc" inputMode="decimal" value={f.percentual_honorarios} onChange={(e) => set("percentual_honorarios", e.target.value.replace(/[^\d,.]/g, ""))} placeholder="30" />
          </Campo>
          <Campo id="liquido" label="Valor líquido do cliente (R$)" className="sm:col-span-2">
            <div className="flex gap-2">
              <Input id="liquido" inputMode="numeric" value={f.valor_liquido} onChange={(e) => set("valor_liquido", maskBRLInput(e.target.value))} placeholder="0,00" />
              <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => set("valor_liquido", formatBRL(liquidoCalculado))}>
                Recalcular
              </Button>
            </div>
          </Campo>

          <Campo id="exp" label="Data de expedição">
            <Input id="exp" type="date" value={f.data_expedicao} onChange={(e) => set("data_expedicao", e.target.value)} />
          </Campo>
          <Campo id="venc" label="Data prevista para pagamento">
            <Input id="venc" type="date" value={f.data_vencimento} onChange={(e) => set("data_vencimento", e.target.value)} />
          </Campo>
          <Campo id="pag" label="Data do pagamento" erro={erros.data_pagamento}>
            <Input id="pag" type="date" value={f.data_pagamento} onChange={(e) => set("data_pagamento", e.target.value)} />
          </Campo>

          <Campo id="status" label="Status">
            <Select value={f.status} onValueChange={(v) => set("status", v)}>
              <SelectTrigger id="status"><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_MANUAL.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Campo>
          <Campo id="banco" label="Banco">
            <Input id="banco" value={f.banco} onChange={(e) => set("banco", e.target.value)} />
          </Campo>
          <Campo id="forma" label="Forma de recebimento">
            <Select value={f.forma_recebimento || undefined} onValueChange={(v) => set("forma_recebimento", v)}>
              <SelectTrigger id="forma"><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {FORMAS.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}
              </SelectContent>
            </Select>
          </Campo>

          <Campo id="obs" label="Observações" className="sm:col-span-2 lg:col-span-3">
            <Textarea id="obs" rows={3} value={f.observacoes} onChange={(e) => set("observacoes", e.target.value)} />
          </Campo>
        </div>

        <DialogFooter className="items-center gap-2">
          <Badge variant="outline" className="mr-auto gap-1 text-[11px] text-muted-foreground">
            <UserSearch className="h-3 w-3" /> Cliente buscado no cadastro existente — nenhum cadastro é duplicado
          </Badge>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={salvar} disabled={criar.isPending}>
            {criar.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Salvar lançamento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
