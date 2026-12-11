// Regras dos follow-ups do CRM (agrupamento por dia em Fortaleza e datas de agendamento).

export interface FollowupBase {
  id: string;
  agendado_para: string;
  status: string;
  concluido_em?: string | null;
}

const diaFtz = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });

/** Separa em atrasados (pendentes de dias anteriores ou de hoje já vencidos), hoje (ainda por vir), próximos e concluídos. */
export function agruparFollowups<T extends FollowupBase>(lista: T[], agora = new Date()) {
  const hoje = diaFtz(agora);
  const atrasados: T[] = [], deHoje: T[] = [], proximos: T[] = [], concluidos: T[] = [];
  for (const f of lista) {
    if (f.status !== "pendente" && f.status !== "enviando") { concluidos.push(f); continue; }
    const quando = new Date(f.agendado_para);
    const dia = diaFtz(quando);
    if (quando.getTime() <= agora.getTime()) atrasados.push(f);
    else if (dia === hoje) deHoje.push(f);
    else proximos.push(f);
  }
  const porData = (a: T, b: T) => Date.parse(a.agendado_para) - Date.parse(b.agendado_para);
  atrasados.sort(porData); deHoje.sort(porData); proximos.sort(porData);
  concluidos.sort((a, b) => Date.parse(b.concluido_em || b.agendado_para) - Date.parse(a.concluido_em || a.agendado_para));
  return { atrasados, hoje: deHoje, proximos, concluidos };
}

/** "AAAA-MM-DD" + "HH:MM" em Fortaleza → ISO (Fortaleza não tem horário de verão: -03:00). */
export function isoFortaleza(dia: string, hora: string): string {
  return new Date(`${dia}T${hora.length === 5 ? `${hora}:00` : hora}-03:00`).toISOString();
}

/** Dia de Fortaleza daqui a `n` dias. */
export function diaMais(n: number, base = new Date()): string {
  const [a, m, d] = diaFtz(base).split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1, d + n, 12)); // meio-dia UTC: sem risco de virar o dia
  const p2 = (x: number) => String(x).padStart(2, "0");
  return `${alvo.getUTCFullYear()}-${p2(alvo.getUTCMonth() + 1)}-${p2(alvo.getUTCDate())}`;
}

export const ROTULO_STATUS: Record<string, string> = {
  pendente: "Pendente", enviando: "Enviando", enviado: "Enviado", feito: "Feito", cancelado: "Cancelado", pulado: "Pulado",
};
