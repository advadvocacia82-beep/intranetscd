import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Users, Plus, Search, Pencil, Trash2, Building, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useColaboradores, useCreateColaborador, useUpdateColaborador, useDeleteColaborador, useDepartamentos, useCreateDepartamento, type RhColaborador } from "@/hooks/useRH";
import { useAdvboxUsers } from "@/hooks/useAdvbox";
import { format } from "date-fns";

export default function Colaboradores() {
  const { data: colaboradores, isLoading } = useColaboradores();
  const { data: departamentos } = useDepartamentos();
  const { data: advboxUsers, isLoading: loadingAdvbox } = useAdvboxUsers();
  const createColab = useCreateColaborador();
  const updateColab = useUpdateColaborador();
  const deleteColab = useDeleteColaborador();
  const createDept = useCreateDepartamento();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deptDialogOpen, setDeptDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RhColaborador | null>(null);
  const [deptName, setDeptName] = useState("");

  const [form, setForm] = useState({ nome: "", cpf: "", cargo: "", departamento_id: "", telefone: "", email_corporativo: "", data_admissao: "", tipo_contrato: "clt", salario: "", status: "ativo", endereco: "" });

  const openNew = () => { setEditing(null); setForm({ nome: "", cpf: "", cargo: "", departamento_id: "", telefone: "", email_corporativo: "", data_admissao: "", tipo_contrato: "clt", salario: "", status: "ativo", endereco: "" }); setDialogOpen(true); };
  const openEdit = (c: RhColaborador) => { setEditing(c); setForm({ nome: c.nome, cpf: c.cpf || "", cargo: c.cargo, departamento_id: c.departamento_id || "", telefone: c.telefone || "", email_corporativo: c.email_corporativo || "", data_admissao: c.data_admissao || "", tipo_contrato: c.tipo_contrato || "clt", salario: c.salario ? String(c.salario) : "", status: c.status, endereco: c.endereco || "" }); setDialogOpen(true); };

  const filtered = colaboradores?.filter((c) => {
    const matchSearch = c.nome.toLowerCase().includes(search.toLowerCase()) || c.cargo.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "todos" || c.status === statusFilter;
    return matchSearch && matchStatus;
  }) || [];

  const filteredAdvbox = advboxUsers?.filter((u: any) =>
    (u.nome || u.name || "").toLowerCase().includes(search.toLowerCase())
  ) || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...form, salario: form.salario ? parseFloat(form.salario) : null, departamento_id: form.departamento_id || null };
    if (editing) {
      updateColab.mutate({ id: editing.id, ...payload } as any, { onSuccess: () => setDialogOpen(false) });
    } else {
      createColab.mutate(payload as any, { onSuccess: () => setDialogOpen(false) });
    }
  };

  const statusBadge = (s: string) => {
    const map: Record<string, string> = { ativo: "bg-green-100 text-green-800", inativo: "bg-muted text-muted-foreground", ferias: "bg-blue-100 text-blue-800", afastado: "bg-yellow-100 text-yellow-800" };
    return <Badge className={map[s] || ""}>{s.charAt(0).toUpperCase() + s.slice(1)}</Badge>;
  };

  const getDeptName = (id: string | null) => departamentos?.find((d) => d.id === id)?.nome || "—";

  const totalAdvbox = advboxUsers?.length || 0;
  const totalLocal = colaboradores?.length || 0;

  return (
    <ModulePage title="Colaboradores" description="Gestão de equipe e organograma" icon={Users}>
      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Equipe ADVBox</p><p className="text-2xl font-bold text-primary">{totalAdvbox}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Cadastro Local</p><p className="text-2xl font-bold">{totalLocal}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Ativos (Local)</p><p className="text-2xl font-bold text-green-600">{colaboradores?.filter((c) => c.status === "ativo").length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Departamentos</p><p className="text-2xl font-bold">{departamentos?.length || 0}</p></CardContent></Card>
      </div>

      {/* Search + actions */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} /><Input placeholder="Buscar..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" /></div>
        <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos</SelectItem><SelectItem value="ativo">Ativo</SelectItem><SelectItem value="inativo">Inativo</SelectItem><SelectItem value="ferias">Férias</SelectItem></SelectContent></Select>
        <Button variant="outline" onClick={() => setDeptDialogOpen(true)}><Building size={16} className="mr-1" /> Departamentos</Button>
        <Button onClick={openNew}><Plus size={16} className="mr-1" /> Novo Colaborador</Button>
      </div>

      <Tabs defaultValue="advbox" className="space-y-4">
        <TabsList>
          <TabsTrigger value="advbox"><Globe size={14} className="mr-1" /> Equipe ADVBox ({totalAdvbox})</TabsTrigger>
          <TabsTrigger value="local"><Users size={14} className="mr-1" /> Cadastro Local ({totalLocal})</TabsTrigger>
        </TabsList>

        {/* ADVBox Users Tab */}
        <TabsContent value="advbox">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>E-mail</TableHead><TableHead>Telefone</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {loadingAdvbox ? <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Carregando equipe ADVBox...</TableCell></TableRow> :
                  !filteredAdvbox.length ? <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Nenhum membro encontrado</TableCell></TableRow> :
                  filteredAdvbox.map((u: any, i: number) => (
                    <TableRow key={u.id || i}>
                      <TableCell className="font-medium">{u.nome || u.name || "—"}</TableCell>
                      <TableCell>{u.email || "—"}</TableCell>
                      <TableCell>{u.telefone_celular || u.phone || "—"}</TableCell>
                      <TableCell><Badge className="bg-green-100 text-green-800">Ativo</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Local Tab */}
        <TabsContent value="local">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Cargo</TableHead><TableHead>Departamento</TableHead><TableHead>Admissão</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
                <TableBody>
                  {isLoading ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
                  !filtered.length ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhum colaborador</TableCell></TableRow> :
                  filtered.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.nome}</TableCell>
                      <TableCell>{c.cargo}</TableCell>
                      <TableCell>{getDeptName(c.departamento_id)}</TableCell>
                      <TableCell>{c.data_admissao ? format(new Date(c.data_admissao), "dd/MM/yyyy") : "—"}</TableCell>
                      <TableCell>{statusBadge(c.status)}</TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(c)}><Pencil size={16} /></Button>
                        <Button size="icon" variant="ghost" onClick={() => deleteColab.mutate(c.id)}><Trash2 size={16} className="text-destructive" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Colaborador Form */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Editar Colaborador" : "Novo Colaborador"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required /></div>
              <div><Label>CPF</Label><Input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Cargo *</Label><Input value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} required /></div>
              <div><Label>Departamento</Label><Select value={form.departamento_id || "__none__"} onValueChange={(v) => setForm({ ...form, departamento_id: v === "__none__" ? "" : v })}><SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger><SelectContent><SelectItem value="__none__">Nenhum</SelectItem>{departamentos?.map((d) => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Telefone</Label><Input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></div>
              <div><Label>E-mail Corp.</Label><Input value={form.email_corporativo} onChange={(e) => setForm({ ...form, email_corporativo: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>Admissão</Label><Input type="date" value={form.data_admissao} onChange={(e) => setForm({ ...form, data_admissao: e.target.value })} /></div>
              <div><Label>Contrato</Label><Select value={form.tipo_contrato} onValueChange={(v) => setForm({ ...form, tipo_contrato: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="clt">CLT</SelectItem><SelectItem value="pj">PJ</SelectItem><SelectItem value="estagio">Estágio</SelectItem><SelectItem value="temporario">Temporário</SelectItem></SelectContent></Select></div>
              <div><Label>Salário</Label><Input type="number" step="0.01" value={form.salario} onChange={(e) => setForm({ ...form, salario: e.target.value })} /></div>
            </div>
            <div><Label>Status</Label><Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ativo">Ativo</SelectItem><SelectItem value="inativo">Inativo</SelectItem><SelectItem value="ferias">Férias</SelectItem><SelectItem value="afastado">Afastado</SelectItem></SelectContent></Select></div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button><Button type="submit" disabled={createColab.isPending || updateColab.isPending}>Salvar</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Departamentos Dialog */}
      <Dialog open={deptDialogOpen} onOpenChange={setDeptDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Departamentos</DialogTitle></DialogHeader>
          <div className="flex gap-2 mb-4"><Input placeholder="Nome do departamento..." value={deptName} onChange={(e) => setDeptName(e.target.value)} /><Button onClick={() => { if (deptName) { createDept.mutate({ nome: deptName } as any); setDeptName(""); } }} disabled={createDept.isPending}>Adicionar</Button></div>
          <div className="space-y-2">{departamentos?.map((d) => <div key={d.id} className="flex items-center justify-between p-2 border rounded"><span className="text-sm font-medium">{d.nome}</span>{d.descricao && <span className="text-xs text-muted-foreground">{d.descricao}</span>}</div>)}{!departamentos?.length && <p className="text-sm text-muted-foreground text-center py-4">Nenhum departamento cadastrado</p>}</div>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
