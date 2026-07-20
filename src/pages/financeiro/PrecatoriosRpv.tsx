// Precatórios, RPVs e Alvarás — 3 abas independentes com dados isolados via tipo_recebimento.
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Landmark, FileText, FileSpreadsheet, Search } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import ModulePage from "@/components/layout/ModulePage";

const BRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (s?: string | null) => {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
};

type Tipo = "PRECATORIO" | "RPV" | "ALVARA";
type TabKey = "precatorios" | "rpv" | "alvaras";

const TAB_TO_TIPO: Record<TabKey, Tipo> = {
  precatorios: "PRECATORIO",
  rpv: "RPV",
  alvaras: "ALVARA",
};

const STATUS_RECEBIDOS = new Set(["recebido", "pago", "received", "confirmed"]);

const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  recebido: "default",
  pago: "default",
  pendente: "secondary",
  cancelado: "destructive",
};

interface Row {
  id: string;
  cliente_nome: string | null;
  descricao: string | null;
  categoria: string | null;
  valor: number;
  data_vencimento: string | null;
  data_pagamento: string | null;
  status: string;
  processo_numero?: string | null;
  responsavel?: string | null;
  origem?: string | null;
  tipo_recebimento: Tipo;
}

function useDataPorTipo(tipo: Tipo) {
  return useQuery({
    queryKey: ["fin-precat-rpv-alvara", tipo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fin_lancamentos")
        .select("id, cliente_nome, descricao, categoria, valor, data_vencimento, data_pagamento, status, tipo_recebimento")
        .eq("tipo", "receita")
        .eq("tipo_recebimento", tipo as any)
        .order("data_vencimento", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return (data ?? []) as Row[];
    },
    staleTime: 5 * 60 * 1000,
  });
}

function TabPanel({ tipo, label }: { tipo: Tipo; label: string }) {
  const { data = [], isLoading } = useDataPorTipo(tipo);
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState<string>("todos");

  const statusOptions = useMemo(() => {
    const set = new Set<string>();
    data.forEach((r) => r.status && set.add(r.status));
    return Array.from(set).sort();
  }, [data]);

  const rows = useMemo(() => {
    let list = data;
    if (status !== "todos") list = list.filter((r) => r.status === status);
    if (busca.trim()) {
      const q = busca.toLowerCase();
      list = list.filter(
        (r) =>
          (r.cliente_nome || "").toLowerCase().includes(q) ||
          (r.descricao || "").toLowerCase().includes(q),
      );
    }
    return list;
  }, [data, status, busca]);

  const kpis = useMemo(() => {
    const bruto = rows.reduce((s, r) => s + Number(r.valor || 0), 0);
    const recebido = rows
      .filter((r) => STATUS_RECEBIDOS.has((r.status || "").toLowerCase()) || r.data_pagamento)
      .reduce((s, r) => s + Number(r.valor || 0), 0);
    const pendente = bruto - recebido;
    return { qtd: rows.length, bruto, recebido, pendente };
  }, [rows]);

  function exportarPDF() {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`${label} — Relatório`, 14, 15);
    doc.setFontSize(10);
    doc.text(
      `Qtd: ${kpis.qtd} · Bruto: ${BRL(kpis.bruto)} · Recebido: ${BRL(kpis.recebido)} · Pendente: ${BRL(kpis.pendente)}`,
      14,
      22,
    );
    autoTable(doc, {
      startY: 28,
      head: [["Cliente", "Descrição", "Valor", "Vencimento", "Pagamento", "Status"]],
      body: rows.map((r) => [
        r.cliente_nome ?? "—",
        (r.descricao ?? "").slice(0, 50),
        BRL(r.valor),
        fmtDate(r.data_vencimento),
        fmtDate(r.data_pagamento),
        r.status,
      ]),
      styles: { fontSize: 8 },
    });
    doc.save(`${label.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  function exportarExcel() {
    const ws = XLSX.utils.json_to_sheet(
      rows.map((r) => ({
        Cliente: r.cliente_nome ?? "",
        Descrição: r.descricao ?? "",
        Valor: Number(r.valor || 0),
        Vencimento: r.data_vencimento ?? "",
        Pagamento: r.data_pagamento ?? "",
        Status: r.status,
      })),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, label);
    XLSX.writeFile(wb, `${label.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  function exportarCSV() {
    const csv = [
      ["Cliente", "Descrição", "Valor", "Vencimento", "Pagamento", "Status"],
      ...rows.map((r) => [
        r.cliente_nome ?? "",
        (r.descricao ?? "").replace(/[",;\n]/g, " "),
        String(r.valor ?? 0),
        r.data_vencimento ?? "",
        r.data_pagamento ?? "",
        r.status,
      ]),
    ]
      .map((line) => line.map((c) => `"${c}"`).join(";"))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${label.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Quantidade</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{kpis.qtd}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Valor Bruto</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold">{BRL(kpis.bruto)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Recebido</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-emerald-600">{BRL(kpis.recebido)}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Pendente</CardTitle></CardHeader>
          <CardContent><div className="text-2xl font-bold text-amber-600">{BRL(kpis.pendente)}</div></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar cliente ou descrição…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              {statusOptions.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={exportarPDF} disabled={!rows.length}><FileText className="h-4 w-4 mr-1" /> PDF</Button>
          <Button variant="outline" size="sm" onClick={exportarExcel} disabled={!rows.length}><FileSpreadsheet className="h-4 w-4 mr-1" /> Excel</Button>
          <Button variant="outline" size="sm" onClick={exportarCSV} disabled={!rows.length}>CSV</Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-center text-muted-foreground py-6">Carregando…</p>
          ) : rows.length === 0 ? (
            <p className="text-center text-muted-foreground py-6">Nenhum {label.toLowerCase()} encontrado.</p>
          ) : (
            <div className="overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Pagamento</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => {
                    const st = (r.status || "").toLowerCase();
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.cliente_nome ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[320px]">{r.descricao ?? "—"}</TableCell>
                        <TableCell className="text-right font-mono">{BRL(r.valor)}</TableCell>
                        <TableCell>{fmtDate(r.data_vencimento)}</TableCell>
                        <TableCell>{fmtDate(r.data_pagamento)}</TableCell>
                        <TableCell><Badge variant={STATUS_VARIANT[st] ?? "outline"}>{r.status}</Badge></TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const LS_KEY = "fin.precatoriosRpv.ultimaAba";

export default function PrecatoriosRpv() {
  const [params, setParams] = useSearchParams();
  const initial = (params.get("tab") as TabKey | null) ?? (localStorage.getItem(LS_KEY) as TabKey | null) ?? "precatorios";
  const [tab, setTab] = useState<TabKey>(initial);

  useEffect(() => {
    localStorage.setItem(LS_KEY, tab);
    if (params.get("tab") !== tab) {
      const next = new URLSearchParams(params);
      next.set("tab", tab);
      setParams(next, { replace: true });
    }
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ModulePage title="Precatórios, RPV e Alvarás" description="Gestão separada por categoria de recebimento" icon={Landmark}>
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="space-y-4">
        <TabsList>
          <TabsTrigger value="precatorios">Precatórios</TabsTrigger>
          <TabsTrigger value="rpv">RPV</TabsTrigger>
          <TabsTrigger value="alvaras">Alvarás</TabsTrigger>
        </TabsList>
        <TabsContent value="precatorios"><TabPanel tipo={TAB_TO_TIPO.precatorios} label="Precatórios" /></TabsContent>
        <TabsContent value="rpv"><TabPanel tipo={TAB_TO_TIPO.rpv} label="RPV" /></TabsContent>
        <TabsContent value="alvaras"><TabPanel tipo={TAB_TO_TIPO.alvaras} label="Alvarás" /></TabsContent>
      </Tabs>
    </ModulePage>
  );
}
