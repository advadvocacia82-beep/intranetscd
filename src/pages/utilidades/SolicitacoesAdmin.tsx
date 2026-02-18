import { useState } from "react";
import { ClipboardList, Plus, Search, Eye, XCircle, MessageSquare, ChevronRight, Clock, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { useSolicitacoes, useComentarios, type Solicitacao } from "@/hooks/useSolicitacoes";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const TIPOS = ["Material de Escritório", "Manutenção", "TI", "Serviços Gerais", "Outro"];
const STATUS_OPTIONS = ["aberta", "em_andamento", "concluida", "cancelada"];

const STATUS_INFO: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  aberta: { label: "Em Aberto", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400", icon: AlertCircle },
  em_andamento: { label: "Em Andamento", color: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400", icon: Clock },
  concluida: { label: "Concluída", color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400", icon: CheckCircle },
  cancelada: { label: "Cancelada", color: "bg-muted text-muted-foreground", icon: XCircle },
};

function ComentariosPanel({ solicitacao, onClose }: { solicitacao: Solicitacao; onClose: () => void }) {
  const { comentarios, isLoading, addComentario } = useComentarios(solicitacao.id);
  const [text, setText] = useState("");
  const { user } = useAuth();

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">Detalhes — #{solicitacao.id.slice(0, 8).toUpperCase()}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="bg-muted/50 rounded-lg p-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tipo</span>
              <span className="font-medium">{solicitacao.tipo}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Assunto</span>
              <span className="font-medium">{solicitacao.assunto}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_INFO[solicitacao.status]?.color}`}>
                {STATUS_INFO[solicitacao.status]?.label || solicitacao.status}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Aberta em</span>
              <span>{format(new Date(solicitacao.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</span>
            </div>
            {solicitacao.descricao && (
              <div>
                <span className="text-muted-foreground block mb-1">Descrição</span>
                <p className="bg-background rounded p-2 text-xs leading-relaxed">{solicitacao.descricao}</p>
              </div>
            )}
          </div>

          <div>
            <p className="text-sm font-medium mb-2 flex items-center gap-1">
              <MessageSquare size={14} /> Histórico de Comentários
            </p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {isLoading ? (
                <p className="text-xs text-muted-foreground">Carregando...</p>
              ) : comentarios.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhum comentário ainda.</p>
              ) : (
                comentarios.map((c) => (
                  <div key={c.id} className="bg-muted/40 rounded p-2 text-xs">
                    <p className="text-foreground leading-relaxed">{c.conteudo}</p>
                    <p className="text-muted-foreground mt-1">
                      {format(new Date(c.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Textarea
              placeholder="Adicionar comentário..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="min-h-[70px] text-sm"
            />
            <Button
              size="sm"
              className="w-full"
              disabled={!text.trim() || addComentario.isPending}
              onClick={async () => { await addComentario.mutateAsync(text); setText(""); }}
            >
              Enviar Comentário
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function SolicitacoesAdmin() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { solicitacoes, isLoading, createSolicitacao, cancelSolicitacao, updateStatus } = useSolicitacoes();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [tipoFilter, setTipoFilter] = useState("todos");

  const [showNova, setShowNova] = useState(false);
  const [viewSolicitacao, setViewSolicitacao] = useState<Solicitacao | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Solicitacao | null>(null);
  const [statusTarget, setStatusTarget] = useState<Solicitacao | null>(null);
  const [newStatus, setNewStatus] = useState("");

  const [tipo, setTipo] = useState("");
  const [assunto, setAssunto] = useState("");
  const [descricao, setDescricao] = useState("");

  const filtered = solicitacoes.filter((s) => {
    const isOwn = isAdmin || s.solicitante_id === user?.id;
    const matchSearch = s.assunto.toLowerCase().includes(search.toLowerCase()) || s.id.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "todos" || s.status === statusFilter;
    const matchTipo = tipoFilter === "todos" || s.tipo === tipoFilter;
    return isOwn && matchSearch && matchStatus && matchTipo;
  });

  const handleCreate = async () => {
    if (!tipo || !assunto.trim()) return;
    await createSolicitacao.mutateAsync({ tipo, assunto, descricao });
    setTipo(""); setAssunto(""); setDescricao("");
    setShowNova(false);
  };

  const handleUpdateStatus = async () => {
    if (!statusTarget || !newStatus) return;
    await updateStatus.mutateAsync({ id: statusTarget.id, status: newStatus });
    setStatusTarget(null);
  };

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <ClipboardList size={22} className="text-primary" />
            {isAdmin ? "Gerenciar Solicitações" : "Minhas Solicitações"}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {isAdmin ? "Visualize e gerencie todas as solicitações administrativas" : "Acompanhe suas solicitações administrativas"}
          </p>
        </div>
        <Button onClick={() => setShowNova(true)}>
          <Plus size={14} className="mr-1" /> Nova Solicitação
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Em Aberto", status: "aberta", icon: AlertCircle, color: "text-blue-600" },
          { label: "Em Andamento", status: "em_andamento", icon: Clock, color: "text-amber-600" },
          { label: "Concluídas", status: "concluida", icon: CheckCircle, color: "text-green-600" },
          { label: "Total", status: "todos", icon: ClipboardList, color: "text-primary" },
        ].map(({ label, status, icon: Icon, color }) => {
          const count = status === "todos"
            ? (isAdmin ? solicitacoes : solicitacoes.filter(s => s.solicitante_id === user?.id)).length
            : (isAdmin ? solicitacoes : solicitacoes.filter(s => s.solicitante_id === user?.id)).filter(s => s.status === status).length;
          return (
            <div key={status} className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center gap-2 mb-1">
                <Icon size={16} className={color} />
                <span className="text-xs text-muted-foreground">{label}</span>
              </div>
              <p className="text-2xl font-bold text-foreground">{count}</p>
            </div>
          );
        })}
      </div>

      {/* Filtros */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar por ID ou assunto..." className="pl-8 h-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44 h-9"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            {STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s}>{STATUS_INFO[s]?.label || s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={tipoFilter} onValueChange={setTipoFilter}>
          <SelectTrigger className="w-44 h-9"><SelectValue placeholder="Tipo" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os tipos</SelectItem>
            {TIPOS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Tabela */}
      <div className="rounded-lg border border-border overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>ID</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Assunto</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Abertura</TableHead>
              <TableHead>Atualização</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">Carregando...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10">
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <ClipboardList size={32} className="opacity-20" />
                    <p className="text-sm">Nenhuma solicitação encontrada</p>
                    <Button size="sm" variant="outline" onClick={() => setShowNova(true)}>
                      <Plus size={14} className="mr-1" /> Nova Solicitação
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((s) => {
                const si = STATUS_INFO[s.status];
                return (
                  <TableRow key={s.id} className="hover:bg-muted/30">
                    <TableCell className="font-mono text-xs text-muted-foreground">#{s.id.slice(0, 8).toUpperCase()}</TableCell>
                    <TableCell className="text-sm">{s.tipo}</TableCell>
                    <TableCell className="font-medium">{s.assunto}</TableCell>
                    <TableCell>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${si?.color}`}>
                        {si?.label || s.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {format(new Date(s.created_at), "dd/MM/yyyy", { locale: ptBR })}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {format(new Date(s.updated_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="icon" variant="ghost" className="h-7 w-7" title="Ver detalhes" onClick={() => setViewSolicitacao(s)}>
                          <Eye size={13} />
                        </Button>
                        {isAdmin && s.status !== "concluida" && s.status !== "cancelada" && (
                          <Button size="icon" variant="ghost" className="h-7 w-7" title="Atualizar status" onClick={() => { setStatusTarget(s); setNewStatus(s.status); }}>
                            <ChevronRight size={13} />
                          </Button>
                        )}
                        {!isAdmin && s.status === "aberta" && (
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" title="Cancelar" onClick={() => setCancelTarget(s)}>
                            <XCircle size={13} />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Modal: Nova Solicitação */}
      <Dialog open={showNova} onOpenChange={setShowNova}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Nova Solicitação</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Tipo de Solicitação *</Label>
              <Select value={tipo} onValueChange={setTipo}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>{TIPOS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Assunto *</Label>
              <Input value={assunto} onChange={(e) => setAssunto(e.target.value)} placeholder="Resumo da solicitação" className="mt-1" />
            </div>
            <div>
              <Label>Descrição</Label>
              <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Descreva sua solicitação em detalhes..." className="mt-1 min-h-[100px]" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNova(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={createSolicitacao.isPending || !tipo || !assunto.trim()}>
              {createSolicitacao.isPending ? "Enviando..." : "Enviar Solicitação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Detalhes + Comentários */}
      {viewSolicitacao && <ComentariosPanel solicitacao={viewSolicitacao} onClose={() => setViewSolicitacao(null)} />}

      {/* Modal: Atualizar Status (Admin) */}
      <Dialog open={!!statusTarget} onOpenChange={() => setStatusTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Atualizar Status</DialogTitle></DialogHeader>
          <div>
            <Label>Novo Status</Label>
            <Select value={newStatus} onValueChange={setNewStatus}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>{STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s}>{STATUS_INFO[s]?.label || s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStatusTarget(null)}>Cancelar</Button>
            <Button onClick={handleUpdateStatus} disabled={updateStatus.isPending}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancelar Solicitação */}
      <AlertDialog open={!!cancelTarget} onOpenChange={() => setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar solicitação?</AlertDialogTitle>
            <AlertDialogDescription>Esta solicitação será marcada como cancelada.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { cancelTarget && cancelSolicitacao.mutate(cancelTarget.id); setCancelTarget(null); }}
            >
              Confirmar Cancelamento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
