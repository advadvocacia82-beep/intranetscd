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
import { Plus, Search, Eye, Pencil, History, Trash2, DollarSign, Clock, CheckCircle, AlertTriangle } from "lucide-react";
import { useRpvs, Rpv } from "@/hooks/useRpvs";
import { format } from "date-fns";

const SITUACOES = [
  { value: "nao_expedida", label: "Não expedida" },
  { value: "expedida", label: "Expedida" },
  { value: "aguardando_pagamento", label: "Aguardando pagamento" },
  { value: "pago", label: "Pago" },
  { value: "com_pendencia", label: "Com pendência" },
];

const FASES = [
  { value: "em_calculo", label: "Em cálculo" },
  { value: "em_expedicao", label: "Em expedição" },
  { value: "protocolada", label: "Protocolada" },
  { value: "em_tramite", label: "Em trâmite" },
  { value: "liberada", label: "Liberada" },
  { value: "finalizada", label: "Finalizada" },
];

const situacaoColor = (s: string) => {
  switch (s) {
    case "aguardando_pagamento": return "bg-yellow-500/15 text-yellow-700 border-yellow-300";
    case "com_pendencia": return "bg-destructive/15 text-destructive border-destructive/30";
    case "pago": return "bg-green-500/15 text-green-700 border-green-300";
    case "finalizada": return "bg-muted text-muted-foreground";
    default: return "bg-secondary text-secondary-foreground";
  }
};

const emptyForm = {
  numero_processo: "", nome_cliente: "", tipo_acao: "", situacao: "nao_expedida", fase: "em_calculo",
  data_expedicao: "", data_prevista_pagamento: "", valor: 0, responsavel_interno: "",
};

export default function RpvPage() {
  const { rpvs, isLoading, createRpv, updateRpv, deleteRpv, useObservacoes, addObservacao } = useRpvs();
  const [search, setSearch] = useState("");
  const [filterSit, setFilterSit] = useState("all");
  const [filterFase, setFilterFase] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Rpv | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [viewItem, setViewItem] = useState<Rpv | null>(null);
  const [historyItem, setHistoryItem] = useState<Rpv | null>(null);
  const [obsText, setObsText] = useState("");
  const obsQuery = useObservacoes(historyItem?.id || null);

  const filtered = rpvs.filter((r) => {
    if (search && !r.nome_cliente.toLowerCase().includes(search.toLowerCase()) && !r.numero_processo.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterSit !== "all" && r.situacao !== filterSit) return false;
    if (filterFase !== "all" && r.fase !== filterFase) return false;
    return true;
  });

  const total = rpvs.length;
  const aguardando = rpvs.filter((r) => r.situacao === "aguardando_pagamento").length;
  const pagas = rpvs.filter((r) => r.situacao === "pago").length;
  const pendencias = rpvs.filter((r) => r.situacao === "com_pendencia").length;

  const openCreate = () => { setEditing(null); setForm(emptyForm); setDialogOpen(true); };
  const openEdit = (r: Rpv) => {
    setEditing(r);
    setForm({
      numero_processo: r.numero_processo, nome_cliente: r.nome_cliente, tipo_acao: r.tipo_acao,
      situacao: r.situacao, fase: r.fase, data_expedicao: r.data_expedicao || "",
      data_prevista_pagamento: r.data_prevista_pagamento || "", valor: r.valor, responsavel_interno: r.responsavel_interno || "",
    });
    setDialogOpen(true);
  };

  const handleSave = () => {
    const payload = { ...form, valor: Number(form.valor), data_expedicao: form.data_expedicao || null, data_prevista_pagamento: form.data_prevista_pagamento || null, responsavel_interno: form.responsavel_interno || null };
    if (editing) {
      updateRpv.mutate({ id: editing.id, ...payload }, { onSuccess: () => setDialogOpen(false) });
    } else {
      createRpv.mutate(payload, { onSuccess: () => setDialogOpen(false) });
    }
  };

  const labelSit = (v: string) => SITUACOES.find((s) => s.value === v)?.label || v;
  const labelFase = (v: string) => FASES.find((f) => f.value === v)?.label || v;

  return (
    <ModulePage title="RPV" description="Controle e acompanhamento de Requisições de Pequeno Valor" icon={DollarSign}>
      <HowToUseCard
        title="Como usar — RPV (Requisição de Pequeno Valor)"
        bullets={[
          "Cadastre e acompanhe cada RPV: situação, fase e previsão de pagamento.",
          "Filtre por Situação (não expedida, expedida, aguardando, pago, com pendência) e por Fase.",
          "Use o botão 'Nova RPV' para incluir uma requisição manualmente.",
          "Abra o histórico para registrar observações de andamento.",
        ]}
      />
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Total RPVs", value: total, icon: DollarSign, color: "text-primary" },
          { label: "Aguardando Pagamento", value: aguardando, icon: Clock, color: "text-yellow-600" },
          { label: "Pagas", value: pagas, icon: CheckCircle, color: "text-green-600" },
          { label: "Com Pendência", value: pendencias, icon: AlertTriangle, color: "text-destructive" },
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
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Nova RPV</Button>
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
                <TableHead>Prev. Pagamento</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Nenhuma RPV encontrada</TableCell></TableRow>
              ) : filtered.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">{r.numero_processo}</TableCell>
                  <TableCell>{r.nome_cliente}</TableCell>
                  <TableCell><Badge variant="outline" className={situacaoColor(r.situacao)}>{labelSit(r.situacao)}</Badge></TableCell>
                  <TableCell><Badge variant="secondary">{labelFase(r.fase)}</Badge></TableCell>
                  <TableCell className="text-right font-medium">R$ {Number(r.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                  <TableCell>{r.data_prevista_pagamento ? format(new Date(r.data_prevista_pagamento + "T12:00:00"), "dd/MM/yyyy") : "—"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => setViewItem(r)}><Eye className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => setHistoryItem(r)}><History className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" className="text-destructive" onClick={() => deleteRpv.mutate(r.id)}><Trash2 className="h-4 w-4" /></Button>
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
          <DialogHeader><DialogTitle>{editing ? "Editar RPV" : "Nova RPV"}</DialogTitle></DialogHeader>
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
              <div><Label>Data Expedição</Label><Input type="date" value={form.data_expedicao} onChange={(e) => setForm({ ...form, data_expedicao: e.target.value })} /></div>
              <div><Label>Prev. Pagamento</Label><Input type="date" value={form.data_prevista_pagamento} onChange={(e) => setForm({ ...form, data_prevista_pagamento: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Valor (R$)</Label><Input type="number" step="0.01" value={form.valor} onChange={(e) => setForm({ ...form, valor: Number(e.target.value) })} /></div>
              <div><Label>Responsável Interno</Label><Input value={form.responsavel_interno} onChange={(e) => setForm({ ...form, responsavel_interno: e.target.value })} /></div>
            </div>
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
          <SheetHeader><SheetTitle>Detalhes da RPV</SheetTitle></SheetHeader>
          {viewItem && (
            <div className="mt-4 space-y-3 text-sm">
              <div><strong>Processo:</strong> {viewItem.numero_processo}</div>
              <div><strong>Cliente:</strong> {viewItem.nome_cliente}</div>
              <div><strong>Tipo de Ação:</strong> {viewItem.tipo_acao || "—"}</div>
              <div><strong>Situação:</strong> {labelSit(viewItem.situacao)}</div>
              <div><strong>Fase:</strong> {labelFase(viewItem.fase)}</div>
              <div><strong>Data Expedição:</strong> {viewItem.data_expedicao ? format(new Date(viewItem.data_expedicao + "T12:00:00"), "dd/MM/yyyy") : "—"}</div>
              <div><strong>Prev. Pagamento:</strong> {viewItem.data_prevista_pagamento ? format(new Date(viewItem.data_prevista_pagamento + "T12:00:00"), "dd/MM/yyyy") : "—"}</div>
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
              <Button size="sm" disabled={!obsText.trim()} onClick={() => { addObservacao.mutate({ rpv_id: historyItem!.id, texto: obsText }); setObsText(""); }}>Enviar</Button>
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
