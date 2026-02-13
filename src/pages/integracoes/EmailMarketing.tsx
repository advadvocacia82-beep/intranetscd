import { useState } from "react";
import { Mail, Plus, Send, BarChart3, Users2, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEmailMarketing } from "@/hooks/useIntegracoes";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  rascunho: "secondary",
  agendada: "outline",
  enviada: "default",
  cancelada: "destructive",
};

export default function EmailMarketing() {
  const { campanhas, segmentos, criarCampanha, criarSegmento } = useEmailMarketing();
  const [campDialog, setCampDialog] = useState(false);
  const [segDialog, setSegDialog] = useState(false);
  const [campForm, setCampForm] = useState({ nome: "", assunto: "", conteudo_html: "", segmento_id: "", data_agendamento: "", status: "rascunho" });
  const [segForm, setSegForm] = useState({ nome: "", criterios: "{}" });

  const campList = campanhas.data || [];
  const segList = segmentos.data || [];

  const handleCreateCampanha = () => {
    let criterios = {};
    try { criterios = JSON.parse(segForm.criterios); } catch { /* keep empty */ }
    criarCampanha.mutate(
      { ...campForm, segmento_id: campForm.segmento_id || null, data_agendamento: campForm.data_agendamento || null },
      { onSuccess: () => { setCampDialog(false); setCampForm({ nome: "", assunto: "", conteudo_html: "", segmento_id: "", data_agendamento: "", status: "rascunho" }); } }
    );
  };

  const handleCreateSegmento = () => {
    let criterios = {};
    try { criterios = JSON.parse(segForm.criterios); } catch { /* keep empty */ }
    criarSegmento.mutate(
      { nome: segForm.nome, criterios },
      { onSuccess: () => { setSegDialog(false); setSegForm({ nome: "", criterios: "{}" }); } }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Mail className="w-7 h-7 text-primary" />
            E-mail Marketing
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Crie campanhas, gerencie segmentos e acompanhe métricas</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setSegDialog(true)}><Users2 className="w-4 h-4 mr-2" />Novo Segmento</Button>
          <Button onClick={() => setCampDialog(true)}><Plus className="w-4 h-4 mr-2" />Nova Campanha</Button>
        </div>
      </div>

      {/* Metrics Overview */}
      <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
        {[
          { label: "Campanhas", value: campList.length, icon: Mail },
          { label: "Enviadas", value: campList.filter((c: any) => c.status === "enviada").length, icon: Send },
          { label: "Segmentos", value: segList.length, icon: Users2 },
          { label: "Taxa Média Abertura", value: "—", icon: BarChart3 },
        ].map((m) => (
          <Card key={m.label}>
            <CardContent className="pt-4 flex items-center gap-3">
              <m.icon className="w-5 h-5 text-primary" />
              <div>
                <p className="text-2xl font-bold">{m.value}</p>
                <p className="text-xs text-muted-foreground">{m.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="campanhas">
        <TabsList>
          <TabsTrigger value="campanhas">Campanhas</TabsTrigger>
          <TabsTrigger value="segmentos">Segmentos</TabsTrigger>
        </TabsList>

        <TabsContent value="campanhas">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Assunto</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Agendamento</TableHead>
                    <TableHead>Métricas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campList.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Nenhuma campanha criada</TableCell></TableRow>
                  ) : campList.map((c: any) => {
                    const met = c.metricas || {};
                    return (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.nome}</TableCell>
                        <TableCell className="text-sm">{c.assunto}</TableCell>
                        <TableCell><Badge variant={statusVariant[c.status] || "secondary"} className="capitalize text-xs">{c.status}</Badge></TableCell>
                        <TableCell className="text-xs">{c.data_agendamento ? format(new Date(c.data_agendamento), "dd/MM/yy HH:mm", { locale: ptBR }) : "—"}</TableCell>
                        <TableCell className="text-xs">
                          {met.enviados > 0 ? `${met.enviados} env • ${met.abertos} ab • ${met.cliques} cl` : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="segmentos">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {segList.length === 0 ? (
              <Card className="col-span-full"><CardContent className="py-12 text-center text-muted-foreground">Nenhum segmento criado</CardContent></Card>
            ) : segList.map((s: any) => (
              <Card key={s.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{s.nome}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{s.total_contatos || 0} contatos</p>
                  <p className="text-xs text-muted-foreground mt-1">Criado em {format(new Date(s.created_at), "dd/MM/yy", { locale: ptBR })}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Campaign Dialog */}
      <Dialog open={campDialog} onOpenChange={setCampDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Campanha</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome da Campanha</Label>
              <Input value={campForm.nome} onChange={(e) => setCampForm((p) => ({ ...p, nome: e.target.value }))} placeholder="Ex: Newsletter Maio" />
            </div>
            <div className="space-y-2">
              <Label>Assunto do E-mail</Label>
              <Input value={campForm.assunto} onChange={(e) => setCampForm((p) => ({ ...p, assunto: e.target.value }))} placeholder="Assunto que aparecerá no e-mail" />
            </div>
            <div className="space-y-2">
              <Label>Conteúdo (HTML)</Label>
              <Textarea value={campForm.conteudo_html} onChange={(e) => setCampForm((p) => ({ ...p, conteudo_html: e.target.value }))} rows={5} placeholder="<h1>Olá!</h1><p>Conteúdo aqui...</p>" className="font-mono text-xs" />
            </div>
            {segList.length > 0 && (
              <div className="space-y-2">
                <Label>Segmento</Label>
                <Select value={campForm.segmento_id} onValueChange={(v) => setCampForm((p) => ({ ...p, segmento_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Selecionar segmento" /></SelectTrigger>
                  <SelectContent>
                    {segList.map((s: any) => <SelectItem key={s.id} value={s.id}>{s.nome}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Agendamento</Label>
                <Input type="datetime-local" value={campForm.data_agendamento} onChange={(e) => setCampForm((p) => ({ ...p, data_agendamento: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={campForm.status} onValueChange={(v) => setCampForm((p) => ({ ...p, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rascunho">Rascunho</SelectItem>
                    <SelectItem value="agendada">Agendada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button onClick={handleCreateCampanha} className="w-full" disabled={!campForm.nome || !campForm.assunto || criarCampanha.isPending}>
              {criarCampanha.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Criar Campanha
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Segment Dialog */}
      <Dialog open={segDialog} onOpenChange={setSegDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Segmento</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome do Segmento</Label>
              <Input value={segForm.nome} onChange={(e) => setSegForm((p) => ({ ...p, nome: e.target.value }))} placeholder="Ex: Clientes Ativos" />
            </div>
            <div className="space-y-2">
              <Label>Critérios (JSON)</Label>
              <Textarea value={segForm.criterios} onChange={(e) => setSegForm((p) => ({ ...p, criterios: e.target.value }))} rows={3} className="font-mono text-xs" placeholder='{"status": "ativo", "departamento": "jurídico"}' />
            </div>
            <Button onClick={handleCreateSegmento} className="w-full" disabled={!segForm.nome || criarSegmento.isPending}>
              {criarSegmento.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Criar Segmento
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
