// Painel "Inconsistências Financeiras" — cobranças que não podem ser confiadas
// sem verificação no provedor (inexistentes, canceladas em aberto, pagas sem
// baixa, valor divergente, falha na geração, duplicadas).
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  RefreshCw,
  Loader2,
  ShieldCheck,
  Search,
  RotateCcw,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { sincronizarComGateway, regenerarCobranca } from "@/lib/asaas-cobranca";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";

const TIPO_LABEL: Record<string, string> = {
  falha_na_geracao: "Falha na geração",
  cobranca_inexistente: "Não existe no provedor",
  boleto_invalido: "Boleto sem link válido",
  pix_invalido: "Pix inválido",
  parcela_paga_pendente: "Paga no provedor, pendente aqui",
  pagamento_sem_baixa: "Pagamento sem baixa",
  valor_divergente: "Valor divergente",
  cobranca_cancelada_em_aberto: "Cancelada, mas em aberto",
  cobranca_duplicada: "Cobrança duplicada",
};

const TIPO_COR: Record<string, string> = {
  falha_na_geracao: "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  cobranca_inexistente: "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  parcela_paga_pendente: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  pagamento_sem_baixa: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  valor_divergente: "bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300",
  cobranca_cancelada_em_aberto: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  cobranca_duplicada: "bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300",
};

function brl(v: number | null | undefined) {
  return (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function InconsistenciasFinanceiras() {
  const qc = useQueryClient();
  const [tipo, setTipo] = useState("__all__");
  const [busca, setBusca] = useState("");
  const [auditando, setAuditando] = useState(false);
  const [acaoId, setAcaoId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["fin_cobrancas_problematicas"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("v_fin_cobrancas_problematicas")
        .select("*")
        .not("tipo", "is", null)
        .order("due_date", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as any[];
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const linhas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (data ?? []).filter((r) => {
      if (tipo !== "__all__" && r.tipo !== tipo) return false;
      if (!termo) return true;
      return [r.customer_name, r.description, r.asaas_id]
        .filter(Boolean)
        .some((v: string) => String(v).toLowerCase().includes(termo));
    });
  }, [data, tipo, busca]);

  const contagem = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of data ?? []) map[r.tipo] = (map[r.tipo] ?? 0) + 1;
    return map;
  }, [data]);

  const rodarAuditoria = async (escopo: "pendentes" | "inconsistentes" | "tudo") => {
    setAuditando(true);
    try {
      const { data: res, error } = await supabase.functions.invoke("asaas-auditoria-cobrancas", {
        body: { escopo, limite: 200 },
      });
      if (error) throw new Error(await getEdgeFunctionErrorMessage(error, "Falha na auditoria."));
      const r = (res as any)?.relatorio ?? {};
      toast.success(
        `Auditoria concluída: ${r.analisadas ?? 0} analisadas · ${r.baixadas ?? 0} baixas aplicadas · ` +
          `${r.inexistentes ?? 0} inexistentes · ${r.canceladas ?? 0} canceladas`,
        { duration: 9000 },
      );
      qc.invalidateQueries({ queryKey: ["fin_cobrancas_problematicas"] });
      qc.invalidateQueries({ queryKey: ["transacoes_v_unif"] });
      qc.invalidateQueries({ queryKey: ["transacoes_v_asaas"] });
    } catch (e: any) {
      toast.error(e?.message || "Falha ao rodar a auditoria.");
    } finally {
      setAuditando(false);
    }
  };

  const sincronizar = async (r: any) => {
    setAcaoId(r.asaas_id);
    try {
      const v = await sincronizarComGateway(r.asaas_id, r.lancamento_id);
      toast.success(`Sincronizado: ${v.status_gateway}${v.paga ? " (baixa aplicada)" : ""}`);
      qc.invalidateQueries({ queryKey: ["fin_cobrancas_problematicas"] });
    } catch (e: any) {
      toast.error(e?.message || "Falha ao sincronizar.");
    } finally {
      setAcaoId(null);
    }
  };

  const regenerar = async (r: any) => {
    if (!r.lancamento_id) {
      toast.error("Esta cobrança não está vinculada a uma parcela — vincule antes de regenerar.");
      return;
    }
    setAcaoId(r.asaas_id);
    try {
      const res = await regenerarCobranca({
        lancamento_id: r.lancamento_id,
        valor: Number(r.valor_sistema ?? r.value ?? 0),
        vencimento: String(r.due_date ?? "").slice(0, 10),
        descricao: r.description,
        cliente_nome: r.customer_name ?? "Cliente",
        cliente_cpf_cnpj: r.customer_cpf_cnpj,
        billing_type: "BOLETO",
      });
      toast.success(res.reused ? "Cobrança válida reaproveitada." : "Nova cobrança criada e vinculada.");
      qc.invalidateQueries({ queryKey: ["fin_cobrancas_problematicas"] });
    } catch (e: any) {
      toast.error(e?.message || "Falha ao regenerar.");
    } finally {
      setAcaoId(null);
    }
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Inconsistências financeiras
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Cobranças que precisam de verificação junto ao provedor antes de imprimir ou enviar ao cliente.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="rounded-xl" disabled={auditando} onClick={() => rodarAuditoria("pendentes")}>
            {auditando ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />}
            Auditar pendentes
          </Button>
          <Button size="sm" variant="outline" className="rounded-xl" disabled={auditando} onClick={() => rodarAuditoria("inconsistentes")}>
            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
            Auditar inconsistentes
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Cliente, descrição ou ID da cobrança"
              className="h-9 rounded-xl pl-8"
            />
          </div>
          <Select value={tipo} onValueChange={setTipo}>
            <SelectTrigger className="h-9 w-full rounded-xl sm:w-64">
              <SelectValue placeholder="Tipo de inconsistência" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os tipos</SelectItem>
              {Object.entries(TIPO_LABEL).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                  {contagem[k] ? ` (${contagem[k]})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Badge variant="secondary" className="rounded-lg">
            {linhas.length} registro(s)
          </Badge>
        </div>

        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Problema</TableHead>
                <TableHead className="text-xs">Cliente</TableHead>
                <TableHead className="text-xs">Vencimento</TableHead>
                <TableHead className="text-xs">Valor provedor</TableHead>
                <TableHead className="text-xs">Valor sistema</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-right text-xs">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                    <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                    Carregando inconsistências…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && linhas.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                    Nenhuma inconsistência encontrada.
                  </TableCell>
                </TableRow>
              )}
              {linhas.map((r) => (
                <TableRow key={`${r.asaas_id}-${r.tipo}`}>
                  <TableCell>
                    <Badge className={`rounded-lg border-0 text-[11px] ${TIPO_COR[r.tipo] ?? "bg-muted"}`}>
                      {TIPO_LABEL[r.tipo] ?? r.tipo}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate text-sm">{r.customer_name ?? "—"}</TableCell>
                  <TableCell className="text-sm">
                    {r.due_date ? new Date(`${r.due_date}T12:00:00`).toLocaleDateString("pt-BR") : "—"}
                  </TableCell>
                  <TableCell className="text-sm">{brl(r.value)}</TableCell>
                  <TableCell className="text-sm">{r.valor_sistema != null ? brl(r.valor_sistema) : "—"}</TableCell>
                  <TableCell className="text-xs">
                    <span className="font-medium">{r.status_gateway ?? "—"}</span>
                    <span className="text-muted-foreground"> / {r.status_sistema ?? "sem parcela"}</span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-lg px-2 text-[11px]"
                        disabled={acaoId === r.asaas_id}
                        onClick={() => sincronizar(r)}
                      >
                        {acaoId === r.asaas_id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="mr-1 h-3.5 w-3.5" />
                        )}
                        Sincronizar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-lg border-amber-300 px-2 text-[11px] text-amber-700 dark:border-amber-800 dark:text-amber-300"
                        disabled={acaoId === r.asaas_id}
                        onClick={() => regenerar(r)}
                      >
                        <RotateCcw className="mr-1 h-3.5 w-3.5" />
                        Corrigir
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
