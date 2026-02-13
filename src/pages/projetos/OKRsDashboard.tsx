import { useState } from "react";
import { motion } from "framer-motion";
import { Target, Plus, Trash2, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useOKRs, useKeyResults } from "@/hooks/useOKRs";

const STATUS_CONFIG: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  em_andamento: { label: "Em Andamento", variant: "default" },
  concluido: { label: "Concluído", variant: "outline" },
  cancelado: { label: "Cancelado", variant: "destructive" },
};

const PERIODO_OPTIONS = [
  { value: "trimestral", label: "Trimestral" },
  { value: "semestral", label: "Semestral" },
  { value: "anual", label: "Anual" },
];

export default function OKRsDashboard() {
  const { okrs, isLoading, createOKR, deleteOKR } = useOKRs();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [objetivo, setObjetivo] = useState("");
  const [periodo, setPeriodo] = useState("trimestral");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!objetivo.trim()) return;
    createOKR.mutate({ objetivo, periodo, data_inicio: dataInicio || undefined, data_fim: dataFim || undefined } as any, {
      onSuccess: () => { setDialogOpen(false); setObjetivo(""); },
    });
  };

  const ativos = okrs.filter((o) => o.status === "em_andamento").length;
  const concluidos = okrs.filter((o) => o.status === "concluido").length;

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><Target size={24} /></div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">OKRs e Metas</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Objetivos e Resultados-Chave do escritório</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}><Plus size={16} className="mr-2" />Novo OKR</Button>
      </motion.div>

      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Total", value: okrs.length },
          { label: "Em Andamento", value: ativos },
          { label: "Concluídos", value: concluidos },
        ].map((s) => (
          <Card key={s.label} className="bg-card border-border">
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-2xl font-bold text-foreground">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* OKR List */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando...</div>
      ) : okrs.length === 0 ? (
        <Card className="bg-card border-border">
          <CardContent className="p-12 text-center text-muted-foreground">
            <Target size={32} className="mx-auto mb-3 opacity-40" />
            <p>Nenhum OKR criado ainda.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {okrs.map((okr, i) => (
            <OKRCard key={okr.id} okr={okr} index={i} onDelete={() => deleteOKR.mutate(okr.id)} />
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Novo OKR</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div><Label>Objetivo *</Label><Textarea value={objetivo} onChange={(e) => setObjetivo(e.target.value)} required rows={2} /></div>
            <div><Label>Período</Label>
              <Select value={periodo} onValueChange={setPeriodo}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PERIODO_OPTIONS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Data Início</Label><Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} /></div>
              <div><Label>Data Fim</Label><Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createOKR.isPending}>Criar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OKRCard({ okr, index, onDelete }: { okr: any; index: number; onDelete: () => void }) {
  const { keyResults, createKR, updateKR, deleteKR } = useKeyResults(okr.id);
  const [addKROpen, setAddKROpen] = useState(false);
  const [krDescricao, setKrDescricao] = useState("");
  const [krMeta, setKrMeta] = useState("100");

  const totalProgress = keyResults.length > 0
    ? Math.round(keyResults.reduce((sum, kr) => sum + Math.min((kr.progresso_atual / kr.meta) * 100, 100), 0) / keyResults.length)
    : 0;

  const cfg = STATUS_CONFIG[okr.status] || STATUS_CONFIG.em_andamento;

  const handleAddKR = (e: React.FormEvent) => {
    e.preventDefault();
    if (!krDescricao.trim()) return;
    createKR.mutate({ descricao: krDescricao, meta: parseFloat(krMeta) || 100 } as any, {
      onSuccess: () => { setAddKROpen(false); setKrDescricao(""); setKrMeta("100"); },
    });
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <CardTitle className="text-base font-semibold">{okr.objetivo}</CardTitle>
              <div className="flex items-center gap-2 mt-1.5">
                <Badge variant={cfg.variant}>{cfg.label}</Badge>
                <Badge variant="outline">{okr.periodo}</Badge>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-lg font-bold text-primary">{totalProgress}%</p>
                <Progress value={totalProgress} className="h-1.5 w-20" />
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="icon"><Trash2 size={16} className="text-destructive" /></Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remover OKR?</AlertDialogTitle>
                    <AlertDialogDescription>Esta ação removerá o OKR e todos os KRs associados.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={onDelete}>Remover</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {keyResults.map((kr) => (
            <div key={kr.id} className="p-3 rounded-lg bg-muted/50 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm text-foreground flex-1">{kr.descricao}</p>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{kr.progresso_atual}/{kr.meta}</span>
                  <button onClick={() => deleteKR.mutate(kr.id)} className="text-destructive hover:text-destructive/80"><Trash2 size={12} /></button>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Slider
                  value={[kr.progresso_atual]}
                  max={kr.meta}
                  step={1}
                  onValueChange={([val]) => updateKR.mutate({ id: kr.id, progresso_atual: val })}
                  className="flex-1"
                />
                <span className="text-xs font-medium text-primary w-10 text-right">{Math.round((kr.progresso_atual / kr.meta) * 100)}%</span>
              </div>
            </div>
          ))}

          {addKROpen ? (
            <form onSubmit={handleAddKR} className="p-3 rounded-lg border border-dashed border-border space-y-3">
              <div><Label>Descrição do KR *</Label><Input value={krDescricao} onChange={(e) => setKrDescricao(e.target.value)} required /></div>
              <div><Label>Meta</Label><Input type="number" value={krMeta} onChange={(e) => setKrMeta(e.target.value)} /></div>
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={createKR.isPending}>Adicionar</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setAddKROpen(false)}>Cancelar</Button>
              </div>
            </form>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setAddKROpen(true)} className="w-full">
              <Plus size={14} className="mr-1" />Adicionar Resultado-Chave
            </Button>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
