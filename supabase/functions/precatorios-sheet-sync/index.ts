// Sincroniza a planilha oficial de Precatórios / RPV / Alvarás (Google Drive)
// para a tabela precat_sheet_registros. Credenciais ficam apenas no servidor.
import * as XLSX from "npm:xlsx@0.18.5";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";
import { getGlobalDriveAccessToken, adminClient } from "../_shared/drive-global.ts";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DEFAULT_FILE_ID = Deno.env.get("PRECATORIOS_SHEET_FILE_ID") || "1AOsRA2mmPFN4eRlY5vvmiZt1oWBwfk0e";

type Categoria = "PRECATORIO" | "RPV" | "ALVARA";

const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

/** Descobre a categoria a partir do nome da aba. Abas fora do escopo retornam null. */
function categoriaDaAba(nome: string): Categoria | null {
  const n = norm(nome);
  if (n.includes("ALVARA")) return "ALVARA";
  if (n.startsWith("RPV") || n.includes(" RPV")) return "RPV";
  if (n.includes("PRECATORIO") || n.includes("PRECATORIA")) return "PRECATORIO";
  return null;
}

/** Localiza a linha de cabeçalho: primeira linha com 2+ células e um rótulo conhecido. */
function acharHeader(rows: any[][]): number {
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const cells = (rows[i] || []).map(norm).filter(Boolean);
    if (cells.length < 2) continue;
    const joined = cells.join(" | ");
    if (/PROCESSO|BENEFICIARIO|BENEFICIARIOS|CLIENTE|NOME/.test(joined)) return i;
  }
  return -1;
}

interface ColMap { [campo: string]: number }

function mapearColunas(header: any[]): ColMap {
  const map: ColMap = {};
  const set = (campo: string, idx: number) => { if (map[campo] === undefined) map[campo] = idx; };
  header.forEach((raw, idx) => {
    const h = norm(raw);
    if (!h) return;
    if (/PROCESSO/.test(h)) return set("numero_processo", idx);
    if (/^N\.?[º°O]?$/.test(h) || /^NUMERO$/.test(h)) return set("linha_num", idx);
    if (/BENEFICIARIO|BENEFICIARIOS/.test(h)) return set("beneficiario", idx);
    if (/CLIENTE|CLIENTES|^NOME|CREDOR|EXEQUENTE|AUTOR|REQUERENTE|TITULAR/.test(h)) return set("cliente", idx);
    if (/CPF/.test(h)) return set("cpf", idx);
    if (/ORG(A|AO)?\.?\s?JULGADOR|ORGAO/.test(h)) return set("orgao_julgador", idx);
    if (/TIPO DE BENEFICIO|BENEFICIO|^ACAO/.test(h)) return set("tipo_beneficio", idx);
    if (/DOCUMENTO|PROTOCOLO|^NB$|ALVARA N|OFICIO/.test(h)) return set("numero_documento", idx);
    if (/VENCIMENTO/.test(h)) return set("data_vencimento", idx);
    if (/DATA DE PAGAMENTO|PAGAMENTO|DATA DO DEPOSITO/.test(h)) return set("data_pagamento", idx);
    if (/BRUTO|VALOR TOTAL/.test(h)) return set("valor_bruto", idx);
    if (/HONORARIO/.test(h)) return set("honorarios", idx);
    if (/LIQUIDO/.test(h)) return set("valor_liquido", idx);
    if (/^VALOR/.test(h)) return set("valor_bruto", idx);
    if (/PIX/.test(h)) return set("chave_pix", idx);
    if (/BANC/.test(h)) return set("dados_bancarios", idx);
    if (/STATUS|SITUACAO/.test(h)) return set("situacao", idx);
    if (/OBSERVA|^OBS/.test(h)) return set("observacoes", idx);
    if (/COMARCA/.test(h)) return set("orgao_julgador", idx);
  });
  return map;
}

const txt = (row: any[], idx?: number) => {
  if (idx === undefined) return null;
  const v = row[idx];
  const s = v == null ? "" : String(v).replace(/\s+/g, " ").trim();
  return s || null;
};

const PROCESSO_RE = /\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/g;
const PROCESSO_SINGLE_RE = /\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/;

const processoKey = (v: unknown) => String(v ?? "").replace(/\D/g, "");

function processosDoTexto(v: unknown): string[] {
  const s = String(v ?? "");
  const out = new Set<string>();
  for (const m of s.matchAll(PROCESSO_RE)) {
    const key = processoKey(m[0]);
    if (key.length >= 20) out.add(key);
  }
  return [...out];
}

function processosDaLinha(row: any[], numeroProcesso: string | null): string[] {
  const out = new Set<string>();
  for (const key of processosDoTexto(numeroProcesso)) out.add(key);
  for (const cell of row) for (const key of processosDoTexto(cell)) out.add(key);
  return [...out];
}

function limparNomeCliente(v: string | null): string | null {
  if (!v) return null;
  let s = v.replace(/\s+/g, " ").trim();
  if (!s) return null;

  s = s.replace(/\s*-\s*(PAGO|RECEBEU|OK|TJMA|TRF\d?|JFMA)\s*$/i, "").trim();
  s = s.replace(/\s*-\s*\d{1,3}\s*ANOS?\s*$/i, "").trim();
  if (/\s+X\s+/i.test(s)) s = s.split(/\s+X\s+/i)[0].trim();

  const n = norm(s);
  if (!n || n.length < 3) return null;
  if (PROCESSO_SINGLE_RE.test(s)) return null;
  if (/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(s)) return null;
  if (/^\d/.test(s)) return null;
  if (/\b(PROPOSTA|ORCAMENTARIA|ORÇAMENTARIA|MOVIMENTACAO|MOVIMENTAÇÃO|EXPEDID[OA]|AGUARDANDO|CONCLUSO|INTIMAR|PRAZO|PROTOCOLO|BENEFICIARIOS?|PLANILHA)\b/.test(n)) return null;
  if (/^(CORD\.? PRECATORIO|COORD\.? PRECATORIO|TRF\d?|TJMA|JFMA|JC|INSS|ESTADO DO|MUNICIPIO DE|MUNICÍPIO DE)$/.test(n)) return null;
  if (/^CPF\b|^CNPJ\b/.test(n)) return null;
  if (s.length > 90 && /\d/.test(s)) return null;
  return s || null;
}

type ClientNameSource = "sheet" | "beneficiario" | "advbox_lawsuit" | "fin_lancamento" | "manual" | "unidentified";

interface ResolvedClientName {
  cliente: string | null;
  beneficiario: string | null;
  source: ClientNameSource;
}

function resolveClientName(
  row: any[],
  cols: ColMap,
  numeroProcesso: string | null,
  advboxNames: Map<string, string>,
  finNames: Map<string, string>,
): ResolvedClientName {
  const sheetCandidates: Array<{ value: string | null; source: ClientNameSource }> = [
    { value: txt(row, cols.cliente), source: "sheet" },
    { value: txt(row, cols.beneficiario), source: "beneficiario" },
    { value: txt(row, cols.orgao_julgador), source: "sheet" },
  ];

  let beneficiario = limparNomeCliente(txt(row, cols.beneficiario));
  for (const c of sheetCandidates) {
    const cleaned = limparNomeCliente(c.value);
    if (cleaned) {
      if (!beneficiario) beneficiario = cleaned;
      return { cliente: cleaned, beneficiario, source: c.source };
    }
  }

  for (const key of processosDaLinha(row, numeroProcesso)) {
    const fromAdvbox = limparNomeCliente(advboxNames.get(key) ?? null);
    if (fromAdvbox) return { cliente: fromAdvbox, beneficiario, source: "advbox_lawsuit" };
    const fromFin = limparNomeCliente(finNames.get(key) ?? null);
    if (fromFin) return { cliente: fromFin, beneficiario, source: "fin_lancamento" };
  }

  return { cliente: null, beneficiario, source: "unidentified" };
}

async function fetchAll(sb: any, table: string, columns: string) {
  const all: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(`Falha ao carregar ${table}: ${error.message}`);
    all.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return all;
}

async function carregarMapasDeClientes(sb: any) {
  const [lawsuits, lancamentos] = await Promise.all([
    fetchAll(sb, "advbox_lawsuits", "number, customer_name, name"),
    fetchAll(sb, "fin_lancamentos", "processo_id, cliente_nome"),
  ]);
  const advboxNames = new Map<string, string>();
  for (const r of lawsuits) {
    for (const key of processosDoTexto(r.number)) {
      const name = limparNomeCliente(r.customer_name ?? r.name ?? null);
      if (name && !advboxNames.has(key)) advboxNames.set(key, name);
    }
  }
  const finNames = new Map<string, string>();
  for (const r of lancamentos) {
    for (const key of processosDoTexto(r.processo_id)) {
      const name = limparNomeCliente(r.cliente_nome ?? null);
      if (name && !finNames.has(key)) finNames.set(key, name);
    }
  }
  return { advboxNames, finNames };
}

async function carregarRegistrosExistentes(sb: any) {
  const rows = await fetchAll(sb, "precat_sheet_registros", "categoria, aba, linha, dedupe_key, overrides, client_name_source");
  const byLine = new Map<string, any>();
  for (const r of rows) {
    if (r.categoria && r.aba && r.linha != null) byLine.set(`${r.categoria}¦${r.aba}¦${r.linha}`, r);
  }
  return byLine;
}

/** Converte "1.234,56", "R$ 1.234,56" ou "1234.56" em número. Null quando não há valor. */
function parseValor(v: string | null): number | null {
  if (!v) return null;
  let s = v.replace(/[^\d.,-]/g, "");
  if (!s) return null;
  const hasComma = s.includes(","), hasDot = s.includes(".");
  if (hasComma && hasDot) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (hasComma) {
    s = s.replace(/\./g, "").replace(",", ".");
  }
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}

/** Extrai data ISO de textos como "25/09/2025", "25-09-2025" ou ISO. */
function parseData(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const d = m[1].padStart(2, "0"), mo = m[2].padStart(2, "0");
    let y = m[3];
    if (y.length === 2) y = Number(y) > 50 ? `19${y}` : `20${y}`;
    if (Number(mo) < 1 || Number(mo) > 12 || Number(d) < 1 || Number(d) > 31) return null;
    return `${y}-${mo}-${d}`;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Status derivado da situação/observações reais da planilha — nunca só por existir data. */
function derivarStatus(...fontes: (string | null)[]): string {
  const t = norm(fontes.filter(Boolean).join(" | "));
  if (!t) return "pendente";
  if (/CANCELAD|INDEFERID|ARQUIVAD SEM|EXTINT/.test(t)) return "cancelado";
  if (/RECEBEU|RECEBID|JA RECEB|LEVANTAD|SACAD|CREDITAD|DEPOSITAD/.test(t)) return "recebido";
  if (/\bPAGO\b|PAGAMENTO EFETUAD|QUITAD/.test(t)) return "pago";
  if (/AGUARD|EXPEDID|CONCLUSO|PRAZO|INTIMAR|FALTA|ANALISE|TRAMIT|DESPACHO/.test(t)) return "aguardando_pagamento";
  return "pendente";
}

async function sha1(s: string) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function downloadWorkbook(fileId: string) {
  const token = await getGlobalDriveAccessToken();
  const metaRes = await fetch(
    `${DRIVE_API}/files/${fileId}?fields=${encodeURIComponent("id,name,mimeType,modifiedTime")}&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const metaTxt = await metaRes.text();
  if (!metaRes.ok) throw new Error(`Falha ao ler a planilha no Drive (${metaRes.status})`);
  const meta = JSON.parse(metaTxt);

  const isNative = meta.mimeType === "application/vnd.google-apps.spreadsheet";
  const url = isNative
    ? `${DRIVE_API}/files/${fileId}/export?mimeType=${encodeURIComponent("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}`
    : `${DRIVE_API}/files/${fileId}?alt=media&supportsAllDrives=true`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Falha ao baixar a planilha do Drive (${res.status})`);
  const buf = new Uint8Array(await res.arrayBuffer());
  return { meta, wb: XLSX.read(buf, { type: "array", cellDates: false }) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }
  const sb = adminClient();
  try {
    const body = await req.json().catch(() => ({}));
    const op = body.op || "sync";
    const fileId = String(body.fileId || DEFAULT_FILE_ID);

    if (op === "inspect") {
      const { meta, wb } = await downloadWorkbook(fileId);
      const sheets = wb.SheetNames.map((name) => {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: "" }) as any[][];
        const hi = acharHeader(rows);
        return {
          name, categoria: categoriaDaAba(name), totalRows: rows.length,
          nonEmptyRows: rows.filter((r) => (r || []).some((c) => String(c ?? "").trim())).length,
          headerRow: hi, header: hi >= 0 ? rows[hi] : null,
          colunas: hi >= 0 ? mapearColunas(rows[hi]) : null,
          preview: rows.slice(0, 8),
        };
      });
      return new Response(JSON.stringify({ meta, sheets }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (op !== "sync") {
      return new Response(JSON.stringify({ error: `op desconhecida: ${op}` }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const syncId = crypto.randomUUID();
    const { meta, wb } = await downloadWorkbook(fileId);
    const [{ advboxNames, finNames }, existentesPorLinha] = await Promise.all([
      carregarMapasDeClientes(sb),
      carregarRegistrosExistentes(sb),
    ]);

    const registros: any[] = [];
    const ignoradas: string[] = [];
    const abasLidas: Array<{ aba: string; categoria: Categoria; linhas: number }> = [];

    for (const name of wb.SheetNames) {
      const categoria = categoriaDaAba(name);
      if (!categoria) { ignoradas.push(name); continue; }
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: "" }) as any[][];
      const hi = acharHeader(rows);
      if (hi < 0) { ignoradas.push(name); continue; }
      const cols = mapearColunas(rows[hi]);
      let lidas = 0;

      for (let i = hi + 1; i < rows.length; i++) {
        const row = rows[i] || [];
        const numero_processo = txt(row, cols.numero_processo);
        const nomeResolvido = resolveClientName(row, cols, numero_processo, advboxNames, finNames);
        const beneficiario = nomeResolvido.beneficiario;
        const cliente = nomeResolvido.cliente;
        if (!numero_processo && !beneficiario && !cliente) continue;
        // ignora linhas de título repetidas
        if (norm(numero_processo).includes("NUMERO DO PROCESSO")) continue;

        const dataPagTexto = txt(row, cols.data_pagamento);
        const situacao = txt(row, cols.situacao);
        const observacoes = txt(row, cols.observacoes);
        const tipo_beneficio = txt(row, cols.tipo_beneficio);
        const numero_documento = txt(row, cols.numero_documento);
        const valor_bruto = parseValor(txt(row, cols.valor_bruto));
        const honorarios = parseValor(txt(row, cols.honorarios));
        let valor_liquido = parseValor(txt(row, cols.valor_liquido));
        if (valor_liquido == null && valor_bruto != null) valor_liquido = valor_bruto - (honorarios ?? 0);

        const data_pagamento = parseData(dataPagTexto);
        const status = derivarStatus(situacao, observacoes, dataPagTexto, tipo_beneficio);

        const linhaPlanilha = i + 1;
        const existente = existentesPorLinha.get(`${categoria}¦${name}¦${linhaPlanilha}`);
        const manualCliente = !!(existente?.overrides && Object.prototype.hasOwnProperty.call(existente.overrides, "cliente"));
        const source: ClientNameSource = manualCliente ? "manual" : nomeResolvido.source;
        const chave = [categoria, name, linhaPlanilha, norm(numero_processo), norm(numero_documento)].join("¦");

        registros.push({
          categoria, aba: name, linha: linhaPlanilha,
          numero_processo, beneficiario: beneficiario ?? cliente, cliente,
          client_name_source: source,
          numero_documento, orgao_julgador: txt(row, cols.orgao_julgador),
          cpf: txt(row, cols.cpf), tipo_beneficio,
          dados_bancarios: txt(row, cols.dados_bancarios), chave_pix: txt(row, cols.chave_pix),
          valor_bruto, honorarios, valor_liquido,
          data_vencimento: parseData(txt(row, cols.data_vencimento)),
          data_pagamento, data_pagamento_texto: data_pagamento ? null : dataPagTexto,
          status, situacao, observacoes,
          raw: { header: rows[hi], row },
          dedupe_key: existente?.dedupe_key ?? await sha1(chave),
          sync_id: syncId, synced_at: new Date().toISOString(),
        });
        lidas++;
      }
      abasLidas.push({ aba: name, categoria, linhas: lidas });
    }

    // remove duplicidades internas da própria planilha antes do upsert
    const porChave = new Map<string, any>();
    for (const r of registros) porChave.set(r.dedupe_key, r);
    const unicos = [...porChave.values()];

    for (let i = 0; i < unicos.length; i += 500) {
      const chunk = unicos.slice(i, i + 500);
      const { error } = await sb.from("precat_sheet_registros")
        .upsert(chunk, { onConflict: "dedupe_key" });
      if (error) throw new Error(`Falha ao gravar registros: ${error.message}`);
    }

    // registros que não existem mais na planilha.
    // IMPORTANTE: registros com edição manual na intranet (edited_at) NUNCA são
    // apagados nem sobrescritos — as edições vivem em `overrides` (fonte operacional).
    const { error: delErr } = await sb.from("precat_sheet_registros")
      .delete().neq("sync_id", syncId).is("edited_at", null);
    if (delErr) throw new Error(`Falha ao limpar registros antigos: ${delErr.message}`);

    const porCategoria: Record<string, number> = { PRECATORIO: 0, RPV: 0, ALVARA: 0 };
    for (const r of unicos) porCategoria[r.categoria]++;

    await sb.from("precat_sheet_sync_state").update({
      file_id: meta.id, file_name: meta.name,
      file_modified_time: meta.modifiedTime,
      last_sync_at: new Date().toISOString(),
      total_registros: unicos.length,
      por_categoria: porCategoria,
      ultimo_erro: null,
    }).eq("id", true);

    console.log("[precatorios-sheet-sync] ok", { user: ctx.userId, total: unicos.length, porCategoria });
    return new Response(JSON.stringify({
      ok: true, arquivo: meta.name, modificado_em: meta.modifiedTime,
      total: unicos.length, duplicadas_ignoradas: registros.length - unicos.length,
      por_categoria: porCategoria, abas: abasLidas, abas_ignoradas: ignoradas,
      sincronizado_em: new Date().toISOString(),
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("[precatorios-sheet-sync]", err);
    await sb.from("precat_sheet_sync_state").update({ ultimo_erro: (err as Error).message }).eq("id", true);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
