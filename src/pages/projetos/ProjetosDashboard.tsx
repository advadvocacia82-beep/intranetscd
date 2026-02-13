import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { FolderKanban, Plus, Calendar, Clock, CheckCircle2, Pause, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useProjetos, useProjetoTarefas } from "@/hooks/useProjetos";
import { format } from "date-fns";

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  em_andamento: { label: "Em Andamento", icon: Clock, variant: "default" },
  concluido: { label: "Concluído", icon: CheckCircle2, variant: "outline" },
  pausado: { label: "Pausado", icon: Pause, variant: "secondary" },
  cancelado: { label: "Cancelado", icon: XCircle, variant: "destructive" },
};

export default function ProjetosDashboard() {
  const { projetos, isLoading, createProjeto } = useProjetos();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [dataFim, setDataFim] = useState("");
  const navigate = useNavigate();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    createProjeto.mutate({ nome, descricao, data_fim_estimada: dataFim || undefined } as any, {
      onSuccess: () => { setDialogOpen(false); setNome(""); setDescricao(""); setDataFim(""); },
    });
  };

  const ativos = projetos.filter((p) => p.status === "em_andamento").length;
  const concluidos = projetos.filter((p) => p.status === "concluido").length;
  const pausados = projetos.filter((p) => p.status === "pausado").length;

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><FolderKanban size={24} /></div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">Projetos</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Gerencie projetos e acompanhe o progresso</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}><Plus size={16} className="mr-2" />Novo Projeto</Button>
      </motion.div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Ativos", value: ativos, color: "text-primary" },
          { label: "Concluídos", value: concluidos, color: "text-muted-foreground" },
          { label: "Pausados", value: pausados, color: "text-muted-foreground" },
        ].map((s) => (
          <Card key={s.label} className="bg-card border-border">
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Project List */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando...</div>
      ) : projetos.length === 0 ? (
        <Card className="bg-card border-border">
          <CardContent className="p-12 text-center text-muted-foreground">
            <FolderKanban size={32} className="mx-auto mb-3 opacity-40" />
            <p>Nenhum projeto criado ainda.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projetos.map((p, i) => (
            <ProjetoCard key={p.id} projeto={p} index={i} onClick={() => navigate(`/projetos/${p.id}`)} />
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Novo Projeto</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div><Label>Nome *</Label><Input value={nome} onChange={(e) => setNome(e.target.value)} required /></div>
            <div><Label>Descrição</Label><Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} /></div>
            <div><Label>Data Fim Estimada</Label><Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} /></div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createProjeto.isPending}>Criar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProjetoCard({ projeto, index, onClick }: { projeto: any; index: number; onClick: () => void }) {
  const { tarefas } = useProjetoTarefas(projeto.id);
  const total = tarefas.length;
  const done = tarefas.filter((t) => t.status === "concluido").length;
  const progress = total > 0 ? Math.round((done / total) * 100) : 0;
  const cfg = STATUS_CONFIG[projeto.status] || STATUS_CONFIG.em_andamento;

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
      <Card className="bg-card border-border hover:shadow-md transition-shadow cursor-pointer" onClick={onClick}>
        <CardContent className="p-5 space-y-3">
          <div className="flex items-start justify-between">
            <h3 className="font-semibold text-foreground text-sm line-clamp-2">{projeto.nome}</h3>
            <Badge variant={cfg.variant} className="shrink-0 ml-2">{cfg.label}</Badge>
          </div>
          {projeto.descricao && <p className="text-xs text-muted-foreground line-clamp-2">{projeto.descricao}</p>}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{done}/{total} tarefas</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} className="h-1.5" />
          </div>
          {projeto.data_fim_estimada && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Calendar size={12} />
              <span>Prazo: {format(new Date(projeto.data_fim_estimada), "dd/MM/yyyy")}</span>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
