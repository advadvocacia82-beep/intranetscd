import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Users, Plus, Phone, Mail, Calendar, MessageSquare, TrendingUp, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import InteracaoFormDialog from "@/components/crm/InteracaoFormDialog";
import OportunidadeFormDialog from "@/components/crm/OportunidadeFormDialog";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { useCrmInteracoes } from "@/hooks/useCrmInteracoes";
import { useCrmOportunidades } from "@/hooks/useCrmOportunidades";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

const STATUS_LABELS: Record<string, string> = {
  prospeccao: "Prospecção",
  qualificacao: "Qualificação",
  proposta_enviada: "Proposta Enviada",
  negociacao: "Negociação",
  ganha: "Ganha",
  perdida: "Perdida",
};

const TIPO_LABELS: Record<string, string> = {
  chamada: "Chamada",
  email: "Email",
  reuniao: "Reunião",
  outro: "Outro",
};

const PIE_COLORS = [
  "hsl(215, 80%, 42%)",
  "hsl(0, 75%, 50%)",
  "hsl(160, 50%, 40%)",
  "hsl(35, 90%, 55%)",
  "hsl(215, 60%, 60%)",
];

export default function ClienteDetalhes() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { clientes, isLoading: loadingClientes } = useCrmClientes();
  const { interacoes, isLoading: loadingInteracoes, createInteracao } = useCrmInteracoes(id);
  const { oportunidades, isLoading: loadingOportunidades, createOportunidade } = useCrmOportunidades(id);
  const [interacaoOpen, setInteracaoOpen] = useState(false);
  const [oportunidadeOpen, setOportunidadeOpen] = useState(false);

  const cliente = clientes.find((c) => c.id === id);

  if (loadingClientes) return <div className="p-8 text-muted-foreground">Carregando...</div>;
  if (!cliente) return <div className="p-8 text-muted-foreground">Cliente não encontrado</div>;

  const totalPipeline = oportunidades.filter((o) => !["ganha", "perdida"].includes(o.status)).reduce((s, o) => s + (o.valor_estimado || 0), 0);
  const totalGanho = oportunidades.filter((o) => o.status === "ganha").reduce((s, o) => s + (o.valor_estimado || 0), 0);

  // Simulated rentability data
  const rentabilidadeData = [
    { name: "Cível", valor: totalGanho * 0.4 },
    { name: "Trabalhista", valor: totalGanho * 0.25 },
    { name: "Consultoria", valor: totalGanho * 0.2 },
    { name: "Tributário", valor: totalGanho * 0.15 },
  ];

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/crm/clientes")}><ArrowLeft size={20} /></Button>
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><Users size={24} /></div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">{cliente.nome}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{cliente.cpf_cnpj || "Sem CPF/CNPJ"}</p>
        </div>
        <Badge variant={cliente.status === "ativo" ? "default" : "secondary"}>
          {cliente.status === "ativo" ? "Ativo" : "Inativo"}
        </Badge>
      </motion.div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { icon: Phone, label: "Telefone", value: cliente.telefone || "—" },
          { icon: Mail, label: "Email", value: cliente.email || "—" },
          { icon: MessageSquare, label: "Interações", value: String(interacoes.length) },
          { icon: TrendingUp, label: "Pipeline", value: `R$ ${totalPipeline.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` },
        ].map((item) => (
          <Card key={item.label} className="bg-card border-border">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10 text-primary"><item.icon size={18} /></div>
              <div>
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="text-sm font-medium text-foreground truncate">{item.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <Tabs defaultValue="interacoes" className="space-y-4">
        <TabsList>
          <TabsTrigger value="interacoes">Histórico de Interações</TabsTrigger>
          <TabsTrigger value="oportunidades">Oportunidades</TabsTrigger>
          <TabsTrigger value="rentabilidade">Análise de Rentabilidade</TabsTrigger>
        </TabsList>

        <TabsContent value="interacoes" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setInteracaoOpen(true)}><Plus size={16} className="mr-2" />Registrar Interação</Button>
          </div>
          {loadingInteracoes ? <p className="text-muted-foreground text-center py-8">Carregando...</p> : interacoes.length === 0 ? (
            <div className="bg-card border border-border rounded-xl p-12 text-center text-muted-foreground">Nenhuma interação registrada</div>
          ) : (
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Assunto</TableHead>
                    <TableHead>Observações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {interacoes.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="text-muted-foreground">{format(new Date(i.data), "dd/MM/yyyy HH:mm", { locale: ptBR })}</TableCell>
                      <TableCell><Badge variant="outline">{TIPO_LABELS[i.tipo] || i.tipo}</Badge></TableCell>
                      <TableCell className="font-medium">{i.assunto}</TableCell>
                      <TableCell className="text-muted-foreground max-w-[300px] truncate">{i.observacoes || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="oportunidades" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setOportunidadeOpen(true)}><Plus size={16} className="mr-2" />Nova Oportunidade</Button>
          </div>
          {loadingOportunidades ? <p className="text-muted-foreground text-center py-8">Carregando...</p> : oportunidades.length === 0 ? (
            <div className="bg-card border border-border rounded-xl p-12 text-center text-muted-foreground">Nenhuma oportunidade registrada</div>
          ) : (
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Valor Estimado</TableHead>
                    <TableHead>Data Fechamento</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {oportunidades.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">{o.nome}</TableCell>
                      <TableCell><Badge variant="outline">{STATUS_LABELS[o.status] || o.status}</Badge></TableCell>
                      <TableCell>R$ {(o.valor_estimado || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                      <TableCell className="text-muted-foreground">{o.data_fechamento_esperada ? format(new Date(o.data_fechamento_esperada), "dd/MM/yyyy") : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="rentabilidade" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-card border-border">
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Faturamento Total</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-foreground">R$ {totalGanho.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent>
            </Card>
            <Card className="bg-card border-border">
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Custos Estimados</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-foreground">R$ {(totalGanho * 0.35).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent>
            </Card>
            <Card className="bg-card border-border">
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Lucro Líquido</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold text-primary">R$ {(totalGanho * 0.65).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p></CardContent>
            </Card>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="bg-card border-border">
              <CardHeader><CardTitle className="text-sm">Faturamento por Tipo de Serviço</CardTitle></CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rentabilidadeData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                    <Bar dataKey="valor" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card className="bg-card border-border">
              <CardHeader><CardTitle className="text-sm">Distribuição</CardTitle></CardHeader>
              <CardContent className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={rentabilidadeData} cx="50%" cy="50%" outerRadius={100} dataKey="valor" label={({ name }) => name}>
                      {rentabilidadeData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <InteracaoFormDialog
        open={interacaoOpen}
        onOpenChange={setInteracaoOpen}
        onSubmit={(data) => {
          createInteracao.mutate({ ...data, cliente_id: id! }, { onSuccess: () => setInteracaoOpen(false) });
        }}
        isLoading={createInteracao.isPending}
      />
      <OportunidadeFormDialog
        open={oportunidadeOpen}
        onOpenChange={setOportunidadeOpen}
        onSubmit={(data) => {
          createOportunidade.mutate({ ...data, cliente_id: id! }, { onSuccess: () => setOportunidadeOpen(false) });
        }}
        isLoading={createOportunidade.isPending}
      />
    </div>
  );
}
