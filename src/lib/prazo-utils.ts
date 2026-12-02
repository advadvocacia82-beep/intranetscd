import { isoDia } from "@/lib/prazos-processuais";
import { hojeFortaleza } from "@/lib/inssJudicial";
export interface LawsuitPrazo {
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

export function parseLawsuit(l: any): LawsuitPrazo {
  const customers = Array.isArray(l.customers)
    ? l.customers.map((c: any) => c.name || c.nome || c).filter(Boolean).join(", ")
    : l.customers || "";

  const step = l.step || l.stage_step || "";
  const stage = l.stage || l.stage_name || "";

  let statusPrazo: LawsuitPrazo["statusPrazo"] = "pendente";
  const stepLower = (step + " " + stage).toLowerCase();
  if (
    stepLower.includes("conclu") ||
    stepLower.includes("encerrad") ||
    stepLower.includes("arquivad") ||
    stepLower.includes("baixad") ||
    stepLower.includes("trânsito")
  ) {
    statusPrazo = "a_cumprir";
  }

  if (statusPrazo === "pendente" && l.process_date) {
    // Compara só o DIA, em Fortaleza ("2026-12-02" lido como Date virava 01/12 21h e já contava como atrasado).
    const dia = isoDia(l.process_date);
    if (dia && dia < hojeFortaleza()) {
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
