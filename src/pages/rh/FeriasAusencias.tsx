import { useState } from "react";
import { motion } from "framer-motion";
import { format, differenceInDays, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus, Calendar, Clock, CheckCircle, XCircle, AlertCircle, Trash2, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { CalendarIcon } from "lucide-react";
import { useFeriasAusencias, useCreateFeriaAusencia, useUpdateFeriaAusencia, useDeleteFeriaAusencia, type FeriaAusencia } from "@/hooks/useFeriasAusencias";
import { useUserRole } from "@/hooks/useUserRole";
import { useAuth } from "@/hooks/useAuth";
import type { DateRange } from "react-day-picker";

const tipoLabels: Record<string, string> = {
  ferias: "Férias",
  licenca_medica: "Licença Médica",
  licenca_maternidade: "Licença Maternidade",
  licenca_paternidade: "Licença Paternidade",
  outros: "Outros",
};

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ElementType }> = {
  pendente: { label: "Pendente", variant: "secondary", icon: AlertCircle },
  aprovado: { label: "Aprovado", variant: "default", icon: CheckCircle },
  rejeitado: { label: "Rejeitado", variant: "destructive", icon: XCircle },
  cancelado: { label: "Cancelado", variant: "outline", icon: XCircle },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = statusConfig[status] || statusConfig.pendente;
  const Icon = cfg.icon;
  return (
    <Badge variant={cfg.variant} className="gap-1">
      <Icon className="w-3 h-3" />
      {cfg.label}
    </Badge>
  );
}

function NovasolicitacaoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { mutate: create, isPending } = useCreateFeriaAusencia();
  const [tipo, setTipo] = useState("ferias");
  const [motivo, setMotivo] = useState("");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();

  const handleSubmit = () => {
    if (!dateRange?.from) return;
    create({
      tipo,
      motivo: motivo || null,
      data_inicio: format(dateRange.from, "yyyy-MM-dd"),
      data_fim: dateRange.to ? format(dateRange.to, "yyyy-MM-dd") : format(dateRange.from, "yyyy-MM-dd"),
    }, { onSuccess: onClose });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nova Solicitação de Ausência</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Tipo de Ausência</Label>
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(tipoLabels).map(([val, label]) => (
                  <SelectItem key={val} value={val}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Período</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !dateRange?.from && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {dateRange?.from
                    ? dateRange.to
                      ? `${format(dateRange.from, "dd/MM/yyyy")} – ${format(dateRange.to, "dd/MM/yyyy")}`
                      : format(dateRange.from, "dd/MM/yyyy")
                    : "Selecionar período"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CalendarComponent
                  mode="range"
                  selected={dateRange}
                  onSelect={setDateRange}
                  className={cn("p-3 pointer-events-auto")}
                  disabled={(d) => d < new Date()}
                  locale={ptBR}
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-2">
            <Label>Motivo (opcional)</Label>
            <Textarea
              placeholder="Descreva o motivo da solicitação..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={3}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={!dateRange?.from || isPending}>
            {isPending ? "Enviando..." : "Enviar Solicitação"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejeitarDialog({ item, open, onClose }: { item: FeriaAusencia; open: boolean; onClose: () => void }) {
  const { mutate: update, isPending } = useUpdateFeriaAusencia();
  const [justificativa, setJustificativa] = useState("");

  const handleRejeitar = () => {
    update({ id: item.id, status: "rejeitado", justificativa_rejeicao: justificativa }, { onSuccess: onClose });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Rejeitar Solicitação</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Justificativa (opcional)</Label>
          <Textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} rows={3} placeholder="Motivo da rejeição..." />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="destructive" onClick={handleRejeitar} disabled={isPending}>Rejeitar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function FeriasAusencias() {
  const { data: solicitacoes = [], isLoading } = useFeriasAusencias();
  const { mutate: update } = useUpdateFeriaAusencia();
  const { mutate: deletar } = useDeleteFeriaAusencia();
  const { isAdmin } = useUserRole();
  const { user } = useAuth();
  const [novaOpen, setNovaOpen] = useState(false);
  const [rejectItem, setRejectItem] = useState<FeriaAusencia | null>(null);
  const [detailItem, setDetailItem] = useState<FeriaAusencia | null>(null);

  const minhas = solicitacoes.filter((s) => s.user_id === user?.id);
  const pendentesAprovacao = solicitacoes.filter((s) => s.status === "pendente" && s.user_id !== user?.id);
  const proximas = minhas.filter((s) => s.status === "aprovado" && new Date(s.data_inicio) >= new Date()).slice(0, 3);

  return (
    <div className="space-y-6 max-w-[1200px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
              <Calendar className="w-6 h-6 text-primary" />
              Férias e Ausências
            </h1>
            <p className="text-sm text-muted-foreground mt-1">Gerencie solicitações de férias e ausências</p>
          </div>
          <Button onClick={() => setNovaOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" />
            Nova Solicitação
          </Button>
        </div>
      </motion.div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Calendar className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{proximas.length}</p>
                <p className="text-xs text-muted-foreground">Próximas Aprovadas</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-yellow-500/10 rounded-lg">
                <AlertCircle className="w-5 h-5 text-yellow-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{minhas.filter((s) => s.status === "pendente").length}</p>
                <p className="text-xs text-muted-foreground">Minhas Pendentes</p>
              </div>
            </div>
          </CardContent>
        </Card>
        {isAdmin && (
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-500/10 rounded-lg">
                  <Clock className="w-5 h-5 text-orange-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{pendentesAprovacao.length}</p>
                  <p className="text-xs text-muted-foreground">Aguardando Aprovação</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Tabs defaultValue="minhas">
        <TabsList className={isAdmin ? "grid grid-cols-3 w-full max-w-lg" : "grid grid-cols-2 w-full max-w-md"}>
          <TabsTrigger value="minhas">Minhas Solicitações</TabsTrigger>
          <TabsTrigger value="saldo">Saldo e Licenças</TabsTrigger>
          {isAdmin && <TabsTrigger value="aprovacao">Aprovação ({pendentesAprovacao.length})</TabsTrigger>}
        </TabsList>

        {/* Minhas Solicitações */}
        <TabsContent value="minhas" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Minhas Solicitações</CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground text-sm">Carregando...</div>
              ) : minhas.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Calendar className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Nenhuma solicitação encontrada.</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => setNovaOpen(true)}>
                    <Plus className="w-3 h-3 mr-1" /> Nova Solicitação
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="text-left py-2 pr-4">Tipo</th>
                        <th className="text-left py-2 pr-4">Período</th>
                        <th className="text-left py-2 pr-4">Dias</th>
                        <th className="text-left py-2 pr-4">Status</th>
                        <th className="text-left py-2">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {minhas.map((item) => (
                        <tr key={item.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                          <td className="py-3 pr-4 font-medium">{tipoLabels[item.tipo] || item.tipo}</td>
                          <td className="py-3 pr-4 text-muted-foreground">
                            {format(parseISO(item.data_inicio), "dd/MM/yyyy")} – {format(parseISO(item.data_fim), "dd/MM/yyyy")}
                          </td>
                          <td className="py-3 pr-4">{differenceInDays(parseISO(item.data_fim), parseISO(item.data_inicio)) + 1}d</td>
                          <td className="py-3 pr-4"><StatusBadge status={item.status} /></td>
                          <td className="py-3">
                            <div className="flex items-center gap-2">
                              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDetailItem(item)}>
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                              {item.status === "pendente" && (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Cancelar solicitação?</AlertDialogTitle>
                                      <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Voltar</AlertDialogCancel>
                                      <AlertDialogAction onClick={() => deletar(item.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Cancelar</AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Saldo */}
        <TabsContent value="saldo" className="mt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Saldo de Férias</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Direito anual</span>
                    <span className="font-semibold">30 dias</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Utilizados (aprovados)</span>
                    <span className="font-semibold text-destructive">
                      {minhas.filter((s) => s.status === "aprovado" && s.tipo === "ferias")
                        .reduce((acc, s) => acc + differenceInDays(parseISO(s.data_fim), parseISO(s.data_inicio)) + 1, 0)} dias
                    </span>
                  </div>
                  <div className="border-t pt-2 flex justify-between items-center">
                    <span className="text-sm font-medium">Saldo disponível</span>
                    <span className="text-lg font-bold text-primary">
                      {Math.max(0, 30 - minhas.filter((s) => s.status === "aprovado" && s.tipo === "ferias")
                        .reduce((acc, s) => acc + differenceInDays(parseISO(s.data_fim), parseISO(s.data_inicio)) + 1, 0))} dias
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Licenças do Ano</CardTitle>
              </CardHeader>
              <CardContent>
                {minhas.filter((s) => s.status === "aprovado" && s.tipo !== "ferias").length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhuma licença utilizada este ano.</p>
                ) : (
                  <div className="space-y-2">
                    {minhas.filter((s) => s.status === "aprovado" && s.tipo !== "ferias").map((s) => (
                      <div key={s.id} className="flex justify-between items-center py-1 border-b last:border-0">
                        <span className="text-sm">{tipoLabels[s.tipo]}</span>
                        <span className="text-xs text-muted-foreground">
                          {format(parseISO(s.data_inicio), "dd/MM")} – {format(parseISO(s.data_fim), "dd/MM/yyyy")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Aprovação (admin only) */}
        {isAdmin && (
          <TabsContent value="aprovacao" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Solicitações Pendentes de Aprovação</CardTitle>
              </CardHeader>
              <CardContent>
                {pendentesAprovacao.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <CheckCircle className="w-10 h-10 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">Nenhuma solicitação pendente.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="text-left py-2 pr-4">Tipo</th>
                          <th className="text-left py-2 pr-4">Período</th>
                          <th className="text-left py-2 pr-4">Motivo</th>
                          <th className="text-left py-2">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendentesAprovacao.map((item) => (
                          <tr key={item.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                            <td className="py-3 pr-4 font-medium">{tipoLabels[item.tipo]}</td>
                            <td className="py-3 pr-4 text-muted-foreground">
                              {format(parseISO(item.data_inicio), "dd/MM/yyyy")} – {format(parseISO(item.data_fim), "dd/MM/yyyy")}
                            </td>
                            <td className="py-3 pr-4 text-muted-foreground max-w-xs truncate">{item.motivo || "—"}</td>
                            <td className="py-3">
                              <div className="flex items-center gap-2">
                                <Button size="sm" variant="outline" className="text-green-600 border-green-200 hover:bg-green-50 dark:hover:bg-green-900/20 h-7 text-xs gap-1"
                                  onClick={() => update({ id: item.id, status: "aprovado", aprovado_por: user?.id })}>
                                  <CheckCircle className="w-3 h-3" /> Aprovar
                                </Button>
                                <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10 h-7 text-xs gap-1"
                                  onClick={() => setRejectItem(item)}>
                                  <XCircle className="w-3 h-3" /> Rejeitar
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      <NovasolicitacaoDialog open={novaOpen} onClose={() => setNovaOpen(false)} />
      {rejectItem && <RejeitarDialog item={rejectItem} open={!!rejectItem} onClose={() => setRejectItem(null)} />}

      {/* Detail Modal */}
      <Dialog open={!!detailItem} onOpenChange={() => setDetailItem(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Detalhes da Solicitação</DialogTitle>
          </DialogHeader>
          {detailItem && (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Tipo</span><span className="font-medium">{tipoLabels[detailItem.tipo]}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Início</span><span>{format(parseISO(detailItem.data_inicio), "dd/MM/yyyy")}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Fim</span><span>{format(parseISO(detailItem.data_fim), "dd/MM/yyyy")}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Total</span><span>{differenceInDays(parseISO(detailItem.data_fim), parseISO(detailItem.data_inicio)) + 1} dias</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Status</span><StatusBadge status={detailItem.status} /></div>
              {detailItem.motivo && <div><span className="text-muted-foreground">Motivo</span><p className="mt-1">{detailItem.motivo}</p></div>}
              {detailItem.justificativa_rejeicao && <div className="p-2 bg-destructive/10 rounded-md"><span className="text-xs text-destructive font-medium">Justificativa: </span><span className="text-xs">{detailItem.justificativa_rejeicao}</span></div>}
              <div className="flex justify-between"><span className="text-muted-foreground">Criado em</span><span>{format(parseISO(detailItem.created_at), "dd/MM/yyyy HH:mm")}</span></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
