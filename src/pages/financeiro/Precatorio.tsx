import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import HowToUseCard from "@/components/financeiro/HowToUseCard";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Search, Eye, Pencil, History, Trash2, Landmark, ListOrdered, CheckCircle, AlertTriangle } from "lucide-react";
import { usePrecatorios, Precatorio } from "@/hooks/usePrecatorios";
import { format } from "date-fns";

const SITUACOES = [
  { value: "nao_expedido", label: "Não expedido" },
  { value: "expedido", label: "Expedido" },
  { value: "inscrito", label: "Inscrito" },
  { value: "aguardando_orcamento", label: "Aguardando orçamento" },
  { value: "pago", label: "Pago" },
  { value: "com_pendencia", label: "Com pendência" },
];

const FASES = [
  { value: "em_calculo", label: "Em cálculo" },
  { value: "em_expedicao", label: "Em expedição" },
  { value: "protocolado", label: "Protocolado" },
  { value: "inscrito_orcamento", label: "Inscrito no orçamento" },
  { value: "em_fila", label: "Em fila" },
  { value: "liberado", label: "Liberado" },
  { value: "finalizado", label: "Finalizado" },
];

const situacaoColor = (s: string) => {
  switch (s) {
    case "aguardando_orcamento": return "bg-yellow-500/15 text-yellow-700 border-yellow-300";
    case "com_pendencia": return "bg-destructive/15 text-destructive border-destructive/30";
    case "pago": return "bg-green-500/15 text-green-700 border-green-300";
    case "finalizado": return "bg-muted text-muted-foreground";
    default: return "bg-secondary text-secondary-foreground";
  }
};

const emptyForm = {
  numero_processo: "", nome_cliente: "", tipo_acao: "", situacao: "nao_expedido", fase: "em_calculo",
  ano_inscricao: "", previsao_pagamento: "", valor: 0, numero_precatorio: "", ente_devedor: "", responsavel_interno: "",
};

export default function PrecatorioPage() {
  const { precatorios, isLoading, createPrecatorio, updatePrecatorio, deletePrecatorio, useObservacoes, addObservacao } = usePrecatorios();
  const [search, setSearch] = useState("");
  const [filterSit, setFilterSit] = useState("all");
  const [filterFase, setFilterFase] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Precatorio | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [viewItem, setViewItem] = useState<Precatorio | null>(null);
  const [historyItem, setHistoryItem] = useState<Precatorio | null>(null);
  const [obsText, setObsText] = useState("");
  const obsQuery = useObservacoes(historyItem?.id || null);

  const filtered = precatorios.filter((p) => {
    if (search && !p.nome_cliente.toLowerCase().includes(search.toLowerCase()) && !p.numero_processo.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterSit !== "all" && p.situacao !== filterSit) return false;
    if (filterFase !== "all" && p.fase !== filterFase) return false;
    return true;
  });

  const total = precatorios.length;
  const inscritos = precatorios.filter((p) => p.situacao === "inscrito" || p.situacao === "aguardando_orcamento").length;
  const emFila = precatorios.filter((p) => p.fase === "em_fila").length;
  const pagos = precatorios.filter((p) => p.situacao === "pago").length;

  const openCreate = () => { setEditing(null); setForm(emptyForm); setDialogOpen(true); };
  const openEdit = (p: Precatorio) => {
    setEditing(p);
    setForm({
      numero_processo: p.numero_processo, nome_cliente: p.nome_cliente, tipo_acao: p.tipo_acao,
      situacao: p.situacao, fase: p.fase, ano_inscricao: p.ano_inscricao?.toString() || "",
      previsao_pagamento: p.previsao_pagamento || "", valor: p.valor,
      numero_precatorio: p.numero_precatorio || "", ente_devedor: p.ente_devedor || "", responsavel_interno: p.responsavel_interno || "",
    });
    setDialogOpen(true);
  };

  const handleSave = () => {
    const payload = {
      ...form, valor: Number(form.valor),
      ano_inscricao: form.ano_inscricao ? Number(form.ano_inscricao) : null,
      previsao_pagamento: form.previsao_pagamento || null,
      numero_precatorio: form.numero_precatorio || null,
      ente_devedor: form.ente_devedor || null,
      responsavel_interno: form.responsavel_interno || null,
    };
    if (editing) {
      updatePrecatorio.mutate({ id: editing.id, ...payload }, { onSuccess: () => setDialogOpen(false) });
    } else {
      createPrecatorio.mutate(payload, { onSuccess: () => setDialogOpen(false) });
    }
  };

  const labelSit = (v: string) => SITUACOES.find((s) => s.value === v)?.label || v;
  const labelFase = (v: string) => FASES.find((f) => f.value === v)?.label || v;

  return (
    <ModulePage title="Precatório" description="Controle e acompanhamento de Precatórios" icon={Landmark}>
      <HowToUseCard
        title="Como usar — Precatório"
        bullets={[
          "Controle e acompanhamento dos precatórios do escritório.",
          "Filtre por Situação (inscrito, em fila, pago, com pendência) e por Fase.",
          "Registre o ano de inscrição e o ente devedor para organizar a fila orçamentária.",
          "Use 'Novo Precatório' para cadastrar manualmente uma nova requisição.",
        ]}
      />
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Total Precatórios", value: total, icon: Landmark, color: "text-primary" },
          { label: "Inscritos", value: inscritos, icon: ListOrdered, color: "text-yellow-600" },
          { label: "Em Fila", value: emFila, icon: AlertTriangle, color: "text-orange-600" },
          { label: "Pagos", value: pagos, icon: CheckCircle, color: "text-green-600" },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="flex items-center gap-4 p-4">
              <k.icon className={`h-8 w-8 ${k.color}`} />
              <div>
                <p className="text-2xl font-bold">{k.value}</p>
                <p className="text-xs text-muted-foreground">{k.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar cliente ou processo..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={filterSit} onValueChange={setFilterSit}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Situação" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas situações</SelectItem>
            {SITUACOES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterFase} onValueChange={setFilterFase}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Fase" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas fases</SelectItem>
            {FASES.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Novo Precatório</Button>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Processo</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Fase</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Ano Inscrição</TableHead>
                <TableHead>Prev. Pagamento</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhum precatório encontrado</TableCell></TableRow>
              ) : filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-xs">{p.numero_processo}</TableCell>
                  <TableCell>{p.nome_cliente}</TableCell>
                  <TableCell><Badge variant="outline" className={situacaoColor(p.situacao)}>{labelSit(p.situacao)}</Badge></TableCell>
                  <TableCell><Badge variant="secondary">{labelFase(p.fase)}</Badge></TableCell>
                  <TableCell className="text-right font-medium">R$ {Number(p.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                  <TableCell>{p.ano_inscricao || "—"}</TableCell>
                  <TableCell>{p.previsao_pagamento || "—"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => setViewItem(p)}><Eye className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => setHistoryItem(p)}><History className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deletePrecatorio.mutate(p.id)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Editar Precatório" : "Novo Precatório"}</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Nº Processo *</Label><Input value={form.numero_processo} onChange={(e) => setForm({ ...form, numero_processo: e.target.value })} /></div>
              <div><Label>Cliente *</Label><Input value={form.nome_cliente} onChange={(e) => setForm({ ...form, nome_cliente: e.target.value })} /></div>
            </div>
            <div><Label>Tipo de Ação</Label><Input value={form.tipo_acao} onChange={(e) => setForm({ ...form, tipo_acao: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Situação</Label>
                <Select value={form.situacao} onValueChange={(v) => setForm({ ...form, situacao: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{SITUACOES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Fase</Label>
                <Select value={form.fase} onValueChange={(v) => setForm({ ...form, fase: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{FASES.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Nº Precatório</Label><Input value={form.numero_precatorio} onChange={(e) => setForm({ ...form, numero_precatorio: e.target.value })} /></div>
              <div><Label>Ente Devedor</Label><Input value={form.ente_devedor} onChange={(e) => setForm({ ...form, ente_devedor: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>Ano Inscrição</Label><Input type="number" value={form.ano_inscricao} onChange={(e) => setForm({ ...form, ano_inscricao: e.target.value })} /></div>
              <div><Label>Prev. Pagamento</Label><Input placeholder="Ex: 2026 ou data" value={form.previsao_pagamento} onChange={(e) => setForm({ ...form, previsao_pagamento: e.target.value })} /></div>
              <div><Label>Valor (R$)</Label><Input type="number" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: Number(e.target.value) })} /></div>
            </div>
            <div><Label>Responsável Interno</Label><Input value={form.responsavel_interno} onChange={(e) => setForm({ ...form, responsavel_interno: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={!form.numero_processo || !form.nome_cliente}>{editing ? "Salvar" : "Cadastrar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Sheet */}
      <Sheet open={!!viewItem} onOpenChange={() => setViewItem(null)}>
        <SheetContent>
          <SheetHeader><SheetTitle>Detalhes do Precatório</SheetTitle></SheetHeader>
          {viewItem && (
            <div className="mt-4 space-y-3 text-sm">
              <div><strong>Processo:</strong> {viewItem.numero_processo}</div>
              <div><strong>Cliente:</strong> {viewItem.nome_cliente}</div>
              <div><strong>Tipo de Ação:</strong> {viewItem.tipo_acao || "—"}</div>
              <div><strong>Situação:</strong> {labelSit(viewItem.situacao)}</div>
              <div><strong>Fase:</strong> {labelFase(viewItem.fase)}</div>
              <div><strong>Nº Precatório:</strong> {viewItem.numero_precatorio || "—"}</div>
              <div><strong>Ente Devedor:</strong> {viewItem.ente_devedor || "—"}</div>
              <div><strong>Ano Inscrição:</strong> {viewItem.ano_inscricao || "—"}</div>
              <div><strong>Prev. Pagamento:</strong> {viewItem.previsao_pagamento || "—"}</div>
              <div><strong>Valor:</strong> R$ {Number(viewItem.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</div>
              <div><strong>Responsável:</strong> {viewItem.responsavel_interno || "—"}</div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* History Sheet */}
      <Sheet open={!!historyItem} onOpenChange={() => setHistoryItem(null)}>
        <SheetContent>
          <SheetHeader><SheetTitle>Histórico — {historyItem?.nome_cliente}</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-3">
            <div className="flex gap-2">
              <Textarea placeholder="Nova observação..." value={obsText} onChange={(e) => setObsText(e.target.value)} className="flex-1" />
              <Button size="sm" disabled={!obsText.trim()} onClick={() => { addObservacao.mutate({ precatorio_id: historyItem!.id, texto: obsText }); setObsText(""); }}>Enviar</Button>
            </div>
            {obsQuery.data?.map((o) => (
              <Card key={o.id}><CardContent className="p-3"><p className="text-sm">{o.texto}</p><p className="text-[10px] text-muted-foreground mt-1">{format(new Date(o.created_at), "dd/MM/yyyy HH:mm")}</p></CardContent></Card>
            ))}
            {obsQuery.data?.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">Nenhuma observação registrada</p>}
          </div>
        </SheetContent>
      </Sheet>
    </ModulePage>
  );
}
