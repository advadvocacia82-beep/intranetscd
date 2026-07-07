import { Fragment, useState } from "react";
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { formatBRL } from "@/lib/currency-brl";
import { Download, Loader2, RefreshCw, AlertTriangle, FileSpreadsheet, Info, ChevronRight, ChevronDown, Eye, Trash2 } from "lucide-react";

import { toast } from "sonner";
import ManualHelpButton from "@/components/help/ManualHelpButton";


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
  status_probe?: string;
}

interface PlanilhaBucket {
  mes: string;
  count: number;
  total: number;
  origens: Record<string, number>;
}

interface AuditResult {
  audited_at: string;
  version: string;
  advbox_live_count: number;
  advbox_pages_fetched: number;
  advbox_total_fetched: number;
  advbox_fetch_ms: number;
  local_total: number;
  orphan_candidates: number;
  ghost_count: number;
  false_positive_count: number;
  ghosts: Ghost[];
  false_positives: Ghost[];
  planilha_imports: {
    total_count: number;
    by_month: PlanilhaBucket[];
  };
}

function toCsv(rows: Ghost[]): string {
  const header = ["id","txid","cliente","valor","tipo","status","data_vencimento","data_pagamento","categoria","descricao","origem","motivo","status_probe"];
  const esc = (v: any) => {
    const s = v == null ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header.join(";")];
  for (const g of rows) {
    lines.push([
      g.id, g.advbox_transaction_id ?? "", g.cliente_nome ?? "", g.valor, g.tipo, g.status,
      g.data_vencimento ?? "", g.data_pagamento ?? "", g.categoria ?? "", g.descricao ?? "",
      g.origem, g.motivo, g.status_probe ?? "",
    ].map(esc).join(";"));
  }
  return lines.join("\n");
}

function download(name: string, content: string) {
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface DupLogica {
  tipo: string;
  cliente_nome: string | null;
  valor: number;
  data_vencimento: string | null;
  descricao_key: string | null;
  qtd: number;
  ids: string[];
  advbox_ids: (string | null)[];
  valor_total: number;
}

export default function AuditoriaAdvbox() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [dups, setDups] = useState<DupLogica[]>([]);
  const [loadingDups, setLoadingDups] = useState(false);
  const [consolidating, setConsolidating] = useState<string | null>(null);
  const [consolidatingAll, setConsolidatingAll] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [clusterRows, setClusterRows] = useState<Record<string, any[]>>({});
  const [loadingCluster, setLoadingCluster] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [detailRow, setDetailRow] = useState<any | null>(null);

  async function consolidarTodos() {
    if (dups.length === 0) { toast.error("Nada para consolidar. Clique em Carregar primeiro."); return; }
    if (!confirm(`Consolidar TODOS os ${dups.length} clusters de duplicação? Mantém o mais antigo de cada e apaga os extras. Não dá pra desfazer.`)) return;
    setConsolidatingAll(true);
    let ok = 0, fail = 0, deleted = 0;
    for (const d of dups) {
      try {
        const { data, error } = await supabase.rpc("fin_consolidar_duplicacao" as any, { p_ids: d.ids });
        if (error) throw error;
        deleted += Number((data as any)?.deleted_count ?? 0);
        ok++;
      } catch (e) { fail++; }
    }
    await supabase.from("fin_audit_log").insert({ acao: "consolidar_todos_clusters", detalhes: { total_clusters: dups.length, ok, fail, deleted } } as any);
    toast.success(`Consolidação em lote: ${ok}/${dups.length} clusters, ${deleted} linhas apagadas${fail ? ` — ${fail} falha(s)` : ""}`);
    setConsolidatingAll(false);
    loadDups();
  }

  async function loadDups() {
    setLoadingDups(true);
    try {
      const { data, error } = await supabase.from("v_fin_duplicacoes_logicas" as any).select("*").order("qtd", { ascending: false }).limit(200);
      if (error) throw error;
      setDups((data ?? []) as any);
    } catch (e: any) { toast.error(`Falha ao carregar duplicações: ${e.message}`); }
    finally { setLoadingDups(false); }
  }

  async function toggleExpand(key: string, ids: string[]) {
    const next = !expanded[key];
    setExpanded((p) => ({ ...p, [key]: next }));
    if (next && !clusterRows[key]) {
      setLoadingCluster(key);
      try {
        const { data, error } = await supabase.from("fin_lancamentos").select("*").in("id", ids).order("created_at", { ascending: true });
        if (error) throw error;
        setClusterRows((p) => ({ ...p, [key]: (data ?? []) as any[] }));
      } catch (e: any) { toast.error(`Falha ao carregar itens: ${e.message}`); }
      finally { setLoadingCluster(null); }
    }
  }

  async function excluirLinha(row: any, key: string) {
    if (!confirm(`Vai apagar o lançamento ${row.id.slice(0, 8)} (${row.cliente_nome ?? "—"} · ${formatBRL(Number(row.valor))}). Não dá pra desfazer. Confirma?`)) return;
    setDeletingId(row.id);
    try {
      const { error } = await supabase.from("fin_lancamentos").delete().eq("id", row.id);
      if (error) throw error;
      await supabase.from("fin_audit_log").insert({ acao: "delete_lancamento_manual", detalhes: { id: row.id, motivo: "dedup manual", cluster_key: key } } as any);
      toast.success("Lançamento apagado.");
      setClusterRows((p) => ({ ...p, [key]: (p[key] ?? []).filter((r) => r.id !== row.id) }));
      loadDups();
    } catch (e: any) { toast.error(`Falha: ${e.message}`); }
    finally { setDeletingId(null); }
  }

  async function consolidar(ids: string[], key: string) {
    if (!confirm(`Manter o mais antigo e apagar ${ids.length - 1} duplicata(s)?`)) return;
    setConsolidating(key);
    try {
      const { data, error } = await supabase.rpc("fin_consolidar_duplicacao" as any, { p_ids: ids });
      if (error) throw error;
      await supabase.from("fin_audit_log").insert({ acao: "consolidar_cluster_manual", detalhes: { ids, motivo: "consolidar cluster" } } as any);
      toast.success(`Consolidado: ${(data as any)?.deleted_count ?? 0} apagado(s)`);
      loadDups();
    } catch (e: any) { toast.error(`Falha: ${e.message}`); }
    finally { setConsolidating(null); }
  }


  async function runAudit() {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("audit-advbox-ghosts");
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setResult(data as AuditResult);
      toast.success(`${(data as AuditResult).ghost_count} fantasma(s) real(is) — ${(data as AuditResult).false_positive_count} falso(s) positivo(s)`);
    } catch (e: any) {
      toast.error(`Falha na auditoria: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <AlertTriangle className="h-7 w-7 text-amber-500" />
            Auditoria ADVBox — Lançamentos Fantasmas
          </h1>
          <p className="text-muted-foreground mt-1 max-w-3xl">
            Compara lançamentos locais com <code>origem='advbox'</code> e <code>transaction_id</code> preenchido
            contra a API ADVBox. Cada candidato órfão recebe <strong>probe individual</strong> por txid
            antes de ser declarado fantasma — evita falso positivo por bug de paginação.
            Imports de planilha são listados separadamente.
          </p>
        </div>
        <div className="flex gap-2">
          <ManualHelpButton section="fin-auditoria" />
          <Button onClick={runAudit} disabled={loading}>
            {loading ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin" />Auditando...</>) : (<><RefreshCw className="h-4 w-4 mr-2" /> Rodar auditoria</>)}
          </Button>

          {result && result.ghost_count > 0 && (
            <Button variant="outline" onClick={() => download(`fantasmas-${new Date().toISOString().slice(0,10)}.csv`, toCsv(result.ghosts))}>
              <Download className="h-4 w-4 mr-2" /> CSV fantasmas
            </Button>
          )}
        </div>
      </div>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Recomendação arquitetural</AlertTitle>
        <AlertDescription className="text-sm">
          ADVBox não envia webhook de DELETE para a intranet, então existe um drift natural
          (~1% ao mês) entre os dois sistemas. Para zerar isso de vez, recomenda-se uma das duas
          abordagens: <strong>(1)</strong> solicitar à ADVBox o cadastro de webhook
          <code> transaction.deleted</code> apontando para a edge function de sync, ou
          <strong> (2)</strong> agendar um poll diário desta auditoria via <code>pg_cron</code> que
          marque automaticamente como cancelado todo registro local cujo txid retorne 404 no probe.
        </AlertDescription>
      </Alert>

      {result && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Vivos na ADVBox</CardTitle></CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{result.advbox_live_count}</div>
                <div className="text-xs text-muted-foreground">{result.advbox_pages_fetched} páginas · {(result.advbox_fetch_ms/1000).toFixed(1)}s</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Locais (origem ADVBox)</CardTitle></CardHeader>
              <CardContent><div className="text-3xl font-bold">{result.local_total}</div></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Órfãos candidatos</CardTitle></CardHeader>
              <CardContent><div className="text-3xl font-bold">{result.orphan_candidates}</div></CardContent>
            </Card>
            <Card className="border-amber-500/40">
              <CardHeader className="pb-2"><CardTitle className="text-sm text-amber-600">Fantasmas reais</CardTitle></CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-amber-600">{result.ghost_count}</div>
                <div className="text-xs text-muted-foreground">confirmados via probe 404</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Falsos positivos</CardTitle></CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{result.false_positive_count}</div>
                <div className="text-xs text-muted-foreground">bug paginação ou probe erro</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Fantasmas confirmados ({result.ghost_count} de {result.local_total})</CardTitle>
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
                        <TableHead>Probe</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.ghosts.map((g) => (
                        <TableRow key={g.id}>
                          <TableCell className="font-medium">
                            {g.cliente_nome ?? "—"}
                            {g.descricao && (
                              <div className="text-xs text-muted-foreground truncate max-w-[300px]">{g.descricao}</div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono">{formatBRL(Number(g.valor))}</TableCell>
                          <TableCell><Badge variant={g.tipo === "receita" ? "default" : "secondary"}>{g.tipo}</Badge></TableCell>
                          <TableCell className="text-xs">{g.data_pagamento ?? g.data_vencimento ?? "—"}</TableCell>
                          <TableCell className="font-mono text-xs">{g.advbox_transaction_id ?? "—"}</TableCell>
                          <TableCell><Badge variant="destructive">{g.status_probe ?? "404"}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {result.false_positives.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Falsos positivos ({result.false_positives.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-auto max-h-[300px]">
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead>Cliente</TableHead><TableHead>Valor</TableHead>
                      <TableHead>TxID</TableHead><TableHead>Motivo</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {result.false_positives.map((g) => (
                        <TableRow key={g.id}>
                          <TableCell>{g.cliente_nome ?? "—"}</TableCell>
                          <TableCell className="font-mono">{formatBRL(Number(g.valor))}</TableCell>
                          <TableCell className="font-mono text-xs">{g.advbox_transaction_id}</TableCell>
                          <TableCell><Badge variant="outline">{g.motivo} · {g.status_probe}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5" />
                Imports manuais (planilha) — {result.planilha_imports.total_count} registros
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                <strong>Não são fantasmas.</strong> São lançamentos importados de planilhas Excel
                pela Suzane que nunca tiveram correspondência na ADVBox por design.
                Listados agrupados por mês para revisão separada se desejado.
              </p>
            </CardHeader>
            <CardContent>
              {result.planilha_imports.by_month.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">Nenhum import de planilha.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Mês</TableHead>
                    <TableHead className="text-right">Qtd</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Origens</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {result.planilha_imports.by_month.map((b) => (
                      <TableRow key={b.mes}>
                        <TableCell className="font-medium">{b.mes}</TableCell>
                        <TableCell className="text-right">{b.count}</TableCell>
                        <TableCell className="text-right font-mono">{formatBRL(b.total)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {Object.entries(b.origens).map(([k, v]) => `${k} (${v})`).join(" · ")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Duplicações lógicas ({dups.length} cluster{dups.length !== 1 ? "s" : ""})</CardTitle>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={loadDups} disabled={loadingDups}>
              {loadingDups ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}
              Carregar
            </Button>
            <Button size="sm" variant="destructive" onClick={consolidarTodos} disabled={consolidatingAll || dups.length === 0}>
              {consolidatingAll ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Trash2 className="h-4 w-4 mr-1" />}
              Consolidar TODOS ({dups.length})
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground mb-2">
            Agrupamento por (tipo, cliente, valor, vencimento, descrição). Aceita <code>advbox_transaction_id</code> diferentes
            — trata duplicação criada humanamente no próprio ADVBox. "Consolidar" mantém o mais antigo e apaga os extras.
          </p>
          {dups.length === 0 ? (
            <p className="text-muted-foreground text-center py-4">Clique em Carregar para verificar.</p>
          ) : (
            <div className="overflow-auto max-h-[600px]">
              <Table>
                <TableHeader><TableRow>
                  <TableHead className="w-8"></TableHead>
                  <TableHead>Cliente</TableHead><TableHead>Valor</TableHead><TableHead>Vencimento</TableHead>
                  <TableHead>Descrição</TableHead><TableHead>Qtd</TableHead><TableHead>Ação</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {dups.map((d) => {
                    const key = d.ids.join(",");
                    const isOpen = !!expanded[key];
                    const rows = clusterRows[key] ?? [];
                    return (
                      <Fragment key={key}>
                        <TableRow className="cursor-pointer" onClick={() => toggleExpand(key, d.ids)}>

                          <TableCell>
                            {loadingCluster === key
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </TableCell>
                          <TableCell className="font-medium">{d.cliente_nome ?? "—"}</TableCell>
                          <TableCell className="font-mono">{formatBRL(Number(d.valor))}</TableCell>
                          <TableCell className="text-xs">{d.data_vencimento ?? "—"}</TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[280px] truncate">{d.descricao_key ?? "—"}</TableCell>
                          <TableCell><Badge variant="destructive">{d.qtd}x</Badge></TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Button size="sm" variant="outline" disabled={consolidating === key} onClick={() => consolidar(d.ids, key)}>
                              {consolidating === key ? <Loader2 className="h-3 w-3 animate-spin" /> : "Consolidar"}
                            </Button>
                          </TableCell>
                        </TableRow>
                        {isOpen && rows.map((r) => (
                          <TableRow key={r.id} className="bg-muted/30">
                            <TableCell></TableCell>
                            <TableCell colSpan={5} className="text-xs">
                              <div className="flex flex-wrap items-center gap-3">
                                <span className="font-mono">{r.id.slice(0, 8)}</span>
                                <Badge variant="outline">{r.origem}</Badge>
                                <Badge variant="outline">{r.status}</Badge>
                                <span className="text-muted-foreground">criado: {new Date(r.created_at).toLocaleString("pt-BR")}</span>
                                {r.advbox_transaction_id && <span className="text-muted-foreground">tx: {r.advbox_transaction_id}</span>}
                                {r.asaas_charge_id && <span className="text-muted-foreground">asaas: {r.asaas_charge_id}</span>}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1 justify-end">
                                <Button size="sm" variant="ghost" title="Ver detalhes" onClick={() => setDetailRow(r)}>
                                  <Eye className="h-3 w-3" />
                                </Button>
                                <Button size="sm" variant="ghost" className="text-destructive" title="Excluir esta"
                                  disabled={deletingId === r.id} onClick={() => excluirLinha(r, key)}>
                                  {deletingId === r.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </Fragment>

                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!detailRow} onOpenChange={(o) => !o && setDetailRow(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Detalhes do lançamento</DialogTitle></DialogHeader>
          <pre className="text-xs bg-muted p-3 rounded overflow-auto max-h-[500px]">{JSON.stringify(detailRow, null, 2)}</pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}

