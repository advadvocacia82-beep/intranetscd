import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useAdvboxMappings,
  useUpdateMapping,
  useRetryAdvboxSync,
  useSyncAdvboxSettings,
  useLastSettingsSync,
  type MapTable,
} from "@/hooks/useAdvboxMappings";
import { Loader2, RefreshCw, CheckCircle2, AlertCircle, Download } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const TABS: { value: MapTable; label: string; help: string }[] = [
  { value: "advbox_categories_map", label: "Categorias", help: "Cole o ID da categoria que aparece na URL do ADVBox ao editá-la." },
  { value: "advbox_cost_centers_map", label: "Centros de Custo", help: "ID do centro de custo no ADVBox." },
  { value: "advbox_bank_accounts_map", label: "Contas Bancárias", help: "ID da conta/banco no ADVBox. A conta ASAAS é a padrão usada quando o lançamento não tem conta específica." },
  { value: "advbox_users_map", label: "Responsáveis", help: "ID do usuário responsável no ADVBox." },
];

function MappingTable({ table, help }: { table: MapTable; help: string }) {
  const { data, isLoading } = useAdvboxMappings(table);
  const update = useUpdateMapping(table);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [onlyPending, setOnlyPending] = useState(false);

  if (isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;

  const all = data ?? [];
  const filled = all.filter((r) => r.advbox_id != null).length;
  const total = all.length;
  const q = search.trim().toLowerCase();
  const rows = all.filter((r) => {
    if (onlyPending && r.advbox_id != null) return false;
    if (q && !(r.nome ?? "").toLowerCase().includes(q)) return false;
    return true;
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm gap-2 flex-wrap">
        <p className="text-muted-foreground flex-1 min-w-[200px]">{help}</p>
        <Badge variant={filled === total ? "default" : "secondary"}>
          {filled} / {total} mapeados
        </Badge>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <Input
          placeholder="Buscar por nome..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <Button
          size="sm"
          variant={onlyPending ? "default" : "outline"}
          onClick={() => setOnlyPending((v) => !v)}
        >
          {onlyPending ? "Mostrando pendentes" : `Só pendentes (${total - filled})`}
        </Button>
      </div>
      <div className="rounded-2xl border max-h-[500px] overflow-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted sticky top-0">
            <tr>
              <th className="text-left p-2">Nome (Intranet)</th>
              <th className="text-left p-2 w-40">ADVBox ID</th>
              <th className="text-left p-2 w-24">Status</th>
              <th className="w-24"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const draft = drafts[row.id] ?? (row.advbox_id?.toString() ?? "");
              const changed = draft !== (row.advbox_id?.toString() ?? "");
              return (
                <tr key={row.id} className="border-t">
                  <td className="p-2">{row.nome}</td>
                  <td className="p-2">
                    <Input
                      value={draft}
                      placeholder="ex: 1234"
                      onChange={(e) => setDrafts({ ...drafts, [row.id]: e.target.value.replace(/\D/g, "") })}
                    />
                  </td>
                  <td className="p-2">
                    {row.advbox_id != null ? (
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-yellow-600" />
                    )}
                  </td>
                  <td className="p-2">
                    {changed && (() => {
                      const trimmed = draft.trim();
                      const numVal = Number(trimmed);
                      const invalid =
                        trimmed === "" || !/^\d+$/.test(trimmed) || !Number.isInteger(numVal) || numVal <= 0;
                      return (
                        <Button
                          size="sm"
                          disabled={invalid || update.isPending}
                          title={invalid ? "Informe um ADVBox ID numérico maior que zero" : "Salvar"}
                          onClick={() => {
                            if (invalid) {
                              toast.error("ADVBox ID obrigatório: informe um número inteiro maior que zero.");
                              return;
                            }
                            update.mutate(
                              { id: row.id, advbox_id: numVal },
                              {
                                onSuccess: () => {
                                  toast.success("Salvo");
                                  setDrafts((d) => {
                                    const c = { ...d };
                                    delete c[row.id];
                                    return c;
                                  });
                                },
                                onError: (e: any) => toast.error(e.message),
                              },
                            );
                          }}
                        >
                          Salvar
                        </Button>
                      );
                    })()}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="text-center p-6 text-muted-foreground">
                  {total === 0
                    ? "Nenhum item disponível ainda — itens aparecem aqui conforme você usa o sistema."
                    : "Nenhum item corresponde ao filtro."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdvboxMappingPanel() {
  const retry = useRetryAdvboxSync();

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Mapeamento ADVBox</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Para que lançamentos do Intranet apareçam no ADVBox, cada Categoria, Centro de Custo, Conta e Responsável precisa estar
            vinculado ao ID correspondente no ADVBox. Abra o item no ADVBox web e copie o número da URL.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            retry.mutate(undefined, {
              onSuccess: (d: any) =>
                toast.success(`Reenviado: ${d?.pushed ?? 0} sucesso, ${d?.pending ?? 0} ainda pendentes`),
              onError: (e: any) => toast.error(e.message),
            })
          }
          disabled={retry.isPending}
        >
          {retry.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
          Reenviar pendentes
        </Button>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue={TABS[0].value}>
          <TabsList>
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map((t) => (
            <TabsContent key={t.value} value={t.value} className="mt-4">
              <MappingTable table={t.value} help={t.help} />
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}
