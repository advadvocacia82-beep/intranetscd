// Aba "Sincronização" — status e botões manuais.

import { Loader2, RefreshCw, Users, Wallet, Tag, Building2, Receipt } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  useAdvboxCacheStats,
  useSyncAdvboxCadastros,
  useSyncAdvboxTransactions,
} from "@/hooks/useAdvboxCache";
import { toast } from "sonner";
import DiagnosticoPanel from "./DiagnosticoPanel";
import ClientesDocumentosDiag from "./ClientesDocumentosDiag";

function fmtAgo(iso: string | null) {
  if (!iso) return "nunca";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR");
}

const ITEMS: { kind: "accounts" | "cost_centers" | "categories" | "people"; label: string; Icon: any }[] = [
  { kind: "accounts", label: "Contas / Cartões", Icon: Wallet },
  { kind: "categories", label: "Categorias", Icon: Tag },
  { kind: "cost_centers", label: "Centros de Custo", Icon: Building2 },
  { kind: "people", label: "Pessoas / Clientes", Icon: Users },
];

export default function SincronizacaoTab() {
  const stats = useAdvboxCacheStats();
  const syncCad = useSyncAdvboxCadastros();
  const syncTx = useSyncAdvboxTransactions();

  async function runSync(kind: "accounts" | "cost_centers" | "categories" | "people" | "all") {
    try {
      const r: any = await syncCad.mutateAsync(kind);
      const counts = r?.results ? Object.entries(r.results).map(([k, v]) => `${k}: ${v}`).join(" • ") : "ok";
      toast.success(`Cadastros sincronizados — ${counts}`);
      stats.refetch();
    } catch (e: any) {
      toast.error(e?.message || "Falha na sincronização");
    }
  }

  async function runTx() {
    try {
      const r: any = await syncTx.mutateAsync();
      toast.success(`Transações: +${r?.inserted ?? 0} novas, ${r?.updated ?? 0} atualizadas`);
      stats.refetch();
    } catch (e: any) {
      toast.error(e?.message || "Falha");
    }
  }

  return (
    <div className="space-y-4">
      <DiagnosticoPanel />
      <ClientesDocumentosDiag />



      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Sincronização ADVBOX</h3>
          <p className="text-sm text-muted-foreground">Atualize cadastros e transações sob demanda.</p>
        </div>
        <Button onClick={() => runSync("all")} disabled={syncCad.isPending} className="gap-2">
          {syncCad.isPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          Sincronizar cadastros (tudo)
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map(({ kind, label, Icon }) => {
          const s = stats.data?.[kind];
          return (
            <Card key={kind}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon size={16} className="text-primary" /> {label}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-2xl font-semibold tabular-nums">{s?.count ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  Última sync: <span className="font-medium text-foreground">{fmtAgo(s?.last_sync_at ?? null)}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => runSync(kind)}
                  disabled={syncCad.isPending}
                  className="w-full gap-2"
                >
                  {syncCad.isPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  Sincronizar agora
                </Button>
              </CardContent>
            </Card>
          );
        })}

        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Receipt size={16} className="text-primary" /> Transações
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-2xl font-semibold tabular-nums">{stats.data?.transactions?.count ?? 0}</div>
            <div className="text-xs text-muted-foreground">
              Última sync: <span className="font-medium text-foreground">{fmtAgo(stats.data?.transactions?.last_sync_at ?? null)}</span>
            </div>
            <Button
              size="sm"
              onClick={runTx}
              disabled={syncTx.isPending}
              className="w-full gap-2"
            >
              {syncTx.isPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Sincronizar transações
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
