import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw, Sparkles, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";

export default function ExplicacoesPanel() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const stats = useQuery({
    queryKey: ["explicacoes-stats"],
    queryFn: async () => {
      const buckets = ["ok", "pendente", "erro", "glossario"] as const;
      const counts: Record<string, number> = { ok: 0, pendente: 0, erro: 0, glossario: 0 };
      await Promise.all(
        buckets.map(async (s) => {
          const { count } = await supabase
            .from("portal_movimentacoes" as any)
            .select("id", { count: "exact", head: true })
            .eq("explicacao_status", s);
          counts[s] = count || 0;
        }),
      );
      const { count: cacheCount } = await supabase
        .from("explicacoes_cache" as any)
        .select("id", { count: "exact", head: true });
      const { data: usos } = await supabase
        .from("explicacoes_cache" as any)
        .select("usos");
      const totalUsos = (usos || []).reduce((s: number, r: any) => s + (r.usos || 0), 0);
      return {
        ok: counts.ok,
        pendente: counts.pendente,
        erro: counts.erro,
        glossario: counts.glossario,
        cacheCount: cacheCount || 0,
        totalUsos,
      };
    },
    refetchInterval: 30_000,
  });

  const erros = useQuery({
    queryKey: ["explicacoes-erros"],
    queryFn: async () => {
      const { data } = await supabase
        .from("portal_movimentacoes" as any)
        .select("id, data_movimentacao, texto_original, traducao_erro, explicacao_tentativas, processo_id")
        .eq("explicacao_status", "erro")
        .order("data_movimentacao", { ascending: false })
        .limit(50);
      return (data || []) as any[];
    },
  });

  const gerarAgora = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("gerar-explicacoes", { body: { limit: 50 } });
      if (error) throw error;
      const r: any = data;
      toast.success(`Processadas ${r?.processed ?? 0} · cache ${r?.cache ?? 0} · IA ${r?.ai ?? 0} · glossário ${r?.glossario ?? 0} · erros ${r?.errors ?? 0}`);
      qc.invalidateQueries({ queryKey: ["explicacoes-stats"] });
      qc.invalidateQueries({ queryKey: ["explicacoes-erros"] });
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const total = (stats.data?.ok ?? 0) + (stats.data?.pendente ?? 0) + (stats.data?.erro ?? 0) + (stats.data?.glossario ?? 0);
  const cacheHitRate = stats.data?.totalUsos && total ? Math.round(((stats.data.totalUsos - (stats.data.cacheCount || 0)) / stats.data.totalUsos) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Explicações são geradas em segundo plano (cron a cada 5 min). O portal do cliente nunca chama a IA na abertura da tela.
        </p>
        <Button onClick={gerarAgora} disabled={busy}>
          <Sparkles className={`w-4 h-4 mr-2 ${busy && "animate-spin"}`} /> Gerar pendentes agora
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="OK" value={stats.data?.ok} icon={CheckCircle2} color="text-emerald-600" />
        <StatCard label="Glossário" value={stats.data?.glossario} icon={CheckCircle2} color="text-blue-600" />
        <StatCard label="Pendentes" value={stats.data?.pendente} icon={Clock} color="text-amber-600" />
        <StatCard label="Erro" value={stats.data?.erro} icon={AlertTriangle} color="text-red-600" />
        <StatCard label="Cache hit" value={`${cacheHitRate}%`} icon={Sparkles} color="text-primary" hint={`${stats.data?.cacheCount ?? 0} textos · ${stats.data?.totalUsos ?? 0} usos`} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-destructive" /> Explicações com erro
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {erros.isLoading ? (
            <div className="p-6 space-y-2">{Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : (erros.data?.length ?? 0) === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhuma explicação com erro.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Texto (início)</TableHead>
                    <TableHead>Tentativas</TableHead>
                    <TableHead>Erro</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {erros.data!.map((m: any) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs">{m.data_movimentacao?.slice(0, 10) || "—"}</TableCell>
                      <TableCell className="text-xs max-w-[420px] truncate">{(m.texto_original || "").slice(0, 140)}</TableCell>
                      <TableCell><Badge variant="outline">{m.explicacao_tentativas ?? 0}</Badge></TableCell>
                      <TableCell className="text-xs text-destructive max-w-[220px] truncate">{m.traducao_erro || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color, hint }: any) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
            <p className="text-2xl font-bold mt-1">{value ?? "—"}</p>
            {hint && <p className="text-[10px] text-muted-foreground mt-1">{hint}</p>}
          </div>
          <Icon className={`w-6 h-6 ${color}`} />
        </div>
      </CardContent>
    </Card>
  );
}
