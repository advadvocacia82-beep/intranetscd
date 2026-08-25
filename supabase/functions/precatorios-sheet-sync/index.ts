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

const onlyDigits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const processoKey = (v: unknown) => onlyDigits(v);

function processosDoTexto(v: unknown): string[] {
  const s = String(v ?? "");
  const out = new Set<string>();
  for (const m of s.matchAll(PROCESSO_RE)) {
    const key = processoKey(m[0]);
    if (key.length >= 20) out.add(key);
  }
  for (const m of s.match(/\b\d{20}\b/g) ?? []) out.add(m);
  return [...out];
}

function processosDaLinha(row: any[], numeroProcesso: string | null): string[] {
  const out = new Set<string>();
  for (const key of processosDoTexto(numeroProcesso)) out.add(key);
  for (const cell of row) for (const key of processosDoTexto(cell)) out.add(key);
  return [...out];
}

function documentosCpfCnpjDoTexto(v: unknown): string[] {
  const s = String(v ?? "");
  const out = new Set<string>();
  const formatted = s.match(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b|\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g) ?? [];
  for (const m of formatted) {
    const d = onlyDigits(m);
    if (d.length === 11 || d.length === 14) out.add(d);
  }
  const compact = onlyDigits(s);
  if (compact.length === 11 || compact.length === 14) out.add(compact);
  return [...out];
}

function identificadorConfiavel(v: unknown): string | null {
  const raw = String(v ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return null;
  if (PROCESSO_SINGLE_RE.test(raw)) return null;
  if (/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(raw)) return null;
  if (/^R?\$?\s*[\d.,]+$/.test(raw)) return null;
  const normalized = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (normalized.length < 5 || normalized.length > 50) return null;
  if (/^(CPF|CNPJ|PROCESSO|PROTOCOLO|DOCUMENTO|BENEFICIARIO|CLIENTE|NOME|STATUS)$/.test(normalized)) return null;
  const digits = onlyDigits(normalized);
  if (digits.length === 8 && normalized === digits) return null;
  if (digits.length === 20 && normalized === digits) return null;
  return normalized;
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
  if (/\b(DATA|PAGAMENTO|DEPOSITO|DEPÓSITO|VENCIMENTO|OFICIO|OFÍCIO|ALVARA|ALVARÁ|REQUISITORIO|REQUISITÓRIO|AUTOS|PROCESSO|SENTENCA|SENTENÇA|DECISAO|DECISÃO|DESPACHO|CUMPRIMENTO|LEVANTAMENTO|RECEBIMENTO)\b/.test(n)) return null;
  if (/^(CORD\.? PRECATORIO|COORD\.? PRECATORIO|TRF\d?|TJMA|JFMA|JC|INSS|ESTADO DO|MUNICIPIO DE|MUNICÍPIO DE)$/.test(n)) return null;
  if (/^CPF\b|^CNPJ\b/.test(n)) return null;
  if (!/[A-Za-zÀ-ÿ]/.test(s)) return null;
  if (s.length > 90 && /\d/.test(s)) return null;
  return s || null;
}

type ClientNameSource =
  | "sheet" | "beneficiario" | "advbox_lawsuit" | "advbox_client" | "processos"
  | "fin_lancamento" | "crm_cliente" | "portal_cliente" | "asaas_customer" | "asaas_charge"
  | "precat_related" | "cpf_cnpj" | "manual" | "unidentified";

interface ResolvedClientName {
  cliente: string | null;
  beneficiario: string | null;
  source: ClientNameSource;
  reason: string;
}

interface NameHit {
  name: string;
  source: ClientNameSource;
  reason: string;
}

interface ClientLookupMaps {
  processNames: Map<string, NameHit[]>;
  cpfCnpjNames: Map<string, NameHit[]>;
  identifierNames: Map<string, NameHit[]>;
  advboxClientIdNames: Map<string, NameHit[]>;
  asaasCustomerIdNames: Map<string, NameHit[]>;
  asaasChargeIdNames: Map<string, NameHit[]>;
}

function pickValidName(...values: any[]): string | null {
  for (const value of values) {
    const name = limparNomeCliente(typeof value === "string" ? value : value == null ? null : String(value));
    if (name) return name;
  }
  return null;
}

function addHit(map: Map<string, NameHit[]>, key: unknown, name: unknown, source: ClientNameSource, reason: string) {
  const normalizedKey = String(key ?? "").trim();
  const cleanedName = pickValidName(name);
  if (!normalizedKey || !cleanedName) return;
  const list = map.get(normalizedKey) ?? [];
  if (!list.some((h) => norm(h.name) === norm(cleanedName) && h.source === source)) {
    list.push({ name: cleanedName, source, reason });
  }
  map.set(normalizedKey, list);
}

function addByProcess(map: Map<string, NameHit[]>, text: unknown, name: unknown, source: ClientNameSource, reason: string) {
  for (const key of processosDoTexto(text)) addHit(map, key, name, source, reason);
}

function addByCpfCnpj(map: Map<string, NameHit[]>, text: unknown, name: unknown, source: ClientNameSource, reason: string) {
  for (const key of documentosCpfCnpjDoTexto(text)) addHit(map, key, name, source, reason);
}

function addByIdentifier(map: Map<string, NameHit[]>, text: unknown, name: unknown, source: ClientNameSource, reason: string) {
  const key = identificadorConfiavel(text);
  if (key) addHit(map, key, name, source, reason);
}

function firstHit(map: Map<string, NameHit[]>, keys: string[]): NameHit | null {
  for (const key of keys) {
    const hit = map.get(key)?.find((h) => !!pickValidName(h.name));
    if (hit) return hit;
  }
  return null;
}

function rawJson(value: unknown): string {
  try { return JSON.stringify(value ?? {}); } catch { return ""; }
}

function resolveClientName(record: {
  row: any[];
  cols: ColMap;
  numeroProcesso: string | null;
  cpf: string | null;
  numeroDocumento: string | null;
  existente?: any;
  maps: ClientLookupMaps;
}): ResolvedClientName {
  const { row, cols, numeroProcesso, cpf, numeroDocumento, existente, maps } = record;
  const manualValue = existente?.overrides && Object.prototype.hasOwnProperty.call(existente.overrides, "cliente")
    ? String(existente.overrides.cliente ?? "").trim()
    : null;
  if (manualValue != null) {
    return {
      cliente: manualValue || null,
      beneficiario: pickValidName(txt(row, cols.beneficiario)) ?? (manualValue || null),
      source: "manual",
      reason: "Nome preservado porque foi editado manualmente na intranet.",
    };
  }

  const beneficiario = pickValidName(txt(row, cols.beneficiario));
  const sheetCandidates: Array<{ label: string; value: string | null; source: ClientNameSource }> = [
    { label: "Cliente/Credor/Requerente/Exequente/Titular", value: txt(row, cols.cliente), source: "sheet" },
    { label: "Beneficiário", value: txt(row, cols.beneficiario), source: "beneficiario" },
  ];
  for (const c of sheetCandidates) {
    const cleaned = pickValidName(c.value);
    if (cleaned) {
      return { cliente: cleaned, beneficiario: beneficiario ?? cleaned, source: c.source, reason: `Nome encontrado na planilha: ${c.label}.` };
    }
  }

  const processKeys = processosDaLinha(row, numeroProcesso);
  const cpfKeys = [...new Set([...documentosCpfCnpjDoTexto(cpf), ...documentosCpfCnpjDoTexto(row.join(" | "))])];
  const identifierKeys = [...new Set([identificadorConfiavel(numeroDocumento), identificadorConfiavel(cpf)].filter((v): v is string => !!v))];

  const byProcess = firstHit(maps.processNames, processKeys);
  if (byProcess) return { cliente: byProcess.name, beneficiario, source: byProcess.source, reason: byProcess.reason };

  const byCpf = firstHit(maps.cpfCnpjNames, cpfKeys);
  if (byCpf) return { cliente: byCpf.name, beneficiario, source: byCpf.source === "sheet" ? "cpf_cnpj" : byCpf.source, reason: byCpf.reason };

  const byIdentifier = firstHit(maps.identifierNames, identifierKeys);
  if (byIdentifier) return { cliente: byIdentifier.name, beneficiario, source: byIdentifier.source, reason: byIdentifier.reason };

  return {
    cliente: null,
    beneficiario,
    source: "unidentified",
    reason: `Sem nome válido na planilha; busca automática sem resultado por processo (${processKeys.length}), CPF/CNPJ (${cpfKeys.length}) e documento/identificador (${identifierKeys.length}).`,
  };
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

async function carregarMapasDeClientes(sb: any): Promise<ClientLookupMaps> {
  const maps: ClientLookupMaps = {
    processNames: new Map(),
    cpfCnpjNames: new Map(),
    identifierNames: new Map(),
    advboxClientIdNames: new Map(),
    asaasCustomerIdNames: new Map(),
    asaasChargeIdNames: new Map(),
  };

  const [advboxClients, lawsuits, processos, lancamentos, crmClientes, portalClientes, precatorios, rpvs, registros, asaasCustomers, asaasCharges] = await Promise.all([
    fetchAll(sb, "advbox_clients", "advbox_id, name, document, cpf, cnpj, cpf_digits, raw"),
    fetchAll(sb, "advbox_lawsuits", "advbox_id, number, customer_id, customer_name, name, responsible_name, raw"),
    fetchAll(sb, "processos", "numero_processo, cliente_nome"),
    fetchAll(sb, "fin_lancamentos", "processo_id, cliente_nome, beneficiario, numero_documento, descricao, asaas_charge_id, cliente_advbox_id, advbox_customer_id, lawsuit_advbox_id"),
    fetchAll(sb, "crm_clientes", "nome, cpf_cnpj, cpf_digits"),
    fetchAll(sb, "portal_clientes", "nome, cpf, cpf_digits, advbox_client_id"),
    fetchAll(sb, "precatorios", "numero_processo, nome_cliente, numero_precatorio"),
    fetchAll(sb, "rpvs", "numero_processo, nome_cliente"),
    fetchAll(sb, "precat_sheet_registros", "numero_processo, beneficiario, cliente, cpf, numero_documento, client_name_source, overrides, excluido_em"),
    fetchAll(sb, "asaas_customers", "asaas_id, name, cpf_cnpj"),
    fetchAll(sb, "asaas_charges", "asaas_id, asaas_customer_id, customer_name, customer_cpf_cnpj, description, external_reference"),
  ]);

  for (const r of advboxClients) {
    const name = pickValidName(r.name, r.raw?.full_name, r.raw?.customer_name, r.raw?.name);
    if (!name) continue;
    addHit(maps.advboxClientIdNames, r.advbox_id, name, "advbox_client", "Cliente localizado no cadastro ADVBox pelo identificador interno.");
    addByCpfCnpj(maps.cpfCnpjNames, r.cpf_digits, name, "advbox_client", "Cliente localizado no cadastro ADVBox por CPF/CNPJ.");
    addByCpfCnpj(maps.cpfCnpjNames, r.cpf, name, "advbox_client", "Cliente localizado no cadastro ADVBox por CPF.");
    addByCpfCnpj(maps.cpfCnpjNames, r.cnpj, name, "advbox_client", "Cliente localizado no cadastro ADVBox por CNPJ.");
    addByCpfCnpj(maps.cpfCnpjNames, r.document, name, "advbox_client", "Cliente localizado no cadastro ADVBox por documento.");
    for (const doc of documentosCpfCnpjDoTexto(rawJson(r.raw))) addHit(maps.cpfCnpjNames, doc, name, "advbox_client", "Cliente localizado no cadastro ADVBox por documento do cadastro bruto.");
  }

  for (const r of processos) {
    const name = pickValidName(r.cliente_nome);
    if (name) addByProcess(maps.processNames, r.numero_processo, name, "processos", "Cliente localizado no cadastro de processos da intranet.");
  }

  for (const r of lawsuits) {
    const byClientId = firstHit(maps.advboxClientIdNames, [String(r.customer_id ?? r.raw?.customer_id ?? r.raw?.customers?.[0]?.customer_id ?? "")]);
    const name = pickValidName(r.customer_name, r.raw?.customer_name, r.raw?.cliente_nome, r.raw?.customers?.[0]?.name, byClientId?.name, r.name);
    addByProcess(maps.processNames, r.number, name, "advbox_lawsuit", "Cliente localizado pelo número do processo no ADVBox.");
    addHit(maps.identifierNames, r.advbox_id, name, "advbox_lawsuit", "Cliente localizado pelo identificador do processo ADVBox.");
    for (const doc of documentosCpfCnpjDoTexto(rawJson(r.raw))) addHit(maps.cpfCnpjNames, doc, name, "advbox_lawsuit", "Cliente localizado em processo ADVBox por CPF/CNPJ.");
  }

  for (const r of crmClientes) {
    const name = pickValidName(r.nome);
    addByCpfCnpj(maps.cpfCnpjNames, r.cpf_digits, name, "crm_cliente", "Cliente localizado no cadastro CRM por CPF/CNPJ.");
    addByCpfCnpj(maps.cpfCnpjNames, r.cpf_cnpj, name, "crm_cliente", "Cliente localizado no cadastro CRM por CPF/CNPJ.");
  }

  for (const r of portalClientes) {
    const name = pickValidName(r.nome);
    addByCpfCnpj(maps.cpfCnpjNames, r.cpf_digits, name, "portal_cliente", "Cliente localizado no Portal do Cliente por CPF.");
    addByCpfCnpj(maps.cpfCnpjNames, r.cpf, name, "portal_cliente", "Cliente localizado no Portal do Cliente por CPF.");
    addHit(maps.advboxClientIdNames, r.advbox_client_id, name, "portal_cliente", "Cliente localizado no Portal pelo identificador ADVBox.");
  }

  for (const r of asaasCustomers) {
    const name = pickValidName(r.name);
    addHit(maps.asaasCustomerIdNames, r.asaas_id, name, "asaas_customer", "Cliente localizado no cadastro Asaas pelo identificador.");
    addByCpfCnpj(maps.cpfCnpjNames, r.cpf_cnpj, name, "asaas_customer", "Cliente localizado no cadastro Asaas por CPF/CNPJ.");
  }

  for (const r of asaasCharges) {
    const customerHit = firstHit(maps.asaasCustomerIdNames, [String(r.asaas_customer_id ?? "")]);
    const name = pickValidName(r.customer_name, customerHit?.name);
    addHit(maps.asaasChargeIdNames, r.asaas_id, name, "asaas_charge", "Cliente localizado em cobrança Asaas.");
    addByCpfCnpj(maps.cpfCnpjNames, r.customer_cpf_cnpj, name, "asaas_charge", "Cliente localizado em cobrança Asaas por CPF/CNPJ.");
    addByIdentifier(maps.identifierNames, r.asaas_id, name, "asaas_charge", "Cliente localizado pelo identificador da cobrança Asaas.");
    addByIdentifier(maps.identifierNames, r.external_reference, name, "asaas_charge", "Cliente localizado pela referência externa da cobrança Asaas.");
    addByProcess(maps.processNames, r.description, name, "asaas_charge", "Cliente localizado pela descrição da cobrança Asaas vinculada ao processo.");
  }

  for (const r of lancamentos) {
    const byAdvboxClient = firstHit(maps.advboxClientIdNames, [String(r.cliente_advbox_id ?? r.advbox_customer_id ?? "")]);
    const byAsaasCharge = firstHit(maps.asaasChargeIdNames, [String(r.asaas_charge_id ?? "")]);
    const name = pickValidName(r.cliente_nome, r.beneficiario, byAdvboxClient?.name, byAsaasCharge?.name);
    addByProcess(maps.processNames, r.processo_id, name, "fin_lancamento", "Cliente localizado em registros financeiros pelo processo.");
    addByProcess(maps.processNames, r.descricao, name, "fin_lancamento", "Cliente localizado em registros financeiros pela descrição vinculada ao processo.");
    addByIdentifier(maps.identifierNames, r.numero_documento, name, "fin_lancamento", "Cliente localizado em registros financeiros pelo documento.");
    addByIdentifier(maps.identifierNames, r.asaas_charge_id, name, "fin_lancamento", "Cliente localizado em registros financeiros pela cobrança Asaas.");
    addHit(maps.identifierNames, r.lawsuit_advbox_id, name, "fin_lancamento", "Cliente localizado em registros financeiros pelo identificador do processo ADVBox.");
  }

  for (const r of precatorios) {
    const name = pickValidName(r.nome_cliente);
    addByProcess(maps.processNames, r.numero_processo, name, "precat_related", "Cliente localizado em outro registro de Precatório com o mesmo processo.");
    addByIdentifier(maps.identifierNames, r.numero_precatorio, name, "precat_related", "Cliente localizado em outro registro de Precatório com o mesmo documento.");
  }

  for (const r of rpvs) {
    const name = pickValidName(r.nome_cliente);
    addByProcess(maps.processNames, r.numero_processo, name, "precat_related", "Cliente localizado em outro registro de RPV com o mesmo processo.");
  }

  for (const r of registros) {
    if (r.excluido_em || r.client_name_source === "unidentified") continue;
    const manual = r.overrides && Object.prototype.hasOwnProperty.call(r.overrides, "cliente") ? r.overrides.cliente : null;
    const name = pickValidName(manual, r.cliente, r.beneficiario);
    addByProcess(maps.processNames, r.numero_processo, name, "precat_related", "Cliente localizado em outro registro de Precatório/RPV/Alvará com o mesmo processo.");
    addByCpfCnpj(maps.cpfCnpjNames, r.cpf, name, "precat_related", "Cliente localizado em outro registro de Precatório/RPV/Alvará com o mesmo CPF/CNPJ.");
    addByIdentifier(maps.identifierNames, r.numero_documento, name, "precat_related", "Cliente localizado em outro registro de Precatório/RPV/Alvará com o mesmo documento.");
  }

  return maps;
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
    const [clientLookupMaps, existentesPorLinha] = await Promise.all([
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
        const linhaPlanilha = i + 1;
        const existente = existentesPorLinha.get(`${categoria}¦${name}¦${linhaPlanilha}`);
        const numero_documento = txt(row, cols.numero_documento);
        const cpf = txt(row, cols.cpf);
        const nomeResolvido = resolveClientName({
          row,
          cols,
          numeroProcesso: numero_processo,
          cpf,
          numeroDocumento: numero_documento,
          existente,
          maps: clientLookupMaps,
        });
        const beneficiario = nomeResolvido.beneficiario;
        const cliente = nomeResolvido.cliente;
        if (!numero_processo && !beneficiario && !cliente) continue;
        // ignora linhas de título repetidas
        if (norm(numero_processo).includes("NUMERO DO PROCESSO")) continue;

        const dataPagTexto = txt(row, cols.data_pagamento);
        const situacao = txt(row, cols.situacao);
        const observacoes = txt(row, cols.observacoes);
        const tipo_beneficio = txt(row, cols.tipo_beneficio);
        const valor_bruto = parseValor(txt(row, cols.valor_bruto));
        const honorarios = parseValor(txt(row, cols.honorarios));
        let valor_liquido = parseValor(txt(row, cols.valor_liquido));
        if (valor_liquido == null && valor_bruto != null) valor_liquido = valor_bruto - (honorarios ?? 0);

        const data_pagamento = parseData(dataPagTexto);
        const status = derivarStatus(situacao, observacoes, dataPagTexto, tipo_beneficio);

        const source: ClientNameSource = nomeResolvido.source;
        const chave = [categoria, name, linhaPlanilha, norm(numero_processo), norm(numero_documento)].join("¦");

        registros.push({
          categoria, aba: name, linha: linhaPlanilha,
          numero_processo, beneficiario: beneficiario ?? cliente, cliente,
          client_name_source: source,
          numero_documento, orgao_julgador: txt(row, cols.orgao_julgador),
          cpf, tipo_beneficio,
          dados_bancarios: txt(row, cols.dados_bancarios), chave_pix: txt(row, cols.chave_pix),
          valor_bruto, honorarios, valor_liquido,
          data_vencimento: parseData(txt(row, cols.data_vencimento)),
          data_pagamento, data_pagamento_texto: data_pagamento ? null : dataPagTexto,
          status, situacao, observacoes,
          client_name_resolution_reason: nomeResolvido.reason,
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
