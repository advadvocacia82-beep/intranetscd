import { useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Users, Plus, Search, Pencil, Trash2, Building, RefreshCw, Cloud, CheckCircle2, AlertTriangle, Loader2, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { RHModuleNav } from "@/components/rh/RHModuleNav";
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
  const initials = (name: string) => name.split(" ").filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  const metric = (value: number, tone = "text-foreground") => isLoading
    ? <Skeleton className="mt-2 h-7 w-12" />
    : <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>;

  return (
    <div className="-m-4 flex min-h-[calc(100vh-5rem)] overflow-hidden rounded-lg border border-border bg-card shadow-sm sm:-m-6">
      <RHModuleNav />
      <div className="min-w-0 flex-1 overflow-auto bg-background p-4 sm:p-6">
      <ModulePage
        title="Colaboradores"
        description="Equipe real sincronizada com o ADVBOX e complementada pela intranet"
        icon={Users}
        headerAction={
          <Button onClick={() => syncAdvbox.mutate()} disabled={syncAdvbox.isPending} className="min-w-44">
            {syncAdvbox.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {syncAdvbox.isPending ? "Sincronizando..." : "Sincronizar ADVBOX"}
          </Button>
        }
      >
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="rounded-lg shadow-none"><CardContent className="p-4"><p className="text-xs font-medium text-muted-foreground">Total de colaboradores</p>{metric(total, "text-primary")}</CardContent></Card>
        <Card className="rounded-lg shadow-none"><CardContent className="p-4"><p className="text-xs font-medium text-muted-foreground">Sincronizados</p>{metric(doAdvbox)}</CardContent></Card>
        <Card className="rounded-lg shadow-none"><CardContent className="p-4"><p className="text-xs font-medium text-muted-foreground">Ativos</p>{metric(ativos, "text-success")}</CardContent></Card>
        <Card className="rounded-lg shadow-none"><CardContent className="p-4"><p className="text-xs font-medium text-muted-foreground">Departamentos</p>{metric(departamentos?.length ?? 0)}</CardContent></Card>
      </div>

      {/* Log de sincronização */}
      {lastRun && (
        <div className="flex flex-wrap items-center gap-2 border-y border-border bg-card px-1 py-3 text-xs">
            {lastRun.status === "success" ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-amber-600" />}
            <span className="font-medium">Última sincronização</span>
            <span className="text-muted-foreground">{formatRelativeTime(lastRun.started_at)}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{lastRun.mensagem || `${lastRun.importados} novos, ${lastRun.atualizados} atualizados`}</span>
            {lastRun.total_advbox > 0 && <Badge variant="secondary" className="text-xs">{lastRun.total_advbox} no ADVBOX</Badge>}
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Buscar por nome, cargo, setor ou e-mail..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full lg:w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos status</SelectItem>
            <SelectItem value="ativo">Ativo</SelectItem>
            <SelectItem value="inativo">Inativo</SelectItem>
            <SelectItem value="ferias">Férias</SelectItem>
            <SelectItem value="afastado">Afastado</SelectItem>
          </SelectContent>
        </Select>
        <Select value={origemFilter} onValueChange={setOrigemFilter}>
          <SelectTrigger className="w-full lg:w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas as origens</SelectItem>
            <SelectItem value="advbox">ADVBOX</SelectItem>
            <SelectItem value="manual">Só local</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => setDeptDialogOpen(true)}><Building size={16} className="mr-1" /> Departamentos</Button>
        <Button onClick={openNew}><Plus size={16} className="mr-1" /> Novo</Button>
      </div>

      <Card className="overflow-hidden rounded-lg shadow-none">
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Colaborador</TableHead>
                <TableHead>Cargo / Departamento</TableHead>
                <TableHead>Contato</TableHead>
                <TableHead>Admissão</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-12 text-right"><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell><div className="flex items-center gap-3"><Skeleton className="h-9 w-9 rounded-full" /><div><Skeleton className="h-4 w-36" /><Skeleton className="mt-1 h-3 w-24" /></div></div></TableCell>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-14" /></TableCell>
                    <TableCell><Skeleton className="h-8 w-8" /></TableCell>
                  </TableRow>
                ))
              ) : !filtered.length ? (
                <TableRow><TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                  Nenhum colaborador encontrado. Use “Sincronizar com ADVBOX” para importar a equipe.
                </TableCell></TableRow>
              ) : filtered.map((c) => (
                <TableRow key={c.id} className="group">
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9 border border-border">
                        <AvatarImage src={c.foto_url || undefined} alt={c.nome} />
                        <AvatarFallback className="bg-secondary text-xs font-semibold text-secondary-foreground">{initials(c.nome)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span className="truncate">{c.nome}</span>
                          {c.advbox_user_id && <Cloud size={13} className="shrink-0 text-primary" aria-label={`ADVBOX #${c.advbox_user_id}`} />}
                        </div>
                        <div className="text-xs text-muted-foreground">{c.email_corporativo || (c.advbox_user_id ? `ADVBOX #${c.advbox_user_id}` : "Sem e-mail cadastrado")}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">
                    <p className={c.cargo && c.cargo !== "Não informado" ? "font-medium" : "text-muted-foreground"}>{c.cargo && c.cargo !== "Não informado" ? c.cargo : "Cargo pendente"}</p>
                    <div className="text-xs text-muted-foreground">{c.setor || getDeptName(c.departamento_id) || "Departamento pendente"}</div>
                  </TableCell>
                  <TableCell className="text-sm">{c.telefone || <span className="text-muted-foreground">Não informado</span>}</TableCell>
                  <TableCell>{c.data_admissao ? format(new Date(c.data_admissao), "dd/MM/yyyy") : "—"}</TableCell>
                  <TableCell>{statusBadge(c.status)}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label={`Ações de ${c.nome}`}><MoreHorizontal size={16} /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openEdit(c)}><Pencil className="mr-2 h-4 w-4" /> Abrir ficha e editar</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => deleteColab.mutate(c.id)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Excluir registro</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
      </div>
    </div>
  );
}
