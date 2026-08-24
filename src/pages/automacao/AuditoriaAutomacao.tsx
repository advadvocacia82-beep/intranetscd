/**
 * /automacao/auditoria — quem mexeu no quê no módulo de automação.
 *
 * Registro somente leitura: publicação de fluxo, mudança de modo do motor, pausa de execução,
 * resolução de pendência, restauração de versão e pausas automáticas de segurança.
 */

import { useMemo, useState } from "react";
import { Download, RefreshCw, ShieldCheck } from "lucide-react";
import * as XLSX from "xlsx";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuditoriaAutomacao } from "@/hooks/useAutomacaoVersoes";
import { useAutomacaoPerfil } from "@/hooks/useAutomacaoPerfil";

const TODOS = "__all__";

const ACAO_ROTULO: Record<string, string> = {
  execucoes_pausadas: "Execuções pausadas",
  execucoes_retomadas: "Execuções retomadas",
  versao_restaurada: "Versão restaurada",
  fluxo_publicado: "Fluxo publicado",
  fluxo_status_alterado: "Situação do fluxo alterada",
  motor_modo_alterado: "Modo do motor alterado",
  motor_limite_alterado: "Limite de segurança alterado",
  motor_pausado_automaticamente: "Motor pausado automaticamente",
  motor_retomado: "Motor retomado",
  excecao_resolvida: "Pendência resolvida",
};

export default function AuditoriaAutomacao() {
  const { podeOperar, loading } = useAutomacaoPerfil();
  const { data, isLoading, refetch, isFetching } = useAuditoriaAutomacao(300);
  const [acao, setAcao] = useState(TODOS);
  const [busca, setBusca] = useState("");

  const acoes = useMemo(
    () => Array.from(new Set((data ?? []).map((l) => l.acao))).sort(),
    [data],
  );

  const linhas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (data ?? []).filter((l) => {
      if (acao !== TODOS && l.acao !== acao) return false;
      if (!termo) return true;
      return (
        (l.actor_nome ?? "").toLowerCase().includes(termo) ||
        (l.entidade_nome ?? "").toLowerCase().includes(termo) ||
        (l.justificativa ?? "").toLowerCase().includes(termo)
      );
    });
  }, [data, acao, busca]);

  function exportar() {
    const ws = XLSX.utils.json_to_sheet(
      linhas.map((l) => ({
        Quando: new Date(l.created_at).toLocaleString("pt-BR"),
        Quem: l.actor_nome ?? (l.actor_id ? "Usuário" : "Sistema"),
        Ação: ACAO_ROTULO[l.acao] ?? l.acao,
        Alvo: l.entidade_nome ?? l.entidade_id ?? l.entidade,
        Motivo: l.justificativa ?? "",
        Detalhes: JSON.stringify(l.detalhes ?? {}),
      })),
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Auditoria");
    XLSX.writeFile(wb, `auditoria-automacao-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  if (!loading && !podeOperar) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">
              A auditoria da automação é visível para a administração e a coordenação do escritório.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Auditoria da automação
          </h1>
          <p className="text-sm text-muted-foreground">
            Tudo o que foi mudado no módulo fica registrado aqui, com quem fez, quando e por quê.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="gap-1" onClick={() => refetch()}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button size="sm" variant="outline" className="gap-1" onClick={exportar} disabled={linhas.length === 0}>
            <Download className="h-4 w-4" />
            Exportar Excel
          </Button>
        </div>
      </header>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-2 p-4">
          <div className="min-w-[220px] flex-1 space-y-1">
            <Label className="text-xs">Buscar por pessoa, alvo ou motivo</Label>
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} className="h-9" />
          </div>
          <div className="w-[220px] space-y-1">
            <Label className="text-xs">Tipo de ação</Label>
            <Select value={acao} onValueChange={setAcao}>
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todas</SelectItem>
                {acoes.map((a) => (
                  <SelectItem key={a} value={a}>
                    {ACAO_ROTULO[a] ?? a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quando</TableHead>
                <TableHead>Quem</TableHead>
                <TableHead>Ação</TableHead>
                <TableHead>Alvo</TableHead>
                <TableHead>Motivo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={5}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && linhas.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    Nenhum registro de auditoria ainda.
                  </TableCell>
                </TableRow>
              )}
              {linhas.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-xs tabular-nums">
                    {new Date(l.created_at).toLocaleString("pt-BR")}
                  </TableCell>
                  <TableCell className="text-sm">
                    {l.actor_nome ?? (l.actor_id ? "Usuário" : "Sistema")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={l.actor_id ? "secondary" : "outline"}>
                      {ACAO_ROTULO[l.acao] ?? l.acao}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-[220px] truncate text-sm">
                    {l.entidade_nome ?? l.entidade_id ?? l.entidade}
                  </TableCell>
                  <TableCell className="max-w-[280px] text-xs text-muted-foreground">
                    {l.justificativa ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
