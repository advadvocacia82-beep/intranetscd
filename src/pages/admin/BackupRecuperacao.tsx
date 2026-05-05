import { useState } from "react";
import { motion } from "framer-motion";
import {
  Database, Play, CheckCircle2, AlertTriangle, Clock,
  HardDrive, Shield, Info, RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Onda 4 — Backup real persistido em backup_logs + edge function trigger-backup
export default function BackupRecuperacao() {
  const qc = useQueryClient();
  const [isRunning, setIsRunning] = useState(false);

  const { data: backups = [], isLoading } = useQuery({
    queryKey: ["backup_logs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("backup_logs").select("*").order("started_at", { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
  });

  const runBackup = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("trigger-backup", { body: { tipo: "manual" } });
      if (error) throw error;
      return data;
    },
    onMutate: () => setIsRunning(true),
    onSettled: () => setIsRunning(false),
    onSuccess: () => { toast.success("Backup registrado com sucesso"); qc.invalidateQueries({ queryKey: ["backup_logs"] }); },
    onError: (e: any) => toast.error(`Falha no backup: ${e.message}`),
  });

  const fmtSize = (b: number | null) => b ? `${(b / (1024 * 1024)).toFixed(1)} MB` : "—";
  const lastSuccess = backups.find((b: any) => b.status === "sucesso");
  const successCount = backups.filter((b: any) => b.status === "sucesso").length;
  const failureCount = backups.filter((b: any) => b.status === "falha").length;

  return (
    <div className="space-y-6 max-w-[1200px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <Database className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Backup e Recuperação</h1>
            <p className="text-sm text-muted-foreground">Histórico real de snapshots do sistema</p>
          </div>
        </div>
      </motion.div>

      <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-900/10">
        <CardContent className="pt-4 pb-4">
          <div className="flex items-start gap-3">
            <Shield className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-green-800 dark:text-green-400">Backup Automático Ativo</p>
              <p className="text-xs text-green-700 dark:text-green-500 mt-0.5">
                Os dados são salvos diariamente pela infraestrutura do Lovable Cloud. Retenção: 30 dias.
              </p>
            </div>
            {lastSuccess && (
              <div className="text-right shrink-0">
                <p className="text-xs text-green-700 dark:text-green-500 font-medium">Último backup:</p>
                <p className="text-xs text-green-600 dark:text-green-400">
                  {format(new Date(lastSuccess.started_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total", value: backups.length, icon: HardDrive, color: "text-primary", bg: "bg-primary/10" },
          { label: "Sucesso", value: successCount, icon: CheckCircle2, color: "text-green-600", bg: "bg-green-100/50 dark:bg-green-900/20" },
          { label: "Falhas", value: failureCount, icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10" },
          { label: "Em andamento", value: backups.filter((b: any) => b.status === "em_andamento").length, icon: RefreshCw, color: "text-amber-600", bg: "bg-amber-100/50" },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="pt-5">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg ${kpi.bg} flex items-center justify-center shrink-0`}>
                  <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
                </div>
                <div><div className={`text-xl font-bold ${kpi.color}`}>{kpi.value}</div><p className="text-xs text-muted-foreground">{kpi.label}</p></div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base flex items-center gap-2"><Database className="h-4 w-4 text-primary" /> Histórico de Backups</CardTitle>
          <Button onClick={() => runBackup.mutate()} disabled={isRunning} size="sm" className="h-8 text-xs">
            {isRunning ? <><RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Executando...</> : <><Play className="mr-1.5 h-3.5 w-3.5" /> Executar Backup Agora</>}
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? <div className="p-6"><Skeleton className="h-32 w-full" /></div> : !backups.length ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Nenhum backup registrado ainda. Execute um backup manual.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow><TableHead>Data/Hora</TableHead><TableHead>Tipo</TableHead><TableHead>Tamanho</TableHead><TableHead>Status</TableHead><TableHead>Mensagem</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {backups.map((b: any) => (
                  <TableRow key={b.id}>
                    <TableCell className="text-xs whitespace-nowrap">{format(new Date(b.started_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</TableCell>
                    <TableCell><Badge variant="outline" className="text-[10px]">{b.tipo === "automatico" ? "Automático" : "Manual"}</Badge></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{fmtSize(b.size_bytes)}</TableCell>
                    <TableCell>
                      {b.status === "sucesso" ? <span className="flex items-center gap-1 text-xs text-green-600"><CheckCircle2 className="h-3.5 w-3.5" /> Sucesso</span>
                        : b.status === "falha" ? <span className="flex items-center gap-1 text-xs text-destructive"><AlertTriangle className="h-3.5 w-3.5" /> Falha</span>
                        : <span className="flex items-center gap-1 text-xs text-amber-600"><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Em andamento</span>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs truncate">{b.error_msg ?? b.location_url ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/50 bg-muted/30">
        <CardContent className="pt-4 pb-4">
          <div className="flex items-start gap-2">
            <Info className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground">
              Backups da infraestrutura são gerenciados pelo Lovable Cloud (snapshots automáticos do banco). Esta tela
              registra os backups manuais executados pela administração.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
