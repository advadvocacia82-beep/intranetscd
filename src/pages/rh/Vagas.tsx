import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Briefcase, Plus, Search, Pencil, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useVagas, useCreateVaga, useUpdateVaga, useDeleteVaga, useDepartamentos, useAplicacoes, useCreateAplicacao, useUpdateAplicacao, useCandidatos, useCreateCandidato, type RhVaga } from "@/hooks/useRH";
import { format } from "date-fns";
import { Link } from "react-router-dom";

const etapas = [
  { value: "recebido", label: "Recebido", color: "bg-muted text-muted-foreground" },
  { value: "analise", label: "Análise", color: "bg-blue-100 text-blue-800" },
  { value: "entrevista_rh", label: "Entrevista RH", color: "bg-yellow-100 text-yellow-800" },
  { value: "entrevista_tecnica", label: "Entrevista Técnica", color: "bg-purple-100 text-purple-800" },
  { value: "oferta", label: "Oferta", color: "bg-green-100 text-green-800" },
  { value: "contratado", label: "Contratado", color: "bg-green-200 text-green-900" },
  { value: "rejeitado", label: "Rejeitado", color: "bg-red-100 text-red-800" },
];

export default function Vagas() {
  const { data: vagas, isLoading } = useVagas();
  const { data: departamentos } = useDepartamentos();
  const createVaga = useCreateVaga();
  const updateVaga = useUpdateVaga();
  const deleteVaga = useDeleteVaga();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailVaga, setDetailVaga] = useState<RhVaga | null>(null);
  const [editing, setEditing] = useState<RhVaga | null>(null);

  const [form, setForm] = useState({ titulo: "", descricao: "", requisitos: "", responsabilidades: "", departamento_id: "", tipo_contrato: "clt", faixa_salarial: "", data_limite: "", status: "rascunho" });

  const openNew = () => { setEditing(null); setForm({ titulo: "", descricao: "", requisitos: "", responsabilidades: "", departamento_id: "", tipo_contrato: "clt", faixa_salarial: "", data_limite: "", status: "rascunho" }); setDialogOpen(true); };
  const openEdit = (v: RhVaga) => { setEditing(v); setForm({ titulo: v.titulo, descricao: v.descricao || "", requisitos: v.requisitos || "", responsabilidades: v.responsabilidades || "", departamento_id: v.departamento_id || "", tipo_contrato: v.tipo_contrato || "clt", faixa_salarial: v.faixa_salarial || "", data_limite: v.data_limite || "", status: v.status }); setDialogOpen(true); };

  const filtered = vagas?.filter((v) => {
    const matchSearch = v.titulo.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "todos" || v.status === statusFilter;
    return matchSearch && matchStatus;
  }) || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, departamento_id: form.departamento_id || null, data_limite: form.data_limite || null };
    if (editing) {
      updateVaga.mutate({ id: editing.id, ...payload } as any, { onSuccess: () => setDialogOpen(false) });
    } else {
      createVaga.mutate(payload as any, { onSuccess: () => setDialogOpen(false) });
    }
  };

  const statusBadge = (s: string) => {
    const map: Record<string, string> = { rascunho: "bg-muted text-muted-foreground", aberta: "bg-green-100 text-green-800", fechada: "bg-red-100 text-red-800", arquivada: "bg-yellow-100 text-yellow-800" };
    return <Badge className={map[s] || ""}>{s.charAt(0).toUpperCase() + s.slice(1)}</Badge>;
  };

  return (
    <ModulePage title="Vagas" description="Recrutamento e seleção de candidatos" icon={Briefcase}>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total</p><p className="text-2xl font-bold">{vagas?.length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Abertas</p><p className="text-2xl font-bold text-green-600">{vagas?.filter((v) => v.status === "aberta").length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Rascunhos</p><p className="text-2xl font-bold text-muted-foreground">{vagas?.filter((v) => v.status === "rascunho").length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Fechadas</p><p className="text-2xl font-bold text-destructive">{vagas?.filter((v) => v.status === "fechada").length || 0}</p></CardContent></Card>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} /><Input placeholder="Buscar vagas..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" /></div>
        <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos</SelectItem><SelectItem value="aberta">Aberta</SelectItem><SelectItem value="rascunho">Rascunho</SelectItem><SelectItem value="fechada">Fechada</SelectItem></SelectContent></Select>
        <Button onClick={openNew}><Plus size={16} className="mr-1" /> Nova Vaga</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Título</TableHead><TableHead>Departamento</TableHead><TableHead>Contrato</TableHead><TableHead>Limite</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
            <TableBody>
              {isLoading ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
              !filtered.length ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhuma vaga</TableCell></TableRow> :
              filtered.map((v) => (
                <TableRow key={v.id} className="cursor-pointer" onClick={() => setDetailVaga(v)}>
                  <TableCell className="font-medium">{v.titulo}</TableCell>
                  <TableCell>{departamentos?.find((d) => d.id === v.departamento_id)?.nome || "—"}</TableCell>
                  <TableCell className="uppercase text-xs">{v.tipo_contrato}</TableCell>
                  <TableCell>{v.data_limite ? format(new Date(v.data_limite), "dd/MM/yyyy") : "—"}</TableCell>
                  <TableCell>{statusBadge(v.status)}</TableCell>
                  <TableCell className="text-right space-x-1" onClick={(e) => e.stopPropagation()}>
                    <Button size="icon" variant="ghost" onClick={() => openEdit(v)}><Pencil size={16} /></Button>
                    <Button size="icon" variant="ghost" onClick={() => deleteVaga.mutate(v.id)}><Trash2 size={16} className="text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Vaga Form */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Editar Vaga" : "Nova Vaga"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div><Label>Título *</Label><Input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} required /></div>
            <div><Label>Descrição</Label><Textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={3} /></div>
            <div><Label>Requisitos</Label><Textarea value={form.requisitos} onChange={(e) => setForm({ ...form, requisitos: e.target.value })} rows={2} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Departamento</Label><Select value={form.departamento_id || "__none__"} onValueChange={(v) => setForm({ ...form, departamento_id: v === "__none__" ? "" : v })}><SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger><SelectContent><SelectItem value="__none__">Nenhum</SelectItem>{departamentos?.map((d) => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Contrato</Label><Select value={form.tipo_contrato} onValueChange={(v) => setForm({ ...form, tipo_contrato: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="clt">CLT</SelectItem><SelectItem value="pj">PJ</SelectItem><SelectItem value="estagio">Estágio</SelectItem></SelectContent></Select></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Faixa Salarial</Label><Input value={form.faixa_salarial} onChange={(e) => setForm({ ...form, faixa_salarial: e.target.value })} placeholder="Ex: R$ 3.000 - R$ 5.000" /></div>
              <div><Label>Data Limite</Label><Input type="date" value={form.data_limite} onChange={(e) => setForm({ ...form, data_limite: e.target.value })} /></div>
            </div>
            <div><Label>Status</Label><Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="rascunho">Rascunho</SelectItem><SelectItem value="aberta">Aberta</SelectItem><SelectItem value="fechada">Fechada</SelectItem></SelectContent></Select></div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button><Button type="submit" disabled={createVaga.isPending || updateVaga.isPending}>Salvar</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Vaga Detail / Kanban */}
      {detailVaga && <VagaKanbanDialog vaga={detailVaga} open={!!detailVaga} onOpenChange={(o) => !o && setDetailVaga(null)} />}
    </ModulePage>
  );
}

function VagaKanbanDialog({ vaga, open, onOpenChange }: { vaga: RhVaga; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: aplicacoes } = useAplicacoes(vaga.id);
  const { data: candidatos } = useCandidatos();
  const createAplicacao = useCreateAplicacao();
  const updateAplicacao = useUpdateAplicacao();
  const createCandidato = useCreateCandidato();

  const [addOpen, setAddOpen] = useState(false);
  const [newCandidato, setNewCandidato] = useState({ nome: "", email: "", telefone: "" });

  const columns = etapas;

  const handleAddExisting = (candidatoId: string) => {
    createAplicacao.mutate({ candidato_id: candidatoId, vaga_id: vaga.id } as any);
    setAddOpen(false);
  };

  const handleAddNew = async () => {
    if (!newCandidato.nome) return;
    const result = await createCandidato.mutateAsync(newCandidato as any);
    if (result) {
      createAplicacao.mutate({ candidato_id: result.id, vaga_id: vaga.id } as any);
    }
    setNewCandidato({ nome: "", email: "", telefone: "" });
    setAddOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{vaga.titulo} — Pipeline de Candidatos</DialogTitle></DialogHeader>

        <div className="flex justify-end mb-4"><Button size="sm" onClick={() => setAddOpen(true)}><Plus size={14} className="mr-1" /> Adicionar Candidato</Button></div>

        <div className="flex gap-3 overflow-x-auto pb-4">
          {columns.map((col) => {
            const items = aplicacoes?.filter((a) => a.etapa === col.value) || [];
            return (
              <div key={col.value} className="min-w-[180px] flex-shrink-0">
                <div className="flex items-center gap-2 mb-2"><Badge className={col.color}>{col.label}</Badge><span className="text-xs text-muted-foreground">{items.length}</span></div>
                <div className="space-y-2">
                  {items.map((app) => (
                    <Card key={app.id} className="p-3">
                      <p className="text-sm font-medium">{(app as any).rh_candidatos?.nome || "Candidato"}</p>
                      <p className="text-xs text-muted-foreground">{(app as any).rh_candidatos?.email || ""}</p>
                      <div className="flex gap-1 mt-2 flex-wrap">
                        {columns.filter((c) => c.value !== app.etapa && c.value !== "recebido").slice(0, 3).map((c) => (
                          <Button key={c.value} size="sm" variant="ghost" className="text-[10px] h-6 px-1.5" onClick={() => updateAplicacao.mutate({ id: app.id, etapa: c.value } as any)}>
                            → {c.label}
                          </Button>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Candidato Dialog */}
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Adicionar Candidato</DialogTitle></DialogHeader>
            <div className="space-y-4">
              {candidatos && candidatos.length > 0 && (
                <div>
                  <Label>Candidato Existente</Label>
                  <Select onValueChange={handleAddExisting}><SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger><SelectContent>{candidatos.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome} ({c.email || "sem email"})</SelectItem>)}</SelectContent></Select>
                </div>
              )}
              <div className="border-t pt-4"><p className="text-sm font-medium mb-2">Ou cadastrar novo</p>
                <div className="space-y-2">
                  <Input placeholder="Nome *" value={newCandidato.nome} onChange={(e) => setNewCandidato({ ...newCandidato, nome: e.target.value })} />
                  <Input placeholder="E-mail" value={newCandidato.email} onChange={(e) => setNewCandidato({ ...newCandidato, email: e.target.value })} />
                  <Input placeholder="Telefone" value={newCandidato.telefone} onChange={(e) => setNewCandidato({ ...newCandidato, telefone: e.target.value })} />
                  <Button onClick={handleAddNew} disabled={createCandidato.isPending} className="w-full">Cadastrar e Adicionar</Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
