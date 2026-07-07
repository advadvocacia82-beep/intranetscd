// Precatórios, RPVs e Alvarás a receber
// Lista lançamentos financeiros cuja categoria/descrição indica uma dessas origens.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

type Origem = "todos" | "precatorio" | "rpv" | "alvara";

function detectOrigem(r: { categoria?: string | null; descricao?: string | null }): "precatorio" | "rpv" | "alvara" | null {
  const s = `${r.categoria ?? ""} ${r.descricao ?? ""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/\bprecatorio/.test(s)) return "precatorio";
  if (/\brpv\b/.test(s)) return "rpv";
  if (/\balvara/.test(s)) return "alvara";
  return null;
}

export default function PrecatoriosRpv() {
  const [origem, setOrigem] = useState<Origem>("todos");
  const [busca, setBusca] = useState("");

  const { data = [], isLoading } = useQuery({
    queryKey: ["precat-rpv-alvara"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fin_lancamentos")
        .select("id, cliente_nome, descricao, categoria, valor, data_vencimento, data_pagamento, status")
        .eq("tipo", "receita")
        .or("categoria.ilike.%precat%,categoria.ilike.%rpv%,categoria.ilike.%alvar%,descricao.ilike.%precat%,descricao.ilike.%rpv%,descricao.ilike.%alvar%")
        .order("data_vencimento", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return (data ?? []).map((r: any) => ({ ...r, _origem: detectOrigem(r) })).filter((r) => r._origem);
    },
  });

  const rows = useMemo(() => {
    let list = data as any[];
    if (origem !== "todos") list = list.filter((r) => r._origem === origem);
    if (busca.trim()) {
      const q = busca.toLowerCase();
      list = list.filter((r) => (r.cliente_nome || "").toLowerCase().includes(q) || (r.descricao || "").toLowerCase().includes(q));
    }
    return list;
  }, [data, origem, busca]);

  const totais = useMemo(() => {
    const total = rows.reduce((s, r) => s + Number(r.valor || 0), 0);
    const receber = rows.filter((r) => !["recebido", "pago"].includes(r.status)).reduce((s, r) => s + Number(r.valor || 0), 0);
    return { total, receber, qtd: rows.length };
  }, [rows]);

  function exportarPDF() {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text("Precatórios, RPVs e Alvarás a Receber", 14, 15);
    doc.setFontSize(10);
    doc.text(`Total: ${BRL(totais.total)} · A receber: ${BRL(totais.receber)} · ${totais.qtd} lançamento(s)`, 14, 22);
    autoTable(doc, {
      startY: 28,
      head: [["Origem", "Cliente", "Descrição", "Valor", "Vencimento", "Status"]],
      body: rows.map((r) => [r._origem?.toUpperCase(), r.cliente_nome ?? "—", (r.descricao ?? "").slice(0, 40), BRL(r.valor), fmtDate(r.data_vencimento), r.status]),
      styles: { fontSize: 8 },
    });
    doc.save(`precatorios-rpv-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  function exportarExcel() {
    const ws = XLSX.utils.json_to_sheet(rows.map((r) => ({
      Origem: r._origem?.toUpperCase(), Cliente: r.cliente_nome ?? "", Descrição: r.descricao ?? "",
      Valor: Number(r.valor || 0), Vencimento: r.data_vencimento ?? "", Status: r.status,
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Precat-RPV-Alvara");
    XLSX.writeFile(wb, `precatorios-rpv-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <ModulePage title="Precatórios & RPV" description="Precatórios, RPVs e Alvarás a receber" icon={Landmark}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card><CardHeader><CardTitle className="text-sm text-muted-foreground">Total</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{BRL(totais.total)}</div></CardContent></Card>
          <Card><CardHeader><CardTitle className="text-sm text-muted-foreground">A receber</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold text-amber-600">{BRL(totais.receber)}</div></CardContent></Card>
          <Card><CardHeader><CardTitle className="text-sm text-muted-foreground">Lançamentos</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{totais.qtd}</div></CardContent></Card>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center gap-2 flex-wrap">
            <Select value={origem} onValueChange={(v) => setOrigem(v as Origem)}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="precatorio">Precatórios</SelectItem>
                <SelectItem value="rpv">RPVs</SelectItem>
                <SelectItem value="alvara">Alvarás</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Buscar cliente ou descrição…" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            <Button variant="outline" size="sm" onClick={exportarPDF} disabled={rows.length === 0}><FileText className="h-4 w-4 mr-1" /> PDF</Button>
            <Button variant="outline" size="sm" onClick={exportarExcel} disabled={rows.length === 0}><FileSpreadsheet className="h-4 w-4 mr-1" /> Excel</Button>
          </CardHeader>
          <CardContent>
            {isLoading ? <p className="text-center text-muted-foreground py-6">Carregando…</p> : rows.length === 0 ? (
              <p className="text-center text-muted-foreground py-6">Nenhum lançamento encontrado.</p>
            ) : (
              <div className="overflow-auto">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Origem</TableHead><TableHead>Cliente</TableHead><TableHead>Descrição</TableHead>
                    <TableHead className="text-right">Valor</TableHead><TableHead>Vencimento</TableHead><TableHead>Status</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell><Badge variant="outline">{r._origem?.toUpperCase()}</Badge></TableCell>
                        <TableCell className="font-medium">{r.cliente_nome ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[300px] truncate">{r.descricao ?? "—"}</TableCell>
                        <TableCell className="text-right font-mono">{BRL(r.valor)}</TableCell>
                        <TableCell>{fmtDate(r.data_vencimento)}</TableCell>
                        <TableCell><Badge variant={["recebido", "pago"].includes(r.status) ? "default" : "secondary"}>{r.status}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
