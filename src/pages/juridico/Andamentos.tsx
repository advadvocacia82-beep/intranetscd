import { useState } from "react";
import { useAdvboxLastMovements } from "@/hooks/useAdvbox";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, FileText, Calendar, Scale } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import ExportButtons from "@/components/advbox/ExportButtons";
import { type ExportColumn } from "@/lib/export-utils";

export default function Andamentos() {
  const [search, setSearch] = useState("");
  const { data, isLoading, error } = useAdvboxLastMovements();

  const movements = (data?.data || []).filter((m: any) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (m.description || "").toLowerCase().includes(q) ||
      (m.lawsuit_number || "").toLowerCase().includes(q) ||
      String(m.lawsuit_id || "").includes(q)
    );
  });

  const exportColumns: ExportColumn[] = [
    { key: "Processo", label: "Processo" },
    { key: "Data", label: "Data" },
    { key: "Descrição", label: "Descrição" },
    { key: "Tipo", label: "Tipo" },
  ];

  const exportData = movements.map((m: any) => ({
    Processo: m.lawsuit_number || m.lawsuit_id || "-",
    Data: m.date ? format(new Date(m.date), "dd/MM/yyyy") : "-",
    "Descrição": m.description || "-",
    Tipo: m.type || "-",
  }));

  return (
    <ModulePage title="Andamentos Processuais" description="Últimas movimentações dos processos via ADVBOX" icon={Scale}>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por processo ou descrição..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <ExportButtons data={exportData} columns={exportColumns} filename="andamentos" title="Andamentos Processuais" />
        </div>

        {isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        )}

        {error && (
          <Card>
            <CardContent className="py-8 text-center text-destructive">
              Erro ao carregar andamentos: {(error as Error).message}
            </CardContent>
          </Card>
        )}

        {!isLoading && !error && movements.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              Nenhum andamento encontrado.
            </CardContent>
          </Card>
        )}

        {!isLoading && movements.length > 0 && (
          <div className="space-y-2">
            {movements.map((m: any, idx: number) => (
              <Card key={m.id || idx} className="hover:shadow-sm transition-shadow">
                <CardContent className="py-4 flex flex-col sm:flex-row gap-3 sm:items-center">
                  <div className="flex items-center gap-2 shrink-0">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">
                      {m.date ? format(new Date(m.date), "dd/MM/yyyy", { locale: ptBR }) : "-"}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm">{m.description || "Sem descrição"}</p>
                    {(m.lawsuit_number || m.lawsuit_id) && (
                      <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        Processo: {m.lawsuit_number || m.lawsuit_id}
                      </p>
                    )}
                  </div>
                  {m.type && <Badge variant="secondary" className="shrink-0">{m.type}</Badge>}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </ModulePage>
  );
}
