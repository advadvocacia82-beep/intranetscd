// Regras puras do "Gerar Pix" das cobranças (sem rede e sem banco).
// Usadas pela tela e pelo servidor, para não divergirem.
import { normalizarTelefone, valorPorExtenso } from "./nfse-regras.ts";

export { normalizarTelefone, valorPorExtenso };

export const PIX_STATUS_ABERTOS = ["PENDING", "OVERDUE"];
/** Qualquer status de pagamento recebido/confirmado (a lista oficial de status fica em src/lib/inadimplencia.ts). */
const ehPago = (s: string) => /RECEIVED|^CONFIRMED$/.test(s);

export const MSG_SEM_CHAVE_PIX =
  "Cadastre uma chave Pix no Asaas (Pix → Minhas chaves) para gerar Pix nas cobranças.";

export interface AvaliacaoPix { pode: boolean; codigo?: string; motivo?: string }

/** Só cobrança em aberto (pendente ou vencida) recebe Pix; paga, cancelada ou excluída nunca. */
export function podeGerarPix(status: string | null | undefined, excluida = false): AvaliacaoPix {
  const s = String(status ?? "").toUpperCase();
  if (excluida || s === "DELETED") return { pode: false, codigo: "COBRANCA_CANCELADA", motivo: "Esta cobrança foi cancelada no Asaas. Não é possível gerar Pix." };
  if (ehPago(s)) return { pode: false, codigo: "COBRANCA_PAGA", motivo: "Esta cobrança já está paga. Não é possível gerar Pix." };
  if (!PIX_STATUS_ABERTOS.includes(s)) return { pode: false, codigo: "COBRANCA_FECHADA", motivo: "Só é possível gerar Pix para cobrança pendente ou vencida." };
  return { pode: true };
}

/** Na tela: sem status conhecido o botão fica ativo e o servidor confere ao vivo. */
export function botaoPixHabilitado(status: string | null | undefined): AvaliacaoPix {
  const s = String(status ?? "").toUpperCase();
  if (!s) return { pode: true };
  const local: Record<string, string> = { PENDENTE: "PENDING", ATRASADO: "OVERDUE", VENCIDO: "OVERDUE", A_VENCER: "PENDING", PAGO: "RECEIVED", RECEBIDO: "RECEIVED", CANCELADO: "DELETED" };
  return podeGerarPix(local[s] ?? s);
}

/** Motivo da recusa do Asaas, em português. Falta de chave Pix tem texto próprio. */
export function traduzirErroPix(http: number, corpo: any): { codigo: string; mensagem: string } {
  const erros: any[] = Array.isArray(corpo?.errors) ? corpo.errors : [];
  const bruto = erros.map((e) => String(e?.description ?? "")).filter(Boolean).join(" ") || String(corpo?.message ?? corpo?.error ?? "");
  const cod = erros.map((e) => String(e?.code ?? "")).join(" ");
  const t = `${bruto} ${cod}`.toLowerCase();
  if (/chave/.test(t) && /pix/.test(t)) return { codigo: "SEM_CHAVE_PIX", mensagem: MSG_SEM_CHAVE_PIX };
  if (http === 404) return { codigo: "COBRANCA_INEXISTENTE", mensagem: "O Asaas não encontrou esta cobrança para gerar o Pix." };
  if (http === 401 || http === 403) return { codigo: "ASAAS_SEM_ACESSO", mensagem: "O Asaas recusou o acesso. Confira a integração com o Asaas." };
  if (http === 429) return { codigo: "ASAAS_LIMITE", mensagem: "O Asaas está com muitas consultas agora. Tente de novo em alguns minutos." };
  if (http >= 500) return { codigo: "ASAAS_INDISPONIVEL", mensagem: "O Asaas está fora do ar no momento. Tente de novo em instantes." };
  // As descrições de erro do Asaas já vêm em português.
  if (bruto.trim()) return { codigo: "ASAAS_RECUSOU", mensagem: `O Asaas não gerou o Pix: ${bruto.trim()}` };
  return { codigo: "ASAAS_RECUSOU", mensagem: "O Asaas não gerou o Pix desta cobrança. Confira a cobrança no Asaas e tente de novo." };
}

/** Lê o valor gravado dentro do Pix Copia e Cola (campo 54), quando houver. */
export function valorDoCopiaECola(payload: string | null | undefined): number | null {
  const s = String(payload ?? "");
  let i = 0;
  while (i + 4 <= s.length) {
    const id = s.slice(i, i + 2);
    const tam = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !Number.isInteger(tam) || tam < 0 || i + 4 + tam > s.length) return null;
    const v = s.slice(i + 4, i + 4 + tam);
    if (id === "54") { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; }
    i += 4 + tam;
  }
  return null;
}

const diasEntre = (de: string, ate: string) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
const centavos = (n: number) => Math.round(n * 100) / 100;

export interface ValorAtualizado { valor: number; original: number; atualizado: boolean; estimado: boolean; diasAtraso: number }

/**
 * Valor a pagar hoje. Prioridade: o valor que está dentro do próprio código Pix;
 * senão, depois do vencimento, valor + multa + juros ao mês (pro rata por dia) da cobrança — uma estimativa.
 */
export function valorAtualizado(payment: { value?: number | null; dueDate?: string | null; fine?: { value?: number | null; type?: string | null } | null; interest?: { value?: number | null } | null }, hojeISO: string, payload?: string | null): ValorAtualizado {
  const original = Number(payment.value ?? 0);
  const venc = String(payment.dueDate ?? "").slice(0, 10);
  const dias = /^\d{4}-\d{2}-\d{2}$/.test(venc) ? Math.max(0, diasEntre(venc, hojeISO)) : 0;
  const doCodigo = valorDoCopiaECola(payload);
  if (doCodigo != null) return { valor: doCodigo, original, atualizado: Math.abs(doCodigo - original) > 0.009, estimado: false, diasAtraso: dias };
  if (dias <= 0) return { valor: original, original, atualizado: false, estimado: false, diasAtraso: 0 };
  const multaV = Number(payment.fine?.value ?? 0);
  const multa = multaV > 0 ? (String(payment.fine?.type ?? "PERCENTAGE").toUpperCase() === "FIXED" ? multaV : original * multaV / 100) : 0;
  const jurosMes = Number(payment.interest?.value ?? 0);
  const juros = jurosMes > 0 ? original * (jurosMes / 100 / 30) * dias : 0;
  const valor = centavos(original + multa + juros);
  return { valor, original, atualizado: valor - original > 0.009, estimado: valor - original > 0.009, diasAtraso: dias };
}

export const moedaBR = (v: number) => "R$ " + Number(v || 0).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const dataBR = (iso: string | null | undefined) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "—");

/** Validade do código no relógio de Fortaleza: "20/12/2026 às 23:59". */
export function validadeBR(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const s = String(iso).trim();
  // O Asaas devolve "AAAA-MM-DD HH:MM:SS" já no horário de Brasília/Fortaleza.
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (m && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) return `${m[3]}/${m[2]}/${m[1]} às ${m[4]}:${m[5]}`;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${g("day")}/${g("month")}/${g("year")} às ${g("hour")}:${g("minute")}`;
}

/** Validade do Asaas ("AAAA-MM-DD HH:MM:SS", horário de Fortaleza) para gravar no banco. */
export function validadeParaBanco(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const s = String(iso).trim();
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2})?$/.exec(s);
  const d = new Date(m ? `${m[1]}T${m[2]}${m[3] ?? ":00"}-03:00` : s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Uma mensagem por cobrança e por dia (dia de Fortaleza). */
export function chaveEnvioPix(asaasId: string, hojeISO: string): string {
  return `pix:${asaasId}:${hojeISO}`;
}

export interface DadosMensagemPix { nome: string | null; descricao: string | null; valor: number; vencimento: string | null; payload: string; validade: string | null }

/** Texto que acompanha a imagem do QR Code. Todos os dados vêm da cobrança. */
export function montarMensagemPix(d: DadosMensagemPix): string {
  const primeiro = String(d.nome ?? "").trim().split(/\s+/)[0] || "";
  const linhas = [
    `Olá${primeiro ? `, ${primeiro}` : ""}! Segue o Pix da sua cobrança${d.descricao?.trim() ? ` (${d.descricao.trim()})` : ""}.`,
    `Valor: ${moedaBR(d.valor)}`,
    `Vencimento: ${dataBR(d.vencimento)}`,
    "",
    "Pix Copia e Cola:",
    d.payload,
    "",
    `${validadeBR(d.validade) ? `Código válido até ${validadeBR(d.validade)}. ` : ""}Depois do pagamento, a confirmação é automática.`,
    "ScD Advocacia & Consultoria Jurídica.",
  ];
  return linhas.join("\n");
}

export const podeEnviarPix = (papel: string) => papel === "operator" || papel === "manager";
