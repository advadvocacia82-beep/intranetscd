import { motion } from "framer-motion";
import { Calendar, ArrowRight, AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";
import { useAdvboxAllLawsuits } from "@/hooks/useAdvbox";
import { useMemo } from "react";

export default function DeadlinesWidget() {
  const { data: lawsuitsRaw } = useAdvboxAllLawsuits();

  const pendentes = useMemo(() => {
    const raw = lawsuitsRaw?.data || [];
    return raw
      .filter((l: any) => {
        const step = ((l.step || l.stage_step || "") + " " + (l.stage || "")).toLowerCase();
        return !step.includes("conclu") && !step.includes("encerrad") && !step.includes("arquivad") && !step.includes("baixad");
      })
      .map((l: any) => ({
        id: l.id,
        process_number: l.process_number || "",
        customers: Array.isArray(l.customers)
          ? l.customers.map((c: any) => c.name || c.nome || c).filter(Boolean).join(", ")
          : l.customers || "",
        stage: l.stage || "",
        process_date: l.process_date || "",
      }))
      .sort((a: any, b: any) => new Date(a.process_date || 0).getTime() - new Date(b.process_date || 0).getTime())
      .slice(0, 5);
  }, [lawsuitsRaw]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.4 }}
      className="bg-card border border-border rounded-xl"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <h3 className="font-display font-semibold text-sm">Prazos Processuais</h3>
        <Link to="/juridico/prazos" className="text-xs text-accent font-medium hover:underline flex items-center gap-1">
          Ver todos <ArrowRight size={12} />
        </Link>
      </div>
      {pendentes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
          <Calendar size={32} className="mb-3 opacity-40" />
          <p className="text-sm">Nenhum prazo pendente.</p>
          <p className="text-xs mt-1">Os prazos aparecerão aqui quando houver processos ativos.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {pendentes.map((p: any) => (
            <Link key={p.id} to="/juridico/prazos" className="flex items-center gap-3 px-5 py-3 hover:bg-muted/30 transition-colors">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate font-mono">{p.process_number || `Processo #${p.id}`}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {p.customers && `${p.customers} · `}{p.stage}
                </p>
              </div>
              {p.process_date && (
                <span className="text-[10px] text-muted-foreground shrink-0">
                  {new Date(p.process_date).toLocaleDateString("pt-BR")}
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </motion.div>
  );
}
