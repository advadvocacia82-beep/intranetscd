import { useState } from "react";
import { motion } from "framer-motion";
import { TrendingUp, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCrmOportunidades } from "@/hooks/useCrmOportunidades";
import { useCrmClientes } from "@/hooks/useCrmClientes";
import { format } from "date-fns";

const STATUS_LABELS: Record<string, string> = {
  prospeccao: "Prospecção",
  qualificacao: "Qualificação",
  proposta_enviada: "Proposta Enviada",
  negociacao: "Negociação",
  ganha: "Ganha",
  perdida: "Perdida",
};

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  ganha: "default",
  perdida: "destructive",
};

export default function CRMOportunidades() {
  const { oportunidades, isLoading } = useCrmOportunidades();
  const { clientes } = useCrmClientes();
  const [search, setSearch] = useState("");

  const clienteMap = Object.fromEntries(clientes.map((c) => [c.id, c.nome]));

  const filtered = oportunidades.filter(
    (o) => o.nome.toLowerCase().includes(search.toLowerCase()) || (clienteMap[o.cliente_id] || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><TrendingUp size={24} /></div>
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Oportunidades</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Visão geral de todas as oportunidades comerciais</p>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-card border border-border rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar oportunidade ou cliente..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          <Badge variant="secondary">{filtered.length} oportunidades</Badge>
        </div>

        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Carregando...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">Nenhuma oportunidade encontrada</div>
        ) : (
          <div className="rounded-lg border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Oportunidade</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Valor Estimado</TableHead>
                  <TableHead>Fechamento</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="font-medium">{o.nome}</TableCell>
                    <TableCell className="text-muted-foreground">{clienteMap[o.cliente_id] || "—"}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[o.status] || "outline"}>{STATUS_LABELS[o.status] || o.status}</Badge>
                    </TableCell>
                    <TableCell>R$ {(o.valor_estimado || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell className="text-muted-foreground">{o.data_fechamento_esperada ? format(new Date(o.data_fechamento_esperada), "dd/MM/yyyy") : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </motion.div>
    </div>
  );
}
