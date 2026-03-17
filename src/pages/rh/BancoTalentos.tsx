import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Star, Search, Plus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCandidatos, useCreateCandidato, useUpdateCandidato } from "@/hooks/useRH";

export default function BancoTalentos() {
  const { data: candidatos, isLoading } = useCandidatos(true);
  const createCandidato = useCreateCandidato();
  const updateCandidato = useUpdateCandidato();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ nome: "", email: "", telefone: "", linkedin: "", habilidades: "", observacoes: "" });

  const filtered = candidatos?.filter((c) =>
    c.nome.toLowerCase().includes(search.toLowerCase()) ||
    (c.habilidades || []).some((h) => h.toLowerCase().includes(search.toLowerCase()))
  ) || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createCandidato.mutate({
      nome: form.nome,
      email: form.email || null,
      telefone: form.telefone || null,
      linkedin: form.linkedin || null,
      habilidades: form.habilidades ? form.habilidades.split(",").map((h) => h.trim()) : [],
      observacoes: form.observacoes || null,
      banco_talentos: true,
    } as any, {
      onSuccess: () => {
        setDialogOpen(false);
        setForm({ nome: "", email: "", telefone: "", linkedin: "", habilidades: "", observacoes: "" });
      },
    });
  };

  return (
    <ModulePage title="Banco de Talentos" description="Candidatos para futuras oportunidades" icon={Star}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total no Banco</p><p className="text-2xl font-bold text-primary">{candidatos?.length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Com Habilidades</p><p className="text-2xl font-bold">{candidatos?.filter((c) => c.habilidades?.length).length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Com LinkedIn</p><p className="text-2xl font-bold">{candidatos?.filter((c) => c.linkedin).length || 0}</p></CardContent></Card>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} /><Input placeholder="Buscar por nome ou habilidade..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" /></div>
        <Button onClick={() => setDialogOpen(true)}><UserPlus size={16} className="mr-1" /> Novo Candidato</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>E-mail</TableHead><TableHead>Telefone</TableHead><TableHead>LinkedIn</TableHead><TableHead>Habilidades</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              {isLoading ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
              !filtered.length ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhum candidato no banco de talentos</TableCell></TableRow> :
              filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.nome}</TableCell>
                  <TableCell>{c.email || "—"}</TableCell>
                  <TableCell>{c.telefone || "—"}</TableCell>
                  <TableCell>{c.linkedin ? <a href={c.linkedin} target="_blank" rel="noopener noreferrer" className="text-primary underline text-sm">Perfil</a> : "—"}</TableCell>
                  <TableCell><div className="flex gap-1 flex-wrap">{c.habilidades?.map((h, i) => <Badge key={i} variant="secondary" className="text-xs">{h}</Badge>)}</div></TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => updateCandidato.mutate({ id: c.id, banco_talentos: false } as any)}>Remover</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Novo Candidato Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Novo Candidato</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>E-mail</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><Label>Telefone</Label><Input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></div>
            </div>
            <div><Label>LinkedIn</Label><Input value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} placeholder="https://linkedin.com/in/..." /></div>
            <div><Label>Habilidades (separadas por vírgula)</Label><Input value={form.habilidades} onChange={(e) => setForm({ ...form, habilidades: e.target.value })} placeholder="React, TypeScript, Node.js" /></div>
            <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} /></div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button><Button type="submit" disabled={createCandidato.isPending}>Cadastrar</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
