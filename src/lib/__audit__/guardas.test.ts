/**
 * GUARDAS DE REGRESSÃO (varredura do repositório, sem dependências novas).
 *
 * Falha quando alguém reintroduz as classes de bug já corrigidas no Financeiro:
 *   UTC_HOJE            `new Date().toISOString().slice(0,10)` usado como "hoje" (vira amanhã após 21h em Fortaleza)
 *   COPIA_LOCAL_LIB     cópia local de mapAsaasStatus/normalizeStatus/buildUnifiedTransacoes/dedupe*
 *   CONSULTA_DIRETA     tela consultando fin_view_unificada / asaas_charges direto (em vez de useUnifiedTransacoes)
 *   LIMIT_SEM_PAGINACAO .limit(>=1000) em lista (o PostgREST corta em 1000 em silêncio) sem .range()
 *   STATUS_ASAAS_CRU    status === "OVERDUE"/"RECEIVED"... fora da lib (usar classificarCobrancaAsaas / ASAAS_PAGOS)
 *   ATRASO_COM_HORA     parseISO(venc) < new Date()/today com hora do dia (vence hoje vira "atrasado")
 *
 * Como funciona: cada regra conta ocorrências POR ARQUIVO. ALLOWLIST registra as ocorrências que já existiam
 * (flag "LEGACY" = bug real a corrigir; "ACEITO" = uso legítimo, com motivo). Ocorrência nova, ou em arquivo
 * fora da lista, ou acima da contagem registrada, FALHA o teste. Ao corrigir um legado, reduza/remova a entrada.
 *
 * Para listar o estado atual:  AUDIT_DUMP=1 npx vitest run src/lib/__audit__/guardas.test.ts
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const ROOTS = ["src/pages/financeiro", "src/components/financeiro", "src/lib", "src/hooks"];

type RuleId =
  | "UTC_HOJE"
  | "COPIA_LOCAL_LIB"
  | "CONSULTA_DIRETA"
  | "LIMIT_SEM_PAGINACAO"
  | "STATUS_ASAAS_CRU"
  | "ATRASO_COM_HORA";

type Entry = { count: number; flag: "LEGACY" | "ACEITO"; why: string };
type Allow = Partial<Record<RuleId, Record<string, Entry>>>;

// ───────────────────────────── ALLOWLIST ─────────────────────────────
const L = (count: number, why: string): Entry => ({ count, flag: "LEGACY", why });
const A = (count: number, why: string): Entry => ({ count, flag: "ACEITO", why });

const ALLOWLIST: Allow = {
  UTC_HOJE: {
    "src/pages/financeiro/AuditoriaAdvbox.tsx": A(1, "só nome de arquivo CSV"),
    "src/pages/financeiro/CobrancasAsaas.tsx": L(3, "BUG: data padrão da baixa manual (129/792) e fallback payment_date (1131) em UTC; após 21h Fortaleza vira amanhã e a edge rejeita 'data futura'"),
    "src/pages/financeiro/ImportarFinanceiro.tsx": A(1, "rótulo textual do período importado"),
    "src/pages/financeiro/Inadimplencia.tsx": A(3, "só nomes de arquivo PDF/XLSX/CSV"),
    "src/pages/financeiro/PrecatoriosRpv.tsx": L(4, "BUG em 319 (data_pagamento ao marcar recebido, UTC); 343/358/371 são só nomes de arquivo"),
    "src/components/financeiro/EditarLancamentoDialog.tsx": L(1, "BUG: payment_date padrão em UTC"),
    "src/components/financeiro/NovoLancamentoDialog.tsx": L(1, "BUG: data de pagamento padrão da despesa em UTC"),
    "src/components/financeiro/PrecatoriosSheetPanel.tsx": A(2, "só nomes de arquivo XLSX/CSV"),
    "src/components/financeiro/painel/InadimplenciaTab.tsx": L(1, "BUG: todayStr() em UTC alimenta isOverdue (atraso errado após 21h)"),
    "src/components/financeiro/painel/NovoLancamentoAdvboxDialog.tsx": L(1, "BUG: todayISO() em UTC como data padrão"),
    "src/components/financeiro/painel/consolidarLancamentos.ts": L(1, "BUG: computeRange usa new Date() em UTC (mês_atual/últimos_30 erram no último dia do mês após 21h)"),
    "src/lib/advboxRegistrationReport.ts": A(2, "Date em T12:00:00Z manipulada com setUTC*: correto"),
    "src/lib/atasCriar.ts": L(1, "BUG menor (fora do financeiro): data da reunião padrão em UTC"),
    "src/lib/djen-prazo.ts": A(6, "Dates locais construídas de ISO (meia-noite local); correto em UTC-3, frágil fora do Brasil"),
    "src/lib/inssJudicial.ts": A(2, "somarDias parte de ISO às 12:00 local; correto em UTC-3"),
    "src/lib/mcp/schemas.ts": A(1, "validação de calendário em T00:00:00Z: correto"),
    "src/hooks/useAutomacaoDashboard.ts": A(1, "hoje às 00:00 local; em UTC-3 a data ISO coincide"),
    "src/hooks/useHomeOffice.ts": L(1, "BUG menor (fora do financeiro): 'hoje' em UTC"),
    "src/hooks/useParceiros.ts": L(1, "BUG: data_pagamento do repasse em UTC"),
  },
  COPIA_LOCAL_LIB: {
    "src/pages/financeiro/Lancamentos.tsx": A(1, "normalizeStatus local tem semântica própria (pago/recebido por tipo); renomear para evitar confusão"),
    "src/pages/financeiro/PainelAdvbox.tsx": L(1, "BUG de consistência: dedupePainelAdvboxRows é uma 2ª regra de dedupe (score/ext) diferente da lib"),
    "src/pages/financeiro/RelatorioGerencial.tsx": L(1, "BUG de consistência: dedupe local (chave composta própria) diverge de dedupeCrossSource/dedupeFinRows"),
    "src/lib/faturamentoPeriodos.ts": L(1, "dedupeFinRows é 3ª implementação de dedupe (Faturamento/DRE); unificar com unified-transacoes"),
    "src/hooks/useMessaging.tsx": A(1, "dedupe de mensagens WhatsApp, nada a ver com financeiro"),
  },
  CONSULTA_DIRETA: {
    "src/pages/financeiro/FinanceiroLegado.tsx": L(2, "BUG: KPIs a partir de asaas_charges cru com .limit(1000) e status cru, fora da fonte única"),
    "src/pages/financeiro/FluxoCaixa.tsx": L(1, "BUG: fluxo/inadimplência de asaas_charges cru (.limit(1000)), fora da fonte única"),
    "src/pages/financeiro/Inadimplencia.tsx": A(1, "lookup de contato por asaas_id em lotes de 200 (já paginado)"),
    "src/pages/financeiro/notas-fiscais/EmitirDialog.tsx": A(1, "busca de cobrança para emitir nota (limit 40; saiu de NotasFiscais.tsx no redesenho)"),
    "src/pages/financeiro/notas-fiscais/DetalheNota.tsx": A(1, "lookup pontual da cobrança vinculada à nota (vencimento/valor/situação), por asaas_id; não entra em total"),
    "src/pages/financeiro/PainelAdvbox.tsx": A(1, "busca pontual da URL do boleto"),
    "src/components/financeiro/painel/InadimplenciaTab.tsx": L(1, "BUG: lista de cobranças abertas própria com .limit(5000) (cai em 1000); migrar para useUnifiedTransacoes"),
    "src/lib/faturamentoCliente.ts": A(1, "DRE por cliente: lê a view paginada por range; coberto por consistenciaTelas.test.ts"),
    "src/lib/mcp/tools/list-charges.ts": A(1, "ferramenta MCP somente leitura, escopo do chamador (RLS)"),
    "src/lib/mcp/tools/request-financial-operation.ts": A(1, "MCP: snapshot da cobrança para solicitação imutável"),
    "src/hooks/useAsaasCharge.ts": A(1, "detalhe de UMA cobrança por asaas_id"),
    "src/hooks/useCustomerNameMaps.ts": A(1, "mapa de nomes, paginado por fetchAllPaginated"),
    "src/hooks/useFinanceiroLocal.ts": L(1, "BUG: useFinLancamentos lê fin_view_unificada com .limit(5000) (cai em 1000); usar paginação do useUnifiedTransacoes"),
    "src/hooks/useLancamentoActions.ts": A(1, "ação de exclusão do cache local da cobrança (escrita, não leitura de tela)"),
    "src/hooks/usePainelAdvboxData.ts": L(2, "BUG: Painel ADVBox lê view + asaas_charges com .limit(5000) (cai em 1000); fonte duplicada"),
  },
  LIMIT_SEM_PAGINACAO: {
    "src/pages/financeiro/ContratosFinanceiro.tsx": L(1, "BUG: lista de nomes de clientes cortada em 1000 silenciosamente"),
    "src/pages/financeiro/FinanceiroLegado.tsx": L(1, "BUG: cobranças (KPIs) cortadas em 1000"),
    "src/pages/financeiro/FluxoCaixa.tsx": L(1, "BUG: cobranças do fluxo cortadas em 1000"),
    "src/pages/financeiro/NotasFiscais.tsx": L(1, "notas fiscais: lista cortada em 1000 (poucas hoje; paginar)"),
    "src/components/financeiro/FinanceiroFiltrosAvancados.tsx": L(2, "BUG menor: dropdown de clientes (2804 no ADVBox) e processos cortado em 1000"),
    "src/components/financeiro/InconsistenciasFinanceiras.tsx": A(1, "view de cobranças problemáticas: top 1000 mais recentes (aviso de truncamento recomendado)"),
    "src/components/financeiro/painel/InadimplenciaTab.tsx": L(1, "BUG: inadimplentes cortados em 1000 (somas/ranking errados)"),
    "src/hooks/useFinanceiroLocal.ts": L(1, "BUG: lançamentos cortados em 1000"),
    "src/hooks/usePainelAdvboxData.ts": L(2, "BUG: lançamentos/cobranças do Painel cortados em 1000"),
  },
  STATUS_ASAAS_CRU: {
    "src/pages/financeiro/CobrancasAsaas.tsx": L(7, "checagens cruas RECEIVED/CONFIRMED (canReceive 638 omite DUNNING_RECEIVED); usar ASAAS_PAGOS"),
    "src/pages/financeiro/FinanceiroLegado.tsx": L(7, "BUG: KPIs com status cru (OVERDUE/PENDING) sem classificar por data; PENDING vencido conta como 'a vencer'"),
    "src/pages/financeiro/FluxoCaixa.tsx": L(6, "BUG: status cru + comparação com hora; usar classificarCobrancaAsaas"),
    "src/components/financeiro/CarnePendenteDialog.tsx": A(3, "rótulo/badge visual do status do Asaas na lista do carnê"),
    "src/components/financeiro/ParcelasCobrancaDialog.tsx": L(1, "lista paralela de PAGAS; trocar por ASAAS_PAGOS"),
    "src/components/financeiro/PaymentsTab.tsx": A(1, "status de TRANSFERÊNCIA (PENDING/BANK_PROCESSING), não de cobrança"),
    "src/components/financeiro/painel/InadimplenciaTab.tsx": L(2, "isOverdue/ordenação com status cru; usar classificarCobrancaAsaas"),
    "src/lib/asaas-parcela.ts": L(1, "STATUS_PAGO é lista paralela sem DUNNING_RECEIVED; derivar de ASAAS_PAGOS"),
    "src/lib/mcp/tools/request-financial-operation.ts": L(1, "lista de status finais inline (inclui só 3 pagos; sem DUNNING_RECEIVED/CANCELED)"),
  },
  ATRASO_COM_HORA: {
    "src/pages/financeiro/FluxoCaixa.tsx": L(6, "BUG: today/hoje = new Date() com hora; vencendo HOJE vira 'atrasada' (110/113) e some de 'próximos 30 dias' (161-165) e 'vence em 7d' (140)"),
    "src/lib/finKpis.ts": L(1, "BUG: today = new Date() com hora; receita que vence hoje entra como inadimplente"),
  },
};

// ───────────────────────────── varredura ─────────────────────────────
type Hit = { line: number; text: string };

/** Troca comentários por espaços (mantém posições/linhas). Strings são preservadas. */
export function stripComments(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  let str: string | null = null;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (str) {
      out += c;
      if (c === "\\" && i + 1 < n) { out += src[i + 1]; i += 2; continue; }
      if (c === str) str = null;
      else if (c === "\n" && str !== "`") str = null; // aspas simples/duplas não atravessam linhas
      i++;
      continue;
    }
    if (c === "/" && d === "/") {
      while (i < n && src[i] !== "\n") { out += " "; i++; }
      continue;
    }
    if (c === "/" && d === "*") {
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) { out += src[i] === "\n" ? "\n" : " "; i++; }
      if (i < n) { out += "  "; i += 2; }
      continue;
    }
    if (c === '"' || c === "'" || c === "`") str = c;
    out += c;
    i++;
  }
  return out;
}

function lineOf(text: string, idx: number) {
  let l = 1;
  for (let i = 0; i < idx; i++) if (text.charCodeAt(i) === 10) l++;
  return l;
}
const lineText = (text: string, line: number) => text.split("\n")[line - 1] ?? "";

function matchAll(text: string, re: RegExp): { idx: number; m: RegExpExecArray }[] {
  const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  const res: { idx: number; m: RegExpExecArray }[] = [];
  let m: RegExpExecArray | null;
  while ((m = r.exec(text))) {
    res.push({ idx: m.index, m });
    if (m[0].length === 0) r.lastIndex++;
  }
  return res;
}

const SAFE_TODAY_DEF = /startOfDay|setHours\(\s*0|toLocaleDateString|Fortaleza|T00:00|hojeFortaleza|todayStr|hojeISO/;

/** Regras: recebem o arquivo (relativo) e o texto já sem comentários; devolvem as ocorrências. */
const RULES: Record<RuleId, (file: string, text: string) => Hit[]> = {
  UTC_HOJE(_file, text) {
    const re = /toISOString\(\)\s*\.\s*(?:slice\(\s*0\s*,\s*10\s*\)|substring\(\s*0\s*,\s*10\s*\)|split\(\s*["']T["']\s*\)\s*\[\s*0\s*\])/g;
    const hits: Hit[] = [];
    for (const { idx } of matchAll(text, re)) {
      const line = lineOf(text, idx);
      const lt = lineText(text, line);
      if (/Date\.UTC\(/.test(lt)) continue; // Date construída em UTC: slice é correto
      hits.push({ line, text: lt.trim() });
    }
    return hits;
  },

  COPIA_LOCAL_LIB(file, text) {
    if (file === "src/lib/unified-transacoes.ts") return [];
    const re = /\b(?:function|const|let)\s+(mapAsaasStatus|normalizeStatus|buildUnifiedTransacoes|dedupe\w*|dedup\w*)\b/g;
    return matchAll(text, re).map(({ idx }) => {
      const line = lineOf(text, idx);
      return { line, text: lineText(text, line).trim() };
    });
  },

  CONSULTA_DIRETA(_file, text) {
    const re = /\.from\(\s*["'`](?:fin_view_unificada|asaas_charges)["'`]/g;
    return matchAll(text, re).map(({ idx }) => {
      const line = lineOf(text, idx);
      return { line, text: lineText(text, line).trim() };
    });
  },

  LIMIT_SEM_PAGINACAO(_file, text) {
    const re = /\.limit\(\s*(\d+)\s*\)/g;
    const lines = text.split("\n");
    const hits: Hit[] = [];
    for (const { idx, m } of matchAll(text, re)) {
      if (Number(m[1]) < 1000) continue;
      const line = lineOf(text, idx);
      const around = lines.slice(Math.max(0, line - 11), line + 10).join("\n");
      if (/\.range\(/.test(around)) continue; // paginação por range na vizinhança
      hits.push({ line, text: lines[line - 1].trim() });
    }
    return hits;
  },

  STATUS_ASAAS_CRU(file, text) {
    if (file === "src/lib/inadimplencia.ts") return []; // casa de ASAAS_PAGOS / classificarCobrancaAsaas
    const a = /\bstatus\s*(?:===|!==|==|!=)\s*["'`](?:OVERDUE|RECEIVED|RECEIVED_IN_CASH|CONFIRMED|PENDING)["'`]/g;
    const b = /\[\s*["'`]RECEIVED["'`]\s*,\s*["'`]CONFIRMED["'`]/g;
    return [...matchAll(text, a), ...matchAll(text, b)].map(({ idx }) => {
      const line = lineOf(text, idx);
      return { line, text: lineText(text, line).trim() };
    });
  },

  ATRASO_COM_HORA(_file, text) {
    const hits: Hit[] = [];
    const lines = text.split("\n");
    // (a) parseISO(x) <|> new Date()/today/hoje/now — seguro só se a variável foi truncada para 00:00
    const a = /parseISO\((?:[^()]|\([^()]*\))*\)\s*(?:<=?|>=?)\s*(new Date\(\)|today|hoje|now)\b(?!\s*[.(])/g;
    for (const { idx, m } of matchAll(text, a)) {
      const line = lineOf(text, idx);
      const rhs = m[1];
      if (rhs !== "new Date()") {
        let def = "";
        for (let i = line - 1; i >= 0; i--) {
          if (new RegExp(`\\b(?:const|let)\\s+${rhs}\\b\\s*=`).test(lines[i])) { def = lines[i] + " " + (lines[i + 1] ?? ""); break; }
        }
        if (!def || SAFE_TODAY_DEF.test(def)) continue; // sem definição local (parâmetro) ou truncada: ok
      }
      hits.push({ line, text: lines[line - 1].trim() });
    }
    // (b) d >= new Date() / d <= new Date() (sem `=>`), comparando data-only com "agora"
    const b = /(?<![=\-])[<>]=?\s*new Date\(\)(?!\s*[.(])/g;
    for (const { idx } of matchAll(text, b)) {
      const line = lineOf(text, idx);
      hits.push({ line, text: lines[line - 1].trim() });
    }
    // (c) isBefore/isAfter(parseISO(x), new Date()/today)
    const c = /\bis(?:Before|After)\(\s*parseISO\((?:[^()]|\([^()]*\))*\)\s*,\s*new Date\(\)\s*\)/g;
    for (const { idx } of matchAll(text, c)) {
      const line = lineOf(text, idx);
      hits.push({ line, text: lines[line - 1].trim() });
    }
    return hits;
  },
};

function walk(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "__tests__" || e.name === "__audit__" || e.name === "node_modules") continue;
      walk(p, acc);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.(test|spec)\.(ts|tsx)$/.test(e.name) && !e.name.endsWith(".d.ts")) {
      acc.push(p);
    }
  }
  return acc;
}

function scanRepo() {
  const result: Record<RuleId, Record<string, Hit[]>> = {
    UTC_HOJE: {}, COPIA_LOCAL_LIB: {}, CONSULTA_DIRETA: {}, LIMIT_SEM_PAGINACAO: {}, STATUS_ASAAS_CRU: {}, ATRASO_COM_HORA: {},
  };
  const files = ROOTS.flatMap((r) => walk(path.join(REPO, r)));
  for (const abs of files) {
    const rel = path.relative(REPO, abs).split(path.sep).join("/");
    const text = stripComments(fs.readFileSync(abs, "utf8"));
    for (const id of Object.keys(RULES) as RuleId[]) {
      const hits = RULES[id](rel, text);
      if (hits.length) result[id][rel] = hits;
    }
  }
  return { result, nFiles: files.length };
}

const DESCRICAO: Record<RuleId, string> = {
  UTC_HOJE: "use hojeFortaleza()/format(new Date(),'yyyy-MM-dd') (data local), nunca toISOString().slice(0,10) de um Date local",
  COPIA_LOCAL_LIB: "importe de src/lib/unified-transacoes.ts em vez de reimplementar status/dedupe",
  CONSULTA_DIRETA: "use useUnifiedTransacoes (fonte única) em vez de consultar a view/tabela direto",
  LIMIT_SEM_PAGINACAO: "PostgREST corta em 1000: pagine com .range() (ver fetchAllPaginated / supabase-paginate.ts)",
  STATUS_ASAAS_CRU: "use classificarCobrancaAsaas / ASAAS_PAGOS de src/lib/inadimplencia.ts",
  ATRASO_COM_HORA: "compare datas ISO (YYYY-MM-DD) com hoje em Fortaleza, ou trunque com startOfDay; vence hoje NÃO é atrasado",
};

// ───────────────────────────── testes ─────────────────────────────
describe("guardas de regressão do Financeiro (varredura do repositório)", () => {
  const t0 = Date.now();
  const { result, nFiles } = scanRepo();

  it("varre arquivos suficientes (a varredura não está vazia) e é rápida", () => {
    expect(nFiles).toBeGreaterThan(50);
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  if (process.env.AUDIT_DUMP) {
    it("DUMP", () => {
      const out: Record<string, unknown> = {};
      for (const id of Object.keys(result) as RuleId[]) {
        out[id] = Object.fromEntries(Object.entries(result[id]).map(([f, h]) => [f, h.map((x) => `${x.line}: ${x.text.slice(0, 110)}`)]));
      }
      // eslint-disable-next-line no-console
      console.log("AUDIT_DUMP " + JSON.stringify(out, null, 1));
    });
  }

  for (const id of Object.keys(RULES) as RuleId[]) {
    it(`${id}: nenhuma ocorrência NOVA além da ALLOWLIST`, () => {
      const allow = ALLOWLIST[id] ?? {};
      const novas: string[] = [];
      for (const [file, hits] of Object.entries(result[id])) {
        const ok = allow[file]?.count ?? 0;
        if (hits.length > ok) {
          const extra = hits.slice(ok).map((h) => `    ${file}:${h.line}  ${h.text.slice(0, 120)}`);
          novas.push(...extra);
        }
      }
      expect(
        novas,
        `Ocorrência(s) nova(s) de ${id}. ${DESCRICAO[id]}\n${novas.join("\n")}\n(se for legítima, registre em ALLOWLIST.${id} com motivo)`,
      ).toEqual([]);
    });

    it(`${id}: ALLOWLIST bem formada (motivo + flag)`, () => {
      for (const [file, e] of Object.entries(ALLOWLIST[id] ?? {})) {
        expect(["LEGACY", "ACEITO"], `${id} ${file}`).toContain(e.flag);
        expect(e.why.length, `${id} ${file}: motivo obrigatório`).toBeGreaterThan(5);
        expect(e.count, `${id} ${file}`).toBeGreaterThan(0);
      }
    });
  }

  it("ALLOWLIST não guarda arquivos inexistentes", () => {
    for (const id of Object.keys(ALLOWLIST) as RuleId[]) {
      for (const file of Object.keys(ALLOWLIST[id] ?? {})) {
        expect(fs.existsSync(path.join(REPO, file)), `${id}: ${file} não existe mais — remova da ALLOWLIST`).toBe(true);
      }
    }
  });
});

// Auto-teste: garante que as regras realmente "mordem" (evita guarda que nunca falha).
describe("guardas: as regras detectam o padrão ruim e aceitam o bom", () => {
  const run = (id: RuleId, src: string, file = "src/pages/financeiro/X.tsx") => RULES[id](file, stripComments(src)).length;

  it("UTC_HOJE", () => {
    expect(run("UTC_HOJE", `const h = new Date().toISOString().slice(0, 10);`)).toBe(1);
    expect(run("UTC_HOJE", `const h = new Date().toISOString().split("T")[0];`)).toBe(1);
    expect(run("UTC_HOJE", `const i = new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);`)).toBe(0);
    expect(run("UTC_HOJE", `// new Date().toISOString().slice(0, 10)`)).toBe(0);
  });
  it("COPIA_LOCAL_LIB", () => {
    expect(run("COPIA_LOCAL_LIB", `function mapAsaasStatus(s) {}`)).toBe(1);
    expect(run("COPIA_LOCAL_LIB", `const dedupeRows = (r) => r;`)).toBe(1);
    expect(run("COPIA_LOCAL_LIB", `export function mapAsaasStatus() {}`, "src/lib/unified-transacoes.ts")).toBe(0);
  });
  it("CONSULTA_DIRETA", () => {
    expect(run("CONSULTA_DIRETA", `supabase.from("fin_view_unificada").select("*")`)).toBe(1);
    expect(run("CONSULTA_DIRETA", `(supabase as any)\n  .from('asaas_charges')`)).toBe(1);
    expect(run("CONSULTA_DIRETA", `supabase.from("fin_lancamentos")`)).toBe(0);
  });
  it("LIMIT_SEM_PAGINACAO", () => {
    expect(run("LIMIT_SEM_PAGINACAO", `q.select("*").limit(5000)`)).toBe(1);
    expect(run("LIMIT_SEM_PAGINACAO", `q.select("*").limit(50)`)).toBe(0);
    expect(run("LIMIT_SEM_PAGINACAO", `q.select("*").range(0, 999)\n.limit(5000)`)).toBe(0);
  });
  it("STATUS_ASAAS_CRU", () => {
    expect(run("STATUS_ASAAS_CRU", `if (c.status === "OVERDUE") {}`)).toBe(1);
    expect(run("STATUS_ASAAS_CRU", `const P = new Set(["RECEIVED", "CONFIRMED"]);`)).toBe(1);
    expect(run("STATUS_ASAAS_CRU", `if (c.status === "pendente") {}`)).toBe(0);
    expect(run("STATUS_ASAAS_CRU", `const P = ["RECEIVED","CONFIRMED"]`, "src/lib/inadimplencia.ts")).toBe(0);
  });
  it("ATRASO_COM_HORA", () => {
    expect(run("ATRASO_COM_HORA", `const today = new Date();\nif (parseISO(d) < today) {}`)).toBe(1);
    expect(run("ATRASO_COM_HORA", `const today = startOfDay(new Date());\nif (parseISO(d) < today) {}`)).toBe(0);
    expect(run("ATRASO_COM_HORA", `const today = new Date(); today.setHours(0,0,0,0);\nif (parseISO(d) < today) {}`)).toBe(0);
    expect(run("ATRASO_COM_HORA", `return d >= new Date() && d <= x;`)).toBe(1);
    expect(run("ATRASO_COM_HORA", `const f = () => new Date();`)).toBe(0);
    expect(run("ATRASO_COM_HORA", `if (parseISO(d) < new Date()) {}`)).toBe(1);
  });
});
