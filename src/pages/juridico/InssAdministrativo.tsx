import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import ModulePage from "@/components/layout/ModulePage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, Search, Send, TestTube, Copy, FileText, Settings } from "lucide-react";
import { useInssAdministrativo, type InssRecord } from "@/hooks/useInssAdministrativo";
import { useInssAlertaConfig, type InssDestinatario } from "@/hooks/useInssAlertaConfig";
import { useInssAdminStatus, useInssAdminPedidos, type InssAdminOption } from "@/hooks/useInssAdminOptions";
import { useAuth } from "@/hooks/useAuth";
import { maskCPF, maskPhone, unmask } from "@/lib/masks";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";

function validateCPF(cpf: string): boolean {
  const stripped = unmask(cpf);
  if (stripped.length !== 11 || /^(\d)\1+$/.test(stripped)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(stripped[i]) * (10 - i);
  let rest = (sum * 10) % 11;
  if (rest === 10) rest = 0;
  if (rest !== parseInt(stripped[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(stripped[i]) * (11 - i);
  rest = (sum * 10) % 11;
  if (rest === 10) rest = 0;
  return rest === parseInt(stripped[10]);
}

/* ── Componente de gerenciamento de opções dinâmicas ── */
function OptionsManager({ title, options, isLoading, onCreate, onUpdate, onRemove }: {
  title: string;
  options: InssAdminOption[];
  isLoading: boolean;
  onCreate: (nome: string) => void;
  onUpdate: (id: string, data: Partial<InssAdminOption>) => void;
  onRemove: (id: string) => void;
}) {
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const handleAdd = () => {
    const trimmed = newName.trim();
    if (!trimmed) { toast.error("Informe um nome"); return; }
    if (options.some((o) => o.nome.toLowerCase() === trimmed.toLowerCase())) {
      toast.error("Já existe um item com esse nome");
      return;
    }
    onCreate(trimmed);
    setNewName("");
  };

  const handleSaveEdit = (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    if (options.some((o) => o.id !== id && o.nome.toLowerCase() === trimmed.toLowerCase())) {
      toast.error("Já existe um item com esse nome");
      return;
    }
    onUpdate(id, { nome: trimmed });
    setEditingId(null);
  };

  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input placeholder={`Novo ${title.toLowerCase()}...`} value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleAdd()} />
          <Button onClick={handleAdd} size="sm"><Plus className="mr-1 h-4 w-4" /> Adicionar</Button>
        </div>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : options.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-3">Nenhum item cadastrado</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Ativo</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {options.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    {editingId === o.id ? (
                      <div className="flex gap-2">
                        <Input value={editName} onChange={(e) => setEditName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSaveEdit(o.id)} className="h-8" />
                        <Button size="sm" variant="outline" onClick={() => handleSaveEdit(o.id)}>OK</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>✕</Button>
                      </div>
                    ) : (
                      o.nome
                    )}
                  </TableCell>
                  <TableCell>
                    <Switch checked={o.ativo} onCheckedChange={(v) => onUpdate(o.id, { ativo: v })} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex gap-1 justify-end">
                      <Button variant="ghost" size="icon" onClick={() => { setEditingId(o.id); setEditName(o.nome); }}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => onRemove(o.id)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/** Motivo legível de um envio que não saiu para ninguém. */
function falhaEnvio(data: unknown): string {
  const r = ((data as any)?.results ?? []) as Array<{ nome?: string; error?: string }>;
  const motivo = r.map((x) => x.error).filter(Boolean)[0];
  return `A mensagem não foi enviada${motivo ? `: ${motivo}` : "."}`;
}

export default function InssAdministrativo() {
  const { user } = useAuth();
  const { data: records, isLoading, createRecord, updateRecord, deleteRecord } = useInssAdministrativo();
  const { config, updateConfig, destinatarios, addDestinatario, updateDestinatario, deleteDestinatario } = useInssAlertaConfig();
  const statusOpts = useInssAdminStatus();
  const pedidoOpts = useInssAdminPedidos();
  const qc = useQueryClient();

  /**
   * Os registros guardam o NOME do status/pedido. Renomear uma opção sem atualizar os registros deixava os casos
   * antigos "órfãos" (somem do filtro e abrem com o campo em branco). Atualiza os registros junto.
   */
  const renomearOpcao = async (
    campo: "status" | "pedido",
    opcoes: InssAdminOption[],
    id: string,
    data: Partial<InssAdminOption>,
    salvarOpcao: () => void,
  ) => {
    const antigo = opcoes.find((o) => o.id === id)?.nome;
    salvarOpcao();
    const novoNome = (data as { nome?: string }).nome;
    if (!antigo || !novoNome || antigo === novoNome) return;
    const { error } = await supabase.from("inss_administrativo" as any).update({ [campo]: novoNome } as any).eq(campo, antigo);
    if (error) toast.error(`A opção foi renomeada, mas os registros antigos não foram atualizados: ${error.message}`);
    qc.invalidateQueries({ queryKey: ["inss-administrativo"] });
  };

  const activeStatuses = (statusOpts.data || []).filter((s) => s.ativo);
  const activePedidos = (pedidoOpts.data || []).filter((p) => p.ativo);

  // Registros state
  const [search, setSearch] = useState("");
  const [filterPedido, setFilterPedido] = useState("todos");
  const [filterStatus, setFilterStatus] = useState("todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<InssRecord | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({ cliente: "", cpf: "", numero_protocolo: "", pedido: "", status: "", observacoes: "" });

  // Config state
  const [mensagem, setMensagem] = useState("");
  const [destForm, setDestForm] = useState({ nome: "", telefone: "" });
  const [editingDest, setEditingDest] = useState<InssDestinatario | null>(null);
  const [destDialogOpen, setDestDialogOpen] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);

  if (config && !configLoaded) {
    setMensagem(config.mensagem_automatica);
    setConfigLoaded(true);
  }

  const allStatuses = statusOpts.data || [];
  const allPedidos = pedidoOpts.data || [];

  const filtered = (records || []).filter((r) => {
    const q = search.toLowerCase();
    const matchSearch = !q || r.cliente.toLowerCase().includes(q) || r.cpf.includes(q) || r.numero_protocolo.includes(q);
    const matchPedido = filterPedido === "todos" || r.pedido === filterPedido;
    const matchStatus = filterStatus === "todos" || r.status === filterStatus;
    return matchSearch && matchPedido && matchStatus;
  });

  const openCreate = () => {
    setEditingRecord(null);
    setForm({ cliente: "", cpf: "", numero_protocolo: "", pedido: "", status: activeStatuses[0]?.nome || "", observacoes: "" });
    setDialogOpen(true);
  };

  const openEdit = (r: InssRecord) => {
    setEditingRecord(r);
    setForm({ cliente: r.cliente, cpf: maskCPF(r.cpf), numero_protocolo: r.numero_protocolo, pedido: r.pedido, status: r.status, observacoes: r.observacoes || "" });
    setDialogOpen(true);
  };

  const handleSave = () => {
    if (!form.cliente || !form.cpf || !form.numero_protocolo || !form.pedido || !form.status) {
      toast.error("Preencha todos os campos obrigatórios");
      return;
    }
    const cpfClean = unmask(form.cpf);
    if (!validateCPF(cpfClean)) {
      toast.error("CPF inválido");
      return;
    }
    const payload = { ...form, cpf: cpfClean };
    // Fecha só depois de salvar: se der erro, o que foi digitado continua na tela.
    const fechar = { onSuccess: () => setDialogOpen(false) };
    if (editingRecord) {
      // Na edição NÃO troca o dono do registro (antes o registro passava para quem editou e sumia para o colega).
      updateRecord.mutate({ id: editingRecord.id, ...payload }, fechar);
    } else {
      createRecord.mutate({ ...payload, user_id: user!.id } as any, fechar);
    }
  };

  const handleDelete = () => {
    if (deleteId) deleteRecord.mutate(deleteId);
    setDeleteId(null);
  };

  // Config handlers
  const handleSaveConfig = () => {
    if (!config) return;
    updateConfig.mutate({ id: config.id, mensagem_automatica: mensagem });
  };

  const handleToggleEnvio = () => {
    if (!config) return;
    if (!config.envio_ativo && destinatarios.length === 0) {
      toast.error("Cadastre ao menos 1 destinatário antes de ativar");
      return;
    }
    updateConfig.mutate({ id: config.id, envio_ativo: !config.envio_ativo });
  };

  const openDestCreate = () => {
    if (destinatarios.length >= 10) {
      toast.error("Limite de 10 destinatários atingido");
      return;
    }
    setEditingDest(null);
    setDestForm({ nome: "", telefone: "" });
    setDestDialogOpen(true);
  };

  const openDestEdit = (d: InssDestinatario) => {
    setEditingDest(d);
    setDestForm({ nome: d.nome, telefone: maskPhone(d.telefone) });
    setDestDialogOpen(true);
  };

  const handleSaveDest = () => {
    if (!destForm.nome || !destForm.telefone) {
      toast.error("Preencha nome e telefone");
      return;
    }
    const tel = unmask(destForm.telefone);
    if (tel.length < 10) {
      toast.error("Telefone inválido");
      return;
    }
    if (editingDest) {
      updateDestinatario.mutate({ id: editingDest.id, nome: destForm.nome, telefone: tel });
    } else {
      addDestinatario.mutate({ nome: destForm.nome, telefone: tel });
    }
    setDestDialogOpen(false);
  };

  const handleSendTest = async () => {
    if (destinatarios.length === 0) {
      toast.error("Nenhum destinatário cadastrado");
      return;
    }
    setSendingTest(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-inss-reminder", {
        body: { test: true, destinatarioId: destinatarios[0].id },
      });
      if (error) throw error;
      if ((data as any)?.success === false) throw new Error(falhaEnvio(data));
      toast.success("Teste enviado com sucesso!");
    } catch (e: any) {
      toast.error(e.message || "Erro ao enviar teste");
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendNow = async () => {
    if (destinatarios.filter((d) => d.ativo).length === 0) {
      toast.error("Nenhum destinatário ativo");
      return;
    }
    setSendingAll(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-inss-reminder", {
        body: { test: false },
      });
      if (error) throw error;
      if ((data as any)?.success === false) throw new Error(falhaEnvio(data));
      const r = (data as any)?.results ?? [];
      const falhas = r.filter((x: any) => x.status !== "queued").length;
      if (falhas > 0) toast.warning(`Enviado para ${r.length - falhas} de ${r.length} destinatário(s). ${falhas} falharam.`);
      else toast.success("Mensagem enviada para todos os destinatários!");
    } catch (e: any) {
      toast.error(e.message || "Erro ao enviar");
    } finally {
      setSendingAll(false);
    }
  };

  const noStatusMsg = activeStatuses.length === 0;
  const noPedidoMsg = activePedidos.length === 0;

  return (
    <ModulePage title="INSS Administrativo" description="Gestão de processos administrativos do INSS" icon={FileText}>
      <Tabs defaultValue="registros" className="space-y-4">
        <TabsList>
          <TabsTrigger value="registros">Registros</TabsTrigger>
          <TabsTrigger value="configuracoes"><Settings className="mr-1 h-4 w-4" /> Configurações</TabsTrigger>
        </TabsList>

        {/* ========== ABA REGISTROS ========== */}
        <TabsContent value="registros" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar cliente, CPF ou protocolo..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 w-64" />
              </div>
              <Select value={filterPedido} onValueChange={setFilterPedido}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Pedido" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os Pedidos</SelectItem>
                  {allPedidos.map((p) => <SelectItem key={p.id} value={p.nome}>{p.nome}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os Status</SelectItem>
                  {allStatuses.map((s) => <SelectItem key={s.id} value={s.nome}>{s.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={openCreate}><Plus className="mr-2 h-4 w-4" /> Novo Cadastro</Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>CPF</TableHead>
                    <TableHead>Protocolo</TableHead>
                    <TableHead>Pedido</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Data Cadastro</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : filtered.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhum registro encontrado</TableCell></TableRow>
                  ) : filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.cliente}</TableCell>
                      <TableCell>{maskCPF(r.cpf)}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1">
                          {r.numero_protocolo}
                          <button onClick={() => { navigator.clipboard.writeText(r.numero_protocolo); toast.success("Protocolo copiado!"); }} className="text-muted-foreground hover:text-foreground"><Copy className="h-3 w-3" /></button>
                        </span>
                      </TableCell>
                      <TableCell>{r.pedido}</TableCell>
                      <TableCell><Badge variant="outline">{r.status}</Badge></TableCell>
                      <TableCell>{format(new Date(r.created_at), "dd/MM/yyyy")}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex gap-1 justify-end">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeleteId(r.id)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ========== ABA CONFIGURAÇÕES ========== */}
        <TabsContent value="configuracoes" className="space-y-6">
          {/* Status dinâmico */}
          <OptionsManager
            title="Status"
            options={statusOpts.data || []}
            isLoading={statusOpts.isLoading}
            onCreate={(nome) => statusOpts.create.mutate(nome)}
            onUpdate={(id, data) => renomearOpcao("status", statusOpts.data || [], id, data, () => statusOpts.update.mutate({ id, ...data }))}
            onRemove={(id) => statusOpts.remove.mutate(id)}
          />

          {/* Pedidos dinâmico */}
          <OptionsManager
            title="Tipos de Pedido"
            options={pedidoOpts.data || []}
            isLoading={pedidoOpts.isLoading}
            onCreate={(nome) => pedidoOpts.create.mutate(nome)}
            onUpdate={(id, data) => renomearOpcao("pedido", pedidoOpts.data || [], id, data, () => pedidoOpts.update.mutate({ id, ...data }))}
            onRemove={(id) => pedidoOpts.remove.mutate(id)}
          />

          {/* Mensagem automática */}
          <Card>
            <CardHeader><CardTitle>Mensagem Automática</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} rows={4} placeholder="Mensagem que será enviada automaticamente..." />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Switch checked={config?.envio_ativo || false} onCheckedChange={handleToggleEnvio} />
                  <Label>Envio automático toda terça-feira</Label>
                </div>
                <Button onClick={handleSaveConfig} disabled={updateConfig.isPending}>Salvar Configurações</Button>
              </div>
            </CardContent>
          </Card>

          {/* Destinatários */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Destinatários ({destinatarios.length}/10)</CardTitle>
              <Button onClick={openDestCreate} size="sm" disabled={destinatarios.length >= 10}><Plus className="mr-2 h-4 w-4" /> Adicionar</Button>
            </CardHeader>
            <CardContent>
              {destinatarios.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-4">Nenhum destinatário cadastrado</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Telefone</TableHead>
                      <TableHead>Ativo</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {destinatarios.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell>{d.nome}</TableCell>
                        <TableCell>{maskPhone(d.telefone)}</TableCell>
                        <TableCell>
                          <Switch checked={d.ativo} onCheckedChange={(v) => updateDestinatario.mutate({ id: d.id, ativo: v })} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex gap-1 justify-end">
                            <Button variant="ghost" size="icon" onClick={() => openDestEdit(d)}><Pencil className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => deleteDestinatario.mutate(d.id)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button variant="outline" onClick={handleSendTest} disabled={sendingTest}>
              <TestTube className="mr-2 h-4 w-4" /> {sendingTest ? "Enviando..." : "Enviar Teste"}
            </Button>
            <Button onClick={handleSendNow} disabled={sendingAll}>
              <Send className="mr-2 h-4 w-4" /> {sendingAll ? "Enviando..." : "Enviar Agora"}
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog Criar/Editar Registro */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editingRecord ? "Editar Registro" : "Novo Registro INSS"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Cliente *</Label><Input value={form.cliente} onChange={(e) => setForm({ ...form, cliente: e.target.value })} /></div>
            <div><Label>CPF *</Label><Input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: maskCPF(e.target.value) })} maxLength={14} /></div>
            <div><Label>Nº Protocolo INSS *</Label><Input value={form.numero_protocolo} onChange={(e) => setForm({ ...form, numero_protocolo: e.target.value })} /></div>
            <div>
              <Label>Pedido *</Label>
              {noPedidoMsg ? (
                <p className="text-sm text-muted-foreground mt-1">Cadastre tipos de pedido nas Configurações</p>
              ) : (
                <Select value={form.pedido} onValueChange={(v) => setForm({ ...form, pedido: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione o pedido" /></SelectTrigger>
                  <SelectContent>{activePedidos.map((p) => <SelectItem key={p.id} value={p.nome}>{p.nome}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
            <div>
              <Label>Status *</Label>
              {noStatusMsg ? (
                <p className="text-sm text-muted-foreground mt-1">Cadastre status nas Configurações</p>
              ) : (
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione o status" /></SelectTrigger>
                  <SelectContent>{activeStatuses.map((s) => <SelectItem key={s.id} value={s.nome}>{s.nome}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
            <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={3} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={createRecord.isPending || updateRecord.isPending || noStatusMsg || noPedidoMsg}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Destinatário */}
      <Dialog open={destDialogOpen} onOpenChange={setDestDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{editingDest ? "Editar Destinatário" : "Novo Destinatário"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome *</Label><Input value={destForm.nome} onChange={(e) => setDestForm({ ...destForm, nome: e.target.value })} /></div>
            <div><Label>Telefone *</Label><Input value={destForm.telefone} onChange={(e) => setDestForm({ ...destForm, telefone: maskPhone(e.target.value) })} maxLength={15} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDestDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSaveDest}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Registro</AlertDialogTitle>
            <AlertDialogDescription>Tem certeza que deseja excluir este registro? Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}
