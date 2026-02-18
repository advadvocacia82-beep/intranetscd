import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useParceiros, useParceiroAvaliacoes, useParceiroPagamentos } from "@/hooks/useParceiros";
import { useUserRole } from "@/hooks/useUserRole";
import { Plus, Edit, Trash2, Star, CheckCircle, AlertCircle, Search, Building2, DollarSign, BarChart3 } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

function StarRating({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map(n => (
        <Star
          key={n}
          className={`h-5 w-5 ${n <= value ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"} ${onChange ? "cursor-pointer" : ""}`}
          onClick={() => onChange?.(n)}
        />
      ))}
    </div>
  );
}

export default function ParceirosFornecedores() {
  const { isAdmin } = useUserRole();
  const { parceiros, isLoading: loadingP, createParceiro, updateParceiro, deleteParceiro } = useParceiros();
  const { avaliacoes, isLoading: loadingA, createAvaliacao, deleteAvaliacao } = useParceiroAvaliacoes();
  const { pagamentos, isLoading: loadingPag, createPagamento, marcarPago, updatePagamento, deletePagamento } = useParceiroPagamentos();

  const [search, setSearch] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("todos");
  const [filtroStatus, setFiltroStatusP] = useState("todos");

  // Parceiro dialog
  const [parceiroDialog, setParceiroDialog] = useState(false);
  const [editingParceiro, setEditingParceiro] = useState<any>(null);
  const [parceiroForm, setParceiroForm] = useState({
    nome_empresa: "", cnpj: "", tipo: "fornecedor", contato_principal: "", email_contato: "",
    telefone_contato: "", endereco: "", servicos_produtos: "", ativo: true,
  });

  // Avaliação dialog
  const [avalDialog, setAvalDialog] = useState(false);
  const [avalForm, setAvalForm] = useState({ parceiro_id: "", data_avaliacao: "", pontuacao_geral: 3, observacoes: "", aspectos_positivos: "", aspectos_a_melhorar: "" });

  // Pagamento dialog
  const [pagDialog, setPagDialog] = useState(false);
  const [pagForm, setPagForm] = useState({ parceiro_id: "", descricao: "", valor: 0, data_vencimento: "", status: "pendente", observacoes: "" });

  const parceirosFiltrados = parceiros.filter(p => {
    const matchSearch = p.nome_empresa.toLowerCase().includes(search.toLowerCase()) ||
      (p.cnpj || "").includes(search) || (p.contato_principal || "").toLowerCase().includes(search.toLowerCase());
    const matchTipo = filtroTipo === "todos" || p.tipo === filtroTipo;
    const matchStatus = filtroStatus === "todos" || (filtroStatus === "ativo" ? p.ativo : !p.ativo);
    return matchSearch && matchTipo && matchStatus;
  });

  const pendentes = pagamentos.filter(p => p.status === "pendente");
  const atrasados = pagamentos.filter(p => {
    if (p.status === "pago" || p.status === "cancelado") return false;
    return new Date(p.data_vencimento) < new Date();
  });

  function openParceiroNew() {
    setEditingParceiro(null);
    setParceiroForm({ nome_empresa: "", cnpj: "", tipo: "fornecedor", contato_principal: "", email_contato: "", telefone_contato: "", endereco: "", servicos_produtos: "", ativo: true });
    setParceiroDialog(true);
  }

  function openParceiroEdit(p: any) {
    setEditingParceiro(p);
    setParceiroForm({ nome_empresa: p.nome_empresa, cnpj: p.cnpj || "", tipo: p.tipo, contato_principal: p.contato_principal || "", email_contato: p.email_contato || "", telefone_contato: p.telefone_contato || "", endereco: p.endereco || "", servicos_produtos: p.servicos_produtos || "", ativo: p.ativo });
    setParceiroDialog(true);
  }

  async function handleSaveParceiro() {
    if (editingParceiro) {
      await updateParceiro.mutateAsync({ id: editingParceiro.id, ...parceiroForm });
    } else {
      await createParceiro.mutateAsync(parceiroForm);
    }
    setParceiroDialog(false);
  }

  async function handleSaveAvaliacao() {
    await createAvaliacao.mutateAsync(avalForm);
    setAvalDialog(false);
  }

  async function handleSavePagamento() {
    await createPagamento.mutateAsync({ ...pagForm, data_pagamento: null });
    setPagDialog(false);
  }

  const statusPagColors: Record<string, string> = {
    pendente: "bg-yellow-500/10 text-yellow-700",
    pago: "bg-green-500/10 text-green-700",
    atrasado: "bg-destructive/10 text-destructive",
    cancelado: "bg-muted text-muted-foreground",
  };

  const tipoLabel: Record<string, string> = { parceiro: "Parceiro", fornecedor: "Fornecedor", ambos: "Ambos" };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Parceiros e Fornecedores</h1>
        <p className="text-muted-foreground">Cadastro, avaliações e controle de pagamentos</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-full bg-primary/10 p-3"><Building2 className="h-5 w-5 text-primary" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Parceiros/Fornecedores</p>
              <p className="text-2xl font-bold">{parceiros.filter(p => p.ativo).length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-full bg-primary/10 p-3"><DollarSign className="h-5 w-5 text-primary" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Pag. pendentes</p>
              <p className="text-2xl font-bold">{pendentes.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-full bg-destructive/10 p-3"><AlertCircle className="h-5 w-5 text-destructive" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Pag. atrasados</p>
              <p className="text-2xl font-bold text-destructive">{atrasados.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="parceiros">
        <TabsList>
          <TabsTrigger value="parceiros">Parceiros/Fornecedores</TabsTrigger>
          <TabsTrigger value="avaliacoes">Avaliações</TabsTrigger>
          <TabsTrigger value="pagamentos">Controle de Pagamentos</TabsTrigger>
        </TabsList>

        {/* PARCEIROS */}
        <TabsContent value="parceiros" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <div className="flex gap-3 flex-1">
              <div className="relative flex-1 max-w-xs">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="parceiro">Parceiro</SelectItem>
                  <SelectItem value="fornecedor">Fornecedor</SelectItem>
                  <SelectItem value="ambos">Ambos</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={openParceiroNew}><Plus className="h-4 w-4 mr-2" />Adicionar</Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Empresa</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Contato</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingP ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : parceirosFiltrados.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhum parceiro/fornecedor cadastrado.</TableCell></TableRow>
                  ) : parceirosFiltrados.map(p => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.nome_empresa}</TableCell>
                      <TableCell><Badge variant="outline">{tipoLabel[p.tipo] || p.tipo}</Badge></TableCell>
                      <TableCell>{p.contato_principal || "—"}</TableCell>
                      <TableCell>{p.email_contato || "—"}</TableCell>
                      <TableCell>{p.telefone_contato || "—"}</TableCell>
                      <TableCell>
                        <Badge className={p.ativo ? "bg-green-500/10 text-green-700" : "bg-muted text-muted-foreground"}>
                          {p.ativo ? "Ativo" : "Inativo"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button size="icon" variant="ghost" onClick={() => openParceiroEdit(p)}><Edit className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" onClick={() => { setAvalForm(f => ({ ...f, parceiro_id: p.id })); setAvalDialog(true); }}>
                            <Star className="h-4 w-4 text-primary" />
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => { setPagForm(f => ({ ...f, parceiro_id: p.id })); setPagDialog(true); }}>
                            <DollarSign className="h-4 w-4 text-primary" />
                          </Button>
                          {isAdmin && (
                            <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteParceiro.mutate(p.id)}>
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

        {/* AVALIAÇÕES */}
        <TabsContent value="avaliacoes" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => { setAvalForm({ parceiro_id: "", data_avaliacao: new Date().toISOString().split("T")[0], pontuacao_geral: 3, observacoes: "", aspectos_positivos: "", aspectos_a_melhorar: "" }); setAvalDialog(true); }}>
              <Plus className="h-4 w-4 mr-2" />Nova Avaliação
            </Button>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Parceiro/Fornecedor</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Pontuação</TableHead>
                    <TableHead>Observações</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingA ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : avaliacoes.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhuma avaliação registrada.</TableCell></TableRow>
                  ) : avaliacoes.map(a => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">{(a as any).parceiro?.nome_empresa || "—"}</TableCell>
                      <TableCell>{format(new Date(a.data_avaliacao), "dd/MM/yyyy", { locale: ptBR })}</TableCell>
                      <TableCell><StarRating value={a.pontuacao_geral} /></TableCell>
                      <TableCell className="max-w-xs truncate">{a.observacoes || "—"}</TableCell>
                      <TableCell>
                        <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteAvaliacao.mutate(a.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* PAGAMENTOS */}
        <TabsContent value="pagamentos" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => { setPagForm({ parceiro_id: "", descricao: "", valor: 0, data_vencimento: "", status: "pendente", observacoes: "" }); setPagDialog(true); }}>
              <Plus className="h-4 w-4 mr-2" />Registrar Pagamento
            </Button>
          </div>

          {atrasados.length > 0 && (
            <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive rounded-md px-4 py-2 text-sm">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {atrasados.length} pagamento(s) em atraso!
            </div>
          )}

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Parceiro/Fornecedor</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Pagamento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingPag ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : pagamentos.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhum pagamento registrado.</TableCell></TableRow>
                  ) : pagamentos.map(pg => {
                    const isAtrasado = pg.status !== "pago" && pg.status !== "cancelado" && new Date(pg.data_vencimento) < new Date();
                    const displayStatus = isAtrasado ? "atrasado" : pg.status;
                    return (
                      <TableRow key={pg.id}>
                        <TableCell className="font-medium">{(pg as any).parceiro?.nome_empresa || "—"}</TableCell>
                        <TableCell>{pg.descricao}</TableCell>
                        <TableCell>R$ {Number(pg.valor).toFixed(2)}</TableCell>
                        <TableCell>{format(new Date(pg.data_vencimento + "T12:00:00"), "dd/MM/yyyy", { locale: ptBR })}</TableCell>
                        <TableCell>{pg.data_pagamento ? format(new Date(pg.data_pagamento + "T12:00:00"), "dd/MM/yyyy", { locale: ptBR }) : "—"}</TableCell>
                        <TableCell>
                          <Badge className={statusPagColors[displayStatus] || ""}>{displayStatus}</Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            {pg.status !== "pago" && (
                              <Button size="icon" variant="ghost" className="text-primary" onClick={() => marcarPago.mutate(pg.id)}>
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                            )}
                            {isAdmin && (
                              <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deletePagamento.mutate(pg.id)}>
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
      </Tabs>

      {/* Dialog Parceiro */}
      <Dialog open={parceiroDialog} onOpenChange={setParceiroDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingParceiro ? "Editar" : "Adicionar"} Parceiro/Fornecedor</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1 col-span-2">
              <Label>Nome da Empresa *</Label>
              <Input value={parceiroForm.nome_empresa} onChange={e => setParceiroForm(f => ({ ...f, nome_empresa: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>CNPJ</Label>
              <Input value={parceiroForm.cnpj} onChange={e => setParceiroForm(f => ({ ...f, cnpj: e.target.value }))} placeholder="00.000.000/0001-00" />
            </div>
            <div className="space-y-1">
              <Label>Tipo</Label>
              <Select value={parceiroForm.tipo} onValueChange={v => setParceiroForm(f => ({ ...f, tipo: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="parceiro">Parceiro</SelectItem>
                  <SelectItem value="fornecedor">Fornecedor</SelectItem>
                  <SelectItem value="ambos">Ambos</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Contato Principal</Label>
              <Input value={parceiroForm.contato_principal} onChange={e => setParceiroForm(f => ({ ...f, contato_principal: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" value={parceiroForm.email_contato} onChange={e => setParceiroForm(f => ({ ...f, email_contato: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Telefone</Label>
              <Input value={parceiroForm.telefone_contato} onChange={e => setParceiroForm(f => ({ ...f, telefone_contato: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Endereço</Label>
              <Input value={parceiroForm.endereco} onChange={e => setParceiroForm(f => ({ ...f, endereco: e.target.value }))} />
            </div>
            <div className="space-y-1 col-span-2">
              <Label>Serviços/Produtos</Label>
              <Textarea value={parceiroForm.servicos_produtos} onChange={e => setParceiroForm(f => ({ ...f, servicos_produtos: e.target.value }))} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setParceiroDialog(false)}>Cancelar</Button>
            <Button onClick={handleSaveParceiro} disabled={!parceiroForm.nome_empresa}>{editingParceiro ? "Salvar" : "Adicionar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Avaliação */}
      <Dialog open={avalDialog} onOpenChange={setAvalDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Avaliação</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Parceiro/Fornecedor *</Label>
              <Select value={avalForm.parceiro_id} onValueChange={v => setAvalForm(f => ({ ...f, parceiro_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {parceiros.map(p => <SelectItem key={p.id} value={p.id}>{p.nome_empresa}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Data da Avaliação</Label>
              <Input type="date" value={avalForm.data_avaliacao} onChange={e => setAvalForm(f => ({ ...f, data_avaliacao: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Pontuação Geral</Label>
              <StarRating value={avalForm.pontuacao_geral} onChange={v => setAvalForm(f => ({ ...f, pontuacao_geral: v }))} />
            </div>
            <div className="space-y-1">
              <Label>Aspectos Positivos</Label>
              <Textarea value={avalForm.aspectos_positivos} onChange={e => setAvalForm(f => ({ ...f, aspectos_positivos: e.target.value }))} rows={2} />
            </div>
            <div className="space-y-1">
              <Label>Aspectos a Melhorar</Label>
              <Textarea value={avalForm.aspectos_a_melhorar} onChange={e => setAvalForm(f => ({ ...f, aspectos_a_melhorar: e.target.value }))} rows={2} />
            </div>
            <div className="space-y-1">
              <Label>Observações</Label>
              <Textarea value={avalForm.observacoes} onChange={e => setAvalForm(f => ({ ...f, observacoes: e.target.value }))} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAvalDialog(false)}>Cancelar</Button>
            <Button onClick={handleSaveAvaliacao} disabled={!avalForm.parceiro_id}>Registrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Pagamento */}
      <Dialog open={pagDialog} onOpenChange={setPagDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar Pagamento</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Parceiro/Fornecedor *</Label>
              <Select value={pagForm.parceiro_id} onValueChange={v => setPagForm(f => ({ ...f, parceiro_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {parceiros.map(p => <SelectItem key={p.id} value={p.id}>{p.nome_empresa}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Descrição *</Label>
              <Input value={pagForm.descricao} onChange={e => setPagForm(f => ({ ...f, descricao: e.target.value }))} placeholder="Serviço/produto..." />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Valor (R$) *</Label>
                <Input type="number" min={0} step={0.01} value={pagForm.valor} onChange={e => setPagForm(f => ({ ...f, valor: +e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Vencimento *</Label>
                <Input type="date" value={pagForm.data_vencimento} onChange={e => setPagForm(f => ({ ...f, data_vencimento: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Observações</Label>
              <Textarea value={pagForm.observacoes} onChange={e => setPagForm(f => ({ ...f, observacoes: e.target.value }))} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPagDialog(false)}>Cancelar</Button>
            <Button onClick={handleSavePagamento} disabled={!pagForm.parceiro_id || !pagForm.descricao || !pagForm.data_vencimento}>Registrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
