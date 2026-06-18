// Helper de status para o Painel ADVBOX
export type StatusLanc =
  | "pendente"
  | "vencido"
  | "recebido"
  | "pago"
  | "boleto_gerado";

export function getStatusLancamento(args: {
  tipo: "RECEITA" | "DESPESA" | "TRANSFERÊNCIA";
  dataVencimento?: string | null; // ISO ou DD/MM/AAAA
  dataPagamento?: string | null;
  enableTicket?: boolean;
  asaasStatus?: string | null;
}): StatusLanc {
  const { tipo, dataVencimento, dataPagamento, enableTicket, asaasStatus } = args;
  if (dataPagamento) return tipo === "RECEITA" ? "recebido" : "pago";
  if (enableTicket && asaasStatus && ["PENDING", "AWAITING_PAYMENT"].includes(asaasStatus)) {
    return "boleto_gerado";
  }
  if (dataVencimento) {
    const v = parseDate(dataVencimento);
    if (v && v.getTime() < startOfToday().getTime()) return "vencido";
  }
  return "pendente";
}

export const STATUS_META: Record<
  StatusLanc,
  { label: string; badgeClass: string }
> = {
  pendente: {
    label: "Pendente",
    badgeClass: "bg-warning/15 text-warning-foreground border-warning/30",
  },
  vencido: {
    label: "Vencido",
    badgeClass: "bg-destructive/15 text-destructive border-destructive/30",
  },
  recebido: {
    label: "Recebido",
    badgeClass: "bg-success/15 text-success border-success/30",
  },
  pago: {
    label: "Pago",
    badgeClass: "bg-success/15 text-success border-success/30",
  },
  boleto_gerado: {
    label: "Boleto gerado",
    badgeClass: "bg-primary/15 text-primary border-primary/30",
  },
};

function parseDate(s: string): Date | null {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return new Date(s);
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
