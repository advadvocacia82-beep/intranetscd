import { useMemo, useState } from "react";
import { Database, RefreshCw, Search, Users, FileText, AlertTriangle } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCpfCnpj } from "@/lib/br-doc";
import { useBaseClientes, useBaseProcessos, useImportarBaseRpv, type RelatorioImport } from "@/hooks/useBaseRpv";

const CAT_LABEL: Record<string, string> = {
  PRECATORIO: "Precatório",
  RPV: "RPV",
  ALVARA: "Alvará",
  BLOQUEIO: "Bloqueio",
};

function KpiCard({ icon: Icon, label, value, tone = "default" }: { icon: typeof Users; label: string; value: number; tone?: "default" | "warning" }) {
  return (
    <Card className="rounded-2xl border-border/60 shadow-sm">
      <CardContent className="p-5 flex items-center gap-4">
        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${tone === "warning" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <p className="text-2xl font-semibold tabular-nums text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function BaseUnificada() {
  const clientes = useBaseClientes();
  const processos = useBaseProcessos();
  const importar = useImportarBaseRpv();
  const [busca, setBusca] = useState("");
  const [relatorio, setRelatorio] = useState<RelatorioImport | null>(null);

  const nomePorCliente = useMemo(() => {
    const m = new Map<string, string>();
    (clientes.data ?? []).forEach((c) => m.set(c.id, c.nome));
    return m;
  }, [clientes.data]);

  const termo = busca.trim().toLowerCase();
  const digitosBusca = termo.replace(/\D/g, "");

  const processosFiltrados = useMemo(() => {
    const list = processos.data ?? [];
    if (!termo) return list;
    return list.filter((p) => {
      const cliente = p.cliente_id ? nomePorCliente.get(p.cliente_id) ?? "" : "";
      return (
        cliente.toLowerCase().includes(termo) ||
        (p.numero_processo ?? "").toLowerCase().includes(termo) ||
        (digitosBusca.length >= 4 && p.cnj_digitos.includes(digitosBusca)) ||
        (p.comarca ?? "").toLowerCase().includes(termo) ||
        (p.expediente ?? "").toLowerCase().includes(termo)
      );
    });
  }, [processos.data, termo, digitosBusca, nomePorCliente]);

  const clientesFiltrados = useMemo(() => {
    const list = clientes.data ?? [];
    if (!termo) return list;
    return list.filter(
      (c) =>
        c.nome.toLowerCase().includes(termo) ||
        (digitosBusca.length >= 4 && (c.cpf ?? "").includes(digitosBusca)) ||
        (c.outras_grafias ?? []).some((g) => g.toLowerCase().includes(termo)),
    );
  }, [clientes.data, termo, digitosBusca]);

  const quarentena = (processos.data ?? []).filter((p) => p.quarentena);
  const carregando = clientes.isLoading || processos.isLoading;

  const handleImportar = async () => {
    const r = await importar.mutateAsync();
    setRelatorio(r);
  };

  return (
    <ModulePage
      title="Base Unificada — RPV, Alvará e Precatório"
      description="Cadastro único de clientes e processos, com fusão de duplicidades, quarentena e relatório de importação"
      icon={Database}
      headerAction={
        <Button onClick={handleImportar} disabled={importar.isPending} className="rounded-xl">
          <RefreshCw className={`w-4 h-4 mr-2 ${importar.isPending ? "animate-spin" : ""}`} />
          {importar.isPending ? "Importando..." : "Importar / atualizar base"}
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={Users} label="Clientes" value={clientes.data?.length ?? 0} />
        <KpiCard icon={FileText} label="Processos" value={processos.data?.length ?? 0} />
        <KpiCard icon={AlertTriangle} label="Em quarentena" value={quarentena.length} tone="warning" />
        <KpiCard
          icon={FileText}
          label="Processos sem cliente vinculado"
          value={(processos.data ?? []).filter((p) => !p.cliente_id).length}
          tone="warning"
        />
      </div>

      {relatorio && (
        <Card className="rounded-2xl border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Relatório da última importação</CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-2">
            <p className="text-muted-foreground">
              Clientes — criados {relatorio.clientes.criados}, atualizados {relatorio.clientes.atualizados}, fundidos{" "}
              {relatorio.clientes.fundidos}, ignorados {relatorio.clientes.ignorados}
            </p>
            <p className="text-muted-foreground">
              Processos — criados {relatorio.processos.criados}, atualizados {relatorio.processos.atualizados}, ignorados{" "}
              {relatorio.processos.ignorados}, em quarentena {relatorio.processos.quarentena}
            </p>
            {relatorio.fusoes.length > 0 && (
              <div className="space-y-1">
                <p className="font-medium">Fusões</p>
                {relatorio.fusoes.map((f) => (
                  <p key={f.origem} className="text-xs text-muted-foreground font-mono">
                    {f.entidade}: {f.origem} → {f.destino} ({f.detalhe})
                  </p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por cliente, CPF, processo ou comarca"
          className="pl-9 rounded-xl"
        />
      </div>

      <Tabs defaultValue="processos" className="space-y-4">
        <TabsList>
          <TabsTrigger value="processos">Processos ({processosFiltrados.length})</TabsTrigger>
          <TabsTrigger value="clientes">Clientes ({clientesFiltrados.length})</TabsTrigger>
          <TabsTrigger value="quarentena">Quarentena ({quarentena.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="processos">
          <Card className="rounded-2xl border-border/60 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Processo</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Comarca</TableHead>
                  <TableHead>Expediente</TableHead>
                  <TableHead>Autuação</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {carregando &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={6}>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}
                {!carregando && processosFiltrados.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-10">
                      Nenhum processo encontrado.
                    </TableCell>
                  </TableRow>
                )}
                {processosFiltrados.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.numero_processo ?? p.cnj_digitos}</TableCell>
                    <TableCell>
                      {p.cliente_id ? (
                        nomePorCliente.get(p.cliente_id)
                      ) : (
                        <Badge variant="destructive" className="rounded-lg">Sem vínculo</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.comarca ?? "Não informada"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {(p.categorias ?? []).map((c) => (
                          <Badge key={c} variant="secondary" className="rounded-lg">{CAT_LABEL[c] ?? c}</Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">
                      {p.data_autuacao
                        ? new Date(`${p.data_autuacao}T12:00:00`).toLocaleDateString("pt-BR")
                        : p.ano_autuacao ?? "Não informada"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-[22rem] truncate" title={p.status_providencia ?? ""}>
                      {p.quarentena ? (
                        <Badge variant="destructive" className="rounded-lg">Revisão necessária</Badge>
                      ) : (
                        p.status_providencia ?? "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="clientes">
          <Card className="rounded-2xl border-border/60 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Outras grafias</TableHead>
                  <TableHead>Processos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {!carregando && clientesFiltrados.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-sm text-muted-foreground py-10">
                      Nenhum cliente encontrado.
                    </TableCell>
                  </TableRow>
                )}
                {clientesFiltrados.map((c) => {
                  const total = (processos.data ?? []).filter((p) => p.cliente_id === c.id).length;
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.nome}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {c.cpf ? formatCpfCnpj(c.cpf) : <span className="text-destructive">CPF pendente</span>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[20rem] truncate" title={(c.outras_grafias ?? []).join(" | ")}>
                        {(c.outras_grafias ?? []).join(" | ") || "—"}
                      </TableCell>
                      <TableCell className="tabular-nums">{total}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="quarentena">
          <Card className="rounded-2xl border-border/60 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Processo</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Motivo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {quarentena.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-sm text-muted-foreground py-10">
                      Nenhum registro pendente de conferência.
                    </TableCell>
                  </TableRow>
                )}
                {quarentena.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.numero_processo ?? p.cnj_digitos}</TableCell>
                    <TableCell>{p.cliente_id ? nomePorCliente.get(p.cliente_id) : "Sem vínculo"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.motivo_quarentena ?? "Marcado como revisão necessária"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
