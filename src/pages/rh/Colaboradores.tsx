import { useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Users, Plus, Search, Pencil, Trash2, Building, RefreshCw, Cloud, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useColaboradores, useCreateColaborador, useUpdateColaborador, useDeleteColaborador,
  useDepartamentos, useCreateDepartamento, useSyncRhAdvbox, useRhSyncRuns, type RhColaborador,
} from "@/hooks/useRH";
import { format } from "date-fns";
import { formatRelativeTime } from "@/lib/dateUtils";

const EMPTY_FORM = {
  nome: "", cpf: "", cargo: "", setor: "", unidade: "", departamento_id: "", telefone: "",
  email_corporativo: "", data_nascimento: "", data_admissao: "", tipo_contrato: "clt",
  salario: "", status: "ativo", endereco: "", observacoes: "",
};

export default function Colaboradores() {
  const { data: colaboradores, isLoading } = useColaboradores();
  const { data: departamentos } = useDepartamentos();
  const { data: syncRuns } = useRhSyncRuns(3);
  const syncAdvbox = useSyncRhAdvbox();
  const createColab = useCreateColaborador();
  const updateColab = useUpdateColaborador();
  const deleteColab = useDeleteColaborador();
  const createDept = useCreateDepartamento();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [origemFilter, setOrigemFilter] = useState("todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deptDialogOpen, setDeptDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RhColaborador | null>(null);
  const [deptName, setDeptName] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);

  const openNew = () => { setEditing(null); setForm(EMPTY_FORM); setDialogOpen(true); };
  const openEdit = (c: RhColaborador) => {
    setEditing(c);
    setForm({
      nome: c.nome, cpf: c.cpf || "", cargo: c.cargo || "", setor: c.setor || "", unidade: c.unidade || "",
      departamento_id: c.departamento_id || "", telefone: c.telefone || "", email_corporativo: c.email_corporativo || "",
      data_nascimento: c.data_nascimento || "", data_admissao: c.data_admissao || "",
      tipo_contrato: c.tipo_contrato || "clt", salario: c.salario ? String(c.salario) : "",
      status: c.status, endereco: c.endereco || "", observacoes: c.observacoes || "",
    });
    setDialogOpen(true);
  };

  const filtered = useMemo(() => (colaboradores ?? []).filter((c) => {
    const q = search.toLowerCase();
    const matchSearch = !q || c.nome.toLowerCase().includes(q) || (c.cargo || "").toLowerCase().includes(q) ||
      (c.setor || "").toLowerCase().includes(q) || (c.email_corporativo || "").toLowerCase().includes(q);
    const matchStatus = statusFilter === "todos" || c.status === statusFilter;
    const matchOrigem = origemFilter === "todos" || (origemFilter === "advbox" ? !!c.advbox_user_id : !c.advbox_user_id);
    return matchSearch && matchStatus && matchOrigem;
  }), [colaboradores, search, statusFilter, origemFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: any = {
      ...form,
      salario: form.salario ? parseFloat(form.salario) : null,
      departamento_id: form.departamento_id || null,
      data_nascimento: form.data_nascimento || null,
      data_admissao: form.data_admissao || null,
      setor: form.setor || null,
      unidade: form.unidade || null,
      observacoes: form.observacoes || null,
    };
    if (editing) updateColab.mutate({ id: editing.id, ...payload }, { onSuccess: () => setDialogOpen(false) });
    else createColab.mutate(payload, { onSuccess: () => setDialogOpen(false) });
  };

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      ativo: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
      inativo: "bg-muted text-muted-foreground",
      ferias: "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300",
      afastado: "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
    };
    return <Badge className={map[s] || ""}>{s.charAt(0).toUpperCase() + s.slice(1)}</Badge>;
  };

  const getDeptName = (id: string | null) => departamentos?.find((d) => d.id === id)?.nome || "—";

  const total = colaboradores?.length ?? 0;
  const doAdvbox = colaboradores?.filter((c) => c.advbox_user_id).length ?? 0;
  const ativos = colaboradores?.filter((c) => c.status === "ativo").length ?? 0;
  const lastRun = syncRuns?.[0];

  return (
    <ModulePage
      title="Colaboradores"
      description="Base única de pessoas — sincronizada com o ADVBOX"
      icon={Users}
      headerAction={
        <Button onClick={() => syncAdvbox.mutate()} disabled={syncAdvbox.isPending}>
          {syncAdvbox.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
          Sincronizar com ADVBOX
        </Button>
      }
    >
      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total de colaboradores</p><p className="text-2xl font-bold text-primary tabular-nums">{total}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Vindos do ADVBOX</p><p className="text-2xl font-bold tabular-nums">{doAdvbox}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Ativos</p><p className="text-2xl font-bold text-emerald-600 tabular-nums">{ativos}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Departamentos</p><p className="text-2xl font-bold tabular-nums">{departamentos?.length ?? 0}</p></CardContent></Card>
      </div>

      {/* Log de sincronização */}
      {lastRun && (
        <Card>
          <CardContent className="py-4 flex flex-wrap items-center gap-3 text-sm">
            {lastRun.status === "success" ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-amber-600" />}
            <span className="font-medium">Última sincronização</span>
            <span className="text-muted-foreground">{formatRelativeTime(lastRun.started_at)}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{lastRun.mensagem || `${lastRun.importados} novos, ${lastRun.atualizados} atualizados`}</span>
            {lastRun.total_advbox > 0 && <Badge variant="secondary" className="text-xs">{lastRun.total_advbox} no ADVBOX</Badge>}
          </CardContent>
        </Card>
      )}

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Buscar por nome, cargo, setor ou e-mail..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos status</SelectItem>
            <SelectItem value="ativo">Ativo</SelectItem>
            <SelectItem value="inativo">Inativo</SelectItem>
            <SelectItem value="ferias">Férias</SelectItem>
            <SelectItem value="afastado">Afastado</SelectItem>
          </SelectContent>
        </Select>
        <Select value={origemFilter} onValueChange={setOrigemFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas as origens</SelectItem>
            <SelectItem value="advbox">ADVBOX</SelectItem>
            <SelectItem value="manual">Só local</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => setDeptDialogOpen(true)}><Building size={16} className="mr-1" /> Departamentos</Button>
        <Button onClick={openNew}><Plus size={16} className="mr-1" /> Novo</Button>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Cargo</TableHead>
                <TableHead>Setor / Departamento</TableHead>
                <TableHead>Contato</TableHead>
                <TableHead>Admissão</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : !filtered.length ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                  Nenhum colaborador encontrado. Use “Sincronizar com ADVBOX” para importar a equipe.
                </TableCell></TableRow>
              ) : filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {c.nome}
                      {c.advbox_user_id && <Cloud size={13} className="text-primary shrink-0" aria-label={`ADVBOX #${c.advbox_user_id}`} />}
                    </div>
                    {c.email_corporativo && <div className="text-xs text-muted-foreground">{c.email_corporativo}</div>}
                  </TableCell>
                  <TableCell>{c.cargo || "—"}</TableCell>
                  <TableCell className="text-sm">
                    {c.setor || "—"}
                    <div className="text-xs text-muted-foreground">{getDeptName(c.departamento_id)}</div>
                  </TableCell>
                  <TableCell className="text-sm">{c.telefone || "—"}</TableCell>
                  <TableCell>{c.data_admissao ? format(new Date(c.data_admissao), "dd/MM/yyyy") : "—"}</TableCell>
                  <TableCell>{statusBadge(c.status)}</TableCell>
                  <TableCell className="text-right space-x-1 whitespace-nowrap">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(c)}><Pencil size={16} /></Button>
                    <Button size="icon" variant="ghost" onClick={() => deleteColab.mutate(c.id)}><Trash2 size={16} className="text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Formulário */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar Colaborador" : "Novo Colaborador"}</DialogTitle>
          </DialogHeader>
          {editing?.advbox_user_id && (
            <p className="text-xs text-muted-foreground">
              Vindo do ADVBOX (#{editing.advbox_user_id}). Nome, cargo e contato podem ser atualizados na próxima sincronização;
              os demais campos são exclusivos da intranet.
            </p>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2"><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required /></div>
              <div><Label>Cargo</Label><Input value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} /></div>
              <div><Label>Setor</Label><Input value={form.setor} onChange={(e) => setForm({ ...form, setor: e.target.value })} placeholder="Jurídico, Financeiro..." /></div>
              <div><Label>Unidade</Label><Input value={form.unidade} onChange={(e) => setForm({ ...form, unidade: e.target.value })} /></div>
              <div>
                <Label>Departamento</Label>
                <Select value={form.departamento_id || "__none__"} onValueChange={(v) => setForm({ ...form, departamento_id: v === "__none__" ? "" : v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Sem departamento</SelectItem>
                    {departamentos?.map((d) => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>CPF</Label><Input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} /></div>
              <div><Label>Telefone / WhatsApp</Label><Input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></div>
              <div><Label>E-mail corporativo</Label><Input type="email" value={form.email_corporativo} onChange={(e) => setForm({ ...form, email_corporativo: e.target.value })} /></div>
              <div><Label>Data de nascimento</Label><Input type="date" value={form.data_nascimento} onChange={(e) => setForm({ ...form, data_nascimento: e.target.value })} /></div>
              <div><Label>Data de admissão</Label><Input type="date" value={form.data_admissao} onChange={(e) => setForm({ ...form, data_admissao: e.target.value })} /></div>
              <div>
                <Label>Tipo de contrato</Label>
                <Select value={form.tipo_contrato} onValueChange={(v) => setForm({ ...form, tipo_contrato: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="clt">CLT</SelectItem>
                    <SelectItem value="associado">Associado</SelectItem>
                    <SelectItem value="estagio">Estágio</SelectItem>
                    <SelectItem value="pj">PJ</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="ferias">Férias</SelectItem>
                    <SelectItem value="afastado">Afastado</SelectItem>
                    <SelectItem value="inativo">Inativo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2"><Label>Endereço</Label><Input value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={3} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createColab.isPending || updateColab.isPending}>Salvar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Departamentos */}
      <Dialog open={deptDialogOpen} onOpenChange={setDeptDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Departamentos</DialogTitle></DialogHeader>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {departamentos?.map((d) => (
              <div key={d.id} className="flex items-center justify-between border rounded-lg px-3 py-2 text-sm">
                <span>{d.nome}</span>
                <Badge variant="secondary" className="text-xs">
                  {colaboradores?.filter((c) => c.departamento_id === d.id).length ?? 0}
                </Badge>
              </div>
            ))}
            {!departamentos?.length && <p className="text-sm text-muted-foreground text-center py-4">Nenhum departamento cadastrado.</p>}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => { e.preventDefault(); if (!deptName.trim()) return; createDept.mutate({ nome: deptName.trim() }, { onSuccess: () => setDeptName("") }); }}
          >
            <Input placeholder="Novo departamento" value={deptName} onChange={(e) => setDeptName(e.target.value)} />
            <Button type="submit" disabled={createDept.isPending}>Adicionar</Button>
          </form>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
