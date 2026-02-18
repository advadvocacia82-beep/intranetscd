import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCopaInsumos, useSolicitacoesReposicao, useEscalaLimpeza } from "@/hooks/useCopa";
import { useProfile } from "@/hooks/useProfile";
import { useUserRole } from "@/hooks/useUserRole";
import { useAuth } from "@/hooks/useAuth";
import { AlertTriangle, Plus, Edit, Trash2, CheckCircle, Package, RefreshCw, Calendar, Search } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function CopaCozinha() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { insumos, isLoading: loadingInsumos, createInsumo, updateInsumo, deleteInsumo } = useCopaInsumos();
  const { solicitacoes, isLoading: loadingSol, createSolicitacao, updateStatus } = useSolicitacoesReposicao();
  const { escalas, isLoading: loadingEscala, createEscala, updateEscala, marcarConcluida, deleteEscala } = useEscalaLimpeza();

  const [search, setSearch] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");

  // Insumo dialog
  const [insumoDialog, setInsumoDialog] = useState(false);
  const [editingInsumo, setEditingInsumo] = useState<any>(null);
  const [insumoForm, setInsumoForm] = useState({ nome: "", unidade_medida: "unidade", quantidade_estoque: 0, quantidade_minima: 0, localizacao: "" });

  // Solicitação dialog
  const [solDialog, setSolDialog] = useState(false);
  const [solInsumoId, setSolInsumoId] = useState("");
  const [solQtd, setSolQtd] = useState(1);
  const [solObs, setSolObs] = useState("");

  // Escala dialog
  const [escalaDialog, setEscalaDialog] = useState(false);
  const [editingEscala, setEditingEscala] = useState<any>(null);
  const [escalaForm, setEscalaForm] = useState({ data: "", responsavel_id: "", turno: "integral", observacoes: "" });

  const insumosFiltrados = insumos.filter(i =>
    i.nome.toLowerCase().includes(search.toLowerCase())
  );

  const abaixoMinimo = insumos.filter(i => i.quantidade_estoque < i.quantidade_minima);
  const pendentes = solicitacoes.filter(s => s.status === "pendente");
  const hoje = format(new Date(), "yyyy-MM-dd");
  const escalHoje = escalas.find(e => e.data === hoje);

  function openInsumoEdit(insumo: any) {
    setEditingInsumo(insumo);
    setInsumoForm({ nome: insumo.nome, unidade_medida: insumo.unidade_medida, quantidade_estoque: insumo.quantidade_estoque, quantidade_minima: insumo.quantidade_minima, localizacao: insumo.localizacao || "" });
    setInsumoDialog(true);
  }

  function openInsumoNew() {
    setEditingInsumo(null);
    setInsumoForm({ nome: "", unidade_medida: "unidade", quantidade_estoque: 0, quantidade_minima: 0, localizacao: "" });
    setInsumoDialog(true);
  }

  async function handleSaveInsumo() {
    if (editingInsumo) {
      await updateInsumo.mutateAsync({ id: editingInsumo.id, ...insumoForm });
    } else {
      await createInsumo.mutateAsync({ ...insumoForm, ativo: true });
    }
    setInsumoDialog(false);
  }

  async function handleSolicitacao() {
    await createSolicitacao.mutateAsync({ insumo_id: solInsumoId, quantidade_solicitada: solQtd, observacoes: solObs || undefined });
    setSolDialog(false);
    setSolInsumoId(""); setSolQtd(1); setSolObs("");
  }

  async function handleSaveEscala() {
    if (editingEscala) {
      await updateEscala.mutateAsync({ id: editingEscala.id, ...escalaForm });
    } else {
      await createEscala.mutateAsync({ data: escalaForm.data, responsavel_id: escalaForm.responsavel_id || user!.id, turno: escalaForm.turno, observacoes: escalaForm.observacoes || undefined });
    }
    setEscalaDialog(false);
  }

  const statusColors: Record<string, string> = {
    pendente: "bg-yellow-500/10 text-yellow-700",
    aprovada: "bg-green-500/10 text-green-700",
    rejeitada: "bg-destructive/10 text-destructive",
    "concluída": "bg-primary/10 text-primary",
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Copa/Cozinha</h1>
        <p className="text-muted-foreground">Gestão de estoque, reposições e escala de limpeza</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-full bg-destructive/10 p-3">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Abaixo do mínimo</p>
              <p className="text-2xl font-bold text-destructive">{abaixoMinimo.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-full bg-warning/10 p-3">
              <RefreshCw className="h-5 w-5 text-warning" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Solicitações pendentes</p>
              <p className="text-2xl font-bold">{pendentes.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-full bg-primary/10 p-3">
              <Calendar className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Limpeza hoje</p>
              <p className="text-sm font-semibold">{escalHoje ? `${escalHoje.turno}` : "Não definida"}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="estoque">
        <TabsList>
          <TabsTrigger value="estoque">Estoque</TabsTrigger>
          <TabsTrigger value="solicitacoes">Solicitações</TabsTrigger>
          <TabsTrigger value="escala">Escala de Limpeza</TabsTrigger>
        </TabsList>

        {/* ESTOQUE */}
        <TabsContent value="estoque" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input className="pl-9" placeholder="Buscar insumo..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <Button onClick={openInsumoNew}><Plus className="h-4 w-4 mr-2" />Adicionar Insumo</Button>
          </div>

          {abaixoMinimo.length > 0 && (
            <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive rounded-md px-4 py-2 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {abaixoMinimo.length} insumo(s) abaixo do estoque mínimo: {abaixoMinimo.map(i => i.nome).join(", ")}
            </div>
          )}

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Unidade</TableHead>
                    <TableHead>Estoque Atual</TableHead>
                    <TableHead>Mínimo</TableHead>
                    <TableHead>Localização</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingInsumos ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : insumosFiltrados.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhum insumo cadastrado.</TableCell></TableRow>
                  ) : insumosFiltrados.map(insumo => {
                    const baixo = insumo.quantidade_estoque < insumo.quantidade_minima;
                    return (
                      <TableRow key={insumo.id}>
                        <TableCell className="font-medium">{insumo.nome}</TableCell>
                        <TableCell>{insumo.unidade_medida}</TableCell>
                        <TableCell className={baixo ? "text-destructive font-semibold" : ""}>{insumo.quantidade_estoque}</TableCell>
                        <TableCell>{insumo.quantidade_minima}</TableCell>
                        <TableCell>{insumo.localizacao || "—"}</TableCell>
                        <TableCell>
                          <Badge className={baixo ? "bg-destructive/10 text-destructive" : "bg-green-100 text-green-800"}>
                            {baixo ? "Repor" : "OK"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button size="icon" variant="ghost" onClick={() => openInsumoEdit(insumo)}><Edit className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => { setSolInsumoId(insumo.id); setSolDialog(true); }}>
                              <RefreshCw className="h-4 w-4 text-primary" />
                            </Button>
                            {isAdmin && (
                              <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => deleteInsumo.mutate(insumo.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SOLICITAÇÕES */}
        <TabsContent value="solicitacoes" className="space-y-4">
          <div className="flex justify-between items-center">
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="aprovada">Aprovada</SelectItem>
                <SelectItem value="rejeitada">Rejeitada</SelectItem>
                <SelectItem value="concluída">Concluída</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => setSolDialog(true)}><Plus className="h-4 w-4 mr-2" />Nova Solicitação</Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Insumo</TableHead>
                    <TableHead>Quantidade</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Status</TableHead>
                    {isAdmin && <TableHead>Ações</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingSol ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : solicitacoes.filter(s => filtroStatus === "todos" || s.status === filtroStatus).length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhuma solicitação encontrada.</TableCell></TableRow>
                  ) : solicitacoes
                    .filter(s => filtroStatus === "todos" || s.status === filtroStatus)
                    .map(sol => (
                      <TableRow key={sol.id}>
                        <TableCell className="font-medium">{(sol as any).insumo?.nome || "—"}</TableCell>
                        <TableCell>{sol.quantidade_solicitada} {(sol as any).insumo?.unidade_medida}</TableCell>
                        <TableCell>{format(new Date(sol.created_at), "dd/MM/yyyy", { locale: ptBR })}</TableCell>
                        <TableCell>
                          <Badge className={statusColors[sol.status] || ""}>{sol.status}</Badge>
                        </TableCell>
                        {isAdmin && (
                          <TableCell>
                            {sol.status === "pendente" && (
                              <div className="flex gap-2">
                                <Button size="sm" variant="outline" className="text-primary border-primary" onClick={() => updateStatus.mutate({ id: sol.id, status: "aprovada" })}>Aprovar</Button>
                                <Button size="sm" variant="outline" className="text-destructive border-destructive" onClick={() => updateStatus.mutate({ id: sol.id, status: "rejeitada" })}>Rejeitar</Button>
                              </div>
                            )}
                            {sol.status === "aprovada" && (
                              <Button size="sm" variant="outline" onClick={() => updateStatus.mutate({ id: sol.id, status: "concluída" })}>Concluir</Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ESCALA */}
        <TabsContent value="escala" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => { setEditingEscala(null); setEscalaForm({ data: "", responsavel_id: "", turno: "integral", observacoes: "" }); setEscalaDialog(true); }}>
              <Plus className="h-4 w-4 mr-2" />Adicionar Escala
            </Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Turno</TableHead>
                    <TableHead>Observações</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingEscala ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : escalas.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhuma escala cadastrada.</TableCell></TableRow>
                  ) : escalas.map(escala => (
                    <TableRow key={escala.id}>
                      <TableCell>{format(new Date(escala.data + "T12:00:00"), "dd/MM/yyyy", { locale: ptBR })}</TableCell>
                      <TableCell className="capitalize">{escala.turno}</TableCell>
                      <TableCell>{escala.observacoes || "—"}</TableCell>
                      <TableCell>
                        <Badge className={escala.concluida ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"}>
                          {escala.concluida ? "Concluída" : "Pendente"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          {!escala.concluida && (
                            <Button size="icon" variant="ghost" className="text-primary" onClick={() => marcarConcluida.mutate(escala.id)}>
                              <CheckCircle className="h-4 w-4" />
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" onClick={() => { setEditingEscala(escala); setEscalaForm({ data: escala.data, responsavel_id: escala.responsavel_id, turno: escala.turno, observacoes: escala.observacoes || "" }); setEscalaDialog(true); }}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          {isAdmin && (
                            <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteEscala.mutate(escala.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog Insumo */}
      <Dialog open={insumoDialog} onOpenChange={setInsumoDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingInsumo ? "Editar Insumo" : "Adicionar Insumo"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Nome *</Label>
              <Input value={insumoForm.nome} onChange={e => setInsumoForm(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Café" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Unidade de Medida</Label>
                <Select value={insumoForm.unidade_medida} onValueChange={v => setInsumoForm(f => ({ ...f, unidade_medida: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["unidade", "caixa", "pacote", "litro", "kg"].map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Localização</Label>
                <Input value={insumoForm.localizacao} onChange={e => setInsumoForm(f => ({ ...f, localizacao: e.target.value }))} placeholder="Ex: Armário 1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Estoque Atual</Label>
                <Input type="number" min={0} value={insumoForm.quantidade_estoque} onChange={e => setInsumoForm(f => ({ ...f, quantidade_estoque: +e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Estoque Mínimo</Label>
                <Input type="number" min={0} value={insumoForm.quantidade_minima} onChange={e => setInsumoForm(f => ({ ...f, quantidade_minima: +e.target.value }))} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInsumoDialog(false)}>Cancelar</Button>
            <Button onClick={handleSaveInsumo} disabled={!insumoForm.nome}>{editingInsumo ? "Salvar" : "Adicionar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Solicitação */}
      <Dialog open={solDialog} onOpenChange={setSolDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Solicitar Reposição</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Insumo *</Label>
              <Select value={solInsumoId} onValueChange={setSolInsumoId}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {insumos.map(i => <SelectItem key={i.id} value={i.id}>{i.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Quantidade Solicitada *</Label>
              <Input type="number" min={1} value={solQtd} onChange={e => setSolQtd(+e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Observações</Label>
              <Textarea value={solObs} onChange={e => setSolObs(e.target.value)} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSolDialog(false)}>Cancelar</Button>
            <Button onClick={handleSolicitacao} disabled={!solInsumoId || solQtd < 1}>Enviar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Escala */}
      <Dialog open={escalaDialog} onOpenChange={setEscalaDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingEscala ? "Editar Escala" : "Adicionar Escala de Limpeza"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Data *</Label>
              <Input type="date" value={escalaForm.data} onChange={e => setEscalaForm(f => ({ ...f, data: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Turno</Label>
              <Select value={escalaForm.turno} onValueChange={v => setEscalaForm(f => ({ ...f, turno: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["manhã", "tarde", "noite", "integral"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Observações</Label>
              <Textarea value={escalaForm.observacoes} onChange={e => setEscalaForm(f => ({ ...f, observacoes: e.target.value }))} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEscalaDialog(false)}>Cancelar</Button>
            <Button onClick={handleSaveEscala} disabled={!escalaForm.data}>{editingEscala ? "Salvar" : "Adicionar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
