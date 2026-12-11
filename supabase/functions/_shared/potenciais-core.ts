// Potenciais leads: regras puras do relatório (tela e função crm-potenciais-relatorio).

export interface PotencialLead {
  conversation_id: string;
  lead_id: string | null;
  nome: string | null;
  telefone: string | null;
  dia_entrada: string;
  msgs_cliente_dia: number;
  msgs_nossas: number;
  ultima_msg: string | null;
  ultima_msg_do_cliente: boolean | null;
  etapa: string | null;
  origem: string | null;
  campanha: string | null;
}

export function formatarTelefone(t: string | null | undefined): string {
  const d = String(t ?? "").replace(/\D/g, "");
  const local = d.startsWith("55") && d.length >= 12 ? d.slice(2) : d;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return t ? String(t) : "sem telefone";
}

const nomeBonito = (n: string | null | undefined) => {
  const s = String(n ?? "").trim();
  if (!s || /^[\d\s()+-]+$/.test(s)) return "Sem nome";
  return s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
};

export const LIMITE_RELATORIO = 40;

/** Mensagem do relatório diário para o grupo. `rotuloEtapa` traduz o slug da etapa. */
export function mensagemRelatorio(
  dia: string,
  lista: PotencialLead[],
  minMensagens: number,
  rotuloEtapa: (slug: string) => string = (s) => s,
): string {
  const [a, m, d] = dia.split("-");
  const cab = `📈 *Potenciais leads de ${d}/${m}/${a}* — ${lista.length}\n_Chegaram hoje e mandaram ${minMensagens}+ mensagens_`;
  if (!lista.length) return `${cab}\n\nNenhum potencial lead hoje.`;
  const linhas = lista.slice(0, LIMITE_RELATORIO).map((p, i) => {
    const etapa = p.etapa ? ` · ${rotuloEtapa(p.etapa)}` : " · fora do CRM";
    const espera = p.ultima_msg_do_cliente ? " · ⏳ aguardando nossa resposta" : "";
    return `${i + 1}. *${nomeBonito(p.nome)}* – ${formatarTelefone(p.telefone)}\n   ${p.msgs_cliente_dia} msgs${etapa}${espera}`;
  });
  const resto = lista.length > LIMITE_RELATORIO ? `\n…e mais ${lista.length - LIMITE_RELATORIO} no CRM (aba Potenciais).` : "";
  const aguardando = lista.filter((p) => p.ultima_msg_do_cliente).length;
  const rodape = aguardando ? `\n\n⚠️ ${aguardando} aguardando nossa resposta.` : "";
  return `${cab}\n\n${linhas.join("\n")}${resto}${rodape}`;
}

/** Totais para o painel. */
export function resumoPotenciais(lista: PotencialLead[]) {
  const porDia = new Map<string, number>();
  const porOrigem = new Map<string, number>();
  for (const p of lista) {
    porDia.set(p.dia_entrada, (porDia.get(p.dia_entrada) ?? 0) + 1);
    const o = p.campanha || p.origem || "Sem origem";
    porOrigem.set(o, (porOrigem.get(o) ?? 0) + 1);
  }
  const total = lista.length;
  const noCrm = lista.filter((p) => p.lead_id).length;
  const aguardando = lista.filter((p) => p.ultima_msg_do_cliente).length;
  const media = total ? Math.round(lista.reduce((s, p) => s + p.msgs_cliente_dia, 0) / total) : 0;
  return {
    total, noCrm, aguardando, media,
    porDia: [...porDia.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([dia, n]) => ({ dia, n })),
    porOrigem: [...porOrigem.entries()].sort((a, b) => b[1] - a[1]).map(([origem, n]) => ({ origem, n })),
  };
}
