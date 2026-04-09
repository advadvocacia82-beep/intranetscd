import { useState, useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, Plus, Phone, Mail, MessageSquare, Users, ArrowRight, Loader2, AlertTriangle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCobrancas, useCreateCobranca, useUpdateCobranca, useContasFinanceiras, useCobrancaContatos, useCreateCobrancaContato, useNegociacoes, useCreateNegociacao, useUpdateNegociacao } from "@/hooks/useFinanceiro";
import { useAdvboxAllTransactions } from "@/hooks/useAdvbox";
import { useAuth } from "@/hooks/useAuth";
import { format, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import FinancePeriodFilter, { type PeriodType, getPeriodRange } from "@/components/financeiro/FinancePeriodFilter";

const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

const etapas = [
  { value: "lembrete_automatico", label: "Lembrete Automático" },
  { value: "contato_telefonico", label: "Contato Telefônico" },
  { value: "email_cobranca", label: "E-mail de Cobrança" },
  { value: "proposta_negociacao", label: "Proposta de Negociação" },
  { value: "acionamento_juridico", label: "Acionamento Jurídico" },
];

export default function GestaoCobrancas() {
  const { user } = useAuth();
  const { data: cobrancas, isLoading: loadingCob } = useCobrancas();
  const { data: contas } = useContasFinanceiras("receita");
  const { data: advboxData, isLoading: loadingAdvbox } = useAdvboxAllTransactions();
  const createCobranca = useCreateCobranca();
  const updateCobranca = useUpdateCobranca();

  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [contaId, setContaId] = useState("");
  const [period, setPeriod] = useState<PeriodType>("mes_atual");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const [collectionDialog, setCollectionDialog] = useState<{ open: boolean; client?: any }>({ open: false });
  const [collectionMsg, setCollectionMsg] = useState("");
  const [sendingCollection, setSendingCollection] = useState(false);

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const today = new Date();

  // ADVBOX overdue transactions
  const advboxOverdue = useMemo(() => {
    const transactions = advboxData?.data || [];
    return transactions.filter((t: any) => !t.date_payment && t.date_due && t.date_due < todayStr && t.entry_type === "income")
      .sort((a: any, b: any) => (a.date_due || "").localeCompare(b.date_due || ""));
  }, [advboxData, todayStr]);

  const totalOverdue = advboxOverdue.reduce((s: number, t: any) => s + (Number(t.amount) || 0), 0);

  const contasVencidas = contas?.filter((c) => c.status === "vencido") || [];
  const selectedCobranca = cobrancas?.find((c) => c.id === detailId);

  const handleCreateCobranca = () => {
    if (!contaId) return;
    createCobranca.mutate({ conta_id: contaId } as any, { onSuccess: () => { setNewDialogOpen(false); setContaId(""); } });
  };

  const daysOverdue = (dateStr: string) => {
    const diff = Math.floor((today.getTime() - parseISO(dateStr).getTime()) / 86400000);
    return diff > 0 ? diff : 0;
  };

  const openCollectionDialog = (client: any) => {
    const amt = fmt(Number(client.amount) || 0);
    const due = client.date_due ? format(parseISO(client.date_due), "dd/MM/yyyy") : "";
    const msg = `Olá, ${client.name || "Cliente"}.\n\nIdentificamos um valor em aberto de ${amt}${due ? `, com vencimento em ${due}` : ""}.\n\nPedimos, por gentileza, que verifique e realize o pagamento.\n\nQualquer dúvida, estamos à disposição.`;
    setCollectionMsg(msg);
    setCollectionDialog({ open: true, client });
  };

  const sendCollection = async () => {
    const client = collectionDialog.client;
    if (!client) return;
    setSendingCollection(true);
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = (await supabase.auth.getSession()).data.session;
      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/send-collection-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({
          phone: client.phone || client.telefone || "",
          clientName: client.name || "",
          amount: client.amount,
          dueDate: client.date_due ? format(parseISO(client.date_due), "dd/MM/yyyy") : "",
          message: collectionMsg,
          sentBy: session?.user?.email,
          sentType: "manual",
          transactionId: client.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) toast.success("Cobrança enviada com sucesso!");
      else toast.error("Falha ao enviar: " + (data.error || "Erro desconhecido"));
    } catch (e: any) {
      toast.error("Erro: " + e.message);
    } finally {
      setSendingCollection(false);
      setCollectionDialog({ open: false });
    }
  };

  const etapaBadge = (etapa: string) => {
    const idx = etapas.findIndex((e) => e.value === etapa);
    const colors = ["bg-blue-100 text-blue-800", "bg-yellow-100 text-yellow-800", "bg-orange-100 text-orange-800", "bg-purple-100 text-purple-800", "bg-red-100 text-red-800"];
    return <Badge className={colors[idx] || ""}>{etapas[idx]?.label || etapa}</Badge>;
  };

  return (
    <ModulePage title="Gestão de Cobranças" description="Workflow de cobrança e recuperação de crédito" icon={DollarSign}>
      {(loadingCob || loadingAdvbox) && (
        <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card className="rounded-2xl shadow-sm border-yellow-200 dark:border-yellow-800">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30"><AlertTriangle className="text-yellow-600" size={20} /></div>
              <div>
                <p className="text-sm text-muted-foreground">Total em Atraso (ADVBOX)</p>
                <p className="text-xl font-bold text-yellow-600">{fmt(totalOverdue)}</p>
                <p className="text-xs text-muted-foreground">{advboxOverdue.length} título{advboxOverdue.length !== 1 ? "s" : ""}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Cobranças Ativas</p>
            <p className="text-2xl font-bold">{cobrancas?.filter((c) => c.status === "em_andamento").length || 0}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Resolvidas</p>
            <p className="text-2xl font-bold text-green-600">{cobrancas?.filter((c) => c.status === "resolvida").length || 0}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Contas Vencidas (Local)</p>
            <p className="text-2xl font-bold text-destructive">{contasVencidas.length}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="advbox_overdue">
        <TabsList className="mb-4">
          <TabsTrigger value="advbox_overdue">Atrasados ADVBOX ({advboxOverdue.length})</TabsTrigger>
          <TabsTrigger value="workflow">Workflow de Cobranças</TabsTrigger>
        </TabsList>

        <TabsContent value="advbox_overdue">
          <Card className="rounded-2xl shadow-sm">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Dias Atraso</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {advboxOverdue.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhuma cobrança em atraso</TableCell></TableRow>
                  ) : advboxOverdue.slice(0, 50).map((t: any) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium text-sm">{t.name || t.responsible || "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{t.description || t.category || "—"}</TableCell>
                      <TableCell>
                        <Badge variant="destructive" className="text-xs">
                          {t.date_due ? format(parseISO(t.date_due), "dd/MM/yyyy") : "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm font-mono text-orange-500">{t.date_due ? daysOverdue(t.date_due) + "d" : "—"}</TableCell>
                      <TableCell className="text-right font-mono text-yellow-600">{fmt(Number(t.amount) || 0)}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" className="gap-1 text-xs" onClick={() => openCollectionDialog(t)}>
                          <Send className="w-3 h-3" /> Cobrar
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {advboxOverdue.length > 50 && (
                <p className="text-xs text-center text-muted-foreground py-2">Mostrando 50 de {advboxOverdue.length}</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="workflow">
          <div className="flex justify-end mb-4">
            <Button onClick={() => setNewDialogOpen(true)}><Plus size={16} className="mr-1" /> Nova Cobrança</Button>
          </div>

          <Card className="rounded-2xl shadow-sm">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Conta</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Etapa Atual</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingCob ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
                  ) : !cobrancas?.length ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhuma cobrança</TableCell></TableRow>
                  ) : cobrancas.map((cob) => (
                    <TableRow key={cob.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setDetailId(cob.id)}>
                      <TableCell className="font-medium">{(cob as any).contas_financeiras?.descricao || "—"}</TableCell>
                      <TableCell>{fmt(Number((cob as any).contas_financeiras?.valor || 0))}</TableCell>
                      <TableCell>{etapaBadge(cob.etapa_atual)}</TableCell>
                      <TableCell><Badge variant={cob.status === "resolvida" ? "default" : "secondary"}>{cob.status === "em_andamento" ? "Em Andamento" : cob.status === "resolvida" ? "Resolvida" : "Cancelada"}</Badge></TableCell>
                      <TableCell className="text-right">
                        {cob.status === "em_andamento" && (
                          <Button size="sm" variant="outline" onClick={(e) => {
                            e.stopPropagation();
                            const idx = etapas.findIndex((et) => et.value === cob.etapa_atual);
                            if (idx < etapas.length - 1) updateCobranca.mutate({ id: cob.id, etapa_atual: etapas[idx + 1].value } as any);
                          }}>
                            <ArrowRight size={14} className="mr-1" /> Avançar
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* New Cobrança Dialog */}
      <Dialog open={newDialogOpen} onOpenChange={setNewDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Cobrança</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Conta a Receber (Vencida)</Label>
              <Select value={contaId} onValueChange={setContaId}>
                <SelectTrigger><SelectValue placeholder="Selecionar conta..." /></SelectTrigger>
                <SelectContent>
                  {contasVencidas.map((c) => <SelectItem key={c.id} value={c.id}>{c.descricao} - {fmt(Number(c.valor))}</SelectItem>)}
                  {!contasVencidas.length && <SelectItem value="" disabled>Nenhuma conta vencida</SelectItem>}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setNewDialogOpen(false)}>Cancelar</Button>
              <Button onClick={handleCreateCobranca} disabled={!contaId || createCobranca.isPending}>Criar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      {selectedCobranca && (
        <CobrancaDetailDialog cobranca={selectedCobranca} open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)} />
      )}

      {/* Collection Dialog */}
      <Dialog open={collectionDialog.open} onOpenChange={(o) => setCollectionDialog({ open: o })}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Send className="w-4 h-4" /> Enviar Cobrança</DialogTitle>
            <DialogDescription>Mensagem será enviada via WhatsApp.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><p className="text-sm font-medium mb-1">Cliente</p><p className="text-sm text-muted-foreground">{collectionDialog.client?.name || "—"}</p></div>
            <div><p className="text-sm font-medium mb-1">Telefone</p><Input value={collectionDialog.client?.phone || collectionDialog.client?.telefone || ""} readOnly className="text-sm" /></div>
            <div><p className="text-sm font-medium mb-1">Mensagem</p><Textarea rows={6} value={collectionMsg} onChange={(e) => setCollectionMsg(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCollectionDialog({ open: false })}>Cancelar</Button>
            <Button onClick={sendCollection} disabled={sendingCollection} className="gap-1">
              {sendingCollection ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}

function CobrancaDetailDialog({ cobranca, open, onOpenChange }: { cobranca: any; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { user } = useAuth();
  const { data: contatos } = useCobrancaContatos(cobranca.id);
  const createContato = useCreateCobrancaContato();
  const { data: negociacoes } = useNegociacoes(cobranca.contas_financeiras?.id);
  const createNeg = useCreateNegociacao();
  const updateNeg = useUpdateNegociacao();
  const updateCobranca = useUpdateCobranca();

  const [contatoForm, setContatoForm] = useState({ tipo: "telefone", resumo: "" });
  const [negForm, setNegForm] = useState({ valor_proposta: "", parcelas: "1", desconto_percentual: "0", observacoes: "" });

  const handleAddContato = () => {
    if (!contatoForm.resumo) return;
    createContato.mutate({ cobranca_id: cobranca.id, tipo: contatoForm.tipo, resumo: contatoForm.resumo, responsavel_id: user!.id } as any, {
      onSuccess: () => setContatoForm({ tipo: "telefone", resumo: "" }),
    });
  };

  const handleAddNeg = () => {
    if (!negForm.valor_proposta) return;
    createNeg.mutate({ conta_id: cobranca.contas_financeiras?.id, valor_proposta: parseFloat(negForm.valor_proposta), parcelas: parseInt(negForm.parcelas), desconto_percentual: parseFloat(negForm.desconto_percentual), observacoes: negForm.observacoes || null } as any, {
      onSuccess: () => setNegForm({ valor_proposta: "", parcelas: "1", desconto_percentual: "0", observacoes: "" }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Cobrança: {cobranca.contas_financeiras?.descricao}</DialogTitle></DialogHeader>
        <Tabs defaultValue="contatos">
          <TabsList className="w-full">
            <TabsTrigger value="contatos" className="flex-1">Histórico de Contatos</TabsTrigger>
            <TabsTrigger value="negociacoes" className="flex-1">Negociações</TabsTrigger>
          </TabsList>
          <TabsContent value="contatos" className="space-y-4">
            <div className="flex gap-2">
              <Select value={contatoForm.tipo} onValueChange={(v) => setContatoForm({ ...contatoForm, tipo: v })}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="telefone">Telefone</SelectItem>
                  <SelectItem value="email">E-mail</SelectItem>
                  <SelectItem value="reuniao">Reunião</SelectItem>
                  <SelectItem value="whatsapp">WhatsApp</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Resumo do contato..." value={contatoForm.resumo} onChange={(e) => setContatoForm({ ...contatoForm, resumo: e.target.value })} className="flex-1" />
              <Button onClick={handleAddContato} disabled={createContato.isPending}>Adicionar</Button>
            </div>
            <div className="space-y-2">
              {contatos?.map((ct) => (
                <Card key={ct.id}>
                  <CardContent className="py-3 flex items-start gap-3">
                    {ct.tipo === "telefone" ? <Phone size={16} /> : ct.tipo === "email" ? <Mail size={16} /> : ct.tipo === "whatsapp" ? <MessageSquare size={16} /> : <Users size={16} />}
                    <div className="flex-1">
                      <p className="text-sm">{ct.resumo}</p>
                      <p className="text-xs text-muted-foreground">{format(new Date(ct.data_contato), "dd/MM/yyyy HH:mm")}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {!contatos?.length && <p className="text-sm text-muted-foreground text-center py-4">Nenhum contato registrado</p>}
            </div>
          </TabsContent>
          <TabsContent value="negociacoes" className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Nova Proposta</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <div><Label>Valor (R$)</Label><Input type="number" step="0.01" value={negForm.valor_proposta} onChange={(e) => setNegForm({ ...negForm, valor_proposta: e.target.value })} /></div>
                  <div><Label>Parcelas</Label><Input type="number" value={negForm.parcelas} onChange={(e) => setNegForm({ ...negForm, parcelas: e.target.value })} /></div>
                  <div><Label>Desconto (%)</Label><Input type="number" step="0.1" value={negForm.desconto_percentual} onChange={(e) => setNegForm({ ...negForm, desconto_percentual: e.target.value })} /></div>
                </div>
                <Input placeholder="Observações..." value={negForm.observacoes} onChange={(e) => setNegForm({ ...negForm, observacoes: e.target.value })} />
                <Button onClick={handleAddNeg} disabled={createNeg.isPending} className="w-full">Registrar Proposta</Button>
              </CardContent>
            </Card>
            <div className="space-y-2">
              {negociacoes?.map((neg) => (
                <Card key={neg.id}>
                  <CardContent className="py-3">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-medium">{fmt(Number(neg.valor_proposta))} em {neg.parcelas}x</p>
                        <p className="text-xs text-muted-foreground">{neg.desconto_percentual > 0 ? `${neg.desconto_percentual}% desconto` : "Sem desconto"} • {format(new Date(neg.created_at), "dd/MM/yyyy")}</p>
                        {neg.observacoes && <p className="text-sm mt-1">{neg.observacoes}</p>}
                      </div>
                      <div className="flex gap-1">
                        {neg.status === "proposta" && (
                          <>
                            <Button size="sm" variant="default" onClick={() => { updateNeg.mutate({ id: neg.id, status: "aceita" } as any); updateCobranca.mutate({ id: cobranca.id, status: "resolvida" } as any); }}>Aceitar</Button>
                            <Button size="sm" variant="outline" onClick={() => updateNeg.mutate({ id: neg.id, status: "recusada" } as any)}>Recusar</Button>
                          </>
                        )}
                        <Badge variant={neg.status === "aceita" ? "default" : neg.status === "recusada" ? "destructive" : "secondary"}>
                          {neg.status === "proposta" ? "Proposta" : neg.status === "aceita" ? "Aceita" : "Recusada"}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {!negociacoes?.length && <p className="text-sm text-muted-foreground text-center py-4">Nenhuma negociação registrada</p>}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
