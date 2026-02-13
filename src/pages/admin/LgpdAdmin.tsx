import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { ShieldCheck, Users, FileBarChart, UserX, Download, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLgpdConsentimentos, useLgpdAnonimizacoes } from "@/hooks/useSeguranca";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";

const TIPOS_CONSENTIMENTO: Record<string, string> = {
  termos_uso: "Termos de Uso",
  politica_privacidade: "Política de Privacidade",
  notificacoes: "Receber Notificações",
  marketing: "Comunicações de Marketing",
};

export default function LgpdAdmin() {
  return (
    <ModulePage title="LGPD - Conformidade" description="Gestão de consentimentos, anonimização e relatórios" icon={ShieldCheck}>
      <Tabs defaultValue="consentimentos" className="space-y-4">
        <TabsList>
          <TabsTrigger value="consentimentos">Consentimentos</TabsTrigger>
          <TabsTrigger value="anonimizacao">Anonimização</TabsTrigger>
          <TabsTrigger value="relatorios">Relatórios</TabsTrigger>
        </TabsList>

        <TabsContent value="consentimentos"><ConsentimentosTab /></TabsContent>
        <TabsContent value="anonimizacao"><AnonimizacaoTab /></TabsContent>
        <TabsContent value="relatorios"><RelatoriosTab /></TabsContent>
      </Tabs>
    </ModulePage>
  );
}

function ConsentimentosTab() {
  const { consentimentosQuery, revogarConsentimento } = useLgpdConsentimentos();
  const { user } = useAuth();
  const [filterStatus, setFilterStatus] = useState("all");
  const [revogarId, setRevogarId] = useState<string | null>(null);
  const [justificativa, setJustificativa] = useState("");

  const profilesQuery = useQuery({
    queryKey: ["all_profiles_lgpd"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_all_profiles");
      if (error) throw error;
      return data;
    },
  });

  const getUserName = (userId: string) => {
    const p = profilesQuery.data?.find((pr: any) => pr.user_id === userId);
    return p?.full_name || userId.slice(0, 8);
  };

  const items = (consentimentosQuery.data || []).filter((c) =>
    filterStatus === "all" || c.status === filterStatus
  );

  const stats = {
    total: consentimentosQuery.data?.length || 0,
    ativos: consentimentosQuery.data?.filter((c) => c.status === "ativo").length || 0,
    revogados: consentimentosQuery.data?.filter((c) => c.status === "revogado").length || 0,
  };

  const handleRevogar = () => {
    if (!revogarId || !justificativa.trim()) return;
    revogarConsentimento.mutate({ id: revogarId, justificativa, adminId: user!.id }, {
      onSuccess: () => { setRevogarId(null); setJustificativa(""); },
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Total", value: stats.total, color: "text-primary" },
          { label: "Ativos", value: stats.ativos, color: "text-green-600" },
          { label: "Revogados", value: stats.revogados, color: "text-destructive" },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{s.label}</span>
              <span className={`text-2xl font-bold ${s.color}`}>{s.value}</span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Consentimentos</CardTitle>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="ativo">Ativos</SelectItem>
              <SelectItem value="revogado">Revogados</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-auto max-h-[400px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuário</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Versão</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Nenhum consentimento registrado</TableCell></TableRow>
                ) : (
                  items.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="text-xs">{getUserName(c.user_id)}</TableCell>
                      <TableCell className="text-xs">{TIPOS_CONSENTIMENTO[c.tipo] || c.tipo}</TableCell>
                      <TableCell className="text-xs">{c.versao}</TableCell>
                      <TableCell className="text-xs">{format(new Date(c.concedido_em), "dd/MM/yy")}</TableCell>
                      <TableCell>
                        <Badge variant={c.status === "ativo" ? "outline" : "destructive"} className="text-xs">
                          {c.status === "ativo" ? "Ativo" : "Revogado"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {c.status === "ativo" && (
                          <Button variant="ghost" size="sm" className="text-xs text-destructive" onClick={() => setRevogarId(c.id)}>Revogar</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!revogarId} onOpenChange={() => setRevogarId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Revogar Consentimento</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <p className="text-xs text-destructive">Esta ação revogará o consentimento do usuário. É necessário informar uma justificativa.</p>
            </div>
            <div>
              <Label>Justificativa *</Label>
              <Textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} placeholder="Motivo da revogação..." rows={3} />
            </div>
            <Button variant="destructive" className="w-full" onClick={handleRevogar} disabled={!justificativa.trim()}>Confirmar Revogação</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AnonimizacaoTab() {
  const { anonimizacoesQuery, anonimizar } = useLgpdAnonimizacoes();
  const { user } = useAuth();
  const [selectedUser, setSelectedUser] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const profilesQuery = useQuery({
    queryKey: ["all_profiles_lgpd"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_all_profiles");
      if (error) throw error;
      return data;
    },
  });

  const profiles = profilesQuery.data || [];

  const handleAnonimizar = () => {
    if (!selectedUser || !justificativa.trim()) return;
    anonimizar.mutate({
      targetUserId: selectedUser,
      adminUserId: user!.id,
      dados: ["full_name", "phone", "cpf", "address", "birth_date", "avatar_url"],
      justificativa,
    }, {
      onSuccess: () => { setSelectedUser(""); setJustificativa(""); setConfirmOpen(false); },
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <UserX className="h-5 w-5 text-destructive" /> Anonimizar Dados
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 max-w-lg">
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
            <p className="text-xs text-destructive">A anonimização é <strong>irreversível</strong>. Os dados pessoais do usuário serão permanentemente substituídos.</p>
          </div>

          <div>
            <Label>Selecionar Usuário</Label>
            <Select value={selectedUser} onValueChange={setSelectedUser}>
              <SelectTrigger><SelectValue placeholder="Escolha um usuário" /></SelectTrigger>
              <SelectContent>
                {profiles.map((p: any) => (
                  <SelectItem key={p.user_id} value={p.user_id}>
                    {p.full_name || p.user_id.slice(0, 8)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Justificativa *</Label>
            <Textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} placeholder="Motivo da anonimização..." rows={3} />
          </div>

          <div>
            <p className="text-xs font-medium mb-1">Dados que serão anonimizados:</p>
            <ul className="text-xs text-muted-foreground space-y-0.5">
              <li>• Nome completo → [ANONIMIZADO]</li>
              <li>• Telefone, CPF, Endereço → Removidos</li>
              <li>• Data de nascimento, Foto → Removidos</li>
            </ul>
          </div>

          <Button variant="destructive" onClick={() => setConfirmOpen(true)} disabled={!selectedUser || !justificativa.trim()}>Anonimizar Dados</Button>
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Confirmar Anonimização</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Tem certeza? Esta ação é <strong>irreversível</strong>.</p>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={handleAnonimizar} disabled={anonimizar.isPending}>
              {anonimizar.isPending ? "Processando..." : "Confirmar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Histórico de Anonimizações</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-auto max-h-[300px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Usuário Alvo</TableHead>
                  <TableHead>Admin</TableHead>
                  <TableHead>Dados</TableHead>
                  <TableHead>Justificativa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(anonimizacoesQuery.data || []).length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Nenhuma anonimização registrada</TableCell></TableRow>
                ) : (
                  (anonimizacoesQuery.data || []).map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-xs">{format(new Date(a.created_at), "dd/MM/yy HH:mm")}</TableCell>
                      <TableCell className="text-xs">{a.target_user_id.slice(0, 8)}...</TableCell>
                      <TableCell className="text-xs">{a.admin_user_id.slice(0, 8)}...</TableCell>
                      <TableCell className="text-xs">{(a.dados_anonimizados || []).length} campos</TableCell>
                      <TableCell className="text-xs max-w-[200px] truncate">{a.justificativa || "—"}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function RelatoriosTab() {
  const { consentimentosQuery } = useLgpdConsentimentos();
  const { anonimizacoesQuery } = useLgpdAnonimizacoes();

  const exportConsentimentos = () => {
    const items = consentimentosQuery.data || [];
    const header = "Usuário,Tipo,Versão,Status,Data Concessão,Data Revogação\n";
    const rows = items.map((c) =>
      `"${c.user_id}","${c.tipo}","${c.versao}","${c.status}","${format(new Date(c.concedido_em), "dd/MM/yyyy")}","${c.revogado_em ? format(new Date(c.revogado_em), "dd/MM/yyyy") : ""}"`
    ).join("\n");
    downloadCSV(header + rows, "relatorio_consentimentos");
  };

  const exportAnonimizacoes = () => {
    const items = anonimizacoesQuery.data || [];
    const header = "Data,Usuário Alvo,Admin,Dados,Justificativa\n";
    const rows = items.map((a) =>
      `"${format(new Date(a.created_at), "dd/MM/yyyy")}","${a.target_user_id}","${a.admin_user_id}","${(a.dados_anonimizados || []).join("; ")}","${a.justificativa || ""}"`
    ).join("\n");
    downloadCSV(header + rows, "relatorio_anonimizacoes");
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {[
        { title: "Relatório de Consentimentos", desc: "Exportar todos os consentimentos ativos e revogados", icon: Users, onClick: exportConsentimentos },
        { title: "Relatório de Anonimizações", desc: "Exportar histórico de anonimizações realizadas", icon: UserX, onClick: exportAnonimizacoes },
      ].map((r) => (
        <Card key={r.title}>
          <CardContent className="p-6 flex flex-col items-center text-center gap-3">
            <r.icon className="h-10 w-10 text-primary/60" />
            <h3 className="font-semibold text-sm">{r.title}</h3>
            <p className="text-xs text-muted-foreground">{r.desc}</p>
            <Button variant="outline" size="sm" onClick={r.onClick}>
              <Download className="mr-1 h-4 w-4" /> Exportar CSV
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function downloadCSV(content: string, name: string) {
  const blob = new Blob([content], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${name}_${format(new Date(), "yyyyMMdd")}.csv`;
  link.click();
}
