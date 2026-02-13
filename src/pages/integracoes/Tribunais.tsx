import { useState } from "react";
import { Scale, Plus, Search, RefreshCw, Download, Upload, Loader2, Trash2, Eye } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const tribunais = ["PJe", "e-SAJ", "TJDFT", "TRF1", "TRF2", "TRF3", "TRF4", "TRF5", "TST", "STJ", "STF"];

const statusBadge: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  monitorando: "default",
  pausado: "secondary",
  erro: "destructive",
  finalizado: "outline",
};

export default function Tribunais() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [filtroTribunal, setFiltroTribunal] = useState("todos");
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState({ numero_processo: "", tribunal: "PJe", vara: "", comarca: "" });

  const processos = useQuery({
    queryKey: ["tribunal-processos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tribunal_processos" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const adicionar = useMutation({
    mutationFn: async (values: any) => {
      const { error } = await supabase.from("tribunal_processos" as any).insert({ ...values, created_by: user?.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tribunal-processos"] }); toast.success("Processo adicionado para monitoramento!"); setDialogOpen(false); },
    onError: (e: any) => toast.error(e.message),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tribunal_processos" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tribunal-processos"] }); toast.success("Processo removido!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const consultarAndamentos = useMutation({
    mutationFn: async (id: string) => {
      // Simula consulta ao tribunal
      await new Promise((r) => setTimeout(r, 1500));
      const { error } = await supabase.from("tribunal_processos" as any).update({
        ultimo_andamento: "Juntada de petição intermediária",
        data_ultimo_andamento: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tribunal-processos"] }); toast.success("Andamentos atualizados!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const list = (processos.data || []).filter((p: any) => {
    if (filtroTribunal !== "todos" && p.tribunal !== filtroTribunal) return false;
    if (busca && !p.numero_processo.includes(busca)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Scale className="w-7 h-7 text-primary" />
            Integração com Tribunais
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Consulta de andamentos, download de documentos e protocolo eletrônico</p>
        </div>
        <Button onClick={() => { setForm({ numero_processo: "", tribunal: "PJe", vara: "", comarca: "" }); setDialogOpen(true); }}>
          <Plus className="w-4 h-4 mr-2" />Monitorar Processo
        </Button>
      </div>

      {/* Configuração de credenciais */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Configuração de Credenciais</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="pje">
            <TabsList>
              <TabsTrigger value="pje">PJe</TabsTrigger>
              <TabsTrigger value="esaj">e-SAJ</TabsTrigger>
            </TabsList>
            <TabsContent value="pje" className="space-y-3 mt-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Usuário PJe</Label>
                  <Input placeholder="CPF ou login" className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Senha</Label>
                  <Input type="password" placeholder="••••••••" className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Certificado Digital</Label>
                  <Input type="file" accept=".pfx,.p12" className="h-9 text-sm" />
                </div>
              </div>
              <Button size="sm" variant="outline">Salvar Credenciais PJe</Button>
            </TabsContent>
            <TabsContent value="esaj" className="space-y-3 mt-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Usuário e-SAJ</Label>
                  <Input placeholder="Login" className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Senha</Label>
                  <Input type="password" placeholder="••••••••" className="h-9 text-sm" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Token de Acesso</Label>
                  <Input placeholder="Token" className="h-9 text-sm" />
                </div>
              </div>
              <Button size="sm" variant="outline">Salvar Credenciais e-SAJ</Button>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Buscar por número do processo..." value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-9" />
        </div>
        <Select value={filtroTribunal} onValueChange={setFiltroTribunal}>
          <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="Tribunal" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os Tribunais</SelectItem>
            {tribunais.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Tabela */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nº Processo</TableHead>
                <TableHead>Tribunal</TableHead>
                <TableHead>Vara/Comarca</TableHead>
                <TableHead>Último Andamento</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {processos.isLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8"><Loader2 className="w-5 h-5 animate-spin mx-auto text-muted-foreground" /></TableCell></TableRow>
              ) : list.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Nenhum processo monitorado</TableCell></TableRow>
              ) : list.map((p: any) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.numero_processo}</TableCell>
                  <TableCell><Badge variant="outline" className="text-xs">{p.tribunal}</Badge></TableCell>
                  <TableCell className="text-xs">{[p.vara, p.comarca].filter(Boolean).join(" / ") || "—"}</TableCell>
                  <TableCell className="text-xs max-w-[200px] truncate">{p.ultimo_andamento || "Aguardando consulta"}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{p.data_ultimo_andamento ? format(new Date(p.data_ultimo_andamento), "dd/MM/yy HH:mm", { locale: ptBR }) : "—"}</TableCell>
                  <TableCell><Badge variant={statusBadge[p.status] || "secondary"} className="text-xs capitalize">{p.status}</Badge></TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" title="Consultar andamentos" onClick={() => consultarAndamentos.mutate(p.id)} disabled={consultarAndamentos.isPending}>
                        <RefreshCw className={`w-3.5 h-3.5 ${consultarAndamentos.isPending ? "animate-spin" : ""}`} />
                      </Button>
                      <Button size="sm" variant="ghost" title="Download documentos"><Download className="w-3.5 h-3.5" /></Button>
                      <Button size="sm" variant="ghost" title="Protocolar"><Upload className="w-3.5 h-3.5" /></Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => excluir.mutate(p.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Dialog Add */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Monitorar Processo</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Número do Processo</Label>
              <Input value={form.numero_processo} onChange={(e) => setForm({ ...form, numero_processo: e.target.value })} placeholder="0000000-00.0000.0.00.0000" />
            </div>
            <div className="space-y-2">
              <Label>Tribunal</Label>
              <Select value={form.tribunal} onValueChange={(v) => setForm({ ...form, tribunal: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{tribunais.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Vara</Label>
                <Input value={form.vara} onChange={(e) => setForm({ ...form, vara: e.target.value })} placeholder="1ª Vara Cível" />
              </div>
              <div className="space-y-2">
                <Label>Comarca</Label>
                <Input value={form.comarca} onChange={(e) => setForm({ ...form, comarca: e.target.value })} placeholder="São Paulo" />
              </div>
            </div>
            <Button onClick={() => adicionar.mutate(form)} className="w-full" disabled={adicionar.isPending || !form.numero_processo}>
              {adicionar.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Adicionar Monitoramento
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
