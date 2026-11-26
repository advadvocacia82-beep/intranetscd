/** Varredura estática compartilhada pelo guardas2.test.ts (sem dependências novas). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

/** Troca comentários por espaços (mantém posições/linhas). Strings preservadas. */
export function stripComments(src: string): string {
  let out = ""; let i = 0; const n = src.length; let str: string | null = null;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (str) {
      out += c;
      if (c === "\\" && i + 1 < n) { out += src[i + 1]; i += 2; continue; }
      if (c === str) str = null; else if (c === "\n" && str !== "`") str = null;
      i++; continue;
    }
    if (c === "/" && d === "/") { while (i < n && src[i] !== "\n") { out += " "; i++; } continue; }
    if (c === "/" && d === "*") { while (i < n && !(src[i] === "*" && src[i + 1] === "/")) { out += src[i] === "\n" ? "\n" : " "; i++; } if (i < n) { out += "  "; i += 2; } continue; }
    if (c === '"' || c === "'" || c === "`") str = c;
    out += c; i++;
  }
  return out;
}

export function walk(dir: string, acc: string[] = [], skip: RegExp = /(^|\/)(node_modules|__tests__|__audit__|__gen__|integrations|test)(\/|$)/): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const rel = path.relative(REPO, p).split(path.sep).join("/");
    if (e.isDirectory()) { if (!skip.test(rel)) walk(p, acc, skip); }
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.(test|spec)\.(ts|tsx)$/.test(e.name) && !e.name.endsWith(".d.ts")) acc.push(p);
  }
  return acc;
}
export const rel = (abs: string) => path.relative(REPO, abs).split(path.sep).join("/");
export const read = (relPath: string) => fs.readFileSync(path.join(REPO, relPath), "utf8");

export function lineOf(text: string, idx: number) { let l = 1; for (let i = 0; i < idx; i++) if (text.charCodeAt(i) === 10) l++; return l; }
export function matchAll(text: string, re: RegExp): { idx: number; m: RegExpExecArray }[] {
  const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  const res: { idx: number; m: RegExpExecArray }[] = []; let m: RegExpExecArray | null;
  while ((m = r.exec(text))) { res.push({ idx: m.index, m }); if (m[0].length === 0) r.lastIndex++; }
  return res;
}
export type Hit = { line: number; text: string };

export interface SrcFile { rel: string; text: string }
let CACHE: SrcFile[] | null = null;
export function srcFiles(): SrcFile[] {
  if (!CACHE) CACHE = walk(path.join(REPO, "src")).map((abs) => ({ rel: rel(abs), text: stripComments(fs.readFileSync(abs, "utf8")) }));
  return CACHE;
}
let FN_CACHE: SrcFile[] | null = null;
export function edgeFunctionFiles(): SrcFile[] {
  if (!FN_CACHE) FN_CACHE = walk(path.join(REPO, "supabase/functions"), [], /(^|\/)(node_modules|_shared\/__tests__)(\/|$)/).map((abs) => ({ rel: rel(abs), text: stripComments(fs.readFileSync(abs, "utf8")) }));
  return FN_CACHE;
}

/** Arquivo "financeiro": mora nos diretórios do financeiro OU toca nas fontes de dados financeiras. */
const FIN_PATH = /^src\/(pages\/financeiro|components\/financeiro)\/|^src\/lib\/(fin|fatur|inadimpl|unified|parcelas|asaas)|^src\/hooks\/(useFin|useUnified|usePainel|useAsaas|useLancamento)/;
const FIN_TEXT = /fin_view_unificada|fin_lancamentos|asaas_charges|useUnifiedTransacoes|UnifiedTx\b/;
export const ehFinanceiro = (f: SrcFile) => FIN_PATH.test(f.rel) || FIN_TEXT.test(f.text);
/** Casa das regras (podem conter a lógica; não são "tela com conta própria"). */
export const CASA_SSOT = /^src\/lib\/(unified-transacoes|faturamento[A-Za-z]*|inadimplencia[A-Za-z]*|finKpis|parcelas|asaas-parcela)\.ts$/;

export type Rule = { id: string; descricao: string; scope: (f: SrcFile) => boolean; find: (f: SrcFile) => Hit[] };
export function aplicar(rules: Rule[], files: SrcFile[]): Record<string, Record<string, Hit[]>> {
  const out: Record<string, Record<string, Hit[]>> = {};
  for (const r of rules) out[r.id] = {};
  for (const f of files) for (const r of rules) {
    if (!r.scope(f)) continue;
    const hits = r.find(f);
    if (hits.length) out[r.id][f.rel] = hits;
  }
  return out;
}
export const hitsOf = (f: SrcFile, re: RegExp, skipLine?: (line: string) => boolean): Hit[] =>
  matchAll(f.text, re).map(({ idx }) => { const line = lineOf(f.text, idx); return { line, text: f.text.split("\n")[line - 1].trim() }; }).filter((h) => !skipLine?.(h.text));
