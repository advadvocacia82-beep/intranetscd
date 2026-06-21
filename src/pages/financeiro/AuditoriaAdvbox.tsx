import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL } from "@/lib/currency-brl";
import { Download, Loader2, RefreshCw, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

interface Ghost {
  id: string;
  advbox_transaction_id: string | null;
  cliente_nome: string | null;
  valor: number;
  tipo: string;
  status: string;
  data_vencimento: string | null;
  data_pagamento: string | null;
  descricao: string | null;
  categoria: string | null;
  origem: string;
  motivo: string;
}

interface AuditResult {
  audited_at: string;
  advbox_live_count: number;
  advbox_fetch_ms: number;
  local_total: number;
  local_sem_txid: number;
  ghost_count: number;
  ghosts: Ghost[];
}

function toCsv(rows: Ghost[]): string {
  const header = [
    "id",
    "txid",
    "cliente",
    "valor",
    "tipo",
    "status",
    "data_vencimento",
    "data_pagamento",
    "categoria",
    "descricao",
    "origem",
    "motivo",
  ];
  const esc = (v: any) => {
    const s = v == null ? "" : String(v);
    if (s.includes(";") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [header.join(";")];
  for (const g of rows) {
    lines.push(
      [
        g.id,
        g.advbox_transaction_id ?? "",
        g.cliente_nome ?? "",
        g.valor,
        g.tipo,
        g.status,
        g.data_vencimento ?? "",
        g.data_pagamento ?? "",
        g.categoria ?? "",
        g.descricao ?? "",
        g.origem,
        g.motivo,
      ]
        .map(esc)
        .join(";"),
    );
  }
  return lines.join("\n");
}

export default function AuditoriaAdvbox() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AuditResult | null>(null);

  async function runAudit() {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("audit-advbox-ghosts");
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setResult(data as AuditResult);
      toast.success(`${(data as AuditResult).ghost_count} fantasma(s) identificado(s)`);
    } catch (e: any) {
      toast.error(`Falha na auditoria: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }

  function downloadCsv() {
    if (!result) return;
    const csv = toCsv(result.ghosts);
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auditoria-advbox-fantasmas-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <AlertTriangle className="h-7 w-7 text-amber-500" />
            Auditoria ADVBox — Lançamentos Fantasmas
          </h1>
          <p className="text-muted-foreground mt-1">
            Compara <code>fin_lancamentos</code> (origem ADVBox) com a API ADVBox via diff de{" "}
            <code>transaction_id</code>. Lança o flag <strong>fantasma</strong> em registros
            locais sem correspondência viva na API. Não deleta nada.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={runAudit} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Auditando...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4 mr-2" /> Rodar auditoria
              </>
            )}
          </Button>
          {result && result.ghost_count > 0 && (
            <Button variant="outline" onClick={downloadCsv}>
              <Download className="h-4 w-4 mr-2" /> Exportar CSV
            </Button>
          )}
        </div>
      </div>

      {result && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Vivos na ADVBox</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{result.advbox_live_count}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">
                  Locais (origem ADVBox)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{result.local_total}</div>
              </CardContent>
            </Card>
            <Card className="border-amber-500/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-amber-600">Fantasmas</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-amber-600">{result.ghost_count}</div>
                <div className="text-xs text-muted-foreground">
                  {result.local_sem_txid} sem txid · {result.ghost_count - result.local_sem_txid}{" "}
                  txid órfão
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Tempo API</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">
                  {(result.advbox_fetch_ms / 1000).toFixed(1)}s
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                Fantasmas ({result.ghost_count} de {result.local_total})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {result.ghosts.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  Nenhum fantasma — todos os lançamentos locais batem com a ADVBox 🎉
                </p>
              ) : (
                <div className="overflow-auto max-h-[600px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Data</TableHead>
                        <TableHead>TxID</TableHead>
                        <TableHead>Motivo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.ghosts.map((g) => (
                        <TableRow key={g.id}>
                          <TableCell className="font-medium">
                            {g.cliente_nome ?? "—"}
                            {g.descricao && (
                              <div className="text-xs text-muted-foreground truncate max-w-[300px]">
                                {g.descricao}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono">{formatBRL(Number(g.valor))}</TableCell>
                          <TableCell>
                            <Badge
                              variant={g.tipo === "receita" ? "default" : "secondary"}
                            >
                              {g.tipo}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            {g.data_pagamento ?? g.data_vencimento ?? "—"}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {g.advbox_transaction_id ?? "—"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="destructive">{g.motivo}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
