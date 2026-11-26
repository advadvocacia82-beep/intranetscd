import { CASA_SSOT, ehFinanceiro, hitsOf, matchAll, lineOf, type Rule, type SrcFile, type Hit } from "./guardas2.scan";

const FIN_DIRS = /^src\/(pages\/financeiro|components\/financeiro)\//;

/** Heurística "leitura": .from(X) cuja cadeia chega a .select( antes de qualquer escrita (insert/update/delete/upsert). */
function leituras(f: SrcFile, tabela: RegExp): Hit[] {
  const out: Hit[] = [];
  for (const { idx, m } of matchAll(f.text, new RegExp(`\\.from\\(\\s*["'\`]${tabela.source}["'\`]\\s*\\)`))) {
    const cauda = f.text.slice(idx + m[0].length, idx + m[0].length + 400);
    const sel = cauda.search(/\.select\(/);
    const esc = cauda.search(/\.(insert|update|delete|upsert)\(/);
    if (sel >= 0 && (esc < 0 || sel < esc)) { const line = lineOf(f.text, idx); out.push({ line, text: f.text.split("\n")[line - 1].trim() }); }
  }
  return out;
}

export const RULES2: Rule[] = [
  {
    id: "LEITURA_DIRETA_FIN",
    descricao: "tela/hook lendo fin_view_unificada, asaas_charges ou fin_lancamentos direto — em QUALQUER pasta de src (a guarda 1 só olha 4 pastas e só 2 tabelas). Use useUnifiedTransacoes (fonte única).",
    scope: (f) => !/^src\/lib\/mcp\//.test(f.rel),
    find: (f) => [...hitsOf(f, /\.from\(\s*["'`](?:fin_view_unificada|asaas_charges)["'`]/), ...leituras(f, /fin_lancamentos/),
      // indireções que a regex literal não vê: nome de tabela em const/template e REST direto
      ...hitsOf(f, /\.from\(\s*`[^`]*(?:fin_view|asaas_charges|fin_lancamentos)[^`]*`/), ...hitsOf(f, /\/rest\/v1\/(?:fin_view_unificada|asaas_charges|fin_lancamentos)/),
      ...hitsOf(f, /\.from\(\s*(?:TABELA|TABLE|tabela|table|view|VIEW)\w*\s*(?:as any)?\s*\)/).filter(() => /fin_view_unificada|asaas_charges|fin_lancamentos/.test(f.text))],
  },
  {
    id: "SOMA_PROPRIA",
    descricao: "arquivo financeiro somando `.valor` com reduce próprio (total calculado fora de computeKpisFromGroups/resumirPeriodo/computeDRE). Divergirá dos outros menus no primeiro filtro diferente.",
    scope: (f) => ehFinanceiro(f) && !CASA_SSOT.test(f.rel),
    find: (f) => hitsOf(f, /\.reduce\([^;]{0,120}?\.(?:valor|value)\b/),
  },
  {
    id: "STATUS_INTERNO_LITERAL",
    descricao: "status interno ('recebido'/'pago'/'pendente'/'atrasado'/'cancelado') comparado como literal em arquivo financeiro: a lista de quem é pago/aberto/cancelado fica duplicada. Use os grupos de computeGroups / normalizeStatus / isInadimplente.",
    scope: (f) => ehFinanceiro(f) && !CASA_SSOT.test(f.rel),
    find: (f) => [
      ...hitsOf(f, /\bstatus\s*(?:===|!==|==|!=)\s*["'`](?:recebido|pago|pendente|atrasado|cancelado|estornado|vencido)["'`]/),
      ...hitsOf(f, /\[\s*["'`](?:pago|recebido)["'`]\s*,\s*["'`](?:recebido|pago)["'`]/),
    ],
  },
  {
    id: "HOJE_NEW_DATE",
    descricao: "'hoje'/'mês atual' tirado de new Date() em arquivo financeiro (fuso do navegador, não Fortaleza). Use hojeFortaleza() (+ parseISO) como rangeFor() faz.",
    scope: (f) => ehFinanceiro(f) && !CASA_SSOT.test(f.rel),
    find: (f) => [
      ...hitsOf(f, /\bformat\(\s*new Date\(\)\s*,\s*["'`]yyyy-MM-dd["'`]/),
      ...hitsOf(f, /\b(?:startOfMonth|endOfMonth|startOfYear|endOfYear|subMonths|addMonths|subDays|addDays|startOfDay)\(\s*new Date\(\)/),
      ...hitsOf(f, /new Date\(\)\.(?:getFullYear|getMonth|getDate|getDay)\(\)/),
      ...hitsOf(f, /new Date\(\)\.toLocale(?:Date|Time)?String\(\s*["'`]pt-BR["'`]\s*\)/),
      ...hitsOf(f, /new Date\(\s*new Date\(\)\.getFullYear\(\)/),
    ],
  },
  {
    id: "FORTALEZA_IMPL",
    descricao: "mais uma implementação de 'hoje em Fortaleza' (Intl.DateTimeFormat(...America/Fortaleza)). Já existem várias; importe de src/lib/inadimplencia.ts.",
    scope: () => true,
    find: (f) => hitsOf(f, /Intl\.DateTimeFormat\(\s*["'`][\w-]+["'`]\s*,\s*\{\s*timeZone:\s*["'`]America\/Fortaleza["'`]/),
  },
  {
    id: "TELA_FIN_SEM_FONTE_UNICA",
    descricao: "página do financeiro que mostra R$ e lê dados financeiros mas NÃO importa a fonte única (useUnifiedTransacoes / lib de faturamento / inadimplência): conta própria.",
    scope: (f) => /^src\/pages\/financeiro\/[A-Za-z]+\.tsx$/.test(f.rel) && /R\$|fmtBRL|BRL\(|formatCurrency|toLocaleString\(\s*["']pt-BR["']\s*,\s*\{\s*style:\s*["']currency/.test(f.text)
      && /\.from\(|useQuery\(/.test(f.text),
    find: (f) => /@\/hooks\/useUnifiedTransacoes|@\/lib\/unified-transacoes|@\/lib\/faturamento|@\/lib\/inadimplencia|@\/lib\/finKpis/.test(f.text) ? [] : [{ line: 1, text: "(arquivo inteiro)" }],
  },
];

/** Definições (cópias) de helpers de regra de negócio: cada nome deveria existir UMA vez. */
export const DEFS_NOMES = /\b(?:function|const|let)\s+(isPago|isCancel|isCancelado|isRecebido|normalizeClienteKey|extractParcela|hojeFortaleza|todayISO|mapAsaasStatus|normalizeStatus)\b/g;
export function definicoes(files: SrcFile[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const f of files) for (const { m } of matchAll(f.text, DEFS_NOMES)) (out[m[1]] ||= []).push(f.rel);
  return out;
}

/** Funções de borda financeiras: 'hoje' em UTC compara errado com vencimentos em Fortaleza. */
export const EDGE_FIN = /supabase\/functions\/(?:[^/]*(?:asaas|fin-|financ|mensalidade|inadimpl|cobranc|boleto|nfse|lancamento|advbox-financial|sync-advbox-financial|receb)[^/]*)\//i;
export const edgeHojeUtc = (f: SrcFile): Hit[] => hitsOf(f, /toISOString\(\)\s*\.\s*(?:slice\(\s*0\s*,\s*10\s*\)|substring\(\s*0\s*,\s*10\s*\)|split\(\s*["']T["']\s*\)\s*\[\s*0\s*\])/);
