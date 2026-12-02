import { hojeFortaleza } from "@/lib/inssJudicial";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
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
import {
  Plus, Search, Eye, Pencil, History, Trash2,
  ClipboardCheck, AlertTriangle, Clock, CheckCircle, Loader2, AlertCircle
} from "lucide-react";
import { useImplantacaoBeneficios, ImplantacaoBeneficio } from "@/hooks/useImplantacaoBeneficios";
import { format, differenceInDays } from "date-fns";
import { maskCPF } from "@/lib/masks";

const TIPOS_ACAO = [
  { value: "concessao", label: "Concessão de benefício" },
  { value: "revisao", label: "Revisão" },
  { value: "restabelecimento", label: "Restabelecimento" },
  { value: "bpc_loas", label: "BPC/LOAS" },
  { value: "aposentadoria", label: "Aposentadoria" },
  { value: "auxilio_incapacidade", label: "Auxílio por incapacidade" },
  { value: "outro", label: "Outro" },
];

const STATUS_PROCESSO = [
  { value: "em_analise", label: "Em análise" },
  { value: "deferido", label: "Deferido" },
  { value: "indeferido", label: "Indeferido" },
  { value: "implantado", label: "Implantado" },
  { value: "pendente_cumprimento", label: "Pendente de cumprimento" },
  { value: "cumprimento_andamento", label: "Cumprimento em andamento" },
  { value: "finalizado", label: "Finalizado" },
  { value: "urgente", label: "Urgente" },
];

const PRIORIDADES = [
  { value: "normal", label: "Normal" },
  { value: "alta", label: "Alta" },
  { value: "urgente", label: "Urgente" },
];

const SITUACOES_IMPL = [
  { value: "nao_iniciada", label: "Não iniciada" },
  { value: "em_andamento", label: "Em andamento" },
  { value: "concluida", label: "Concluída" },
  { value: "atrasada", label: "Atrasada" },
];

const statusColor = (s: string) => {
  switch (s) {
    case "urgente": return "bg-red-600/20 text-red-700 border-red-400";
    case "pendente_cumprimento": return "bg-orange-500/15 text-orange-700 border-orange-300";
    case "cumprimento_andamento": return "bg-blue-500/15 text-blue-700 border-blue-300";
    case "implantado":
    case "finalizado": return "bg-green-500/15 text-green-700 border-green-300";
    case "deferido": return "bg-emerald-500/15 text-emerald-700 border-emerald-300";
    case "indeferido": return "bg-muted text-muted-foreground";
    default: return "bg-secondary text-secondary-foreground";
  }
};

const prioridadeColor = (p: string) => {
  switch (p) {
    case "urgente": return "bg-red-600/20 text-red-700 border-red-400";
    case "alta": return "bg-orange-500/15 text-orange-700 border-orange-300";
    default: return "bg-secondary text-secondary-foreground";
  }
};

const situacaoColor = (s: string) => {
  switch (s) {
    case "atrasada": return "bg-red-800/20 text-red-800 border-red-500";
    case "em_andamento": return "bg-blue-500/15 text-blue-700 border-blue-300";
    case "concluida": return "bg-green-500/15 text-green-700 border-green-300";
    default: return "bg-muted text-muted-foreground";
  }
};

const emptyForm = {
  nome_cliente: "", cpf_cliente: "", data_nascimento: "", numero_processo: "",
  tipo_acao: "concessao", status_processo: "em_analise", acoes_realizar: "",
  data_decisao: "", data_implantacao: "", numero_beneficio: "", orgao_responsavel: "",
  responsavel_interno: "", prazo_cumprimento: "", prioridade: "normal", situacao_implantacao: "nao_iniciada",
};

const label = (list: { value: string; label: string }[], v: string) => list.find((i) => i.value === v)?.label || v;

export default function ImplantacaoBeneficioPage() {
  const { items, isLoading, create, update, remove, useObservacoes, addObservacao } = useImplantacaoBeneficios();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPrioridade, setFilterPrioridade] = useState("all");
  const [filterTipo, setFilterTipo] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ImplantacaoBeneficio | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [viewItem, setViewItem] = useState<ImplantacaoBeneficio | null>(null);
  const [historyItem, setHistoryItem] = useState<ImplantacaoBeneficio | null>(null);
  const [obsText, setObsText] = useState("");
  const [excluir, setExcluir] = useState<ImplantacaoBeneficio | null>(null);
  const obsQuery = useObservacoes(historyItem?.id || null);

  const filtered = items.filter((i) => {
    const q = search.toLowerCase();
    if (q && !i.nome_cliente.toLowerCase().includes(q) && !i.cpf_cliente.includes(q) && !i.numero_processo.toLowerCase().includes(q)) return false;
    if (filterStatus !== "all" && i.status_processo !== filterStatus) return false;
    if (filterPrioridade !== "all" && i.prioridade !== filterPrioridade) return false;
    if (filterTipo !== "all" && i.tipo_acao !== filterTipo) return false;
    return true;
  });

  // KPI counts
  const urgentes = items.filter((i) => i.status_processo === "urgente" || i.prioridade === "urgente").length;
  const pendentes = items.filter((i) => i.status_processo === "pendente_cumprimento").length;
  const emAndamento = items.filter((i) => i.situacao_implantacao === "em_andamento" || i.status_processo === "cumprimento_andamento").length;
  const finalizados = items.filter((i) => i.status_processo === "finalizado" || i.status_processo === "implantado").length;

  // Row alert: prazo vencido or no update in 30+ days
  const rowAlert = (i: ImplantacaoBeneficio) => {
    // Compara só o dia em Fortaleza: "2026-12-02" lido como Date já era "vencido" desde 21h da véspera.
    if (i.prazo_cumprimento && i.prazo_cumprimento.slice(0, 10) < hojeFortaleza() && i.status_processo !== "finalizado" && i.status_processo !== "implantado") return "prazo_vencido";
    if (differenceInDays(new Date(), new Date(i.updated_at)) > 30 && i.status_processo !== "finalizado" && i.status_processo !== "implantado") return "sem_atualizacao";
    return null;
  };

  const openCreate = () => { setEditing(null); setForm(emptyForm); setDialogOpen(true); };
  const openEdit = (i: ImplantacaoBeneficio) => {
    setEditing(i);
    setForm({
      nome_cliente: i.nome_cliente, cpf_cliente: i.cpf_cliente, data_nascimento: i.data_nascimento || "",
      numero_processo: i.numero_processo, tipo_acao: i.tipo_acao, status_processo: i.status_processo,
      acoes_realizar: i.acoes_realizar || "", data_decisao: i.data_decisao || "",
      data_implantacao: i.data_implantacao || "", numero_beneficio: i.numero_beneficio || "",
      orgao_responsavel: i.orgao_responsavel || "", responsavel_interno: i.responsavel_interno || "",
      prazo_cumprimento: i.prazo_cumprimento || "", prioridade: i.prioridade, situacao_implantacao: i.situacao_implantacao,
    });
    setDialogOpen(true);
  };

  const handleSave = () => {
    const payload = {
      ...form,
      data_nascimento: form.data_nascimento || null,
      acoes_realizar: form.acoes_realizar || null,
      data_decisao: form.data_decisao || null,
      data_implantacao: form.data_implantacao || null,
      numero_beneficio: form.numero_beneficio || null,
      orgao_responsavel: form.orgao_responsavel || null,
      responsavel_interno: form.responsavel_interno || null,
      prazo_cumprimento: form.prazo_cumprimento || null,
    };
    if (editing) {
      update.mutate({ id: editing.id, ...payload }, { onSuccess: () => setDialogOpen(false) });
    } else {
      create.mutate(payload, { onSuccess: () => setDialogOpen(false) });
    }
  };

  const fmtDate = (d: string | null) => d ? format(new Date(d + "T12:00:00"), "dd/MM/yyyy") : "—";

  return (
    <ModulePage title="Implantação de Benefício" description="Controle de processos previdenciários e implantação de benefícios" icon={ClipboardCheck}>
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: "Urgentes", value: urgentes, icon: AlertTriangle, color: "text-red-600" },
          { label: "Pendentes de Cumprimento", value: pendentes, icon: Clock, color: "text-orange-600" },
          { label: "Em Andamento", value: emAndamento, icon: Loader2, color: "text-blue-600" },
          { label: "Finalizados/Implantados", value: finalizados, icon: CheckCircle, color: "text-green-600" },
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
          <Input placeholder="Buscar nome, CPF ou processo..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {STATUS_PROCESSO.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterPrioridade} onValueChange={setFilterPrioridade}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Prioridade" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            {PRIORIDADES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterTipo} onValueChange={setFilterTipo}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Tipo de Ação" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            {TIPOS_ACAO.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-2" />Novo Cadastro</Button>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>CPF</TableHead>
                <TableHead>Processo</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Prioridade</TableHead>
                <TableHead>Situação Impl.</TableHead>
                <TableHead>Prazo</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhum registro encontrado</TableCell></TableRow>
              ) : filtered.map((i) => {
                const alert = rowAlert(i);
                return (
                  <TableRow key={i.id} className={alert === "prazo_vencido" ? "bg-red-500/5" : alert === "sem_atualizacao" ? "bg-yellow-500/5" : ""}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {alert && <AlertCircle className={`h-4 w-4 shrink-0 ${alert === "prazo_vencido" ? "text-red-600" : "text-yellow-600"}`} />}
                        {i.nome_cliente}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{maskCPF(i.cpf_cliente)}</TableCell>
                    <TableCell className="font-mono text-xs">{i.numero_processo}</TableCell>
                    <TableCell><Badge variant="outline" className={statusColor(i.status_processo)}>{label(STATUS_PROCESSO, i.status_processo)}</Badge></TableCell>
                    <TableCell><Badge variant="outline" className={prioridadeColor(i.prioridade)}>{label(PRIORIDADES, i.prioridade)}</Badge></TableCell>
                    <TableCell><Badge variant="outline" className={situacaoColor(i.situacao_implantacao)}>{label(SITUACOES_IMPL, i.situacao_implantacao)}</Badge></TableCell>
                    <TableCell>{fmtDate(i.prazo_cumprimento)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => setViewItem(i)}><Eye className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => openEdit(i)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => setHistoryItem(i)}><History className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" className="text-destructive" onClick={() => setExcluir(i)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Editar Registro" : "Novo Cadastro"}</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Dados do Cliente</h3>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>Nome *</Label><Input value={form.nome_cliente} onChange={(e) => setForm({ ...form, nome_cliente: e.target.value })} /></div>
              <div><Label>CPF *</Label><Input value={form.cpf_cliente} onChange={(e) => setForm({ ...form, cpf_cliente: e.target.value })} placeholder="000.000.000-00" /></div>
              <div><Label>Data Nascimento</Label><Input type="date" value={form.data_nascimento} onChange={(e) => setForm({ ...form, data_nascimento: e.target.value })} /></div>
            </div>

            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mt-2">Dados Processuais</h3>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Nº Processo *</Label><Input value={form.numero_processo} onChange={(e) => setForm({ ...form, numero_processo: e.target.value })} /></div>
              <div>
                <Label>Tipo de Ação</Label>
                <Select value={form.tipo_acao} onValueChange={(v) => setForm({ ...form, tipo_acao: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{TIPOS_ACAO.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Status do Processo</Label>
                <Select value={form.status_processo} onValueChange={(v) => setForm({ ...form, status_processo: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUS_PROCESSO.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Prioridade</Label>
                <Select value={form.prioridade} onValueChange={(v) => setForm({ ...form, prioridade: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORIDADES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mt-2">Controle Operacional</h3>
            <div><Label>Ações a Realizar</Label><Textarea value={form.acoes_realizar} onChange={(e) => setForm({ ...form, acoes_realizar: e.target.value })} placeholder="Ex: Protocolar cumprimento, peticionar implantação..." /></div>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>Data da Decisão</Label><Input type="date" value={form.data_decisao} onChange={(e) => setForm({ ...form, data_decisao: e.target.value })} /></div>
              <div><Label>Data da Implantação</Label><Input type="date" value={form.data_implantacao} onChange={(e) => setForm({ ...form, data_implantacao: e.target.value })} /></div>
              <div><Label>Prazo Cumprimento</Label><Input type="date" value={form.prazo_cumprimento} onChange={(e) => setForm({ ...form, prazo_cumprimento: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>Nº Benefício (NB)</Label><Input value={form.numero_beneficio} onChange={(e) => setForm({ ...form, numero_beneficio: e.target.value })} /></div>
              <div><Label>Órgão Responsável</Label><Input value={form.orgao_responsavel} onChange={(e) => setForm({ ...form, orgao_responsavel: e.target.value })} placeholder="INSS / Judicial" /></div>
              <div><Label>Responsável Interno</Label><Input value={form.responsavel_interno} onChange={(e) => setForm({ ...form, responsavel_interno: e.target.value })} /></div>
            </div>
            <div>
              <Label>Situação da Implantação</Label>
              <Select value={form.situacao_implantacao} onValueChange={(v) => setForm({ ...form, situacao_implantacao: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{SITUACOES_IMPL.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={create.isPending || update.isPending || !form.nome_cliente || !form.cpf_cliente || !form.numero_processo}>{editing ? "Salvar" : "Cadastrar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Sheet */}
      <Sheet open={!!viewItem} onOpenChange={() => setViewItem(null)}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Detalhes do Registro</SheetTitle></SheetHeader>
          {viewItem && (
            <div className="mt-4 space-y-3 text-sm">
              <h4 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider">Cliente</h4>
              <div><strong>Nome:</strong> {viewItem.nome_cliente}</div>
              <div><strong>CPF:</strong> {maskCPF(viewItem.cpf_cliente)}</div>
              <div><strong>Nascimento:</strong> {fmtDate(viewItem.data_nascimento)}</div>
              <h4 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider pt-2">Processo</h4>
              <div><strong>Nº Processo:</strong> {viewItem.numero_processo}</div>
              <div><strong>Tipo de Ação:</strong> {label(TIPOS_ACAO, viewItem.tipo_acao)}</div>
              <div><strong>Status:</strong> <Badge variant="outline" className={statusColor(viewItem.status_processo)}>{label(STATUS_PROCESSO, viewItem.status_processo)}</Badge></div>
              <div><strong>Prioridade:</strong> <Badge variant="outline" className={prioridadeColor(viewItem.prioridade)}>{label(PRIORIDADES, viewItem.prioridade)}</Badge></div>
              <h4 className="font-semibold text-muted-foreground uppercase text-xs tracking-wider pt-2">Implantação</h4>
              <div><strong>Situação:</strong> <Badge variant="outline" className={situacaoColor(viewItem.situacao_implantacao)}>{label(SITUACOES_IMPL, viewItem.situacao_implantacao)}</Badge></div>
              <div><strong>Nº Benefício:</strong> {viewItem.numero_beneficio || "—"}</div>
              <div><strong>Órgão:</strong> {viewItem.orgao_responsavel || "—"}</div>
              <div><strong>Data Decisão:</strong> {fmtDate(viewItem.data_decisao)}</div>
              <div><strong>Data Implantação:</strong> {fmtDate(viewItem.data_implantacao)}</div>
              <div><strong>Prazo Cumprimento:</strong> {fmtDate(viewItem.prazo_cumprimento)}</div>
              <div><strong>Responsável:</strong> {viewItem.responsavel_interno || "—"}</div>
              {viewItem.acoes_realizar && <div><strong>Ações:</strong><p className="mt-1 whitespace-pre-wrap text-muted-foreground">{viewItem.acoes_realizar}</p></div>}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Confirmação de exclusão (antes a lixeira apagava na hora, com as observações junto) */}
      <AlertDialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir registro?</AlertDialogTitle>
            <AlertDialogDescription>
              {excluir?.nome_cliente} — processo {excluir?.numero_processo}. O histórico de observações também será apagado. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (excluir) remove.mutate(excluir.id); setExcluir(null); }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* History Sheet */}
      <Sheet open={!!historyItem} onOpenChange={() => setHistoryItem(null)}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader><SheetTitle>Histórico — {historyItem?.nome_cliente}</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-3">
            <div className="flex gap-2">
              <Textarea placeholder="Nova observação..." value={obsText} onChange={(e) => setObsText(e.target.value)} className="flex-1" />
              <Button size="sm" disabled={!obsText.trim()} onClick={() => addObservacao.mutate({ implantacao_id: historyItem!.id, texto: obsText }, { onSuccess: () => setObsText("") })}>Enviar</Button>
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
