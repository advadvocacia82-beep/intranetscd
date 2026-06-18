// Aba "Transações" — listagem consolidada (local + advbox + asaas) com filtros e sync.

import { useMemo, useState } from "react";
import { RefreshCw, Loader2, ExternalLink, CreditCard } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { useSyncAdvboxTransactions } from "@/hooks/useAdvboxCache";
import { toast } from "sonner";

const BRL = (v: number) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function fmtDate(s?: string | null) {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(s);
}

const ORIGEM_LABEL: Record<string, { label: string; cls: string }> = {
  local: { label: "Local", cls: "bg-secondary text-secondary-foreground" },
  advbox: { label: "ADVBOX", cls: "bg-primary/15 text-primary border-primary/30" },
  asaas: { label: "Asaas", cls: "bg-accent text-accent-foreground" },
};

const STATUS_CLS: Record<string, string> = {
  pago: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  pendente: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  vencido: "bg-destructive/15 text-destructive border-destructive/30",
  cancelado: "bg-muted text-muted-foreground",
};

export default function TransacoesTab() {
  const [origem, setOrigem] = useState<string>("todos");
  const [status, setStatus] = useState<string>("todos");
  const [search, setSearch] = useState("");
  const sync = useSyncAdvboxTransactions();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["painel-transacoes", origem, status, search],
    queryFn: async () => {
      let q: any = supabase
        .from("fin_lancamentos")
        .select("*")
        .order("data_vencimento", { ascending: false, nullsFirst: false })
        .limit(500);
      if (origem !== "todos") q = q.eq("origem", origem);
      if (status !== "todos") q = q.eq("status", status);
      if (search.trim()) {
        const term = search.trim();
        q = q.or(`cliente_nome.ilike.%${term}%,descricao.ilike.%${term}%`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60,
    refetchOnWindowFocus: false,
  });

  const list = data ?? [];
  const totalValor = useMemo(
    () => list.reduce((acc: number, r: any) => acc + Number(r.valor || 0) * (r.tipo === "despesa" ? -1 : 1), 0),
    [list],
  );

  async function handleSync() {
    try {
      const r: any = await sync.mutateAsync();
      toast.success(`ADVBOX sincronizado: +${r?.inserted ?? 0} novas, ${r?.updated ?? 0} atualizadas`);
      refetch();
    } catch (e: any) {
      toast.error(e?.message || "Falha ao sincronizar");
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs text-muted-foreground">Buscar</label>
            <Input
              placeholder="Pessoa, descrição…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="w-40">
            <label className="mb-1 block text-xs text-muted-foreground">Origem</label>
            <Select value={origem} onValueChange={setOrigem}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todas</SelectItem>
                <SelectItem value="local">Local</SelectItem>
                <SelectItem value="advbox">ADVBOX</SelectItem>
                <SelectItem value="asaas">Asaas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-40">
            <label className="mb-1 block text-xs text-muted-foreground">Status</label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="pago">Pago</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="vencido">Vencido</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleSync} disabled={sync.isPending} className="gap-2">
            {sync.isPending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Sincronizar ADVBOX
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between px-4 py-3 text-sm">
            <span className="text-muted-foreground">{list.length} transações</span>
            <span className="font-medium">Saldo filtrado: {BRL(totalValor)}</span>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead>Competência</TableHead>
                  <TableHead>Pessoa</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Boleto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow><TableCell colSpan={10} className="py-6 text-center text-muted-foreground">Carregando…</TableCell></TableRow>
                )}
                {!isLoading && list.length === 0 && (
                  <TableRow><TableCell colSpan={10} className="py-6 text-center text-muted-foreground">Nenhuma transação encontrada</TableCell></TableRow>
                )}
                {list.map((r: any) => {
                  const venc = r.data_vencimento;
                  const overdue = venc && !r.data_pagamento && new Date(venc) < new Date(new Date().toDateString());
                  return (
                    <TableRow key={r.id}>
                      <TableCell className={overdue ? "text-destructive font-medium" : ""}>{fmtDate(r.data_vencimento)}</TableCell>
                      <TableCell>{fmtDate(r.data_pagamento)}</TableCell>
                      <TableCell>{fmtDate(r.competencia)}</TableCell>
                      <TableCell className="max-w-[180px] truncate">{r.cliente_nome || "—"}</TableCell>
                      <TableCell className="max-w-[220px] truncate">{r.descricao || "—"}</TableCell>
                      <TableCell className="max-w-[140px] truncate">{r.categoria || "—"}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={ORIGEM_LABEL[r.origem]?.cls}>{ORIGEM_LABEL[r.origem]?.label ?? r.origem}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={STATUS_CLS[r.status] ?? ""}>{r.status}</Badge>
                      </TableCell>
                      <TableCell className={`text-right tabular-nums ${r.tipo === "despesa" ? "text-destructive" : "text-emerald-600"}`}>
                        {r.tipo === "despesa" ? "-" : ""}{BRL(r.valor)}
                      </TableCell>
                      <TableCell>
                        {r.asaas_charge_id ? (
                          <a
                            href={`https://www.asaas.com/payment/show/${r.asaas_charge_id}`}
                            target="_blank" rel="noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <CreditCard size={14} /> <ExternalLink size={12} />
                          </a>
                        ) : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
