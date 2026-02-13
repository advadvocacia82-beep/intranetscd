import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useCentrosCusto, useCreateCentroCusto, useUpdateCentroCusto, useDeleteCentroCusto, type CentroCusto } from "@/hooks/useFinanceiro";

export default function CentrosCusto() {
  const { data: centros, isLoading } = useCentrosCusto();
  const createCC = useCreateCentroCusto();
  const updateCC = useUpdateCentroCusto();
  const deleteCC = useDeleteCentroCusto();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CentroCusto | null>(null);
  const [form, setForm] = useState({ nome: "", descricao: "", ativo: true });

  const openNew = () => { setEditing(null); setForm({ nome: "", descricao: "", ativo: true }); setDialogOpen(true); };
  const openEdit = (cc: CentroCusto) => { setEditing(cc); setForm({ nome: cc.nome, descricao: cc.descricao || "", ativo: cc.ativo }); setDialogOpen(true); };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      updateCC.mutate({ id: editing.id, ...form } as any, { onSuccess: () => setDialogOpen(false) });
    } else {
      createCC.mutate(form as any, { onSuccess: () => setDialogOpen(false) });
    }
  };

  return (
    <ModulePage title="Centros de Custo" description="Organize suas despesas por categorias" icon={DollarSign}>
      <div className="flex justify-end mb-4">
        <Button onClick={openNew}><Plus size={16} className="mr-1" /> Novo Centro</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : !centros?.length ? (
                <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Nenhum centro de custo</TableCell></TableRow>
              ) : centros.map((cc) => (
                <TableRow key={cc.id}>
                  <TableCell className="font-medium">{cc.nome}</TableCell>
                  <TableCell>{cc.descricao || "—"}</TableCell>
                  <TableCell><Badge variant={cc.ativo ? "default" : "secondary"}>{cc.ativo ? "Ativo" : "Inativo"}</Badge></TableCell>
                  <TableCell className="text-right space-x-1">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(cc)}><Pencil size={16} /></Button>
                    <Button size="icon" variant="ghost" onClick={() => deleteCC.mutate(cc.id)}><Trash2 size={16} className="text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? "Editar Centro de Custo" : "Novo Centro de Custo"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required /></div>
            <div><Label>Descrição</Label><Textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
            <div className="flex items-center gap-2"><Switch checked={form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} /><Label>Ativo</Label></div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createCC.isPending || updateCC.isPending}>Salvar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
