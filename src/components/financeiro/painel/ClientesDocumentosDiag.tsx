// Mini diagnóstico: vínculo de CPF/CNPJ nos clientes ADVBOX.
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IdCard } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

async function count(filter: (q: any) => any) {
  const { count } = await filter(
    (supabase as any).from("advbox_clients").select("advbox_id", { count: "exact", head: true })
  );
  return count ?? 0;
}

export default function ClientesDocumentosDiag() {
  const q = useQuery({
    queryKey: ["advbox-clientes-doc-diag"],
    queryFn: async () => {
      const [total, comCpf, comCnpj, semDoc, vinculados] = await Promise.all([
        count((q) => q),
        count((q) => q.not("cpf", "is", null).neq("cpf", "")),
        count((q) => q.not("cnpj", "is", null).neq("cnpj", "")),
        count((q) => q.is("cpf", null).is("cnpj", null).is("document", null)),
        count((q) => q.not("document", "is", null).neq("document", "")),
      ]);
      return { total, comCpf, comCnpj, semDoc, vinculados, naoVinculados: total - vinculados };
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const d = q.data;
  const cells = [
    { label: "Total de clientes", value: d?.total },
    { label: "Com CPF", value: d?.comCpf },
    { label: "Com CNPJ", value: d?.comCnpj },
    { label: "Sem documento", value: d?.semDoc, danger: true },
    { label: "Vinculados", value: d?.vinculados },
    { label: "Não vinculados", value: d?.naoVinculados, danger: true },
  ];

  return (
    <Card className="border-primary/20">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <IdCard size={16} className="text-primary" />
          Documentos dos clientes (ADVBOX)
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {cells.map((c) => (
            <div key={c.label} className="rounded-md border bg-muted/20 p-2 text-xs">
              <div className="text-muted-foreground">{c.label}</div>
              <div className={`text-base font-semibold tabular-nums ${c.danger && (c.value ?? 0) > 0 ? "text-warning" : ""}`}>
                {q.isLoading ? "…" : (c.value ?? 0).toLocaleString("pt-BR")}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
