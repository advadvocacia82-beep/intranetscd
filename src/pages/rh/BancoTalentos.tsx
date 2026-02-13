import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Users, Search, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCandidatos, useUpdateCandidato } from "@/hooks/useRH";

export default function BancoTalentos() {
  const { data: candidatos, isLoading } = useCandidatos(true);
  const updateCandidato = useUpdateCandidato();
  const [search, setSearch] = useState("");

  const filtered = candidatos?.filter((c) =>
    c.nome.toLowerCase().includes(search.toLowerCase()) ||
    (c.habilidades || []).some((h) => h.toLowerCase().includes(search.toLowerCase()))
  ) || [];

  return (
    <ModulePage title="Banco de Talentos" description="Candidatos para futuras oportunidades" icon={Star}>
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} /><Input placeholder="Buscar por nome ou habilidade..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" /></div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>E-mail</TableHead><TableHead>Telefone</TableHead><TableHead>Habilidades</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              {isLoading ? <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
              !filtered.length ? <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhum candidato no banco de talentos</TableCell></TableRow> :
              filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.nome}</TableCell>
                  <TableCell>{c.email || "—"}</TableCell>
                  <TableCell>{c.telefone || "—"}</TableCell>
                  <TableCell><div className="flex gap-1 flex-wrap">{c.habilidades?.map((h, i) => <Badge key={i} variant="secondary" className="text-xs">{h}</Badge>)}</div></TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => updateCandidato.mutate({ id: c.id, banco_talentos: false } as any)}>Remover do Banco</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </ModulePage>
  );
}
