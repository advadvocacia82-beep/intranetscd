import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Users, Clock, CheckCircle, AlertCircle, XCircle, Plus, Search, Pencil, Trash2, Eye,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useViabilidade, type ViabilidadeCliente, type ViabilidadeStatus } from "@/hooks/useViabilidade";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const statusConfig: Record<string, { label: string; className: string; icon: typeof Clock }> = {
  pendente: { label: "Pendente", icon: AlertCircle, className: "bg-destructive/15 text-destructive border-destructive/30" },
  em_analise: { label: "Em Análise", icon: Clock, className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  viavel: { label: "Viável", icon: CheckCircle, className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" },
  inviavel: { label: "Inviável", icon: XCircle, className: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30" },
};

function maskCpf(cpf: string) {
  const digits = (cpf || "").replace(/\D/g, "");
  if (digits.length !== 11) return cpf;
  return `${digits.slice(0, 3)}.***.***-${digits.slice(9)}`;
}

export default function Viabilidade() {
  const navigate = useNavigate();
  const { clientes, loading, update, remove } = useViabilidade();

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("todos");
  const [filterProduto, setFilterProduto] = useState<string>("todos");
  const [editing, setEditing] = useState<ViabilidadeCliente | null>(null);
  const [viewing, setViewing] = useState<ViabilidadeCliente | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [editStatus, setEditStatus] = useState<ViabilidadeStatus>("pendente");
  const [editObs, setEditObs] = useState("");

  const produtos = useMemo(
    () => Array.from(new Set(clientes.map((c) => c.tipo_acao).filter(Boolean))) as string[],
    [clientes]
  );

  const filtered = clientes.filter((c) => {
    if (filterStatus !== "todos" && c.status !== filterStatus) return false;
    if (filterProduto !== "todos" && c.tipo_acao !== filterProduto) return false;
    if (search) {
      const q = search.toLowerCase();
      const cpfDigits = (c.cpf || "").replace(/\D/g, "");
      const qDigits = q.replace(/\D/g, "");
      const matches =
        c.nome.toLowerCase().includes(q) ||
        (qDigits && cpfDigits.includes(qDigits)) ||
        (c.titulo?.toLowerCase().includes(q));
      if (!matches) return false;
    }
    return true;
  });

  const stats = {
    total: clientes.length,
    em_analise: clientes.filter((c) => c.status === "em_analise").length,
    viavel: clientes.filter((c) => c.status === "viavel").length,
    inviavel: clientes.filter((c) => c.status === "inviavel").length,
    pendente: clientes.filter((c) => c.status === "pendente").length,
  };

  const statCards = [
    { label: "Total", value: stats.total, icon: Users, className: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400" },
    { label: "Em Análise", value: stats.em_analise, icon: Clock, className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
    { label: "Viáveis", value: stats.viavel, icon: CheckCircle, className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
    { label: "Inviáveis", value: stats.inviavel, icon: XCircle, className: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400" },
    { label: "Pendentes", value: stats.pendente, icon: AlertCircle, className: "border-destructive/30 bg-destructive/10 text-destructive" },
  ];

  const openEdit = (c: ViabilidadeCliente) => {
    setEditing(c);
    setEditStatus(c.status);
    setEditObs(c.observacoes || "");
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const ok = await update(editing.id, { status: editStatus, observacoes: editObs || null });
    if (ok) setEditing(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingId) return;
    await remove(deletingId);
    setDeletingId(null);
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Viabilidade Jurídica</h1>
          <p className="text-sm text-muted-foreground">
            Análise inteligente de viabilidade de casos com IA (Claude / Gemini)
          </p>
        </div>
        <Button onClick={() => navigate("/viabilidade/novo")}>
          <Plus className="h-4 w-4 mr-2" /> Nova Análise
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {statCards.map((s) => (
          <Card key={s.label} className={`border ${s.className}`}>
            <CardContent className="flex items-center gap-3 p-4">
              <s.icon className="h-7 w-7 flex-shrink-0" />
              <div>
                <p className="text-xs font-medium opacity-80">{s.label}</p>
                <p className="text-2xl font-bold">{s.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Buscar por nome, CPF ou título..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            <SelectItem value="pendente">Pendente</SelectItem>
            <SelectItem value="em_analise">Em Análise</SelectItem>
            <SelectItem value="viavel">Viável</SelectItem>
            <SelectItem value="inviavel">Inviável</SelectItem>
          </SelectContent>
        </Select>
        {produtos.length > 0 && (
          <Select value={filterProduto} onValueChange={setFilterProduto}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Tipo de ação" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os tipos</SelectItem>
              {produtos.map((p) => (
                <SelectItem key={p} value={p}>{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Análises de Viabilidade</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-muted-foreground text-center py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-muted-foreground mb-4">
                {clientes.length === 0
                  ? "Nenhuma análise registrada ainda."
                  : "Nenhum resultado para os filtros aplicados."}
              </p>
              {clientes.length === 0 && (
                <Button onClick={() => navigate("/viabilidade/novo")}>
                  <Plus className="h-4 w-4 mr-2" /> Criar primeira análise
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Título / Tipo</TableHead>
                    <TableHead>CPF</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Criada em</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.slice(0, 50).map((c) => {
                    const cfg = statusConfig[c.status] || statusConfig.pendente;
                    const StatusIcon = cfg.icon;
                    return (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.nome}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {c.titulo || c.tipo_acao || "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{maskCpf(c.cpf)}</TableCell>
                        <TableCell>
                          <Badge className={`gap-1 ${cfg.className}`}>
                            <StatusIcon className="h-3 w-3" />
                            {cfg.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {format(new Date(c.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            {c.parecer_viabilidade && (
                              <Button size="icon" variant="ghost" onClick={() => setViewing(c)} title="Ver parecer">
                                <Eye className="h-4 w-4" />
                              </Button>
                            )}
                            <Button size="icon" variant="ghost" onClick={() => openEdit(c)} title="Editar">
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button size="icon" variant="ghost" onClick={() => setDeletingId(c.id)} title="Excluir">
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit dialog */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Análise — {editing?.nome}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Status</Label>
              <Select value={editStatus} onValueChange={(v) => setEditStatus(v as ViabilidadeStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="em_analise">Em Análise</SelectItem>
                  <SelectItem value="viavel">Viável</SelectItem>
                  <SelectItem value="inviavel">Inviável</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea value={editObs} onChange={(e) => setEditObs(e.target.value)} rows={4} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button onClick={handleSaveEdit}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View parecer */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Parecer — {viewing?.nome}</DialogTitle>
          </DialogHeader>
          {viewing?.modelo_usado && (
            <p className="text-xs text-muted-foreground">Gerado por: {viewing.modelo_usado}</p>
          )}
          {viewing?.parecer_viabilidade && <MarkdownRenderer content={viewing.parecer_viabilidade} />}
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!deletingId} onOpenChange={(o) => !o && setDeletingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir análise?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Essa ação não pode ser desfeita.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingId(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={handleConfirmDelete}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
