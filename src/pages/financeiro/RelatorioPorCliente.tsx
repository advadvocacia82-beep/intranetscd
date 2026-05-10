// Relatório financeiro por cliente: quanto faturei vs quanto gastei (reembolsos
// + despesas processuais marcadas com cliente). ROI por cliente.

import { useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import PageGuide from "@/components/help/PageGuide";
import { HELP_CONTENT } from "@/components/help/helpContent";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Users, TrendingUp, ArrowDownUp } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useFinLancamentos } from "@/hooks/useFinanceiroLocal";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";
import { format } from "date-fns";

function formatBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

interface ClienteRow {
  cliente: string;
  cliente_advbox_id?: number | null;
  receita: number;
  despesa: number;
  reembolsavel_pendente: number;
  qtd_lancamentos: number;
  ultimo_lancamento: string;
}

type SortKey = "cliente" | "receita" | "despesa" | "saldo" | "qtd";

export default function RelatorioPorCliente() {
  const [period, setPeriod] = useState<PeriodType>("6_meses");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [busca, setBusca] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("receita");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const range = useMemo(() => getPeriodRange(period, customRange), [period, customRange]);
  const { data: rows = [], isLoading } = useFinLancamentos({
    start: format(range.start, "yyyy-MM-dd"),
    end: format(range.end, "yyyy-MM-dd"),
  });

  const clientes: ClienteRow[] = useMemo(() => {
    const map = new Map<string, ClienteRow>();
    for (const l of rows) {
      const key = (l.cliente_nome || "—").toUpperCase().trim();
      if (key === "—" || key === "") continue;
      let cur = map.get(key);
      if (!cur) {
        cur = {
          cliente: key,
          cliente_advbox_id: l.cliente_advbox_id,
          receita: 0,
          despesa: 0,
          reembolsavel_pendente: 0,
          qtd_lancamentos: 0,
          ultimo_lancamento: l.data_vencimento || l.data_pagamento || "",
        };
        map.set(key, cur);
      }
      const v = Number(l.valor || 0);
      if (l.tipo === "receita" && l.status !== "cancelado") cur.receita += v;
      if (l.tipo === "despesa" && l.status !== "cancelado") {
        cur.despesa += v;
        if (l.reembolsavel && !l.reembolsado_em) cur.reembolsavel_pendente += v;
      }
      cur.qtd_lancamentos++;
      const d = l.data_pagamento || l.data_vencimento || "";
      if (d > cur.ultimo_lancamento) cur.ultimo_lancamento = d;
    }
    return Array.from(map.values());
  }, [rows]);

  const filtered = useMemo(() => {
    let list = clientes;
    if (busca.trim()) {
      const q = busca.toLowerCase();
      list = list.filter((c) => c.cliente.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      switch (sortKey) {
        case "cliente": return a.cliente.localeCompare(b.cliente) * dir;
        case "receita": return (a.receita - b.receita) * dir;
        case "despesa": return (a.despesa - b.despesa) * dir;
        case "saldo": return ((a.receita - a.despesa) - (b.receita - b.despesa)) * dir;
        case "qtd": return (a.qtd_lancamentos - b.qtd_lancamentos) * dir;
      }
    });
  }, [clientes, busca, sortKey, sortDir]);

  const totalReceitas = clientes.reduce((s, c) => s + c.receita, 0);
  const totalDespesas = clientes.reduce((s, c) => s + c.despesa, 0);
  const totalReembPendente = clientes.reduce((s, c) => s + c.reembolsavel_pendente, 0);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("desc"); }
  }

  return (
    <ModulePage
      title="Relatório por Cliente"
      description="ROI financeiro por cliente: receitas, despesas reembolsáveis e saldo líquido"
      icon={Users}
    >
      <PageGuide id="/financeiro/relatorio-clientes" entry={HELP_CONTENT["/financeiro/relatorio-clientes"]} />
      <div className="space-y-4">
        <FinancePeriodFilter
          period={period}
          onPeriodChange={setPeriod}
          customRange={customRange}
          onCustomRangeChange={setCustomRange}
        />

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-3">
              <div className="text-xs text-muted-foreground">Clientes ativos</div>
              <div className="text-xl font-bold">{clientes.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="text-xs text-emerald-700 dark:text-emerald-400">Total receitas</div>
              <div className="text-base font-semibold text-emerald-700 dark:text-emerald-400">{formatBRL(totalReceitas)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="text-xs text-rose-700 dark:text-rose-400">Despesas atribuídas</div>
              <div className="text-base font-semibold text-rose-700 dark:text-rose-400">{formatBRL(totalDespesas)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="text-xs text-amber-700 dark:text-amber-400">Reembolso pendente</div>
              <div className="text-base font-semibold text-amber-700 dark:text-amber-400">{formatBRL(totalReembPendente)}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="p-3">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Buscar cliente..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6 text-center text-sm text-muted-foreground">Carregando…</div>
            ) : filtered.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">Nenhum cliente encontrado no período</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="cursor-pointer" onClick={() => toggleSort("cliente")}>
                      Cliente <ArrowDownUp className="inline w-3 h-3 opacity-50" />
                    </TableHead>
                    <TableHead className="text-right cursor-pointer" onClick={() => toggleSort("receita")}>
                      Receitas <ArrowDownUp className="inline w-3 h-3 opacity-50" />
                    </TableHead>
                    <TableHead className="text-right cursor-pointer" onClick={() => toggleSort("despesa")}>
                      Despesas <ArrowDownUp className="inline w-3 h-3 opacity-50" />
                    </TableHead>
                    <TableHead className="text-right">Reemb. pendente</TableHead>
                    <TableHead className="text-right cursor-pointer" onClick={() => toggleSort("saldo")}>
                      Saldo Líquido <ArrowDownUp className="inline w-3 h-3 opacity-50" />
                    </TableHead>
                    <TableHead className="text-right cursor-pointer" onClick={() => toggleSort("qtd")}>
                      Qtd <ArrowDownUp className="inline w-3 h-3 opacity-50" />
                    </TableHead>
                    <TableHead>Vínculo ADVBox</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.slice(0, 200).map((c) => {
                    const saldo = c.receita - c.despesa;
                    return (
                      <TableRow key={c.cliente}>
                        <TableCell className="font-medium">{c.cliente}</TableCell>
                        <TableCell className="text-right text-emerald-600 dark:text-emerald-400">
                          {formatBRL(c.receita)}
                        </TableCell>
                        <TableCell className="text-right text-rose-600 dark:text-rose-400">
                          {formatBRL(c.despesa)}
                        </TableCell>
                        <TableCell className="text-right text-amber-600 dark:text-amber-400">
                          {c.reembolsavel_pendente > 0 ? formatBRL(c.reembolsavel_pendente) : "—"}
                        </TableCell>
                        <TableCell className={`text-right font-semibold ${saldo >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                          {formatBRL(saldo)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">{c.qtd_lancamentos}</TableCell>
                        <TableCell>
                          {c.cliente_advbox_id ? (
                            <Badge variant="default" className="text-[10px]">ADVBox #{c.cliente_advbox_id}</Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px]">Texto livre</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
