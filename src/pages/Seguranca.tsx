import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Shield, Monitor, Clock, FileText, Download, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAccessLogs } from "@/hooks/useSeguranca";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";

export default function Seguranca() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { toast } = useToast();

  return (
    <ModulePage title="Segurança" description="Autenticação, sessões e logs de acesso" icon={Shield}>
      <Tabs defaultValue="sessao" className="space-y-4">
        <TabsList>
          <TabsTrigger value="sessao">Minha Sessão</TabsTrigger>
          <TabsTrigger value="senha">Senha</TabsTrigger>
          {isAdmin && <TabsTrigger value="logs">Logs de Acesso</TabsTrigger>}
        </TabsList>

        <TabsContent value="sessao">
          <SessionSection />
        </TabsContent>

        <TabsContent value="senha">
          <PasswordSection />
        </TabsContent>

        {isAdmin && (
          <TabsContent value="logs">
            <AccessLogsSection />
          </TabsContent>
        )}
      </Tabs>
    </ModulePage>
  );
}

function SessionSection() {
  const { signOut } = useAuth();

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Monitor className="h-5 w-5 text-primary" /> Sessão Atual
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-lg border border-border bg-muted/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <Monitor className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium">Este dispositivo</p>
                <p className="text-xs text-muted-foreground">{navigator.userAgent.split("(")[0].trim()}</p>
              </div>
            </div>
            <Badge variant="outline" className="text-green-600 border-green-300 bg-green-50">
              <CheckCircle2 className="h-3 w-3 mr-1" /> Ativa
            </Badge>
          </div>

          <div className="flex gap-2">
            <Button variant="destructive" size="sm" onClick={signOut}>
              Encerrar Sessão Atual
            </Button>
          </div>

          <div className="p-4 rounded-lg bg-muted/30 border border-border">
            <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
              <Clock className="h-4 w-4" /> Configurações de Sessão
            </h4>
            <ul className="text-xs text-muted-foreground space-y-1">
              <li>• Sessões expiram após 7 dias de inatividade</li>
              <li>• Tokens são armazenados de forma segura no navegador</li>
              <li>• Refresh automático de tokens é habilitado</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function PasswordSection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast({ title: "As senhas não coincidem", variant: "destructive" });
      return;
    }
    if (newPassword.length < 8) {
      toast({ title: "A senha deve ter pelo menos 8 caracteres", variant: "destructive" });
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (error) {
      toast({ title: "Erro ao alterar senha", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Senha alterada com sucesso!" });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Alterar Senha</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 max-w-md">
        <div>
          <label className="text-sm font-medium">Nova Senha</label>
          <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Mínimo 8 caracteres" />
        </div>
        <div>
          <label className="text-sm font-medium">Confirmar Nova Senha</label>
          <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
        </div>

        <div className="p-3 rounded-lg bg-muted/50 border border-border">
          <p className="text-xs font-medium mb-2">Requisitos de Senha:</p>
          <ul className="text-xs text-muted-foreground space-y-1">
            <li className={newPassword.length >= 8 ? "text-green-600" : ""}>
              {newPassword.length >= 8 ? "✓" : "○"} Mínimo 8 caracteres
            </li>
            <li className={/[A-Z]/.test(newPassword) ? "text-green-600" : ""}>
              {/[A-Z]/.test(newPassword) ? "✓" : "○"} Uma letra maiúscula
            </li>
            <li className={/[0-9]/.test(newPassword) ? "text-green-600" : ""}>
              {/[0-9]/.test(newPassword) ? "✓" : "○"} Um número
            </li>
            <li className={/[^A-Za-z0-9]/.test(newPassword) ? "text-green-600" : ""}>
              {/[^A-Za-z0-9]/.test(newPassword) ? "✓" : "○"} Um caractere especial
            </li>
          </ul>
        </div>

        <Button onClick={handleChangePassword} disabled={loading || !newPassword || newPassword !== confirmPassword}>
          {loading ? "Alterando..." : "Alterar Senha"}
        </Button>
      </CardContent>
    </Card>
  );
}

function AccessLogsSection() {
  const accessLogs = useAccessLogs();
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const logs = (accessLogs.data || []).filter((log) => {
    const matchText = !filter || log.user_email?.toLowerCase().includes(filter.toLowerCase()) || log.event_type.toLowerCase().includes(filter.toLowerCase());
    const matchStatus = statusFilter === "all" || log.status === statusFilter;
    return matchText && matchStatus;
  });

  const exportCSV = () => {
    const header = "Data/Hora,Usuário,Evento,Status,User Agent\n";
    const rows = logs.map((l) =>
      `"${format(new Date(l.created_at), "dd/MM/yyyy HH:mm")}","${l.user_email || ""}","${l.event_type}","${l.status}","${(l.user_agent || "").replace(/"/g, '""')}"`
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `logs_acesso_${format(new Date(), "yyyyMMdd")}.csv`;
    link.click();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" /> Logs de Acesso
        </CardTitle>
        <Button variant="outline" size="sm" onClick={exportCSV}>
          <Download className="mr-1 h-4 w-4" /> Exportar CSV
        </Button>
      </CardHeader>
      <CardContent>
        <div className="flex gap-2 mb-4">
          <Input placeholder="Buscar por e-mail ou evento..." value={filter} onChange={(e) => setFilter(e.target.value)} className="max-w-xs" />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="success">Sucesso</SelectItem>
              <SelectItem value="failed">Falha</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-md border overflow-auto max-h-[500px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data/Hora</TableHead>
                <TableHead>Usuário</TableHead>
                <TableHead>Evento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Detalhes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    {accessLogs.isLoading ? "Carregando..." : "Nenhum log encontrado"}
                  </TableCell>
                </TableRow>
              ) : (
                logs.slice(0, 100).map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs">{format(new Date(log.created_at), "dd/MM/yy HH:mm")}</TableCell>
                    <TableCell className="text-xs">{log.user_email || "—"}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {log.event_type === "login" ? "Login" : log.event_type === "logout" ? "Logout" : "Falha Login"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {log.status === "success" ? (
                        <Badge variant="outline" className="text-green-600 border-green-300 text-xs"><CheckCircle2 className="h-3 w-3 mr-1" />OK</Badge>
                      ) : (
                        <Badge variant="destructive" className="text-xs"><XCircle className="h-3 w-3 mr-1" />Falha</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">{log.user_agent?.split("(")[0] || "—"}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
