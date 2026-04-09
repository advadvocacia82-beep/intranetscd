import { useState, useMemo } from "react";
import {
  Clock, Search, AlertTriangle, Filter, Send, RefreshCw, Loader2,
  User, FileText, ChevronDown, ChevronUp, MessageSquare
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog";
import { useAdvboxAllLawsuits } from "@/hooks/useAdvbox";
import { useColaboradoresAdvbox } from "@/hooks/useColaboradoresAdvbox";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/* ── helpers ── */
interface LawsuitPrazo {
  id: number;
  process_number: string;
  folder: string;
  stage: string;
  step: string;
  responsible: string;
  customers: string;
  process_date: string;
  created_at: string;
  notes: string;
  protocol_number: string;
  statusPrazo: "pendente" | "a_cumprir" | "atrasado";
}

function parseLawsuit(l: any): LawsuitPrazo {
  const customers = Array.isArray(l.customers)
    ? l.customers.map((c: any) => c.name || c.nome || c).filter(Boolean).join(", ")
    : l.customers || "";

  const step = l.step || l.stage_step || "";
  const stage = l.stage || l.stage_name || "";

  // Determine status based on step keywords
  let statusPrazo: LawsuitPrazo["statusPrazo"] = "pendente";
  const stepLower = (step + " " + stage).toLowerCase();
  if (
    stepLower.includes("conclu") ||
    stepLower.includes("encerrad") ||
    stepLower.includes("arquivad") ||
    stepLower.includes("baixad") ||
    stepLower.includes("trânsito")
  ) {
    statusPrazo = "a_cumprir"; // completed/archived
  }

  // If process_date is in the past and not concluded, mark as overdue
  if (statusPrazo === "pendente" && l.process_date) {
    const pDate = new Date(l.process_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (pDate < today) {
      statusPrazo = "atrasado";
    }
  }

  return {
    id: l.id,
    process_number: l.process_number || "",
    folder: l.folder || "",
    stage,
    step,
    responsible: l.responsible || "",
    customers,
    process_date: l.process_date || l.created_at || "",
    created_at: l.created_at || "",
    notes: l.notes || "",
    protocol_number: l.protocol_number || "",
    statusPrazo,
  };
}

const STATUS_LABEL: Record<string, string> = {
  all: "Todos",
  pendente: "Pendentes",
  a_cumprir: "A cumprir",
  atrasado: "Atrasados",
};

const STATUS_BADGE: Record<string, string> = {
  pendente: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  a_cumprir: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  atrasado: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
};

const PER_PAGE = 30;

export default function JuridicoPrazos() {
  const { data: lawsuitsRaw, isLoading, refetch, isFetching } = useAdvboxAllLawsuits();
  const { data: colaboradores = [] } = useColaboradoresAdvbox();

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterResponsavel, setFilterResponsavel] = useState("all");
  const [filterCliente, setFilterCliente] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [whatsappDialog, setWhatsappDialog] = useState<LawsuitPrazo | null>(null);
  const [sending, setSending] = useState(false);

  // Parse lawsuits
  const prazos = useMemo(() => {
    const raw = lawsuitsRaw?.data || [];
    return raw.map(parseLawsuit);
  }, [lawsuitsRaw]);

  // Unique responsáveis
  const responsaveis = useMemo(() => {
    const set = new Set<string>();
    prazos.forEach((p) => {
      if (p.responsible) p.responsible.split(",").forEach((r) => set.add(r.trim()));
    });
    return Array.from(set).sort();
  }, [prazos]);

  // Filter
  const filtered = useMemo(() => {
    return prazos.filter((p) => {
      if (filterStatus !== "all" && p.statusPrazo !== filterStatus) return false;
      if (filterResponsavel !== "all" && !p.responsible.toLowerCase().includes(filterResponsavel.toLowerCase())) return false;
      if (filterCliente && !p.customers.toLowerCase().includes(filterCliente.toLowerCase())) return false;
      if (search) {
        const q = search.toLowerCase();
        const haystack = `${p.process_number} ${p.folder} ${p.customers} ${p.responsible} ${p.stage} ${p.step} ${p.notes}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [prazos, filterStatus, filterResponsavel, filterCliente, search]);

  // Metrics
  const totalPendentes = useMemo(() => filtered.filter((p) => p.statusPrazo === "pendente").length, [filtered]);
  const totalAtrasados = useMemo(() => filtered.filter((p) => p.statusPrazo === "atrasado").length, [filtered]);
  const totalACumprir = useMemo(() => filtered.filter((p) => p.statusPrazo === "a_cumprir").length, [filtered]);

  // Pagination
  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  // WhatsApp send
  async function handleSendWhatsapp(prazo: LawsuitPrazo) {
    const colab = colaboradores.find((c) =>
      c.ativo && c.whatsapp && prazo.responsible.toLowerCase().includes((c.nome || "").toLowerCase())
    );
    if (!colab?.whatsapp) {
      toast.error("Colaborador sem WhatsApp cadastrado. Configure em Configurações > Tarefas.");
      return;
    }

    setSending(true);
    try {
      const phone = colab.whatsapp.replace(/\D/g, "");
      const msg = [
        `⚖️ *PRAZO PROCESSUAL*`,
        ``,
        `📋 *Processo:* ${prazo.process_number || "N/A"}`,
        `👤 *Cliente:* ${prazo.customers || "N/A"}`,
        `👨‍💼 *Responsável:* ${prazo.responsible || "N/A"}`,
        `📌 *Fase:* ${prazo.stage || "N/A"}`,
        `📍 *Etapa:* ${prazo.step || "N/A"}`,
        `📅 *Data:* ${prazo.process_date ? new Date(prazo.process_date).toLocaleDateString("pt-BR") : "N/A"}`,
        `🔔 *Status:* ${STATUS_LABEL[prazo.statusPrazo] || prazo.statusPrazo}`,
        prazo.notes ? `\n📝 *Obs:* ${prazo.notes}` : "",
      ].filter(Boolean).join("\n");

      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const res = await fetch(
        `https://${projectId}.supabase.co/functions/v1/zapi-send-message`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ phone, message: msg }),
        }
      );

      if (!res.ok) throw new Error("Falha ao enviar mensagem");
      toast.success(`Prazo enviado para ${colab.nome} via WhatsApp`);
      setWhatsappDialog(null);
    } catch (err: any) {
      toast.error(err.message || "Erro ao enviar WhatsApp");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5 max-w-[1400px]">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Clock className="w-7 h-7 text-primary" />
            Prazos Processuais
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Prazos jurídicos reais dos processos da ADVBOX
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`w-4 h-4 mr-2 ${isFetching ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <Card><CardContent className="p-3 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10"><FileText className="w-4 h-4 text-primary" /></div>
          <div><p className="text-xl font-bold font-display">{filtered.length}</p><p className="text-[11px] text-muted-foreground">Total</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-3 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-900/30"><Clock className="w-4 h-4 text-yellow-600" /></div>
          <div><p className="text-xl font-bold font-display">{totalPendentes}</p><p className="text-[11px] text-muted-foreground">Pendentes</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-3 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/30"><AlertTriangle className="w-4 h-4 text-red-600" /></div>
          <div><p className="text-xl font-bold font-display">{totalAtrasados}</p><p className="text-[11px] text-muted-foreground">Atrasados</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-3 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30"><Clock className="w-4 h-4 text-green-600" /></div>
          <div><p className="text-xl font-bold font-display">{totalACumprir}</p><p className="text-[11px] text-muted-foreground">A cumprir</p></div>
        </CardContent></Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar por nº processo, cliente, responsável..." className="pl-9" />
        </div>
        <Select value={filterStatus} onValueChange={(v) => { setFilterStatus(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><Filter className="w-3.5 h-3.5 mr-1.5" /><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="pendente">Pendentes</SelectItem>
            <SelectItem value="a_cumprir">A cumprir</SelectItem>
            <SelectItem value="atrasado">Atrasados</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterResponsavel} onValueChange={(v) => { setFilterResponsavel(v); setPage(1); }}>
          <SelectTrigger className="w-[200px]"><User className="w-3.5 h-3.5 mr-1.5" /><SelectValue placeholder="Responsável" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos responsáveis</SelectItem>
            {responsaveis.map((r) => (
              <SelectItem key={r} value={r}>{r}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={filterCliente}
          onChange={(e) => { setFilterCliente(e.target.value); setPage(1); }}
          placeholder="Filtrar por cliente..."
          className="w-[200px]"
        />
      </div>

      {/* List */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <Clock size={48} className="mb-4 opacity-30" />
          <p className="text-lg font-medium">Nenhum prazo encontrado</p>
          <p className="text-sm mt-1">Ajuste os filtros ou atualize os dados.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {paginated.map((p) => {
            const isExpanded = expanded === p.id;
            return (
              <Card
                key={p.id}
                className={`transition-all ${p.statusPrazo === "atrasado" ? "border-red-200 dark:border-red-800" : ""}`}
              >
                <CardContent className="p-0">
                  <div
                    className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-muted/30 transition-colors"
                    onClick={() => setExpanded(isExpanded ? null : p.id)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm font-mono">{p.process_number || `Pasta ${p.folder || p.id}`}</span>
                        <Badge variant="outline" className={`text-[10px] ${STATUS_BADGE[p.statusPrazo]}`}>
                          {STATUS_LABEL[p.statusPrazo]}
                        </Badge>
                        {p.stage && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{p.stage}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        {p.customers && <span>👤 {p.customers}</span>}
                        {p.responsible && <span>👨‍💼 {p.responsible}</span>}
                        {p.process_date && (
                          <span>📅 {new Date(p.process_date).toLocaleDateString("pt-BR")}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-green-600"
                        onClick={(e) => { e.stopPropagation(); setWhatsappDialog(p); }}
                        title="Enviar via WhatsApp"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </Button>
                      {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="px-4 pb-3 pt-1 border-t border-border text-sm space-y-1">
                      <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
                        <div><span className="text-muted-foreground">Nº Processo:</span> <span className="font-mono">{p.process_number || "—"}</span></div>
                        <div><span className="text-muted-foreground">Protocolo:</span> {p.protocol_number || "—"}</div>
                        <div><span className="text-muted-foreground">Pasta:</span> {p.folder || "—"}</div>
                        <div><span className="text-muted-foreground">Fase:</span> {p.stage || "—"}</div>
                        <div><span className="text-muted-foreground">Etapa:</span> {p.step || "—"}</div>
                        <div><span className="text-muted-foreground">Responsável:</span> {p.responsible || "—"}</div>
                        <div><span className="text-muted-foreground">Cliente:</span> {p.customers || "—"}</div>
                        <div><span className="text-muted-foreground">Data processo:</span> {p.process_date ? new Date(p.process_date).toLocaleDateString("pt-BR") : "—"}</div>
                      </div>
                      {p.notes && (
                        <div className="mt-2 text-xs">
                          <span className="text-muted-foreground">Observações:</span>
                          <p className="mt-0.5">{p.notes}</p>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-muted-foreground">{filtered.length} prazos encontrados</span>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
            <span className="flex items-center text-xs px-3">{page} / {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Próxima</Button>
          </div>
        </div>
      )}

      {/* WhatsApp Dialog */}
      <Dialog open={!!whatsappDialog} onOpenChange={() => setWhatsappDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Enviar Prazo via WhatsApp</DialogTitle>
            <DialogDescription>
              Notificar o colaborador responsável sobre este prazo processual.
            </DialogDescription>
          </DialogHeader>
          {whatsappDialog && (
            <div className="space-y-3 text-sm">
              <div className="rounded-lg bg-muted p-3 space-y-1 text-xs">
                <p><strong>Processo:</strong> {whatsappDialog.process_number || "N/A"}</p>
                <p><strong>Cliente:</strong> {whatsappDialog.customers || "N/A"}</p>
                <p><strong>Responsável:</strong> {whatsappDialog.responsible || "N/A"}</p>
                <p><strong>Fase:</strong> {whatsappDialog.stage || "N/A"}</p>
                <p><strong>Etapa:</strong> {whatsappDialog.step || "N/A"}</p>
              </div>
              {(() => {
                const colab = colaboradores.find((c) =>
                  c.ativo && c.whatsapp && whatsappDialog.responsible.toLowerCase().includes((c.nome || "").toLowerCase())
                );
                return colab ? (
                  <p className="text-xs text-green-600">✅ Será enviado para {colab.nome} ({colab.whatsapp})</p>
                ) : (
                  <p className="text-xs text-red-600">⚠️ Nenhum colaborador com WhatsApp cadastrado para "{whatsappDialog.responsible}"</p>
                );
              })()}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setWhatsappDialog(null)}>Cancelar</Button>
            <Button onClick={() => whatsappDialog && handleSendWhatsapp(whatsappDialog)} disabled={sending}>
              {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
