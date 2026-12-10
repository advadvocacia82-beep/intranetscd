// Núcleo da API do Financeiro (edge function `fin-api` e CLI `scd-fin`).
// Funções puras, sem imports Deno, testadas em vitest (src/lib/__tests__/fin-api-core.test.ts).

export const PREFIXO_CHAVE = "scdfin_";

export type PapelFinanceiro = "viewer" | "operator" | "manager" | "none";
/** leitura: qualquer papel financeiro · escrita: operator/manager · pessoal: qualquer aprovado com Financeiro */
export type Nivel = "leitura" | "escrita" | "pessoal" | "sessao";

/** Ações disponíveis e o nível exigido. `sessao` = só com login da intranet (não com API key). */
export const ACOES: Record<string, { nivel: Nivel; descricao: string }> = {
  "eu": { nivel: "leitura", descricao: "Quem sou eu e qual meu papel no Financeiro" },
  "resumo": { nivel: "leitura", descricao: "Totais do período: recebido, despesas pagas (sem repasses), a receber e vencidos" },
  "transacoes": { nivel: "leitura", descricao: "Lista receitas e despesas (filtros: inicio, fim, tipo, status, busca)" },
  "cobrancas": { nivel: "leitura", descricao: "Cobranças do Asaas (situacao: abertas, vencidas, pagas, todas)" },
  "inadimplencia": { nivel: "leitura", descricao: "Receitas vencidas e não pagas, por cliente" },
  "clientes": { nivel: "leitura", descricao: "Busca clientes do ADVBox por nome ou CPF/CNPJ" },
  "lancamento.criar": { nivel: "escrita", descricao: "Cria receita/despesa manual (não gera cobrança no Asaas)" },
  "lancamento.baixar": { nivel: "escrita", descricao: "Marca como pago um lançamento manual sem cobrança Asaas" },
  "operacao.solicitar": { nivel: "escrita", descricao: "Pede gerar/alterar/cancelar cobrança no Asaas — só executa após aprovação na intranet" },
  "operacao.status": { nivel: "leitura", descricao: "Situação de um pedido de operação no Asaas" },
  "despesa_pessoal.listar": { nivel: "pessoal", descricao: "Suas despesas pessoais do mês (privadas)" },
  "despesa_pessoal.criar": { nivel: "pessoal", descricao: "Lança uma despesa pessoal sua (privada)" },
  "despesa_pessoal.excluir": { nivel: "pessoal", descricao: "Exclui uma despesa pessoal sua" },
  "chave.criar": { nivel: "sessao", descricao: "Cria uma API key (só pela tela da intranet)" },
};

export function podeExecutar(papel: PapelFinanceiro, nivel: Nivel): boolean {
  if (papel === "none") return false;
  if (nivel === "escrita") return papel === "operator" || papel === "manager";
  return true; // leitura, pessoal e sessao: qualquer papel financeiro
}

export function ehFormatoChave(v: unknown): v is string {
  return typeof v === "string" && /^scdfin_[A-Za-z0-9]{40}$/.test(v);
}

const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
/** Nova chave aleatória (40 caracteres base62 ≈ 238 bits). */
export function gerarChave(): { chave: string; prefixo: string } {
  const bytes = new Uint8Array(40);
  crypto.getRandomValues(bytes);
  let corpo = "";
  for (const b of bytes) corpo += ALFABETO[b % ALFABETO.length];
  const chave = PREFIXO_CHAVE + corpo;
  return { chave, prefixo: chave.slice(0, PREFIXO_CHAVE.length + 6) };
}

/** SHA-256 em hexadecimal (o banco guarda só isto). */
export async function hashChave(chave: string): Promise<string> {
  const dig = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave));
  return [...new Uint8Array(dig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ─────────────────────────── validação de entrada ───────────────────────────

export const ehData = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/** Valor em reais: número ou texto pt-BR ("1.234,56"). Devolve null se inválido ou ≤ 0. */
export function lerValor(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
  let s = String(v ?? "").replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

export const textoCurto = (v: unknown, max = 200): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};

/** Limite de paginação seguro (1..200). */
export const limite = (v: unknown, padrao = 50) => Math.min(200, Math.max(1, Math.floor(Number(v) || padrao)));
export const deslocamento = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));

/** Texto de busca sem os caracteres que quebram filtros do PostgREST (vírgula, parênteses, %, *). */
export const buscaSegura = (v: unknown): string | null => {
  const s = String(v ?? "").replace(/[%,()*\\"]/g, " ").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, 100) : null;
};

export type ErroValidacao = { ok: false; erro: string };

export function validarNovoLancamento(b: Record<string, unknown>, hoje: string):
  | { ok: true; dados: Record<string, unknown> }
  | ErroValidacao {
  const tipo = b.tipo;
  if (tipo !== "receita" && tipo !== "despesa") return { ok: false, erro: "tipo deve ser 'receita' ou 'despesa'" };
  const descricao = textoCurto(b.descricao, 300);
  if (!descricao) return { ok: false, erro: "descricao é obrigatória" };
  const valor = lerValor(b.valor);
  if (valor === null) return { ok: false, erro: "valor deve ser maior que zero" };
  const vencimento = b.vencimento ?? hoje;
  if (!ehData(vencimento)) return { ok: false, erro: "vencimento deve ser AAAA-MM-DD" };
  const pago = b.pago === true;
  const dataPagamento = pago ? (b.data_pagamento ?? hoje) : null;
  if (pago && !ehData(dataPagamento)) return { ok: false, erro: "data_pagamento deve ser AAAA-MM-DD" };
  if (pago && (dataPagamento as string) > hoje) return { ok: false, erro: "data_pagamento não pode ser futura" };
  return {
    ok: true,
    dados: {
      tipo,
      descricao,
      valor,
      data_vencimento: vencimento,
      competencia: vencimento,
      status: pago ? (tipo === "receita" ? "recebido" : "pago") : "pendente",
      data_pagamento: dataPagamento,
      categoria: textoCurto(b.categoria, 120),
      cliente_nome: textoCurto(b.cliente_nome, 200),
      observacoes: textoCurto(b.observacoes, 1000),
      origem: "manual",
    },
  };
}

/** Situação final ao dar baixa (receita → recebido; despesa → pago). */
export const statusDeBaixa = (tipo: unknown) => (tipo === "receita" ? "recebido" : "pago");
/** Só lançamento em aberto pode receber baixa. */
export const podeDarBaixa = (status: unknown) => !["recebido", "pago", "cancelado"].includes(String(status));

/** Repasse/reembolso de cliente: não é despesa do escritório (mesma regra das telas). */
export function ehRepasse(l: { tipo?: string | null; reembolsavel?: boolean | null; subtipo_despesa?: string | null; categoria?: string | null }) {
  const cat = String(l.categoria ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return l.reembolsavel === true || l.subtipo_despesa === "reembolsavel_cliente" || /reembols|repasse (a|ao|de|do|para)( o)? cliente/.test(cat);
}

export type LinhaResumo = {
  tipo: string; valor: number | string; status: string | null; data_vencimento: string | null; data_pagamento: string | null;
  reembolsavel?: boolean | null; subtipo_despesa?: string | null; categoria?: string | null;
};

/** Totais do período (somados em centavos). Recebido/pago pela data de pagamento; a receber/vencido pelo vencimento. */
export function resumir(linhas: LinhaResumo[], inicio: string, fim: string, hoje: string) {
  const dentro = (d: string | null) => !!d && d.slice(0, 10) >= inicio && d.slice(0, 10) <= fim;
  const pago = (s: string | null, dp: string | null) => (s === "recebido" || s === "pago" || !!dp) && s !== "cancelado";
  let recebido = 0, despesas = 0, repasses = 0, aReceber = 0, vencido = 0;
  for (const l of linhas) {
    if (l.status === "cancelado") continue;
    const c = Math.round(Math.abs(Number(l.valor) || 0) * 100);
    const quitado = pago(l.status, l.data_pagamento);
    const dataPg = (l.data_pagamento || l.data_vencimento) ?? null;
    if (l.tipo === "receita") {
      if (quitado) { if (dentro(dataPg) && !ehRepasse(l)) recebido += c; }
      else if (dentro(l.data_vencimento)) {
        if ((l.data_vencimento ?? "").slice(0, 10) < hoje) vencido += c; else aReceber += c;
      }
    } else if (l.tipo === "despesa" && quitado && dentro(dataPg)) {
      if (ehRepasse(l)) repasses += c; else despesas += c;
    }
  }
  const r = (n: number) => n / 100;
  return {
    inicio, fim,
    recebido: r(recebido), despesas_pagas: r(despesas), repasses_a_clientes: r(repasses),
    resultado: r(recebido - despesas), a_receber: r(aReceber), vencido_no_periodo: r(vencido),
    observacao: "Recebido e despesas pela data de pagamento; a receber e vencido pelo vencimento. Repasses a clientes não contam como despesa.",
  };
}
