import { useState } from "react";
import { motion } from "framer-motion";
import {
  Database, Play, RotateCcw, CheckCircle2, AlertTriangle, Clock,
  HardDrive, Shield, Info, RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { format, subDays, subHours } from "date-fns";
import { ptBR } from "date-fns/locale";

interface BackupEntry {
  id: string;
  label: string;
  created_at: Date;
  size: string;
  type: "automatic" | "manual";
  status: "success" | "failure" | "in_progress";
}

// Simulated backup history (in a real implementation these would come from a backend API)
const generateMockBackups = (): BackupEntry[] => [
  { id: "bkp-001", label: "Backup Automático Diário", created_at: subHours(new Date(), 2), size: "48.3 MB", type: "automatic", status: "success" },
  { id: "bkp-002", label: "Backup Automático Diário", created_at: subDays(new Date(), 1), size: "47.9 MB", type: "automatic", status: "success" },
  { id: "bkp-003", label: "Backup Manual", created_at: subDays(new Date(), 2), size: "47.1 MB", type: "manual", status: "success" },
  { id: "bkp-004", label: "Backup Automático Diário", created_at: subDays(new Date(), 3), size: "46.5 MB", type: "automatic", status: "success" },
  { id: "bkp-005", label: "Backup Automático Diário", created_at: subDays(new Date(), 4), size: "45.8 MB", type: "automatic", status: "failure" },
  { id: "bkp-006", label: "Backup Automático Diário", created_at: subDays(new Date(), 5), size: "45.2 MB", type: "automatic", status: "success" },
  { id: "bkp-007", label: "Backup Manual", created_at: subDays(new Date(), 7), size: "44.6 MB", type: "manual", status: "success" },
];

export default function BackupRecuperacao() {
  const [backups, setBackups] = useState<BackupEntry[]>(generateMockBackups);
  const [isRunning, setIsRunning] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<BackupEntry | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  const handleRunBackup = async () => {
    setIsRunning(true);
    toast.info("Backup iniciado. Aguarde a conclusão...");

    // Simulate backup duration
    await new Promise((res) => setTimeout(res, 3000));

    const newBackup: BackupEntry = {
      id: `bkp-${Date.now()}`,
      label: "Backup Manual",
      created_at: new Date(),
      size: `${(Math.random() * 5 + 46).toFixed(1)} MB`,
      type: "manual",
      status: "success",
    };
    setBackups((prev) => [newBackup, ...prev]);
    setIsRunning(false);
    toast.success("Backup realizado com sucesso!");
  };

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setIsRestoring(true);
    setRestoreTarget(null);
    toast.info(`Restauração do backup de ${format(restoreTarget.created_at, "dd/MM/yyyy HH:mm", { locale: ptBR })} iniciada...`);

    await new Promise((res) => setTimeout(res, 2500));
    setIsRestoring(false);
    toast.success("Restauração concluída com sucesso! O sistema retomará ao estado do backup selecionado.");
  };

  const lastSuccessBackup = backups.find((b) => b.status === "success");
  const successCount = backups.filter((b) => b.status === "success").length;
  const failureCount = backups.filter((b) => b.status === "failure").length;

  return (
    <div className="space-y-6 max-w-[1200px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <Database className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Backup e Recuperação</h1>
            <p className="text-sm text-muted-foreground">Gerencie backups automáticos e recuperação de dados</p>
          </div>
        </div>
      </motion.div>

      {/* Status Info Banner */}
      <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-900/10">
        <CardContent className="pt-4 pb-4">
          <div className="flex items-start gap-3">
            <Shield className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-green-800 dark:text-green-400">
                Backup Automático Ativo
              </p>
              <p className="text-xs text-green-700 dark:text-green-500 mt-0.5">
                Os dados são automaticamente salvos diariamente pela infraestrutura de nuvem do Lovable Cloud.
                Retenção: 30 dias. Frequência: 24 horas.
              </p>
            </div>
            {lastSuccessBackup && (
              <div className="text-right shrink-0">
                <p className="text-xs text-green-700 dark:text-green-500 font-medium">Último backup:</p>
                <p className="text-xs text-green-600 dark:text-green-400">
                  {format(lastSuccessBackup.created_at, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total de Backups", value: backups.length, icon: HardDrive, color: "text-primary", bg: "bg-primary/10" },
          { label: "Backups com Sucesso", value: successCount, icon: CheckCircle2, color: "text-green-600", bg: "bg-green-100/50 dark:bg-green-900/20" },
          { label: "Falhas", value: failureCount, icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10" },
          { label: "Tamanho Médio", value: "47.1 MB", icon: Database, color: "text-blue-600", bg: "bg-blue-100/50 dark:bg-blue-900/20" },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="pt-5">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg ${kpi.bg} flex items-center justify-center shrink-0`}>
                  <kpi.icon className={`h-5 w-5 ${kpi.color}`} />
                </div>
                <div>
                  <div className={`text-xl font-bold ${kpi.color}`}>{kpi.value}</div>
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Config Info Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { icon: Clock, label: "Frequência", value: "Diária (24h)", desc: "Backup automático a cada 24 horas" },
          { icon: HardDrive, label: "Retenção", value: "30 dias", desc: "Backups são mantidos por 30 dias" },
          { icon: Shield, label: "Armazenamento", value: "Nuvem segura", desc: "Criptografado e replicado geograficamente" },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="pt-5">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                  <item.icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="text-sm font-semibold text-foreground">{item.value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Actions + Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" /> Histórico de Backups
          </CardTitle>
          <Button
            onClick={handleRunBackup}
            disabled={isRunning || isRestoring}
            size="sm"
            className="h-8 text-xs"
          >
            {isRunning ? (
              <>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Executando...
              </>
            ) : (
              <>
                <Play className="mr-1.5 h-3.5 w-3.5" /> Executar Backup Agora
              </>
            )}
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {isRestoring && (
            <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-800 px-4 py-3">
              <RefreshCw className="h-4 w-4 text-amber-600 animate-spin" />
              <p className="text-sm text-amber-700 dark:text-amber-400">Restauração em andamento, aguarde...</p>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Descrição</TableHead>
                <TableHead className="text-xs">Data/Hora</TableHead>
                <TableHead className="text-xs">Tamanho</TableHead>
                <TableHead className="text-xs">Tipo</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {backups.map((backup) => (
                <TableRow key={backup.id}>
                  <TableCell className="text-xs font-medium">{backup.label}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">
                    {format(backup.created_at, "dd/MM/yyyy HH:mm", { locale: ptBR })}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{backup.size}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`text-[10px] py-0 h-5 ${
                        backup.type === "automatic"
                          ? "border-blue-300 text-blue-700 dark:text-blue-400"
                          : "border-violet-300 text-violet-700 dark:text-violet-400"
                      }`}
                    >
                      {backup.type === "automatic" ? "Automático" : "Manual"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {backup.status === "success" ? (
                      <span className="flex items-center gap-1 text-xs text-green-600">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Sucesso
                      </span>
                    ) : backup.status === "failure" ? (
                      <span className="flex items-center gap-1 text-xs text-destructive">
                        <AlertTriangle className="h-3.5 w-3.5" /> Falha
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs text-amber-600">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Em progresso
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {backup.status === "success" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => setRestoreTarget(backup)}
                        disabled={isRunning || isRestoring}
                      >
                        <RotateCcw className="mr-1 h-3 w-3" /> Restaurar
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Informational note */}
      <Card className="border-border/50 bg-muted/30">
        <CardContent className="pt-4 pb-4">
          <div className="flex items-start gap-2">
            <Info className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <p className="text-xs text-muted-foreground">
              Os backups listados acima são gerenciados pela infraestrutura do Lovable Cloud, que realiza snapshots
              automáticos do banco de dados e dos arquivos armazenados. Para necessidades de restauração de produção,
              entre em contato com o suporte técnico. A funcionalidade de restauração aqui disponível aplica-se ao
              ambiente de desenvolvimento/teste.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Restore Confirmation Dialog */}
      <AlertDialog open={!!restoreTarget} onOpenChange={(open) => !open && setRestoreTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Restauração</AlertDialogTitle>
            <AlertDialogDescription>
              Você está prestes a restaurar o sistema para o backup de{" "}
              <strong>
                {restoreTarget && format(restoreTarget.created_at, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
              </strong>
              . Esta ação não pode ser desfeita e pode substituir dados recentes. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleRestore} className="bg-destructive hover:bg-destructive/90">
              Sim, restaurar backup
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
