import { useState } from "react";
import { motion } from "framer-motion";
import { format, parseISO, differenceInMinutes } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus, Home, CheckCircle, XCircle, AlertCircle, Clock, MapPin, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { CalendarIcon } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Trash2 } from "lucide-react";
import {
  useMinhasHomeOfficeSolicitacoes,
  useHomeOfficeSolicitacoes,
  useCreateHomeOffice,
  useUpdateHomeOffice,
  useDeleteHomeOffice,
  usePontoRemoto,
  useBaterPonto,
  useProdutividadeRH,
  useSaveProdutividade,
  type HomeOfficeSolicitacao,
} from "@/hooks/useHomeOffice";
import { useUserRole } from "@/hooks/useUserRole";
import { useAuth } from "@/hooks/useAuth";

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ElementType }> = {
  pendente: { label: "Pendente", variant: "secondary", icon: AlertCircle },
  aprovado: { label: "Aprovado", variant: "default", icon: CheckCircle },
  rejeitado: { label: "Rejeitado", variant: "destructive", icon: XCircle },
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

function SolicitarHODialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { mutate: create, isPending } = useCreateHomeOffice();
  const [date, setDate] = useState<Date | undefined>();
  const [motivo, setMotivo] = useState("");

  const handleSubmit = () => {
    if (!date) return;
    create({ data: format(date, "yyyy-MM-dd"), motivo: motivo || null }, { onSuccess: onClose });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Solicitar Home Office</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>Data</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, "dd/MM/yyyy") : "Selecionar data"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <CalendarComponent
                  mode="single"
                  selected={date}
                  onSelect={setDate}
                  className={cn("p-3 pointer-events-auto")}
                  disabled={(d) => d < new Date()}
                  locale={ptBR}
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-2">
            <Label>Motivo (opcional)</Label>
            <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} placeholder="Descreva o motivo..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={!date || isPending}>
            {isPending ? "Enviando..." : "Enviar Solicitação"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejeitarDialog({ item, open, onClose }: { item: HomeOfficeSolicitacao; open: boolean; onClose: () => void }) {
  const { mutate: update, isPending } = useUpdateHomeOffice();
  const [justificativa, setJustificativa] = useState("");

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Rejeitar Solicitação de HO</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <Label>Justificativa (opcional)</Label>
          <Textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} rows={3} placeholder="Motivo da rejeição..." />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="destructive" disabled={isPending} onClick={() => update({ id: item.id, status: "rejeitado", justificativa_rejeicao: justificativa }, { onSuccess: onClose })}>Rejeitar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function HomeOffice() {
  const { data: minhas = [], isLoading: loadingMinhas } = useMinhasHomeOfficeSolicitacoes();
  const { data: todas = [] } = useHomeOfficeSolicitacoes();
  const { mutate: update } = useUpdateHomeOffice();
  const { mutate: deletar } = useDeleteHomeOffice();
  const { data: pontos = [] } = usePontoRemoto();
  const { mutate: baterPonto, isPending: batendoPonto } = useBaterPonto();
  const { data: produtividades = [] } = useProdutividadeRH();
  const { mutate: salvarProd, isPending: salvandoProd } = useSaveProdutividade();
  const { isAdmin } = useUserRole();
  const { user } = useAuth();
  const [novaOpen, setNovaOpen] = useState(false);
  const [rejectItem, setRejectItem] = useState<HomeOfficeSolicitacao | null>(null);
  const [atividadesHoje, setAtividadesHoje] = useState(() => {
    const hoje = new Date().toISOString().split("T")[0];
    return produtividades.find((p) => p.data === hoje)?.atividades || "";
  });

  const pendentesAprovacao = todas.filter((s) => s.status === "pendente" && s.user_id !== user?.id);
  const hoje = new Date().toISOString().split("T")[0];
  const pontoHoje = pontos.find((p) => p.data === hoje);
  const proximosHO = minhas.filter((s) => s.status === "aprovado" && s.data >= hoje).slice(0, 3);

  return (
    <div className="space-y-6 max-w-[1200px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
              <Home className="w-6 h-6 text-primary" />
              Home Office e Trabalho Híbrido
            </h1>
            <p className="text-sm text-muted-foreground mt-1">Gerencie suas solicitações de HO e escala híbrida</p>
          </div>
          <Button onClick={() => setNovaOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Solicitar HO
          </Button>
        </div>
      </motion.div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg"><Home className="w-5 h-5 text-primary" /></div>
              <div>
                <p className="text-2xl font-bold">{proximosHO.length}</p>
                <p className="text-xs text-muted-foreground">Próximos HOs Aprovados</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-yellow-500/10 rounded-lg"><AlertCircle className="w-5 h-5 text-yellow-500" /></div>
              <div>
                <p className="text-2xl font-bold">{minhas.filter((s) => s.status === "pendente").length}</p>
                <p className="text-xs text-muted-foreground">Pendentes de Aprovação</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-500/10 rounded-lg"><Clock className="w-5 h-5 text-green-500" /></div>
              <div>
                <p className="text-2xl font-bold">{pontoHoje ? (pontoHoje.saida ? "Encerrado" : "Em andamento") : "—"}</p>
                <p className="text-xs text-muted-foreground">Ponto de Hoje</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="solicitacoes">
        <TabsList className={`grid w-full ${isAdmin ? "grid-cols-5" : "grid-cols-4"} max-w-2xl`}>
          <TabsTrigger value="solicitacoes">Solicitações</TabsTrigger>
          <TabsTrigger value="ponto">Ponto Remoto</TabsTrigger>
          <TabsTrigger value="produtividade">Produtividade</TabsTrigger>
          <TabsTrigger value="escala">Escala</TabsTrigger>
          {isAdmin && <TabsTrigger value="aprovacao">Aprovação ({pendentesAprovacao.length})</TabsTrigger>}
        </TabsList>

        {/* Minhas Solicitações */}
        <TabsContent value="solicitacoes" className="mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Minhas Solicitações de HO</CardTitle></CardHeader>
            <CardContent>
              {loadingMinhas ? (
                <div className="text-center py-8 text-muted-foreground text-sm">Carregando...</div>
              ) : minhas.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Home className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Nenhuma solicitação de HO encontrada.</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => setNovaOpen(true)}>
                    <Plus className="w-3 h-3 mr-1" /> Solicitar HO
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="text-left py-2 pr-4">Data</th>
                        <th className="text-left py-2 pr-4">Motivo</th>
                        <th className="text-left py-2 pr-4">Status</th>
                        <th className="text-left py-2">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {minhas.map((item) => (
                        <tr key={item.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                          <td className="py-3 pr-4 font-medium">{format(parseISO(item.data), "dd/MM/yyyy")}</td>
                          <td className="py-3 pr-4 text-muted-foreground max-w-xs truncate">{item.motivo || "—"}</td>
                          <td className="py-3 pr-4"><StatusBadge status={item.status} /></td>
                          <td className="py-3">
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

        {/* Ponto Remoto */}
        <TabsContent value="ponto" className="mt-4">
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><MapPin className="w-4 h-4" /> Ponto de Hoje</CardTitle></CardHeader>
              <CardContent>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="flex-1 grid grid-cols-2 gap-4">
                    <div className="p-3 bg-green-500/10 rounded-lg text-center">
                      <p className="text-xs text-muted-foreground mb-1">Entrada</p>
                      <p className="font-semibold text-green-600">{pontoHoje?.entrada ? format(parseISO(pontoHoje.entrada), "HH:mm") : "—"}</p>
                    </div>
                    <div className="p-3 bg-orange-500/10 rounded-lg text-center">
                      <p className="text-xs text-muted-foreground mb-1">Saída</p>
                      <p className="font-semibold text-orange-600">{pontoHoje?.saida ? format(parseISO(pontoHoje.saida), "HH:mm") : "—"}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" disabled={!!pontoHoje?.entrada || batendoPonto} onClick={() => baterPonto("entrada")} className="gap-1 text-green-600 border-green-200">
                      <Clock className="w-4 h-4" /> Entrada
                    </Button>
                    <Button variant="outline" disabled={!pontoHoje?.entrada || !!pontoHoje?.saida || batendoPonto} onClick={() => baterPonto("saida")} className="gap-1 text-orange-600 border-orange-200">
                      <Clock className="w-4 h-4" /> Saída
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Histórico de Pontos</CardTitle></CardHeader>
              <CardContent>
                {pontos.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">Nenhum ponto registrado ainda.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="text-left py-2 pr-4">Data</th>
                          <th className="text-left py-2 pr-4">Entrada</th>
                          <th className="text-left py-2 pr-4">Saída</th>
                          <th className="text-left py-2">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pontos.map((p) => {
                          const totalMin = p.entrada && p.saida
                            ? differenceInMinutes(parseISO(p.saida), parseISO(p.entrada))
                            : null;
                          return (
                            <tr key={p.id} className="border-b last:border-0">
                              <td className="py-2 pr-4">{format(parseISO(p.data), "dd/MM/yyyy")}</td>
                              <td className="py-2 pr-4">{p.entrada ? format(parseISO(p.entrada), "HH:mm") : "—"}</td>
                              <td className="py-2 pr-4">{p.saida ? format(parseISO(p.saida), "HH:mm") : "—"}</td>
                              <td className="py-2">{totalMin ? `${Math.floor(totalMin / 60)}h ${totalMin % 60}m` : "—"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Produtividade */}
        <TabsContent value="produtividade" className="mt-4">
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><ClipboardList className="w-4 h-4" /> Registro de Hoje</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">{format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}</p>
                  <Textarea
                    value={atividadesHoje}
                    onChange={(e) => setAtividadesHoje(e.target.value)}
                    placeholder="Descreva suas principais atividades e entregas de hoje..."
                    rows={5}
                  />
                  <Button disabled={salvandoProd || !atividadesHoje}
                    onClick={() => salvarProd({ data: hoje, atividades: atividadesHoje })}>
                    {salvandoProd ? "Salvando..." : "Salvar Registro"}
                  </Button>
                </div>
              </CardContent>
            </Card>
            {produtividades.filter((p) => p.data !== hoje).length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-base">Registros Anteriores</CardTitle></CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {produtividades.filter((p) => p.data !== hoje).slice(0, 5).map((p) => (
                      <div key={p.id} className="border rounded-lg p-3">
                        <p className="text-xs font-medium text-muted-foreground mb-1">{format(parseISO(p.data), "dd/MM/yyyy")}</p>
                        <p className="text-sm whitespace-pre-wrap">{p.atividades}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* Escala */}
        <TabsContent value="escala" className="mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Escala Híbrida — Próximos HOs</CardTitle></CardHeader>
            <CardContent>
              {minhas.filter((s) => s.status === "aprovado" && s.data >= hoje).length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Home className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Nenhum dia de HO aprovado futuro.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {minhas.filter((s) => s.status === "aprovado" && s.data >= hoje).map((s) => (
                    <div key={s.id} className="flex items-center gap-3 p-3 bg-primary/5 rounded-lg border border-primary/10">
                      <div className="p-2 bg-primary/10 rounded-md"><Home className="w-4 h-4 text-primary" /></div>
                      <div>
                        <p className="text-sm font-medium">{format(parseISO(s.data), "EEEE, dd 'de' MMMM", { locale: ptBR })}</p>
                        <p className="text-xs text-muted-foreground">Home Office aprovado</p>
                      </div>
                      <Badge variant="default" className="ml-auto text-xs">Aprovado</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Aprovação (admin) */}
        {isAdmin && (
          <TabsContent value="aprovacao" className="mt-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Solicitações de HO Pendentes</CardTitle></CardHeader>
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
                          <th className="text-left py-2 pr-4">Data</th>
                          <th className="text-left py-2 pr-4">Motivo</th>
                          <th className="text-left py-2">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendentesAprovacao.map((item) => (
                          <tr key={item.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                            <td className="py-3 pr-4 font-medium">{format(parseISO(item.data), "dd/MM/yyyy")}</td>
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

      <SolicitarHODialog open={novaOpen} onClose={() => setNovaOpen(false)} />
      {rejectItem && <RejeitarDialog item={rejectItem} open={!!rejectItem} onClose={() => setRejectItem(null)} />}
    </div>
  );
}
