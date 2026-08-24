import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  Copy,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Workflow,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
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
import { NovoFluxoDialog } from "@/components/automacao/NovoFluxoDialog";
import {
  useAlterarStatusFluxo,
  useDuplicarFluxo,
  useFluxosLista,
} from "@/hooks/useAutomacaoFluxos";
import type { FlowStatus, FluxoListItem } from "@/types/automacao";

const TODOS = "__todos__";

const ROTULO_STATUS: Record<FlowStatus, string> = {
  rascunho: "Rascunho",
  ativo: "Ativo",
  pausado: "Pausado",
  arquivado: "Arquivado",
};

function SeloStatus({ status }: { status: FlowStatus }) {
  const variante =
    status === "ativo"
      ? "default"
      : status === "pausado"
        ? "secondary"
        : status === "arquivado"
          ? "outline"
          : "secondary";
  return <Badge variant={variante as "default"}>{ROTULO_STATUS[status]}</Badge>;
}

function vinculoTexto(f: FluxoListItem): string {
  if (!f.triggers.length) return "Sem vínculo";
  return f.triggers
    .map((t) => t.valor_texto ?? (t.valor_id ? `#${t.valor_id}` : "—"))
    .join(", ");
}

export default function FluxosLista() {
  const { data, isLoading } = useFluxosLista();
  const alterarStatus = useAlterarStatusFluxo();
  const duplicar = useDuplicarFluxo();

  const [busca, setBusca] = useState("");
  const [area, setArea] = useState(TODOS);
  const [status, setStatus] = useState(TODOS);
  const [novoAberto, setNovoAberto] = useState(false);

  const fluxos = data ?? [];
  const areas = useMemo(
    () => [...new Set(fluxos.map((f) => f.area).filter(Boolean) as string[])].sort(),
    [fluxos],
  );

  const filtrados = fluxos.filter((f) => {
    if (busca && !f.nome.toLowerCase().includes(busca.toLowerCase())) return false;
    if (area !== TODOS && f.area !== area) return false;
    if (status !== TODOS && f.status !== status) return false;
    return true;
  });

  return (
    <div className="space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Fluxos</h1>
          <p className="text-sm text-muted-foreground">
            Cada fluxo é o caminho que um tipo de processo percorre, do começo ao fim.
          </p>
        </div>
        <Button size="sm" className="gap-1" onClick={() => setNovoAberto(true)}>
          <Plus className="h-4 w-4" />
          Novo fluxo
        </Button>
      </header>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Buscar por nome"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <Select value={area} onValueChange={setArea}>
          <SelectTrigger className="w-[190px]">
            <SelectValue placeholder="Área" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todas as áreas</SelectItem>
            {areas.map((a) => (
              <SelectItem key={a} value={a}>
                {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-[170px]">
            <SelectValue placeholder="Situação" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todas as situações</SelectItem>
            {(Object.keys(ROTULO_STATUS) as FlowStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {ROTULO_STATUS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filtrados.length === 0 ? (
            <div className="flex flex-col items-center gap-3 p-10 text-center">
              <Workflow className="h-8 w-8 text-muted-foreground" />
              <div>
                <p className="font-medium">
                  {fluxos.length === 0 ? "Nenhum fluxo criado ainda" : "Nada encontrado"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {fluxos.length === 0
                    ? "Crie o primeiro fluxo para começar a automatizar as tarefas do ADVBOX."
                    : "Ajuste a busca ou os filtros para ver outros fluxos."}
                </p>
              </div>
              {fluxos.length === 0 && (
                <Button size="sm" className="gap-1" onClick={() => setNovoAberto(true)}>
                  <Plus className="h-4 w-4" />
                  Novo fluxo
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fluxo</TableHead>
                    <TableHead>Área</TableHead>
                    <TableHead>Vale para</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">Versão</TableHead>
                    <TableHead className="text-right">Em andamento</TableHead>
                    <TableHead>Última edição</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtrados.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-medium">
                        <Link to={`/automacao/fluxos/${f.id}`} className="hover:underline">
                          {f.nome}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{f.area ?? "—"}</TableCell>
                      <TableCell className="max-w-[220px] truncate text-muted-foreground">
                        {vinculoTexto(f)}
                      </TableCell>
                      <TableCell>
                        <SeloStatus status={f.status} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {f.numero_versao ?? "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {f.execucoes_ativas}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {new Date(f.updated_at).toLocaleDateString("pt-BR")}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              aria-label="Ações do fluxo"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link to={`/automacao/fluxos/${f.id}`}>
                                <Pencil className="mr-2 h-4 w-4" />
                                Abrir
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => duplicar.mutate(f)}>
                              <Copy className="mr-2 h-4 w-4" />
                              Duplicar
                            </DropdownMenuItem>
                            {f.status === "ativo" ? (
                              <DropdownMenuItem
                                onClick={() =>
                                  alterarStatus.mutate({ id: f.id, status: "pausado" })
                                }
                              >
                                <Pause className="mr-2 h-4 w-4" />
                                Pausar
                              </DropdownMenuItem>
                            ) : (
                              f.status !== "rascunho" && (
                                <DropdownMenuItem
                                  onClick={() => alterarStatus.mutate({ id: f.id, status: "ativo" })}
                                >
                                  <Play className="mr-2 h-4 w-4" />
                                  Ativar
                                </DropdownMenuItem>
                              )
                            )}
                            {f.status !== "arquivado" && (
                              <DropdownMenuItem
                                onClick={() =>
                                  alterarStatus.mutate({ id: f.id, status: "arquivado" })
                                }
                              >
                                <Archive className="mr-2 h-4 w-4" />
                                Arquivar
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <NovoFluxoDialog
        open={novoAberto}
        onOpenChange={setNovoAberto}
        fluxosExistentes={fluxos}
      />
    </div>
  );
}
