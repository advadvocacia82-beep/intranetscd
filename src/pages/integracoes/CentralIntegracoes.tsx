import { useState } from "react";
import { Plug, Plus, RefreshCw, CheckCircle2, XCircle, AlertTriangle, Loader2, Trash2, Settings2, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useIntegracoes } from "@/hooks/useIntegracoes";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AdvboxIntegrationPanel } from "@/components/advbox/AdvboxIntegrationPanel";

const statusConfig: Record<string, { icon: React.ReactNode; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  ativo: { icon: <CheckCircle2 className="w-4 h-4" />, variant: "default" },
  inativo: { icon: <AlertTriangle className="w-4 h-4" />, variant: "secondary" },
  erro: { icon: <XCircle className="w-4 h-4" />, variant: "destructive" },
};

const logTypeColors: Record<string, string> = {
  info: "text-blue-500",
  warning: "text-yellow-500",
  error: "text-red-500",
  success: "text-green-500",
};

export default function CentralIntegracoes() {
  const { integracoes, criarIntegracao, atualizarIntegracao, excluirIntegracao, logs } = useIntegracoes();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<any>(null);
  const [form, setForm] = useState({ nome: "", tipo: "api", descricao: "", status: "inativo", config: "{}" });

  const set = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const openNew = () => {
    setEditItem(null);
    setForm({ nome: "", tipo: "api", descricao: "", status: "inativo", config: "{}" });
    setDialogOpen(true);
  };

  const openEdit = (item: any) => {
    setEditItem(item);
    setForm({
      nome: item.nome,
      tipo: item.tipo,
      descricao: item.descricao || "",
      status: item.status,
      config: JSON.stringify(item.config || {}, null, 2),
    });
    setDialogOpen(true);
  };

  const handleSave = () => {
    let parsedConfig = {};
    try { parsedConfig = JSON.parse(form.config); } catch { /* keep empty */ }
    const payload = { ...form, config: parsedConfig };
    if (editItem) {
      atualizarIntegracao.mutate({ id: editItem.id, ...payload }, { onSuccess: () => setDialogOpen(false) });
    } else {
      criarIntegracao.mutate(payload, { onSuccess: () => setDialogOpen(false) });
    }
  };

  const list = integracoes.data || [];
  const logList = logs.data || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Plug className="w-7 h-7 text-primary" />
            Central de Integrações
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gerencie todas as integrações e conexões externas</p>
        </div>
        <Button onClick={openNew}><Plus className="w-4 h-4 mr-2" />Nova Integração</Button>
      </div>

      <Tabs defaultValue="advbox">
        <TabsList>
          <TabsTrigger value="advbox">ADVBox</TabsTrigger>
          <TabsTrigger value="integracoes">Integrações</TabsTrigger>
          <TabsTrigger value="logs">Logs de Sincronização</TabsTrigger>
        </TabsList>

        <TabsContent value="advbox" className="space-y-4">
          <AdvboxIntegrationPanel />
        </TabsContent>

        <TabsContent value="integracoes" className="space-y-4">
          {integracoes.isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : list.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">Nenhuma integração configurada. Clique em "Nova Integração" para começar.</CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {list.map((item: any) => {
                const st = statusConfig[item.status] || statusConfig.inativo;
                return (
                  <Card key={item.id} className="hover:shadow-md transition-shadow">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle className="text-base font-display">{item.nome}</CardTitle>
                          <CardDescription className="text-xs mt-1">{item.descricao || "Sem descrição"}</CardDescription>
                        </div>
                        <Badge variant={st.variant} className="flex items-center gap-1 text-xs">
                          {st.icon}{item.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="capitalize">Tipo: {item.tipo}</span>
                        {item.ultima_sincronizacao && (
                          <span>• Última sinc: {format(new Date(item.ultima_sincronizacao), "dd/MM HH:mm", { locale: ptBR })}</span>
                        )}
                      </div>
                      {item.erro_mensagem && <p className="text-xs text-destructive">{item.erro_mensagem}</p>}
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => openEdit(item)}>
                          <Settings2 className="w-3.5 h-3.5 mr-1" />Configurar
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => excluirIntegracao.mutate(item.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Mensagem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logList.length === 0 ? (
                    <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-8">Nenhum log registrado</TableCell></TableRow>
                  ) : logList.map((log: any) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs whitespace-nowrap">{format(new Date(log.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}</TableCell>
                      <TableCell><span className={`text-xs font-medium capitalize ${logTypeColors[log.tipo] || ""}`}>{log.tipo}</span></TableCell>
                      <TableCell className="text-xs">{log.mensagem}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editItem ? "Editar Integração" : "Nova Integração"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input value={form.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Ex: API do Tribunal" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={form.tipo} onValueChange={(v) => set("tipo", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="api">API</SelectItem>
                    <SelectItem value="webhook">Webhook</SelectItem>
                    <SelectItem value="oauth">OAuth</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => set("status", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="inativo">Inativo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input value={form.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder="Descrição da integração" />
            </div>
            <div className="space-y-2">
              <Label>Configuração (JSON)</Label>
              <Textarea value={form.config} onChange={(e) => set("config", e.target.value)} rows={4} className="font-mono text-xs" placeholder='{"apiKey": "...", "endpoint": "..."}' />
            </div>
            <Button onClick={handleSave} className="w-full" disabled={criarIntegracao.isPending || atualizarIntegracao.isPending}>
              {(criarIntegracao.isPending || atualizarIntegracao.isPending) && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editItem ? "Salvar Alterações" : "Criar Integração"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
