// Diagnóstico do Painel ADVBOX — exibe contagens reais, status RLS e checks por etapa.
// Renderizado dentro da aba "Sincronização".

import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw, CheckCircle2, AlertTriangle, XCircle, Stethoscope } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";

type Diag = {
  ok: boolean;
  generated_at: string;
  usuario: { user_id: string; email: string | null; is_admin: boolean; aprovado: boolean };
  periodo_mes_atual: { de: string; ate: string; lancamentos: number };
  tables: Record<string, { total: number | null; rls_visivel: number | null }>;
  lancamentos_por_origem: Record<string, number>;
  receitas_despesas: { receitas: number; despesas: number };
  ultimas_sincronizacoes: Record<string, string | null>;
  ultimo_erro_advbox: string | null;
  checks: { key: string; label: string; ok: boolean; value: number; warn?: string }[];
};

function fmtDate(s: string | null) {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleString("pt-BR");
}

export default function DiagnosticoPanel() {
  const q = useQuery<Diag>({
    queryKey: ["painel-advbox-diagnostico"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("painel-advbox-diagnostico");
      if (error) throw error;
      return data as Diag;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  return (
    <Card className="border-primary/30">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Stethoscope size={16} className="text-primary" />
          Diagnóstico do Painel ADVBOX
        </CardTitle>
        <Button size="sm" variant="outline" onClick={() => q.refetch()} disabled={q.isFetching} className="gap-2">
          {q.isFetching ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          Atualizar
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {q.isLoading && <p className="text-sm text-muted-foreground">Carregando diagnóstico…</p>}
        {q.error && (
          <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            Erro ao consultar diagnóstico: {(q.error as Error).message}
          </div>
        )}
        {q.data && (
          <>
            {/* Usuário */}
            <div className="rounded-md border bg-muted/30 p-3 text-xs">
              <div><span className="text-muted-foreground">Usuário:</span> {q.data.usuario.email ?? q.data.usuario.user_id}</div>
              <div className="flex gap-2 mt-1">
                {q.data.usuario.is_admin
                  ? <Badge variant="default">admin</Badge>
                  : <Badge variant="outline">não-admin</Badge>}
                {q.data.usuario.aprovado
                  ? <Badge variant="secondary">aprovado</Badge>
                  : <Badge variant="destructive">não aprovado</Badge>}
              </div>
            </div>

            {/* Checks por etapa */}
            <div>
              <h4 className="mb-2 text-sm font-semibold">Checks por etapa</h4>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {q.data.checks.map((c) => (
                  <div key={c.key} className="flex items-start gap-2 rounded-md border p-2 text-sm">
                    {c.ok
                      ? <CheckCircle2 size={16} className="mt-0.5 text-success shrink-0" />
                      : <XCircle size={16} className="mt-0.5 text-destructive shrink-0" />}
                    <div className="flex-1">
                      <div className="font-medium">{c.label}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {c.value.toLocaleString("pt-BR")} registros
                      </div>
                      {c.warn && (
                        <div className="mt-1 flex items-start gap-1 text-xs text-warning">
                          <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {c.warn}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tabelas */}
            <div>
              <h4 className="mb-2 text-sm font-semibold">Tabelas do banco (total real x visível via RLS)</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-1">Tabela</th>
                      <th className="py-1 text-right">Total real</th>
                      <th className="py-1 text-right">Visível via RLS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(q.data.tables).map(([t, v]) => {
                      const blocked = v.rls_visivel !== null && v.total !== null && v.rls_visivel < v.total;
                      return (
                        <tr key={t} className="border-b last:border-0">
                          <td className="py-1 font-mono">{t}</td>
                          <td className="py-1 text-right tabular-nums">{v.total?.toLocaleString("pt-BR") ?? "—"}</td>
                          <td className={`py-1 text-right tabular-nums ${blocked ? "text-destructive" : ""}`}>
                            {v.rls_visivel === null ? "—" : v.rls_visivel.toLocaleString("pt-BR")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Resumo */}
            <div className="grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
              <Info label="Receitas (todas)" value={q.data.receitas_despesas.receitas} />
              <Info label="Despesas (todas)" value={q.data.receitas_despesas.despesas} />
              <Info
                label={`Mês atual (${q.data.periodo_mes_atual.de} → ${q.data.periodo_mes_atual.ate})`}
                value={q.data.periodo_mes_atual.lancamentos}
              />
              <Info label="Origem ADVBOX (lanc.)" value={q.data.lancamentos_por_origem.advbox} />
              <Info label="Origem Asaas (lanc.)" value={q.data.lancamentos_por_origem.asaas} />
              <Info label="Origem Local/Manual" value={q.data.lancamentos_por_origem.local_manual} />
              <Info label="Importação planilha" value={q.data.lancamentos_por_origem.import_planilha} />
            </div>

            {/* Últimas sincronizações */}
            <div className="grid grid-cols-1 gap-2 text-xs md:grid-cols-3">
              {Object.entries(q.data.ultimas_sincronizacoes).map(([k, v]) => (
                <div key={k} className="rounded-md border p-2">
                  <div className="text-muted-foreground">{k}</div>
                  <div className="font-medium">{fmtDate(v)}</div>
                </div>
              ))}
            </div>

            {q.data.ultimo_erro_advbox && (
              <div className="rounded-md border border-warning/50 bg-warning/10 p-3 text-xs">
                <div className="flex items-center gap-1 font-semibold text-warning">
                  <AlertTriangle size={12} /> Último erro ADVBOX
                </div>
                <div className="mt-1 break-all">{q.data.ultimo_erro_advbox}</div>
              </div>
            )}

            <p className="text-[10px] text-muted-foreground">
              Gerado em {fmtDate(q.data.generated_at)}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Info({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border bg-muted/20 p-2">
      <div className="text-muted-foreground">{label}</div>
      <div className="text-base font-semibold tabular-nums">{value.toLocaleString("pt-BR")}</div>
    </div>
  );
}
