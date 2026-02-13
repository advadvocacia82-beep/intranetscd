import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { DollarSign, Plus, Phone, Mail, MessageSquare, Users, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCobrancas, useCreateCobranca, useUpdateCobranca, useContasFinanceiras, useCobrancaContatos, useCreateCobrancaContato, useNegociacoes, useCreateNegociacao, useUpdateNegociacao } from "@/hooks/useFinanceiro";
import { useAuth } from "@/hooks/useAuth";
import { format } from "date-fns";

const etapas = [
  { value: "lembrete_automatico", label: "Lembrete Automático" },
  { value: "contato_telefonico", label: "Contato Telefônico" },
  { value: "email_cobranca", label: "E-mail de Cobrança" },
  { value: "proposta_negociacao", label: "Proposta de Negociação" },
  { value: "acionamento_juridico", label: "Acionamento Jurídico" },
];

export default function GestaoCobrancas() {
  const { user } = useAuth();
  const { data: cobrancas, isLoading } = useCobrancas();
  const { data: contas } = useContasFinanceiras("receita");
  const createCobranca = useCreateCobranca();
  const updateCobranca = useUpdateCobranca();

  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [contaId, setContaId] = useState("");

  const contasVencidas = contas?.filter((c) => c.status === "vencido") || [];
  const selectedCobranca = cobrancas?.find((c) => c.id === detailId);

  const handleCreateCobranca = () => {
    if (!contaId) return;
    createCobranca.mutate({ conta_id: contaId } as any, { onSuccess: () => { setNewDialogOpen(false); setContaId(""); } });
  };

  const etapaBadge = (etapa: string) => {
    const idx = etapas.findIndex((e) => e.value === etapa);
    const colors = ["bg-blue-100 text-blue-800", "bg-yellow-100 text-yellow-800", "bg-orange-100 text-orange-800", "bg-purple-100 text-purple-800", "bg-red-100 text-red-800"];
    return <Badge className={colors[idx] || ""}>{etapas[idx]?.label || etapa}</Badge>;
  };

  return (
    <ModulePage title="Gestão de Cobranças" description="Workflow de cobrança e recuperação de crédito" icon={DollarSign}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Cobranças Ativas</p><p className="text-2xl font-bold">{cobrancas?.filter((c) => c.status === "em_andamento").length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Resolvidas</p><p className="text-2xl font-bold text-green-600">{cobrancas?.filter((c) => c.status === "resolvida").length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Contas Vencidas</p><p className="text-2xl font-bold text-destructive">{contasVencidas.length}</p></CardContent></Card>
      </div>

      <div className="flex justify-end mb-4">
        <Button onClick={() => setNewDialogOpen(true)}><Plus size={16} className="mr-1" /> Nova Cobrança</Button>
      </div>

      <Card>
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
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : !cobrancas?.length ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhuma cobrança</TableCell></TableRow>
              ) : cobrancas.map((cob) => (
                <TableRow key={cob.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setDetailId(cob.id)}>
                  <TableCell className="font-medium">{(cob as any).contas_financeiras?.descricao || "—"}</TableCell>
                  <TableCell>R$ {Number((cob as any).contas_financeiras?.valor || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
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
                  {contasVencidas.map((c) => <SelectItem key={c.id} value={c.id}>{c.descricao} - R$ {Number(c.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</SelectItem>)}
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
        <DialogHeader>
          <DialogTitle>Cobrança: {cobranca.contas_financeiras?.descricao}</DialogTitle>
        </DialogHeader>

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
                        <p className="font-medium">R$ {Number(neg.valor_proposta).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} em {neg.parcelas}x</p>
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
