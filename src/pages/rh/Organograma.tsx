import { useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Network } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useColaboradores, useDepartamentos } from "@/hooks/useRH";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export default function Organograma() {
  const { data: colaboradores } = useColaboradores();
  const { data: departamentos } = useDepartamentos();

  const byDept = useMemo(() => {
    if (!colaboradores || !departamentos) return [];
    const groups = departamentos.map((d) => ({
      ...d,
      membros: colaboradores.filter((c) => c.departamento_id === d.id && c.status === "ativo"),
    }));
    const semDept = colaboradores.filter((c) => !c.departamento_id && c.status === "ativo");
    if (semDept.length > 0) groups.push({ id: "sem", nome: "Sem Departamento", descricao: null, created_at: "", membros: semDept });
    return groups;
  }, [colaboradores, departamentos]);

  const initials = (nome: string) => nome.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();

  return (
    <ModulePage title="Organograma" description="Estrutura organizacional do escritório" icon={Network}>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {byDept.map((dept) => (
          <Card key={dept.id}>
            <CardContent className="pt-6">
              <h3 className="font-semibold text-lg mb-4 text-primary">{dept.nome}</h3>
              {dept.descricao && <p className="text-sm text-muted-foreground mb-3">{dept.descricao}</p>}
              <div className="space-y-3">
                {dept.membros.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50">
                    <Avatar className="h-9 w-9">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs">{initials(m.nome)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{m.nome}</p>
                      <p className="text-xs text-muted-foreground">{m.cargo}</p>
                    </div>
                  </div>
                ))}
                {dept.membros.length === 0 && <p className="text-sm text-muted-foreground text-center py-2">Nenhum membro</p>}
              </div>
            </CardContent>
          </Card>
        ))}
        {byDept.length === 0 && <p className="text-muted-foreground col-span-full text-center py-12">Cadastre departamentos e colaboradores para visualizar o organograma.</p>}
      </div>
    </ModulePage>
  );
}
