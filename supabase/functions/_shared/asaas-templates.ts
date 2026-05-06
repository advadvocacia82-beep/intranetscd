// Templates de mensagens de cobrança WhatsApp.
// Variáveis: {{nome}}, {{valor}}, {{vencimento}}, {{link}}, {{pix}}

export type CollectionType = "INITIAL" | "REMINDER_D1" | "REMINDER_D3" | "REMINDER_D7" | "MANUAL";

export type TemplateVars = {
  nome: string;
  valor: string;       // já formatado em R$
  vencimento: string;  // dd/MM/yyyy
  link?: string | null;
  pix?: string | null;
};

const TEMPLATES: Record<CollectionType, string> = {
  INITIAL:
    "Olá, {{nome}}! 👋\n\n" +
    "Passando para lembrar que sua cobrança no valor de *{{valor}}* vence hoje ({{vencimento}}).\n\n" +
    "💳 Pague pelo link: {{link}}{{pix_block}}\n\n" +
    "Qualquer dúvida estamos à disposição. Obrigado!",

  REMINDER_D1:
    "Olá, {{nome}}.\n\n" +
    "Identificamos que sua cobrança de *{{valor}}* venceu ontem ({{vencimento}}) e ainda consta em aberto.\n\n" +
    "Para regularizar, basta acessar: {{link}}{{pix_block}}\n\n" +
    "Se já efetuou o pagamento, por favor desconsidere esta mensagem.",

  REMINDER_D3:
    "Olá, {{nome}}.\n\n" +
    "Sua cobrança no valor de *{{valor}}* (vencimento {{vencimento}}) está com 3 dias de atraso.\n\n" +
    "Pedimos a gentileza de regularizar o quanto antes:\n{{link}}{{pix_block}}\n\n" +
    "Estamos à disposição para qualquer esclarecimento.",

  REMINDER_D7:
    "Prezado(a) {{nome}},\n\n" +
    "Seu pagamento de *{{valor}}* venceu em {{vencimento}} e está com 7 dias de atraso.\n\n" +
    "Solicitamos a regularização via link abaixo para evitarmos medidas administrativas:\n{{link}}{{pix_block}}\n\n" +
    "Caso já tenha efetuado o pagamento, por favor nos envie o comprovante.",

  MANUAL:
    "Olá, {{nome}}.\n\n" +
    "Segue cobrança no valor de *{{valor}}* com vencimento em {{vencimento}}.\n\n" +
    "💳 Pagamento: {{link}}{{pix_block}}\n\n" +
    "Qualquer dúvida estamos à disposição.",
};

export function renderTemplate(type: CollectionType, vars: TemplateVars): string {
  const tpl = TEMPLATES[type] ?? TEMPLATES.MANUAL;
  const pixBlock = vars.pix
    ? `\n\n📱 *PIX copia-e-cola:*\n${vars.pix}`
    : "";
  return tpl
    .replaceAll("{{nome}}", vars.nome || "Cliente")
    .replaceAll("{{valor}}", vars.valor || "R$ 0,00")
    .replaceAll("{{vencimento}}", vars.vencimento || "")
    .replaceAll("{{link}}", vars.link || "(link indisponível)")
    .replaceAll("{{pix_block}}", pixBlock);
}

export function formatBRL(v: number | null | undefined): string {
  return `R$ ${(Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
}

export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}
