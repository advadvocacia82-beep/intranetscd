import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { BookOpen, Search, Phone, Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useColaboradores, useDepartamentos } from "@/hooks/useRH";

export default function Diretorio() {
  const { data: colaboradores } = useColaboradores();
  const { data: departamentos } = useDepartamentos();
  const [search, setSearch] = useState("");

  const ativos = colaboradores?.filter((c) => c.status === "ativo") || [];
  const filtered = ativos.filter((c) =>
    c.nome.toLowerCase().includes(search.toLowerCase()) ||
    c.cargo.toLowerCase().includes(search.toLowerCase()) ||
    (c.email_corporativo || "").toLowerCase().includes(search.toLowerCase())
  );

  const initials = (nome: string) => nome.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
  const getDeptName = (id: string | null) => departamentos?.find((d) => d.id === id)?.nome || "";

  return (
    <ModulePage title="Diretório Interno" description="Contatos dos colaboradores" icon={BookOpen}>
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
        <Input placeholder="Buscar por nome, cargo ou e-mail..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 max-w-md" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((c) => (
          <Card key={c.id} className="hover:shadow-md transition-shadow">
            <CardContent className="pt-6">
              <div className="flex items-start gap-4">
                <Avatar className="h-12 w-12">
                  <AvatarFallback className="bg-primary text-primary-foreground">{initials(c.nome)}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{c.nome}</p>
                  <p className="text-sm text-muted-foreground">{c.cargo}</p>
                  {c.departamento_id && <Badge variant="secondary" className="mt-1 text-xs">{getDeptName(c.departamento_id)}</Badge>}
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                {c.email_corporativo && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={`mailto:${c.email_corporativo}`}><Mail size={14} className="mr-1" /> E-mail</a>
                  </Button>
                )}
                {c.telefone && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={`tel:${c.telefone}`}><Phone size={14} className="mr-1" /> Ligar</a>
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
        {!filtered.length && <p className="text-muted-foreground col-span-full text-center py-12">Nenhum colaborador encontrado.</p>}
      </div>
    </ModulePage>
  );
}
