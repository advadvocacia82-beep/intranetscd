import { DollarSign, Search, XCircle, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";
import { KPICard } from "@/components/advbox/KPICard";
import { EmptyState } from "@/components/advbox/EmptyState";
import { TableSkeleton, KPISkeleton } from "@/components/advbox/AdvboxSkeletons";
import { usePersistedFilters } from "@/hooks/usePersistedFilters";

const exportColumns: ExportColumn[] = [
  { key: "tipo", label: "Tipo", format: (v) => v === "receita" ? "Receita" : "Despesa" },
  { key: "descricao", label: "Descrição" },
  { key: "categoria", label: "Categoria" },
  { key: "cliente_nome", label: "Cliente" },
  { key: "data_vencimento", label: "Vencimento" },
  { key: "data_pagamento", label: "Pagamento" },
  { key: "status", label: "Status" },
  { key: "valor", label: "Valor", format: (v) => `R$ ${(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` },
];

const PAGE_SIZE = 50;

export default function AdvboxTransacoes() {
  const { filters, setFilters } = usePersistedFilters("advbox-transacoes", {
    categoria: "",
    cliente: "",
    descricao: "",
    dateStart: "",
    dateEnd: "",
    page: 0,
  });

  const query = useQuery({
    queryKey: ["fin_lancamentos_advbox", filters],
    queryFn: async () => {
      let q = supabase
        .from("fin_lancamentos")
        .select("*", { count: "exact" })
        .eq("origem", "advbox");
      if (filters.categoria.trim()) q = q.ilike("categoria", `%${filters.categoria.trim()}%`);
      if (filters.cliente.trim()) q = q.ilike("cliente_nome", `%${filters.cliente.trim()}%`);
      if (filters.descricao.trim()) q = q.ilike("descricao", `%${filters.descricao.trim()}%`);
      if (filters.dateStart) q = q.gte("data_vencimento", filters.dateStart);
      if (filters.dateEnd) q = q.lte("data_vencimento", filters.dateEnd);
      q = q.order("data_vencimento", { ascending: false }).range(filters.page * PAGE_SIZE, filters.page * PAGE_SIZE + PAGE_SIZE - 1);
      const { data, error, count } = await q;
      if (error) throw error;
      return { data: data ?? [], total: count ?? 0 };
    },
    staleTime: 1000 * 60 * 5,
  });

  const transactions: any[] = query.data?.data ?? [];
  const totalCount = query.data?.total ?? 0;

  const totals = transactions.reduce(
    (acc, t) => {
      const v = Number(t.valor || 0);
      if (t.tipo === "receita") acc.in += v;
      else acc.out += v;
      return acc;
    },
    { in: 0, out: 0 }
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <DollarSign className="w-7 h-7 text-primary" />
            Transações Financeiras
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5 ml-2">via ADVBox</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Lançamentos sincronizados do ADVBox · 50/pág.</p>
        </div>
        <ExportButtons data={transactions} columns={exportColumns} filename="transacoes-advbox" title="Transações Financeiras ADVBOX" />
      </div>

      {query.isLoading && !query.data ? (
        <KPISkeleton count={3} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KPICard label="Receitas (página)" value={`R$ ${totals.in.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`} icon={<TrendingUp className="w-4 h-4 text-emerald-500" />} />
          <KPICard label="Despesas (página)" value={`R$ ${totals.out.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`} icon={<TrendingDown className="w-4 h-4 text-red-500" />} />
          <KPICard label="Total Lançamentos" value={totalCount.toLocaleString("pt-BR")} icon={<Wallet className="w-4 h-4 text-muted-foreground" />} />
        </div>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <Input className="w-44" placeholder="Categoria" value={filters.categoria} onChange={(e) => setFilters({ categoria: e.target.value, page: 0 })} />
            <Input className="w-40" placeholder="Cliente" value={filters.cliente} onChange={(e) => setFilters({ cliente: e.target.value, page: 0 })} />
            <Input className="w-44" placeholder="Descrição" value={filters.descricao} onChange={(e) => setFilters({ descricao: e.target.value, page: 0 })} />
            <Input className="w-36" type="date" value={filters.dateStart} onChange={(e) => setFilters({ dateStart: e.target.value, page: 0 })} />
            <Input className="w-36" type="date" value={filters.dateEnd} onChange={(e) => setFilters({ dateEnd: e.target.value, page: 0 })} />
            <Button onClick={() => query.refetch()}><Search className="w-4 h-4 mr-2" />Atualizar</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {query.isLoading ? (
            <div className="p-4"><TableSkeleton rows={8} cols={8} /></div>
          ) : query.error ? (
            <EmptyState icon={XCircle} title="Erro ao carregar transações" subtitle={(query.error as Error).message} onRetry={() => query.refetch()} />
          ) : transactions.length === 0 ? (
            <EmptyState
              icon={DollarSign}
              title="Nenhuma transação encontrada"
              subtitle="Sincronize o financeiro em Financeiro → Sincronizar ADVBox e ajuste seus filtros."
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Pagamento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell>
                        <Badge variant={t.tipo === "receita" ? "default" : "destructive"} className="text-[10px]">
                          {t.tipo === "receita" ? "Receita" : "Despesa"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{t.descricao || "—"}</TableCell>
                      <TableCell className="text-xs">{t.categoria || "—"}</TableCell>
                      <TableCell className="text-xs">{t.cliente_nome || "—"}</TableCell>
                      <TableCell className="text-xs tabular-nums">{t.data_vencimento || "—"}</TableCell>
                      <TableCell className="text-xs tabular-nums">{t.data_pagamento || "—"}</TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{t.status || "—"}</Badge></TableCell>
                      <TableCell className={`text-right font-mono text-sm tabular-nums ${t.tipo === "receita" ? "text-emerald-600" : "text-red-500"}`}>
                        R$ {Number(t.valor || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Página {filters.page + 1} · {transactions.length} de {totalCount.toLocaleString("pt-BR")}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={filters.page === 0} onClick={() => setFilters({ page: Math.max(0, filters.page - 1) })}>Anterior</Button>
                  <Button size="sm" variant="outline" disabled={(filters.page + 1) * PAGE_SIZE >= totalCount} onClick={() => setFilters({ page: filters.page + 1 })}>Próximo</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
