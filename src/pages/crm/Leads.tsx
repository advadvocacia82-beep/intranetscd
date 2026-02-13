import { useState } from "react";
import { motion } from "framer-motion";
import {
  UserPlus, Search, Plus, GripVertical, Phone, Mail,
  Star, MessageSquare, Trash2, Eye, Filter, LayoutGrid, List,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLeads, useLeadInteracoes, LEAD_STATUSES, LEAD_ORIGENS, type LeadInsert, type Lead } from "@/hooks/useLeads";
import { format } from "date-fns";

const ORIGEM_LABELS: Record<string, string> = {
  manual: "Manual",
  site: "Site",
  indicacao: "Indicação",
  redes_sociais: "Redes Sociais",
  evento: "Evento",
  outro: "Outro",
};

export default function CRMLeads() {
  const { leads, isLoading, createLead, updateLead, deleteLead } = useLeads();
  const [search, setSearch] = useState("");
  const [filterOrigem, setFilterOrigem] = useState("all");
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [form, setForm] = useState<LeadInsert>({ nome: "", email: "", telefone: "", origem: "manual", observacoes: "" });

  const filtered = leads.filter((l) => {
    const matchSearch = l.nome.toLowerCase().includes(search.toLowerCase()) ||
      (l.email || "").toLowerCase().includes(search.toLowerCase());
    const matchOrigem = filterOrigem === "all" || l.origem === filterOrigem;
    return matchSearch && matchOrigem;
  });

  const handleCreate = () => {
    if (!form.nome.trim()) return;
    createLead.mutate(form, {
      onSuccess: () => {
        setShowNewDialog(false);
        setForm({ nome: "", email: "", telefone: "", origem: "manual", observacoes: "" });
      },
    });
  };

  const handleStatusChange = (leadId: string, newStatus: string) => {
    updateLead.mutate({ id: leadId, status: newStatus });
  };

  const getLeadsByStatus = (status: string) => filtered.filter((l) => l.status === status);

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary/10 text-primary"><UserPlus size={24} /></div>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Rastreamento de Leads</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Funil de vendas e acompanhamento de oportunidades</p>
          </div>
        </div>
        <Button onClick={() => setShowNewDialog(true)}><Plus size={16} /> Novo Lead</Button>
      </motion.div>

      {/* Filters */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
        className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar lead..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={filterOrigem} onValueChange={setFilterOrigem}>
          <SelectTrigger className="w-40"><Filter size={14} className="mr-2" /><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas Origens</SelectItem>
            {LEAD_ORIGENS.map((o) => <SelectItem key={o} value={o}>{ORIGEM_LABELS[o] || o}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex border border-border rounded-md overflow-hidden">
          <button onClick={() => setViewMode("kanban")} className={`px-3 py-2 ${viewMode === "kanban" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"}`}>
            <LayoutGrid size={16} />
          </button>
          <button onClick={() => setViewMode("list")} className={`px-3 py-2 ${viewMode === "list" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"}`}>
            <List size={16} />
          </button>
        </div>
        <Badge variant="secondary">{filtered.length} leads</Badge>
      </motion.div>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando...</div>
      ) : viewMode === "kanban" ? (
        /* Kanban View */
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 overflow-x-auto">
          {LEAD_STATUSES.map((stage) => {
            const stageLeads = getLeadsByStatus(stage.value);
            return (
              <div key={stage.value} className="min-w-[200px]">
                <div className="flex items-center gap-2 mb-3 px-1">
                  <div className={`w-3 h-3 rounded-full ${stage.color}`} />
                  <span className="text-xs font-semibold text-foreground uppercase tracking-wide">{stage.label}</span>
                  <Badge variant="outline" className="ml-auto text-xs">{stageLeads.length}</Badge>
                </div>
                <div className="space-y-2 min-h-[100px]">
                  {stageLeads.map((lead) => (
                    <Card key={lead.id} className="p-3 cursor-pointer hover:shadow-md transition-shadow border-border"
                      onClick={() => setDetailLead(lead)}>
                      <div className="flex items-start justify-between mb-1">
                        <p className="text-sm font-medium text-foreground truncate flex-1">{lead.nome}</p>
                        <div className="flex items-center gap-0.5 ml-1">
                          <Star size={12} className="text-yellow-500" />
                          <span className="text-[10px] text-muted-foreground">{lead.pontuacao}</span>
                        </div>
                      </div>
                      {lead.email && <p className="text-[11px] text-muted-foreground truncate flex items-center gap-1"><Mail size={10} />{lead.email}</p>}
                      {lead.telefone && <p className="text-[11px] text-muted-foreground truncate flex items-center gap-1"><Phone size={10} />{lead.telefone}</p>}
                      <div className="mt-2 flex items-center justify-between">
                        <Badge variant="outline" className="text-[10px]">{ORIGEM_LABELS[lead.origem] || lead.origem}</Badge>
                        <span className="text-[10px] text-muted-foreground">{format(new Date(lead.created_at), "dd/MM")}</span>
                      </div>
                    </Card>
                  ))}
                  {stageLeads.length === 0 && (
                    <div className="border border-dashed border-border rounded-lg p-4 text-center">
                      <p className="text-xs text-muted-foreground">Vazio</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </motion.div>
      ) : (
        /* List View */
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="bg-card border border-border rounded-xl overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Pontuação</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhum lead encontrado</TableCell></TableRow>
              ) : filtered.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell className="font-medium">{lead.nome}</TableCell>
                  <TableCell className="text-muted-foreground">{lead.email || "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{lead.telefone || "—"}</TableCell>
                  <TableCell><Badge variant="outline">{ORIGEM_LABELS[lead.origem] || lead.origem}</Badge></TableCell>
                  <TableCell>
                    <Select value={lead.status} onValueChange={(v) => handleStatusChange(lead.id, v)}>
                      <SelectTrigger className="h-7 w-36 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {LEAD_STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1"><Star size={12} className="text-yellow-500" />{lead.pontuacao}</div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{format(new Date(lead.created_at), "dd/MM/yyyy")}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDetailLead(lead)}><Eye size={14} /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteLead.mutate(lead.id)}><Trash2 size={14} /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </motion.div>
      )}

      {/* New Lead Dialog */}
      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Novo Lead</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><Label>Telefone</Label><Input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></div>
            </div>
            <div>
              <Label>Origem</Label>
              <Select value={form.origem} onValueChange={(v) => setForm({ ...form, origem: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LEAD_ORIGENS.map((o) => <SelectItem key={o} value={o}>{ORIGEM_LABELS[o] || o}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={3} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewDialog(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={createLead.isPending}>{createLead.isPending ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lead Detail Dialog */}
      <LeadDetailDialog lead={detailLead} onClose={() => setDetailLead(null)} onStatusChange={handleStatusChange} onDelete={(id) => { deleteLead.mutate(id); setDetailLead(null); }} />
    </div>
  );
}

function LeadDetailDialog({ lead, onClose, onStatusChange, onDelete }: {
  lead: Lead | null;
  onClose: () => void;
  onStatusChange: (id: string, status: string) => void;
  onDelete: (id: string) => void;
}) {
  const { interacoes, isLoading, createInteracao } = useLeadInteracoes(lead?.id);
  const [newNote, setNewNote] = useState("");
  const [noteTipo, setNoteTipo] = useState("nota");

  const handleAddNote = () => {
    if (!newNote.trim() || !lead) return;
    createInteracao.mutate({ lead_id: lead.id, tipo: noteTipo, descricao: newNote }, {
      onSuccess: () => setNewNote(""),
    });
  };

  if (!lead) return null;

  const statusInfo = LEAD_STATUSES.find((s) => s.value === lead.status);

  return (
    <Dialog open={!!lead} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            {lead.nome}
            <div className={`w-3 h-3 rounded-full ${statusInfo?.color || "bg-muted"}`} />
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Info */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><span className="text-muted-foreground">Email:</span> <span className="text-foreground">{lead.email || "—"}</span></div>
            <div><span className="text-muted-foreground">Telefone:</span> <span className="text-foreground">{lead.telefone || "—"}</span></div>
            <div><span className="text-muted-foreground">Origem:</span> <Badge variant="outline">{ORIGEM_LABELS[lead.origem]}</Badge></div>
            <div><span className="text-muted-foreground">Pontuação:</span> <span className="text-foreground flex items-center gap-1"><Star size={14} className="text-yellow-500" />{lead.pontuacao}</span></div>
          </div>

          {/* Status */}
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Alterar Status</Label>
            <Select value={lead.status} onValueChange={(v) => onStatusChange(lead.id, v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {LEAD_STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {lead.observacoes && (
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Observações</Label>
              <p className="text-sm text-foreground bg-muted/50 rounded-md p-3">{lead.observacoes}</p>
            </div>
          )}

          {/* Interactions */}
          <div className="border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2"><MessageSquare size={14} />Interações</h3>
            <div className="space-y-2 mb-3 max-h-48 overflow-y-auto">
              {isLoading ? (
                <p className="text-xs text-muted-foreground">Carregando...</p>
              ) : interacoes.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma interação registrada</p>
              ) : interacoes.map((i) => (
                <div key={i.id} className="bg-muted/30 rounded-md p-2.5 border border-border">
                  <div className="flex items-center justify-between mb-1">
                    <Badge variant="outline" className="text-[10px]">{i.tipo}</Badge>
                    <span className="text-[10px] text-muted-foreground">{format(new Date(i.created_at), "dd/MM/yyyy HH:mm")}</span>
                  </div>
                  <p className="text-xs text-foreground">{i.descricao}</p>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Select value={noteTipo} onValueChange={setNoteTipo}>
                <SelectTrigger className="w-28 h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="nota">Nota</SelectItem>
                  <SelectItem value="ligacao">Ligação</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="reuniao">Reunião</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Registrar interação..." value={newNote} onChange={(e) => setNewNote(e.target.value)} className="h-8 text-xs flex-1"
                onKeyDown={(e) => e.key === "Enter" && handleAddNote()} />
              <Button size="sm" className="h-8" onClick={handleAddNote} disabled={createInteracao.isPending}>Adicionar</Button>
            </div>
          </div>
        </div>

        <DialogFooter className="mt-4">
          <Button variant="destructive" size="sm" onClick={() => onDelete(lead.id)}><Trash2 size={14} /> Excluir</Button>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
