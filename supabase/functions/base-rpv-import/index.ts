import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import dataset from "./dataset.json" with { type: "json" };
import { requireApprovedUser } from "../_shared/auth.ts";

// Importação idempotente da base CLIENTES.csv + PROCESSOS.csv diretamente nos
// módulos operacionais: Precatórios, RPV e Alvarás.
// Regra de destino: TIPO_EXPEDIENTE/RPV -> RPV; ALVARÁ -> ALVARA;
// PRECATÓRIO ou BLOQUEIO -> PRECATORIO. Linhas em branco ou em revisão ficam
// fora dos módulos e entram apenas no relatório/log de importação.

type Categoria = "PRECATORIO" | "RPV" | "ALVARA";

type ClienteCsv = {
  id_cliente: string;
  nome: string;
  nome_normalizado: string;
  cpf: string | null;
  outras_grafias: string[];
};

type ProcessoCsv = {
  processo_cnj: string;
  processo_formatado: string;
  id_cliente: string | null;
  cliente_nome: string;
  cpf: string | null;
  data_autuacao: string | null;
  ano_autuacao: number | null;
  comarca: string | null;
  expediente: string | null;
  categorias: string[];
  tipo_beneficio: string | null;
  status_providencia: string | null;
  pendencias: string | null;
  prazo: string | null;
  datas_sem_ano: string | null;
  situacao: string | null;
  motivo_quarentena: string | null;
  secao: string | null;
  observacao_origem?: string | null;
};

type ExistingRegistro = Record<string, any> & {
  id: string;
  categoria: Categoria;
  numero_processo: string | null;
  dedupe_key: string;
  overrides: Record<string, any> | null;
  excluido_em: string | null;
};

type ClientNameSource =
  | "sheet" | "beneficiario" | "advbox_lawsuit" | "advbox_client" | "processos"
  | "fin_lancamento" | "crm_cliente" | "portal_cliente" | "asaas_customer" | "asaas_charge"
  | "precat_related" | "cpf_cnpj" | "manual" | "unidentified";

type ClientHit = { name: string; cpf: string | null; source: ClientNameSource; reason: string; nameNorm: string };

const base = dataset as unknown as { clientes: ClienteCsv[]; processos: ProcessoCsv[] };

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const empty = (v: unknown) => v === null || v === undefined || String(v).trim() === "";

function norm(s: unknown) {
  return String(s ?? "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function normalizarNome(valor: unknown): string {
  return norm(valor)
    .replace(/\bE OUTROS?\b/g, " ")
    .replace(/-\s*FAZER CALCULO/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function limparNomeCliente(v: unknown): string | null {
  let s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (!s) return null;
  s = s.replace(/\s*-\s*FAZER\s+C[ÁA]LCULO\s*$/i, "").trim();
  const n = norm(s);
  if (n.length < 3) return null;
  if (/^\d/.test(s)) return null;
  if (/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/.test(s)) return null;
  if (/\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}/.test(s)) return null;
  if (/\b(PROPOSTA|ORCAMENTARIA|ORÇAMENTARIA|MOVIMENTACAO|MOVIMENTAÇÃO|EXPEDID[OA]|AGUARDANDO|CONCLUSO|INTIMAR|PRAZO|PROTOCOLO|BENEFICIARIOS?|PLANILHA|PROCESSO|CPF|CNPJ)\b/.test(n)) return null;
  if (!/[A-Za-zÀ-ÿ]/.test(s)) return null;
  return s;
}

function similaridade(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ta = new Set(a.split(" ").filter((t) => t.length > 2));
  const tb = new Set(b.split(" ").filter((t) => t.length > 2));
  if (ta.size && tb.size) {
    let inter = 0;
    for (const t of ta) if (tb.has(t)) inter++;
    const jac = inter / (ta.size + tb.size - inter);
    if (jac >= 0.82) return 0.95;
  }
  const [s, t] = a.length >= b.length ? [a, b] : [b, a];
  const prev = new Array(t.length + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    let anterior = prev[0];
    prev[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, anterior + (s[i - 1] === t[j - 1] ? 0 : 1));
      anterior = tmp;
    }
  }
  return 1 - prev[t.length] / s.length;
}

function categoriasDoExpediente(expediente: unknown): Categoria[] {
  const t = norm(expediente);
  const out = new Set<Categoria>();
  if (/\bRPV\b|REQUISICAO DE PEQUENO VALOR|REQUISIÇÃO DE PEQUENO VALOR/.test(t)) out.add("RPV");
  if (/ALVARA/.test(t)) out.add("ALVARA");
  if (/PRECATORIO|PRECATORIA|BLOQUEIO/.test(t)) out.add("PRECATORIO");
  return [...out];
}

function categoriaLabel(categoria: Categoria) {
  if (categoria === "PRECATORIO") return "Precatórios";
  if (categoria === "ALVARA") return "Alvarás";
  return "RPV";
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

function addHit(hits: ClientHit[], nameRaw: unknown, cpfRaw: unknown, source: ClientNameSource, reason: string) {
  const name = limparNomeCliente(nameRaw);
  if (!name) return;
  const nameNorm = normalizarNome(name);
  if (!nameNorm) return;
  const cpf = digits(cpfRaw) || null;
  if (!hits.some((h) => h.nameNorm === nameNorm && h.source === source)) {
    hits.push({ name, cpf, source, reason, nameNorm });
  }
}

async function carregarClientesExistentes(sb: any) {
  const hits: ClientHit[] = [];
  const [advboxClients, crmClientes, portalClientes, asaasCustomers, lawsuits, lancamentos, registros] = await Promise.all([
    fetchAll(sb, "advbox_clients", "name, document, cpf, cnpj, cpf_digits, raw"),
    fetchAll(sb, "crm_clientes", "nome, cpf_cnpj, cpf_digits"),
    fetchAll(sb, "portal_clientes", "nome, cpf, cpf_digits"),
    fetchAll(sb, "asaas_customers", "name, cpf_cnpj"),
    fetchAll(sb, "advbox_lawsuits", "number, customer_name, name, raw"),
    fetchAll(sb, "fin_lancamentos", "processo_id, cliente_nome, beneficiario, descricao"),
    fetchAll(sb, "precat_sheet_registros", "numero_processo, cliente, beneficiario, cpf, overrides, client_name_source, excluido_em"),
  ]);

  for (const r of advboxClients) addHit(hits, r.name ?? r.raw?.name ?? r.raw?.full_name, r.cpf_digits ?? r.cpf ?? r.cnpj ?? r.document, "advbox_client", "Cliente localizado no cadastro ADVBox por CPF/nome.");
  for (const r of crmClientes) addHit(hits, r.nome, r.cpf_digits ?? r.cpf_cnpj, "crm_cliente", "Cliente localizado no cadastro CRM por CPF/nome.");
  for (const r of portalClientes) addHit(hits, r.nome, r.cpf_digits ?? r.cpf, "portal_cliente", "Cliente localizado no Portal do Cliente por CPF/nome.");
  for (const r of asaasCustomers) addHit(hits, r.name, r.cpf_cnpj, "asaas_customer", "Cliente localizado no cadastro Asaas por CPF/nome.");
  for (const r of lawsuits) addHit(hits, r.customer_name ?? r.raw?.customer_name ?? r.raw?.customers?.[0]?.name ?? r.name, null, "advbox_lawsuit", "Cliente localizado pelo cadastro de processos ADVBox.");
  for (const r of lancamentos) addHit(hits, r.cliente_nome ?? r.beneficiario, null, "fin_lancamento", "Cliente localizado em registros financeiros.");
  for (const r of registros) {
    if (r.excluido_em || r.client_name_source === "unidentified") continue;
    const manual = r.overrides && Object.prototype.hasOwnProperty.call(r.overrides, "cliente") ? r.overrides.cliente : null;
    addHit(hits, manual ?? r.cliente ?? r.beneficiario, r.cpf, "precat_related", "Cliente localizado em registro relacionado de Precatório/RPV/Alvará.");
  }

  const byCpf = new Map<string, ClientHit>();
  const byName = new Map<string, ClientHit>();
  for (const h of hits) {
    if (h.cpf && !byCpf.has(h.cpf)) byCpf.set(h.cpf, h);
    if (!byName.has(h.nameNorm)) byName.set(h.nameNorm, h);
  }
  return { hits, byCpf, byName };
}

function resolverCliente(csv: ProcessoCsv, clientesCsv: Map<string, ClienteCsv>, lookup: Awaited<ReturnType<typeof carregarClientesExistentes>>) {
  const clienteCsv = csv.id_cliente ? clientesCsv.get(csv.id_cliente) : null;
  const cpf = digits(csv.cpf) || digits(clienteCsv?.cpf) || null;
  if (cpf) {
    const hit = lookup.byCpf.get(cpf);
    if (hit) return { cliente: hit.name, source: hit.source, reason: hit.reason, cpf };
  }

  const nomeBase = limparNomeCliente(csv.cliente_nome) ?? limparNomeCliente(clienteCsv?.nome);
  const nomeNorm = normalizarNome(nomeBase);
  if (nomeNorm) {
    const exact = lookup.byName.get(nomeNorm);
    if (exact) return { cliente: exact.name, source: exact.source, reason: exact.reason, cpf: cpf ?? exact.cpf };

    let best: ClientHit | null = null;
    let score = 0;
    for (const h of lookup.hits) {
      const s = similaridade(nomeNorm, h.nameNorm);
      if (s > score) { score = s; best = h; }
    }
    if (best && score >= 0.9) {
      return { cliente: best.name, source: best.source, reason: `${best.reason} Similaridade ${(score * 100).toFixed(0)}% com "${nomeBase}".`, cpf: cpf ?? best.cpf };
    }
  }

  return {
    cliente: nomeBase,
    source: nomeBase ? "sheet" as ClientNameSource : "unidentified" as ClientNameSource,
    reason: nomeBase
      ? "Sem correspondência no cadastro existente por CPF/nome/similaridade; nome preservado da base importada."
      : "Sem nome utilizável na base importada e sem correspondência no cadastro existente.",
    cpf,
  };
}

async function carregarRegistrosExistentes(sb: any) {
  const rows = await fetchAll(
    sb,
    "precat_sheet_registros",
    "id, categoria, aba, linha, numero_processo, beneficiario, cliente, numero_documento, orgao_julgador, cpf, tipo_beneficio, valor_bruto, honorarios, valor_liquido, data_vencimento, data_pagamento, status, situacao, observacoes, raw, dedupe_key, overrides, edited_at, excluido_em, client_name_source, client_name_resolution_reason",
  ) as ExistingRegistro[];
  const byCategoriaCnj = new Map<string, ExistingRegistro>();
  for (const r of rows) {
    const cnj = digits(r.numero_processo);
    if (cnj.length === 20 && !byCategoriaCnj.has(`${r.categoria}:${cnj}`)) byCategoriaCnj.set(`${r.categoria}:${cnj}`, r);
  }
  return byCategoriaCnj;
}

function effective(row: ExistingRegistro, field: string) {
  const ov = row.overrides ?? {};
  if (Object.prototype.hasOwnProperty.call(ov, field)) return ov[field];
  return row[field];
}

function eqValue(a: unknown, b: unknown) {
  if (empty(a) && empty(b)) return true;
  const da = digits(a), db = digits(b);
  if (da && db) return da === db;
  return norm(a) === norm(b);
}

function mergeObs(...parts: Array<unknown>) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const raw = String(p ?? "").trim();
    if (!raw) continue;
    for (const piece of raw.split(/\s+\|\s+/)) {
      const s = piece.trim();
      const key = norm(s);
      if (s && !seen.has(key)) { seen.add(key); out.push(s); }
    }
  }
  return out.join(" | ") || null;
}

function montarRegistro(csv: ProcessoCsv, categoria: Categoria, linha: number, resolved: ReturnType<typeof resolverCliente>, syncId: string) {
  const detalhes = [
    "Importado de CLIENTES.csv/PROCESSOS.csv",
    csv.status_providencia ? `Providência: ${csv.status_providencia}` : null,
    csv.pendencias ? `Pendências: ${csv.pendencias}` : null,
    csv.prazo ? `Prazo: ${csv.prazo}` : null,
    csv.datas_sem_ano ? `Datas sem ano completo: ${csv.datas_sem_ano}` : null,
    csv.expediente ? `Tipo expediente: ${csv.expediente}` : null,
    csv.observacao_origem ? `Origem: ${csv.observacao_origem}` : null,
  ].filter(Boolean).join(" | ");

  return {
    categoria,
    aba: "PROCESSOS.csv",
    linha,
    numero_processo: csv.processo_formatado || csv.processo_cnj,
    beneficiario: resolved.cliente,
    cliente: resolved.cliente,
    numero_documento: null,
    orgao_julgador: csv.comarca ?? csv.secao,
    cpf: resolved.cpf,
    tipo_beneficio: csv.tipo_beneficio ?? csv.expediente,
    dados_bancarios: null,
    chave_pix: null,
    valor_bruto: null,
    honorarios: null,
    valor_liquido: null,
    data_vencimento: null,
    data_pagamento: null,
    data_pagamento_texto: null,
    status: "pendente",
    situacao: csv.situacao,
    observacoes: detalhes || null,
    client_name_source: resolved.source,
    client_name_resolution_reason: resolved.reason,
    raw: { source: "CLIENTES.csv/PROCESSOS.csv", row: csv },
    dedupe_key: `base-csv:${categoria}:${csv.processo_cnj}`,
    sync_id: syncId,
    synced_at: new Date().toISOString(),
  };
}

function patchSemSobrescrever(existente: ExistingRegistro, novo: Record<string, any>) {
  const patch: Record<string, any> = { sync_id: novo.sync_id, synced_at: novo.synced_at, raw: novo.raw };
  const divergencias: string[] = [];
  const campos = [
    "aba", "linha", "numero_processo", "beneficiario", "cliente", "numero_documento", "orgao_julgador", "cpf",
    "tipo_beneficio", "dados_bancarios", "chave_pix", "valor_bruto", "honorarios", "valor_liquido",
    "data_vencimento", "data_pagamento", "data_pagamento_texto", "status", "situacao",
  ];
  for (const campo of campos) {
    const valorNovo = novo[campo];
    if (empty(valorNovo)) continue;
    const valorAtual = effective(existente, campo);
    if (empty(valorAtual)) patch[campo] = valorNovo;
    else if (!eqValue(valorAtual, valorNovo)) divergencias.push(`${campo}: base "${valorNovo}"; sistema "${valorAtual}"`);
  }

  if (effective(existente, "cliente") && existente.client_name_source === "manual") {
    if (existente.client_name_source !== "manual") patch.client_name_source = "manual";
  } else if (empty(existente.client_name_source) || existente.client_name_source === "unidentified") {
    if (existente.client_name_source !== novo.client_name_source) patch.client_name_source = novo.client_name_source;
    if ((existente.client_name_resolution_reason ?? null) !== (novo.client_name_resolution_reason ?? null)) {
      patch.client_name_resolution_reason = novo.client_name_resolution_reason;
    }
  } else if (!eqValue(effective(existente, "cliente"), novo.cliente)) {
    const reason = mergeObs(existente.client_name_resolution_reason, novo.client_name_resolution_reason);
    if ((existente.client_name_resolution_reason ?? null) !== reason) patch.client_name_resolution_reason = reason;
  }

  const obsDivergencias = divergencias.length ? `Divergências da importação: ${divergencias.join("; ")}` : null;
  const obsFinal = mergeObs(existente.observacoes, novo.observacoes, obsDivergencias);
  if (obsFinal !== (existente.observacoes ?? null)) patch.observacoes = obsFinal;
  return patch;
}

async function consolidarDuplicidadesCnj(sb: any, runId: string) {
  const { data, error } = await sb.rpc("precat_consolidar_duplicidades_cnj", { p_run_id: runId });
  if (error) throw new Error(`Falha ao consolidar duplicidades por CNJ: ${error.message}`);
  return Number(data ?? 0);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const runId = crypto.randomUUID();
  const syncId = crypto.randomUUID();
  const clientesCsv = new Map(base.clientes.map((c) => [c.id_cliente, c]));
  const relatorio = {
    ok: true,
    run_id: runId,
    total_processos_lidos: base.processos.length,
    por_modulo: {
      PRECATORIO: { criados: 0, atualizados: 0, ignorados: 0 },
      RPV: { criados: 0, atualizados: 0, ignorados: 0 },
      ALVARA: { criados: 0, atualizados: 0, ignorados: 0 },
    } as Record<Categoria, { criados: number; atualizados: number; ignorados: number }>,
    por_categoria: { PRECATORIO: 0, RPV: 0, ALVARA: 0 } as Record<Categoria, number>,
    pendentes_tipo_em_branco: 0,
    quarentena: 0,
    ignorados: 0,
  };
  const logs: Array<Record<string, unknown>> = [];
  const log = (entidade: string, acao: string, origem_id: string | null, destino_id: string | null, detalhe: string | null) =>
    logs.push({ run_id: runId, entidade, acao, origem_id, destino_id, detalhe });

  try {
    const [lookup, existentes] = await Promise.all([
      carregarClientesExistentes(sb),
      carregarRegistrosExistentes(sb),
    ]);

    for (let idx = 0; idx < base.processos.length; idx++) {
      const csv = base.processos[idx];
      const linha = idx + 2;
      const cnj = digits(csv.processo_cnj || csv.processo_formatado);
      if (cnj.length !== 20) {
        relatorio.ignorados++;
        log("processo", "ignorado", csv.processo_formatado || csv.cliente_nome, null, "sem CNJ de 20 dígitos");
        continue;
      }

      const emQuarentena = norm(csv.situacao).includes("REVISAO NECESSARIA");
      if (emQuarentena) {
        relatorio.quarentena++;
        log("processo", "quarentena", csv.processo_formatado, null, csv.motivo_quarentena ?? "SITUAÇÃO = REVISÃO NECESSÁRIA");
        continue;
      }

      const categorias = categoriasDoExpediente(csv.expediente);
      if (!categorias.length) {
        relatorio.pendentes_tipo_em_branco++;
        log("processo", "pendente_tipo", csv.processo_formatado, null, "TIPO_EXPEDIENTE em branco ou sem categoria mapeável");
        continue;
      }

      const resolved = resolverCliente(csv, clientesCsv, lookup);
      for (const categoria of categorias) {
        const novo = montarRegistro(csv, categoria, linha, resolved, syncId);
        const key = `${categoria}:${cnj}`;
        const existente = existentes.get(key);
        relatorio.por_categoria[categoria]++;

        if (existente?.excluido_em) {
          relatorio.por_modulo[categoria].ignorados++;
          log("registro", "ignorado", `${categoria}:${csv.processo_formatado}`, existente.id, "registro excluído manualmente; importação não reativa");
          continue;
        }

        if (existente) {
          const patch = patchSemSobrescrever(existente, novo);
          if (Object.keys(patch).length <= 3 && !patch.observacoes && !patch.client_name_source && !patch.client_name_resolution_reason) {
            relatorio.por_modulo[categoria].ignorados++;
            log("registro", "ignorado", `${categoria}:${csv.processo_formatado}`, existente.id, "sem alteração");
            continue;
          }
          const { error } = await sb.from("precat_sheet_registros").update(patch).eq("id", existente.id);
          if (error) throw new Error(`Falha ao atualizar ${categoriaLabel(categoria)} ${csv.processo_formatado}: ${error.message}`);
          relatorio.por_modulo[categoria].atualizados++;
          log("registro", "atualizado", `${categoria}:${csv.processo_formatado}`, existente.id, "campos vazios preenchidos; divergências preservadas em observações");
          continue;
        }

        const { data, error } = await sb.from("precat_sheet_registros").insert(novo).select("id").single();
        if (error) throw new Error(`Falha ao criar ${categoriaLabel(categoria)} ${csv.processo_formatado}: ${error.message}`);
        existentes.set(key, { ...novo, id: data.id, overrides: {}, excluido_em: null } as ExistingRegistro);
        relatorio.por_modulo[categoria].criados++;
        log("registro", "criado", `${categoria}:${csv.processo_formatado}`, data.id, `destinado para ${categoriaLabel(categoria)}`);
      }
    }

    if (logs.length) {
      for (let i = 0; i < logs.length; i += 500) {
        const { error } = await sb.from("base_import_log").insert(logs.slice(i, i + 500));
        if (error) throw new Error(`Falha ao gravar log de importação: ${error.message}`);
      }
    }

    await sb.from("precat_sheet_sync_state").update({
      file_id: "CLIENTES_PROCESSOS_CSV",
      file_name: "CLIENTES.csv + PROCESSOS.csv",
      file_modified_time: null,
      last_sync_at: new Date().toISOString(),
      total_registros: relatorio.por_categoria.PRECATORIO + relatorio.por_categoria.RPV + relatorio.por_categoria.ALVARA,
      por_categoria: relatorio.por_categoria,
      ultimo_erro: null,
    }).eq("id", true);

    console.log("[base-rpv-import] ok", { user: ctx.userId, ...relatorio });
    const duplicidades_consolidadas = await consolidarDuplicidadesCnj(sb, runId);
    Object.assign(relatorio, { duplicidades_consolidadas });
    return new Response(JSON.stringify(relatorio), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("[base-rpv-import] falhou", e);
    await sb.from("precat_sheet_sync_state").update({ ultimo_erro: String((e as Error)?.message ?? e) }).eq("id", true);
    return new Response(JSON.stringify({ error: String((e as Error)?.message ?? e), run_id: runId }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});