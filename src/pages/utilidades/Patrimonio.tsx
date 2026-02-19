import { useState } from "react";
import { motion } from "framer-motion";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Plus, Package, Search, Edit2, Wrench, Trash2, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { CalendarIcon } from "lucide-react";
import { usePatrimonioItens, useCreatePatrimonioItem, useUpdatePatrimonioItem, useDeletePatrimonioItem, useManutencoes, useCreateManutencao, type PatrimonioItem } from "@/hooks/usePatrimonio";
import { useAuth } from "@/hooks/useAuth";

const tipoOptions = ["Equipamento", "Móvel", "Veículo", "Software", "Outros"];
const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  ativo: { label: "Ativo", variant: "default" },
  manutencao: { label: "Em Manutenção", variant: "secondary" },
  inativo: { label: "Inativo", variant: "outline" },
  baixado: { label: "Baixado", variant: "destructive" },
};

function ItemFormDialog({ item, open, onClose }: { item?: PatrimonioItem; open: boolean; onClose: () => void }) {
  const { mutate: create, isPending: creating } = useCreatePatrimonioItem();
  const { mutate: update, isPending: updating } = useUpdatePatrimonioItem();
  const [form, setForm] = useState({
    nome: item?.nome || "",
    tipo: item?.tipo || "equipamento",
    numero_serie: item?.numero_serie || "",
    localizacao: item?.localizacao || "",
    status: item?.status || "ativo",
    valor: item?.valor?.toString() || "",
    observacoes: item?.observacoes || "",
    data_aquisicao: item?.data_aquisicao ? parseISO(item.data_aquisicao) : undefined as Date | undefined,
  });

  const isPending = creating || updating;
  const set = (k: string, v: string | Date | undefined) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = () => {
    const payload = {
      nome: form.nome,
      tipo: form.tipo,
      numero_serie: form.numero_serie || null,
      localizacao: form.localizacao || null,
      status: form.status,
      valor: form.valor ? parseFloat(form.valor) : null,
      observacoes: form.observacoes || null,
      data_aquisicao: form.data_aquisicao ? format(form.data_aquisicao, "yyyy-MM-dd") : null,
    };
    if (item) {
      update({ id: item.id, ...payload }, { onSuccess: onClose });
    } else {
      create(payload, { onSuccess: onClose });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{item ? "Editar Item" : "Novo Item de Patrimônio"}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1">
            <Label>Nome *</Label>
            <Input value={form.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Ex: Notebook Dell Inspiron" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Tipo</Label>
              <Select value={form.tipo} onValueChange={(v) => set("tipo", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{tipoOptions.map((t) => <SelectItem key={t} value={t.toLowerCase()}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(statusConfig).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Nº de Série</Label>
              <Input value={form.numero_serie} onChange={(e) => set("numero_serie", e.target.value)} placeholder="SN/123456" />
            </div>
            <div className="space-y-1">
              <Label>Localização</Label>
              <Input value={form.localizacao} onChange={(e) => set("localizacao", e.target.value)} placeholder="Sala 01" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Data Aquisição</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal text-xs", !form.data_aquisicao && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-3 w-3" />
                    {form.data_aquisicao ? format(form.data_aquisicao, "dd/MM/yyyy") : "Selecionar"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <CalendarComponent mode="single" selected={form.data_aquisicao} onSelect={(d) => set("data_aquisicao", d)} className={cn("p-3 pointer-events-auto")} locale={ptBR} />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-1">
              <Label>Valor (R$)</Label>
              <Input type="number" value={form.valor} onChange={(e) => set("valor", e.target.value)} placeholder="0,00" />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Observações</Label>
            <Textarea value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={!form.nome || isPending}>{isPending ? "Salvando..." : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ManutencaoDialog({ item, open, onClose }: { item: PatrimonioItem; open: boolean; onClose: () => void }) {
  const { mutate: create, isPending } = useCreateManutencao();
  const { data: historico = [] } = useManutencoes(item.id);
  const [form, setForm] = useState({ tipo: "preventiva", descricao: "", custo: "", data_manutencao: undefined as Date | undefined });
  const set = (k: string, v: string | Date | undefined) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = () => {
    if (!form.data_manutencao) return;
    create({
      item_id: item.id,
      tipo: form.tipo,
      descricao: form.descricao || null,
      custo: form.custo ? parseFloat(form.custo) : null,
      data_manutencao: format(form.data_manutencao, "yyyy-MM-dd"),
    }, { onSuccess: () => setForm({ tipo: "preventiva", descricao: "", custo: "", data_manutencao: undefined }) });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Manutenção — {item.nome}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-3 p-3 border rounded-lg">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Registrar Nova Manutenção</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Tipo</Label>
                <Select value={form.tipo} onValueChange={(v) => set("tipo", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="preventiva">Preventiva</SelectItem>
                    <SelectItem value="corretiva">Corretiva</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Data</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal text-xs", !form.data_manutencao && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-3 w-3" />
                      {form.data_manutencao ? format(form.data_manutencao, "dd/MM/yyyy") : "Data"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0"><CalendarComponent mode="single" selected={form.data_manutencao} onSelect={(d) => set("data_manutencao", d)} className={cn("p-3 pointer-events-auto")} locale={ptBR} /></PopoverContent>
                </Popover>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Descrição</Label>
              <Textarea value={form.descricao} onChange={(e) => set("descricao", e.target.value)} rows={2} placeholder="Descrição do serviço realizado..." />
            </div>
            <div className="space-y-1">
              <Label>Custo (R$)</Label>
              <Input type="number" value={form.custo} onChange={(e) => set("custo", e.target.value)} placeholder="0,00" />
            </div>
            <Button size="sm" onClick={handleSubmit} disabled={!form.data_manutencao || isPending} className="w-full">
              {isPending ? "Salvando..." : "Registrar Manutenção"}
            </Button>
          </div>
          {historico.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">Histórico</p>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {historico.map((m) => (
                  <div key={m.id} className="flex justify-between items-start text-xs border rounded-md p-2">
                    <div>
                      <span className="font-medium capitalize">{m.tipo}</span>
                      {m.descricao && <p className="text-muted-foreground">{m.descricao}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-muted-foreground">{format(parseISO(m.data_manutencao), "dd/MM/yyyy")}</p>
                      {m.custo && <p className="font-medium">R$ {m.custo.toFixed(2)}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Patrimonio() {
  const { data: itens = [], isLoading } = usePatrimonioItens();
  const { mutate: deletar } = useDeletePatrimonioItem();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [novoOpen, setNovoOpen] = useState(false);
  const [editItem, setEditItem] = useState<PatrimonioItem | null>(null);
  const [manutItem, setManutItem] = useState<PatrimonioItem | null>(null);

  const filtered = itens.filter((i) => {
    const matchSearch = i.nome.toLowerCase().includes(search.toLowerCase()) ||
      (i.numero_serie || "").toLowerCase().includes(search.toLowerCase());
    const matchTipo = filtroTipo === "todos" || i.tipo === filtroTipo;
    const matchStatus = filtroStatus === "todos" || i.status === filtroStatus;
    return matchSearch && matchTipo && matchStatus;
  });

  const meus = itens.filter((i) => i.responsavel_id === user?.id);

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
              <Package className="w-6 h-6 text-primary" /> Controle de Patrimônio
            </h1>
            <p className="text-sm text-muted-foreground mt-1">Gerencie o inventário de equipamentos e bens</p>
          </div>
          <Button onClick={() => setNovoOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Novo Item
          </Button>
        </div>
      </motion.div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total de Itens", value: itens.length, color: "text-primary" },
          { label: "Ativos", value: itens.filter((i) => i.status === "ativo").length, color: "text-green-600" },
          { label: "Em Manutenção", value: itens.filter((i) => i.status === "manutencao").length, color: "text-yellow-500" },
          { label: "Meus Itens", value: meus.length, color: "text-blue-500" },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="pt-5">
              <p className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
              <p className="text-xs text-muted-foreground">{kpi.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filtros + Tabela */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome ou nº série..." className="pl-9" />
            </div>
            <Select value={filtroTipo} onValueChange={setFiltroTipo}>
              <SelectTrigger className="w-[160px]"><Filter className="w-3 h-3 mr-1" /><SelectValue placeholder="Tipo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                {tipoOptions.map((t) => <SelectItem key={t} value={t.toLowerCase()}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                {Object.entries(statusConfig).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-10 text-muted-foreground text-sm">Carregando...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-14 text-muted-foreground">
              <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm">Nenhum item encontrado.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setNovoOpen(true)}><Plus className="w-3 h-3 mr-1" />Adicionar</Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground text-xs">
                    <th className="text-left py-2 pr-3">Nome</th>
                    <th className="text-left py-2 pr-3">Tipo</th>
                    <th className="text-left py-2 pr-3">Nº Série</th>
                    <th className="text-left py-2 pr-3">Localização</th>
                    <th className="text-left py-2 pr-3">Status</th>
                    <th className="text-left py-2 pr-3">Valor</th>
                    <th className="text-left py-2">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => {
                    const sCfg = statusConfig[item.status] || statusConfig.ativo;
                    return (
                      <tr key={item.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                        <td className="py-3 pr-3 font-medium">{item.nome}</td>
                        <td className="py-3 pr-3 capitalize text-muted-foreground">{item.tipo}</td>
                        <td className="py-3 pr-3 text-muted-foreground font-mono text-xs">{item.numero_serie || "—"}</td>
                        <td className="py-3 pr-3 text-muted-foreground">{item.localizacao || "—"}</td>
                        <td className="py-3 pr-3"><Badge variant={sCfg.variant} className="text-xs">{sCfg.label}</Badge></td>
                        <td className="py-3 pr-3">{item.valor ? `R$ ${item.valor.toFixed(2)}` : "—"}</td>
                        <td className="py-3">
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditItem(item)} title="Editar">
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setManutItem(item)} title="Manutenção">
                              <Wrench className="w-3.5 h-3.5" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" title="Excluir">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Excluir item?</AlertDialogTitle>
                                  <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => deletar(item.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ItemFormDialog open={novoOpen} onClose={() => setNovoOpen(false)} />
      {editItem && <ItemFormDialog item={editItem} open={!!editItem} onClose={() => setEditItem(null)} />}
      {manutItem && <ManutencaoDialog item={manutItem} open={!!manutItem} onClose={() => setManutItem(null)} />}
    </div>
  );
}
