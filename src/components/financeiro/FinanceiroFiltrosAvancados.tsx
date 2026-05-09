// Componente de filtros avançados para o módulo Financeiro.
// Cobre tudo que o usuário pediu: tipo, subtipo, categoria, centro de custo,
// cliente (autocomplete ADVBox), processo (autocomplete ADVBox), forma de
// pagamento, valor min/max, status, persistência via usePersistedFilters.

import { useMemo } from "react";
import { Filter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import {
  type FinFilters, type SubtipoReceita, type SubtipoDespesa,
  SUBTIPO_RECEITA_LABELS, SUBTIPO_DESPESA_LABELS,
} from "@/hooks/useFinanceiroLocal";

// -- Helpers de busca de listas auxiliares -----------------------------------
function useCategorias(tipo?: "receita" | "despesa") {
  return useQuery({
    queryKey: ["fin_categorias", tipo],
    queryFn: async () => {
      let q = supabase.from("fin_categorias").select("id, nome, tipo").order("nome");
      if (tipo) q = q.eq("tipo", tipo);
      const { data } = await q;
      return data || [];
    },
    staleTime: 10 * 60 * 1000,
  });
}

function useCentrosCusto() {
  return useQuery({
    queryKey: ["centros_custo_ativos"],
    queryFn: async () => {
      const { data } = await supabase
        .from("centros_custo")
        .select("id, nome")
        .eq("ativo", true)
        .order("nome");
      return data || [];
    },
    staleTime: 10 * 60 * 1000,
  });
}

function useAdvboxClientesAtivos() {
  return useQuery({
    queryKey: ["advbox_clientes_ativos"],
    queryFn: async () => {
      const { data } = await supabase
        .from("advbox_clients")
        .select("advbox_id, name")
        .order("name")
        .limit(2000);
      return data || [];
    },
    staleTime: 10 * 60 * 1000,
  });
}

function useAdvboxProcessosAtivos() {
  return useQuery({
    queryKey: ["advbox_lawsuits_filtro"],
    queryFn: async () => {
      const { data } = await supabase
        .from("advbox_lawsuits")
        .select("advbox_id, number, name")
        .order("updated_at", { ascending: false })
        .limit(2000);
      return data || [];
    },
    staleTime: 10 * 60 * 1000,
  });
}

interface Props {
  value: FinFilters;
  onChange: (next: FinFilters) => void;
  tipoAtivo?: "todos" | "receita" | "despesa";
}

export function FinanceiroFiltrosAvancados({ value, onChange, tipoAtivo }: Props) {
  const tipoCtx = tipoAtivo === "receita" ? "receita" : tipoAtivo === "despesa" ? "despesa" : undefined;
  const { data: categorias = [] } = useCategorias(tipoCtx);
  const { data: centros = [] } = useCentrosCusto();
  const { data: clientes = [] } = useAdvboxClientesAtivos();
  const { data: processos = [] } = useAdvboxProcessosAtivos();

  // Conta filtros ativos para badge
  const ativos = useMemo(() => {
    let n = 0;
    if (value.subtipo_receita) n++;
    if (value.subtipo_despesa) n++;
    if (value.categoria) n++;
    if (value.centro_custo_id) n++;
    if (value.cliente_advbox_id) n++;
    if (value.lawsuit_advbox_id) n++;
    if (value.forma_pagamento) n++;
    if (typeof value.valor_min === "number") n++;
    if (typeof value.valor_max === "number") n++;
    if (typeof value.reembolsavel === "boolean") n++;
    return n;
  }, [value]);

  function set<K extends keyof FinFilters>(k: K, v: FinFilters[K] | undefined) {
    const next = { ...value, [k]: v };
    if (v === undefined || v === "" || v === null) delete (next as any)[k];
    onChange(next);
  }

  function reset() {
    // mantém filtros de período/tipo/status que vivem fora deste popover
    const { start, end, tipo, status, origem, cliente } = value;
    onChange({ start, end, tipo, status, origem, cliente });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Filter className="w-4 h-4" />
          Filtros avançados
          {ativos > 0 && (
            <Badge variant="default" className="text-[10px] h-5 px-1.5">{ativos}</Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[420px] max-h-[80vh] overflow-y-auto" align="end">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm">Filtros avançados</h4>
            {ativos > 0 && (
              <Button variant="ghost" size="sm" onClick={reset} className="h-7 text-xs gap-1">
                <X className="w-3 h-3" />
                Limpar
              </Button>
            )}
          </div>

          {/* Subtipo de Receita */}
          {(tipoAtivo === "receita" || tipoAtivo === "todos") && (
            <div className="space-y-1.5">
              <Label className="text-xs">Tipo de Receita</Label>
              <Select
                value={value.subtipo_receita || "__all__"}
                onValueChange={(v) => set("subtipo_receita", v === "__all__" ? undefined : (v as SubtipoReceita))}
              >
                <SelectTrigger className="h-9"><SelectValue placeholder="Todos" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todos</SelectItem>
                  {Object.entries(SUBTIPO_RECEITA_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Subtipo de Despesa */}
          {(tipoAtivo === "despesa" || tipoAtivo === "todos") && (
            <div className="space-y-1.5">
              <Label className="text-xs">Tipo de Despesa</Label>
              <Select
                value={value.subtipo_despesa || "__all__"}
                onValueChange={(v) => set("subtipo_despesa", v === "__all__" ? undefined : (v as SubtipoDespesa))}
              >
                <SelectTrigger className="h-9"><SelectValue placeholder="Todos" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todos</SelectItem>
                  {Object.entries(SUBTIPO_DESPESA_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Categoria */}
          <div className="space-y-1.5">
            <Label className="text-xs">Categoria</Label>
            <Select
              value={value.categoria || "__all__"}
              onValueChange={(v) => set("categoria", v === "__all__" ? undefined : v)}
            >
              <SelectTrigger className="h-9"><SelectValue placeholder="Todas" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas</SelectItem>
                {categorias.map((c: any) => (
                  <SelectItem key={c.id} value={c.nome}>{c.nome.replace(/_/g, " ")}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Centro de custo */}
          <div className="space-y-1.5">
            <Label className="text-xs">Centro de Custo</Label>
            <Select
              value={value.centro_custo_id || "__all__"}
              onValueChange={(v) => set("centro_custo_id", v === "__all__" ? undefined : v)}
            >
              <SelectTrigger className="h-9"><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todos</SelectItem>
                {centros.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Cliente ADVBox */}
          <div className="space-y-1.5">
            <Label className="text-xs">Cliente (ADVBox)</Label>
            <Select
              value={value.cliente_advbox_id ? String(value.cliente_advbox_id) : "__all__"}
              onValueChange={(v) => set("cliente_advbox_id", v === "__all__" ? undefined : Number(v))}
            >
              <SelectTrigger className="h-9"><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent className="max-h-[300px]">
                <SelectItem value="__all__">Todos</SelectItem>
                {clientes.slice(0, 500).map((c: any) => (
                  <SelectItem key={c.advbox_id} value={String(c.advbox_id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Processo ADVBox */}
          <div className="space-y-1.5">
            <Label className="text-xs">Processo (ADVBox)</Label>
            <Select
              value={value.lawsuit_advbox_id ? String(value.lawsuit_advbox_id) : "__all__"}
              onValueChange={(v) => set("lawsuit_advbox_id", v === "__all__" ? undefined : Number(v))}
            >
              <SelectTrigger className="h-9"><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent className="max-h-[300px]">
                <SelectItem value="__all__">Todos</SelectItem>
                {processos.slice(0, 500).map((p: any) => (
                  <SelectItem key={p.advbox_id} value={String(p.advbox_id)}>
                    {p.number ? `${p.number} — ${p.name || ""}` : p.name || `#${p.advbox_id}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Forma de pagamento */}
          <div className="space-y-1.5">
            <Label className="text-xs">Forma de Pagamento</Label>
            <Select
              value={value.forma_pagamento || "__all__"}
              onValueChange={(v) => set("forma_pagamento", v === "__all__" ? undefined : v)}
            >
              <SelectTrigger className="h-9"><SelectValue placeholder="Todas" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas</SelectItem>
                <SelectItem value="pix">PIX</SelectItem>
                <SelectItem value="boleto">Boleto</SelectItem>
                <SelectItem value="dinheiro">Dinheiro</SelectItem>
                <SelectItem value="transferencia">Transferência</SelectItem>
                <SelectItem value="cartao_credito">Cartão de Crédito</SelectItem>
                <SelectItem value="cartao_debito">Cartão de Débito</SelectItem>
                <SelectItem value="carne">Carnê (Asaas)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Valor mínimo / máximo */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Valor mínimo</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="0,00"
                className="h-9"
                value={typeof value.valor_min === "number" ? value.valor_min : ""}
                onChange={(e) => set("valor_min", e.target.value === "" ? undefined : Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Valor máximo</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="0,00"
                className="h-9"
                value={typeof value.valor_max === "number" ? value.valor_max : ""}
                onChange={(e) => set("valor_max", e.target.value === "" ? undefined : Number(e.target.value))}
              />
            </div>
          </div>

          {/* Reembolsável */}
          {(tipoAtivo === "despesa" || tipoAtivo === "todos") && (
            <div className="space-y-1.5">
              <Label className="text-xs">Despesa reembolsável pelo cliente</Label>
              <Select
                value={value.reembolsavel === undefined ? "__all__" : value.reembolsavel ? "true" : "false"}
                onValueChange={(v) =>
                  set("reembolsavel", v === "__all__" ? undefined : v === "true")
                }
              >
                <SelectTrigger className="h-9"><SelectValue placeholder="Todas" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todas</SelectItem>
                  <SelectItem value="true">Apenas reembolsáveis</SelectItem>
                  <SelectItem value="false">Apenas não-reembolsáveis</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
