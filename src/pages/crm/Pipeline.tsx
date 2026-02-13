import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Kanban, ArrowRight, TrendingUp, Users, DollarSign } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCrmOportunidades } from "@/hooks/useCrmOportunidades";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { useLeads, LEAD_STATUSES } from "@/hooks/useLeads";

const OPP_STAGES = [
  { value: "prospeccao", label: "Prospecção", color: "bg-blue-500" },
  { value: "qualificacao", label: "Qualificação", color: "bg-purple-500" },
  { value: "proposta_enviada", label: "Proposta", color: "bg-orange-500" },
  { value: "negociacao", label: "Negociação", color: "bg-yellow-500" },
  { value: "ganha", label: "Ganha", color: "bg-green-500" },
  { value: "perdida", label: "Perdida", color: "bg-red-500" },
];

export default function CRMPipeline() {
  const { oportunidades } = useCrmOportunidades();
  const { clientes } = useCrmClientes();
  const { leads } = useLeads();
  const [view, setView] = useState<"oportunidades" | "leads">("oportunidades");

  const clienteMap = useMemo(() => Object.fromEntries(clientes.map((c) => [c.id, c.nome])), [clientes]);

  const totalValue = oportunidades
    .filter((o) => o.status !== "perdida")
    .reduce((sum, o) => sum + (o.valor_estimado || 0), 0);

  const stages = view === "oportunidades" ? OPP_STAGES : LEAD_STATUSES;

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary/10 text-primary"><Kanban size={24} /></div>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Pipeline Comercial</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Funil de vendas e acompanhamento de propostas</p>
          </div>
        </div>
        <Select value={view} onValueChange={(v: "oportunidades" | "leads") => setView(v)}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="oportunidades">Oportunidades</SelectItem>
            <SelectItem value="leads">Leads</SelectItem>
          </SelectContent>
        </Select>
      </motion.div>

      {/* KPI cards */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
        className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10"><TrendingUp size={20} className="text-primary" /></div>
          <div>
            <p className="text-xs text-muted-foreground">Total no Pipeline</p>
            <p className="text-lg font-bold text-foreground">
              {view === "oportunidades" ? oportunidades.filter((o) => !["ganha", "perdida"].includes(o.status)).length : leads.filter((l) => !["convertido", "perdido"].includes(l.status)).length}
            </p>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-green-500/10"><DollarSign size={20} className="text-green-600" /></div>
          <div>
            <p className="text-xs text-muted-foreground">{view === "oportunidades" ? "Valor Total" : "Leads Convertidos"}</p>
            <p className="text-lg font-bold text-foreground">
              {view === "oportunidades"
                ? `R$ ${totalValue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
                : leads.filter((l) => l.status === "convertido").length}
            </p>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-blue-500/10"><Users size={20} className="text-blue-600" /></div>
          <div>
            <p className="text-xs text-muted-foreground">{view === "oportunidades" ? "Ganhas" : "Novos Hoje"}</p>
            <p className="text-lg font-bold text-foreground">
              {view === "oportunidades"
                ? oportunidades.filter((o) => o.status === "ganha").length
                : leads.filter((l) => new Date(l.created_at).toDateString() === new Date().toDateString()).length}
            </p>
          </div>
        </Card>
      </motion.div>

      {/* Kanban */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
        className="flex gap-3 overflow-x-auto pb-4">
        {stages.map((stage, idx) => {
          const items = view === "oportunidades"
            ? oportunidades.filter((o) => o.status === stage.value)
            : leads.filter((l) => l.status === stage.value);
          return (
            <div key={stage.value} className="min-w-[220px] flex-1">
              <div className="flex items-center gap-2 mb-3 px-1">
                <div className={`w-3 h-3 rounded-full ${stage.color}`} />
                <span className="text-xs font-semibold text-foreground uppercase tracking-wide">{stage.label}</span>
                <Badge variant="outline" className="ml-auto text-xs">{items.length}</Badge>
              </div>
              <div className="space-y-2 min-h-[120px]">
                {items.map((item: any) => (
                  <Card key={item.id} className="p-3 border-border hover:shadow-md transition-shadow">
                    <p className="text-sm font-medium text-foreground truncate">{item.nome}</p>
                    {view === "oportunidades" && (
                      <>
                        <p className="text-[11px] text-muted-foreground mt-1">{clienteMap[item.cliente_id] || "—"}</p>
                        <p className="text-xs font-semibold text-foreground mt-1">
                          R$ {(item.valor_estimado || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </p>
                      </>
                    )}
                    {view === "leads" && (
                      <>
                        {item.email && <p className="text-[11px] text-muted-foreground mt-1 truncate">{item.email}</p>}
                        <Badge variant="outline" className="text-[10px] mt-1">{item.origem}</Badge>
                      </>
                    )}
                  </Card>
                ))}
                {items.length === 0 && (
                  <div className="border border-dashed border-border rounded-lg p-6 text-center">
                    <p className="text-xs text-muted-foreground">Vazio</p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </motion.div>
    </div>
  );
}
