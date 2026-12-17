// Formulário unificado para cadastrar/editar Precatórios, RPVs e Alvarás.
import { emitirNotaDaBaixaAgora } from "@/lib/nfse-baixa-agora";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  usePrecatorioClienteBusca,
  mascararDoc,
  type ClienteBusca,
} from "@/hooks/usePrecatorioClienteBusca";

export type TipoRec = "PRECATORIO" | "RPV" | "ALVARA";

const STATUSES = ["pendente", "a_vencer", "atrasado", "recebido", "cancelado"];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  tipoDefault: TipoRec;
  registro?: any | null;
  onSaved?: () => void;
}

const empty = (tipo: TipoRec) => ({
  tipo_recebimento: tipo,
  cliente_nome: "",
  processo_id: "",
  beneficiario: "",
  ente_devedor: "",
  banco: "",
  numero_documento: "",
  descricao: "",
  valor_bruto: "",
  honorarios_contratuais: "",
  honorarios_sucumbenciais: "",
  valor_liquido: "",
  data_vencimento: "",
  data_pagamento: "",
  status: "pendente",
  responsavel: "",
  observacoes: "",
});

export default function PrecatorioFormDialog({ open, onOpenChange, tipoDefault, registro, onSaved }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [f, setF] = useState(empty(tipoDefault));

  // ---- Busca de cliente real (ADVBox) ----
  const [buscaOpen, setBuscaOpen] = useState(false);
  const [termo, setTermo] = useState("");
  const [clienteSel, setClienteSel] = useState<ClienteBusca | null>(null);
  const [lawsuitId, setLawsuitId] = useState<number | null>(null);
  const busca = usePrecatorioClienteBusca(termo, buscaOpen);

  // Processos do cliente selecionado, para diferenciar e vincular sem duplicar.
  const processosQuery = useQuery({
    queryKey: ["precat-processos-cliente", clienteSel?.advbox_id],
    enabled: !!clienteSel?.advbox_id,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advbox_lawsuits")
        .select("advbox_id, number, court")
        .eq("customer_id", clienteSel!.advbox_id)
        .order("advbox_id", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as { advbox_id: number; number: string | null; court: string | null }[];
    },
  });
  const processosCliente = processosQuery.data ?? [];

  function selecionarCliente(c: ClienteBusca) {
    setClienteSel(c);
    setLawsuitId(null);
    setF((prev) => ({
      ...prev,
      cliente_nome: c.name,
      processo_id: c.processo ?? "",
      beneficiario: prev.beneficiario || c.name,
      ente_devedor: prev.ente_devedor || c.tribunal || "",
    }));
    setBuscaOpen(false);
    setTermo("");
  }

  useEffect(() => {
    if (!open) {
      setTermo("");
      setBuscaOpen(false);
    }
  }, [open]);

  useEffect(() => {
    if (!registro) {
      setClienteSel(null);
      setLawsuitId(null);
    }
  }, [registro, open]);

  useEffect(() => {
    if (registro) {
      setF({
        tipo_recebimento: registro.tipo_recebimento || tipoDefault,
        cliente_nome: registro.cliente_nome ?? "",
        processo_id: registro.processo_id ?? "",
        beneficiario: registro.beneficiario ?? "",
        ente_devedor: registro.ente_devedor ?? "",
        banco: registro.banco ?? "",
        numero_documento: registro.numero_documento ?? "",
        descricao: registro.descricao ?? "",
        valor_bruto: registro.valor_bruto != null ? String(registro.valor_bruto) : "",
        honorarios_contratuais: registro.honorarios_contratuais != null ? String(registro.honorarios_contratuais) : "",
        honorarios_sucumbenciais: registro.honorarios_sucumbenciais != null ? String(registro.honorarios_sucumbenciais) : "",
        valor_liquido: registro.valor_liquido != null ? String(registro.valor_liquido) : String(registro.valor ?? ""),
        data_vencimento: registro.data_vencimento ?? "",
        data_pagamento: registro.data_pagamento ?? "",
        status: registro.status ?? "pendente",
        responsavel: registro.responsavel ?? "",
        observacoes: registro.observacoes ?? "",
      });
    } else {
      setF(empty(tipoDefault));
    }
  }, [registro, tipoDefault, open]);

  const save = useMutation({
    mutationFn: async () => {
      if (!f.cliente_nome.trim()) throw new Error("Informe o cliente");
      if (!f.valor_bruto && !f.valor_liquido) throw new Error("Informe ao menos um valor");
      const bruto = parseFloat(f.valor_bruto || "0") || 0;
      const hc = parseFloat(f.honorarios_contratuais || "0") || 0;
      const hs = parseFloat(f.honorarios_sucumbenciais || "0") || 0;
      const liquido = f.valor_liquido ? parseFloat(f.valor_liquido) : Math.max(0, bruto - hc - hs);
      const payload: any = {
        tipo: "receita",
        tipo_recebimento: f.tipo_recebimento,
        cliente_nome: f.cliente_nome.trim(),
        // Mantém o vínculo com o cliente/processo do ADVBox — evita cadastro duplicado.
        cliente_advbox_id: clienteSel?.advbox_id ?? registro?.cliente_advbox_id ?? null,
        lawsuit_advbox_id: lawsuitId ?? registro?.lawsuit_advbox_id ?? null,
        cliente_nome_manual: !clienteSel && !registro?.cliente_advbox_id,
        processo_id: f.processo_id || null,
        beneficiario: f.beneficiario || null,
        ente_devedor: f.ente_devedor || null,
        banco: f.banco || null,
        numero_documento: f.numero_documento || null,
        descricao: f.descricao || `${f.tipo_recebimento} — ${f.cliente_nome}`,
        valor_bruto: bruto || null,
        honorarios_contratuais: hc || null,
        honorarios_sucumbenciais: hs || null,
        valor_liquido: liquido || null,
        valor: liquido || bruto,
        data_vencimento: f.data_vencimento || null,
        data_pagamento: f.data_pagamento || null,
        status: f.status,
        responsavel: f.responsavel || null,
        observacoes: f.observacoes || null,
        origem: registro?.origem ?? "manual",
      };
      if (registro?.id) {
        const { error } = await supabase.from("fin_lancamentos").update(payload).eq("id", registro.id);
        if (error) throw error;
        void emitirNotaDaBaixaAgora(payload.status); // baixa como pago: a nota (se a opção estiver ligada) sai na hora
      } else {
        payload.created_by = user?.id ?? null;
        const { error } = await supabase.from("fin_lancamentos").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(registro ? "Registro atualizado" : "Registro criado");
      qc.invalidateQueries({ queryKey: ["fin-precat-rpv-alvara"] });
      onSaved?.();
      onOpenChange(false);
    },
    onError: (e: any) => toast.error(e.message || "Erro ao salvar"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{registro ? "Editar" : "Novo"} registro</DialogTitle>
          <DialogDescription>Preencha os dados de {f.tipo_recebimento.toLowerCase()}.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Tipo *</Label>
              <Select value={f.tipo_recebimento} onValueChange={(v) => setF({ ...f, tipo_recebimento: v as TipoRec })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="PRECATORIO">Precatório</SelectItem>
                  <SelectItem value="RPV">RPV</SelectItem>
                  <SelectItem value="ALVARA">Alvará</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={f.status} onValueChange={(v) => setF({ ...f, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>Cliente *</Label>
            <Popover open={buscaOpen} onOpenChange={setBuscaOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" role="combobox" className="w-full justify-between font-normal">
                  <span className={f.cliente_nome ? "truncate" : "truncate text-muted-foreground"}>
                    {f.cliente_nome || "Buscar cliente por nome, CPF ou processo…"}
                  </span>
                  <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput
                    placeholder="Nome, parte do nome, CPF/CNPJ ou nº do processo"
                    value={termo}
                    onValueChange={setTermo}
                  />
                  <CommandList>
                    {busca.termoCurto && (
                      <div className="p-3 text-sm text-muted-foreground">Digite ao menos 2 caracteres.</div>
                    )}
                    {busca.termoAtivo && busca.isFetching && (
                      <div className="p-3 text-sm text-muted-foreground">Buscando clientes…</div>
                    )}
                    {busca.isError && (
                      <div className="p-3 text-sm text-destructive">
                        Não foi possível buscar os clientes. Tente novamente.
                      </div>
                    )}
                    {busca.termoAtivo && !busca.isFetching && !busca.isError && busca.clientes.length === 0 && (
                      <div className="p-3 text-sm text-muted-foreground">Nenhum cliente encontrado.</div>
                    )}
                    {busca.clientes.length > 0 && (
                      <CommandGroup>
                        {busca.clientes.map((c) => (
                          <CommandItem
                            key={c.advbox_id}
                            value={String(c.advbox_id)}
                            onSelect={() => selecionarCliente(c)}
                            className="flex flex-col items-start gap-0.5"
                          >
                            <span className="font-medium">{c.name}</span>
                            <span className="text-xs text-muted-foreground">
                              {mascararDoc(c.document ?? c.cpf ?? c.cnpj) ?? "Documento pendente"}
                              {c.processo ? ` · ${c.processo}` : " · sem processo"}
                              {c.processos_count > 1 ? ` (+${c.processos_count - 1})` : ""}
                            </span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {clienteSel ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Cliente vinculado ao ADVBox · {mascararDoc(clienteSel.document ?? clienteSel.cpf ?? clienteSel.cnpj) ?? "documento pendente"}
              </p>
            ) : (
              f.cliente_nome && <p className="mt-1 text-xs text-amber-600">Cliente informado manualmente, sem vínculo.</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Processo</Label>
              {processosCliente.length > 0 ? (
                <Select
                  value={f.processo_id || "__none__"}
                  onValueChange={(v) => {
                    const p = processosCliente.find((x) => x.number === v);
                    setF((prev) => ({
                      ...prev,
                      processo_id: v === "__none__" ? "" : v,
                      ente_devedor: p?.court || prev.ente_devedor,
                    }));
                    setLawsuitId(v === "__none__" ? null : (p?.advbox_id ?? null));
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Selecione o processo" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Sem processo</SelectItem>
                    {processosCliente.map((p) => (
                      <SelectItem key={p.advbox_id} value={p.number || String(p.advbox_id)}>
                        {p.number || `Processo ${p.advbox_id}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={f.processo_id} onChange={(e) => setF({ ...f, processo_id: e.target.value })} />
              )}
            </div>
            <div>
              <Label>Nº {f.tipo_recebimento === "ALVARA" ? "do Alvará" : f.tipo_recebimento === "RPV" ? "da RPV" : "do Precatório"}</Label>
              <Input value={f.numero_documento} onChange={(e) => setF({ ...f, numero_documento: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Beneficiário</Label>
              <Input value={f.beneficiario} onChange={(e) => setF({ ...f, beneficiario: e.target.value })} />
            </div>
            <div>
              <Label>Ente devedor</Label>
              <Input value={f.ente_devedor} onChange={(e) => setF({ ...f, ente_devedor: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Banco</Label>
              <Input value={f.banco} onChange={(e) => setF({ ...f, banco: e.target.value })} />
            </div>
            <div>
              <Label>Responsável</Label>
              <Input value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Descrição</Label>
            <Input value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Valor bruto (R$)</Label>
              <Input type="number" step="0.01" value={f.valor_bruto} onChange={(e) => setF({ ...f, valor_bruto: e.target.value })} />
            </div>
            <div>
              <Label>Valor líquido (R$)</Label>
              <Input type="number" step="0.01" value={f.valor_liquido} onChange={(e) => setF({ ...f, valor_liquido: e.target.value })} />
            </div>
            <div>
              <Label>Honor. contratuais (R$)</Label>
              <Input type="number" step="0.01" value={f.honorarios_contratuais} onChange={(e) => setF({ ...f, honorarios_contratuais: e.target.value })} />
            </div>
            <div>
              <Label>Honor. sucumbenciais (R$)</Label>
              <Input type="number" step="0.01" value={f.honorarios_sucumbenciais} onChange={(e) => setF({ ...f, honorarios_sucumbenciais: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Vencimento</Label>
              <Input type="date" value={f.data_vencimento} onChange={(e) => setF({ ...f, data_vencimento: e.target.value })} />
            </div>
            <div>
              <Label>Data de pagamento</Label>
              <Input type="date" value={f.data_pagamento} onChange={(e) => setF({ ...f, data_pagamento: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Observações</Label>
            <Textarea value={f.observacoes} onChange={(e) => setF({ ...f, observacoes: e.target.value })} rows={2} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvando…" : "Salvar"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
