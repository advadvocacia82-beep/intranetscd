export const FASES_INSS_JUDICIAL = [
  "Análise inicial", "Ação a ajuizar", "Petição inicial protocolada", "Aguardando citação do INSS", "INSS citado",
  "Aguardando contestação", "Contestação apresentada", "Aguardando réplica", "Réplica apresentada",
  "Aguardando perícia", "Perícia agendada", "Perícia realizada", "Aguardando laudo pericial", "Laudo pericial juntado",
  "Manifestação sobre laudo", "Aguardando audiência", "Audiência agendada", "Audiência realizada", "Aguardando sentença",
  "Sentença procedente", "Sentença parcialmente procedente", "Sentença improcedente", "Recurso da parte autora",
  "Recurso do INSS", "Aguardando julgamento do recurso", "Acórdão favorável", "Acórdão desfavorável",
  "Trânsito em julgado", "Cumprimento de sentença", "Aguardando cálculos", "Cálculos apresentados",
  "INSS intimado para impugnação", "Aguardando homologação dos cálculos", "RPV solicitada", "RPV expedida",
  "RPV cadastrada", "Aguardando pagamento da RPV", "RPV paga", "Precatório expedido", "Aguardando alvará",
  "Alvará expedido", "Benefício aguardando implantação", "Benefício implantado", "Processo arquivado",
] as const;

export const CATEGORIAS_DOCUMENTOS = [
  "Processo completo", "Petição inicial", "Procuração", "Documentos pessoais", "Processo administrativo", "CNIS",
  "Laudos médicos", "Exames", "Contestação do INSS", "Réplica", "Laudo pericial", "Sentença", "Recursos", "Acórdão",
  "Certidão de trânsito em julgado", "Cálculos", "RPV", "Alvará", "Carta de concessão", "Outros",
];

export const TIPOS_MOVIMENTACAO = [
  "Intimação", "Despacho", "Decisão", "Sentença", "Citação", "Juntada", "Petição protocolada", "Perícia", "Audiência",
  "Acórdão", "Certidão", "Expedição de RPV", "Pagamento", "Outro",
];

export type StatusKey = "andamento" | "providencia" | "prazo_aberto" | "prazo_urgente" | "judiciario" | "inss" | "finalizado";

export const STATUS_INFO: Record<StatusKey, { label: string; cls: string }> = {
  andamento: { label: "Em andamento", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" },
  providencia: { label: "Aguardando providência", cls: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300" },
  prazo_aberto: { label: "Prazo aberto", cls: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300" },
  prazo_urgente: { label: "Prazo urgente", cls: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" },
  judiciario: { label: "Aguardando Judiciário", cls: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300" },
  inss: { label: "Aguardando INSS", cls: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300" },
  finalizado: { label: "Finalizado", cls: "bg-muted text-muted-foreground" },
};

/** Hoje no fuso de Fortaleza (YYYY-MM-DD). */
export function hojeFortaleza(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
}

export function diasAte(dataISO: string): number {
  const a = new Date(hojeFortaleza() + "T00:00:00");
  const b = new Date(dataISO.slice(0, 10) + "T00:00:00");
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function somarDias(inicioISO: string, dias: number, uteis: boolean): string {
  const d = new Date(inicioISO.slice(0, 10) + "T12:00:00");
  if (!uteis) { d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10); }
  let n = 0;
  while (n < dias) {
    d.setDate(d.getDate() + 1);
    const w = d.getDay();
    if (w !== 0 && w !== 6) n++;
  }
  return d.toISOString().slice(0, 10);
}

const INSS = ["Aguardando citação do INSS", "Aguardando contestação", "INSS intimado para impugnação", "Benefício aguardando implantação"];
const PROVIDENCIA = ["Análise inicial", "Ação a ajuizar", "Aguardando réplica", "Manifestação sobre laudo", "Laudo pericial juntado", "Sentença improcedente", "Acórdão desfavorável", "Aguardando cálculos", "Trânsito em julgado"];
const FINAL = ["Processo arquivado", "Benefício implantado"];

export function calcularStatus(fase: string, arquivado: boolean, proximoPrazo?: string | null): StatusKey {
  if (arquivado || FINAL.includes(fase)) return "finalizado";
  if (proximoPrazo) return diasAte(proximoPrazo) <= 2 ? "prazo_urgente" : "prazo_aberto";
  if (INSS.includes(fase)) return "inss";
  if (PROVIDENCIA.includes(fase)) return "providencia";
  if (fase.startsWith("Aguardando")) return "judiciario";
  return "andamento";
}

export const fmtData = (d?: string | null) => (d ? new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "—");
export const fmtMoeda = (v?: number | string | null) =>
  v === null || v === undefined || v === "" ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
