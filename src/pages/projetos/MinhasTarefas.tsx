import { motion } from "framer-motion";
import { ListChecks, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useProjetoTarefas } from "@/hooks/useProjetos";
import { useProjetos } from "@/hooks/useProjetos";
import { useAuth } from "@/hooks/useAuth";
import { useState } from "react";
import { format } from "date-fns";
import { useNavigate } from "react-router-dom";

const PRIORIDADE_COLORS: Record<string, string> = {
  alta: "bg-destructive/10 text-destructive",
  media: "bg-yellow-500/10 text-yellow-600",
  baixa: "bg-muted text-muted-foreground",
};

const STATUS_LABELS: Record<string, string> = {
  a_fazer: "A Fazer",
  em_andamento: "Em Andamento",
  revisao: "Revisão",
  concluido: "Concluído",
};

export default function MinhasTarefas() {
  const { user } = useAuth();
  const { projetos } = useProjetos();
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  // Gather tasks from all projects
  const allProjectTasks = projetos.map((p) => ({ projetoId: p.id, projetoNome: p.nome }));

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><ListChecks size={24} /></div>
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Minhas Tarefas</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Todas as tarefas atribuídas a você</p>
        </div>
      </motion.div>

      <div className="relative max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Buscar tarefa..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      {allProjectTasks.map((proj) => (
        <ProjetoTarefasSection key={proj.projetoId} projetoId={proj.projetoId} projetoNome={proj.projetoNome} userId={user?.id} search={search} onNavigate={() => navigate(`/projetos/${proj.projetoId}`)} />
      ))}
    </div>
  );
}

function ProjetoTarefasSection({ projetoId, projetoNome, userId, search, onNavigate }: { projetoId: string; projetoNome: string; userId?: string; search: string; onNavigate: () => void }) {
  const { tarefas } = useProjetoTarefas(projetoId);

  const myTasks = tarefas.filter(
    (t) => t.responsavel_id === userId && t.titulo.toLowerCase().includes(search.toLowerCase())
  );

  if (myTasks.length === 0) return null;

  return (
    <div className="space-y-2">
      <button onClick={onNavigate} className="text-sm font-semibold text-primary hover:underline">{projetoNome}</button>
      <div className="space-y-2">
        {myTasks.map((t) => (
          <Card key={t.id} className="bg-card border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">{t.titulo}</p>
                {t.descricao && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{t.descricao}</p>}
              </div>
              <Badge className={`text-[10px] ${PRIORIDADE_COLORS[t.prioridade] || ""}`}>{t.prioridade}</Badge>
              <Badge variant="outline">{STATUS_LABELS[t.status] || t.status}</Badge>
              {t.prazo && <span className="text-xs text-muted-foreground">{format(new Date(t.prazo), "dd/MM/yyyy")}</span>}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
