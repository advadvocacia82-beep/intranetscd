// Resolução central do nome do cliente/contraparte de um lançamento financeiro.
//
// REGRA ABSOLUTA do projeto:
//   NUNCA exibir "—", "NULL", "Cliente não identificado",
//   "Cliente desconhecido", "Sem cliente", "Sem vínculo" na coluna Cliente.
//
// Ordem de busca:
//   1) Nome salvo no próprio registro (vários aliases possíveis)
//   2) Cache asaas_customers por asaas_customer_id (cus_xxx)
//   3) Cache asaas_charges por asaas_charge_id (pay_xxx) — usa customer_name
//   4) Cache advbox_clients por cliente_advbox_id OU advbox_customer_id
//   5) Cache advbox_lawsuits → cliente, por lawsuit_advbox_id OU processo_id numérico
//   6) Tabela processos (UUID) → cliente_nome
//   7) Funcionário vinculado (despesas — folha/diárias/reembolsos)
//   8) Categoria/descrição quando despesa interna
//   9) Fallback institucional (NUNCA vazio, NUNCA traço)

const ID_PREFIXES = ["cus_", "customer_", "pay_"];

const PLACEHOLDER_VALUES = new Set([
  "—", "-", "–", "null", "n/a", "na", "vazio",
  "cliente não identificado", "cliente nao identificado",
  "cliente desconhecido", "cliente indefinido",
  "sem cliente", "sem vínculo", "sem vinculo", "não encontrado", "nao encontrado",
]);

/**
 * RODADA 38 — o nome do escritório NUNCA pode ser usado como cliente/pagador.
 * Quando não é possível resolver o cliente, exibimos um estado explícito de
 * pendência (e o reparo automático cuida de completar o vínculo).
 */
const PENDING_LABEL = "Cliente em identificação";
const UNSYNCED_LABEL = "⚠️ Cliente não sincronizado";

const OFFICE_NAME_PATTERNS = [
  /escrit[oó]rio\s+sueli/i,
  /^matriz\b.*sueli/i,
  /^sueli\s+pereira\s+dias$/i,
];

/** Nome do próprio escritório/conta — inválido como cliente de uma cobrança. */
export function isOfficeName(value?: string | null): boolean {
  if (!value) return false;
  const v = value.trim();
  return OFFICE_NAME_PATTERNS.some((re) => re.test(v));
}


export function isCustomerIdLike(value?: string | null): boolean {
  if (!value) return false;
  const v = value.trim().toLowerCase();
  return ID_PREFIXES.some((p) => v.startsWith(p));
}

export function isPlaceholderName(value?: string | null): boolean {
  if (!value) return true;
  const v = value.trim();
  if (!v) return true;
  if (PLACEHOLDER_VALUES.has(v.toLowerCase())) return true;
  if (/^\(?\s*\d{1,2}\s*\/\s*\d{1,2}\s*\)?$/.test(v)) return true;
  return isCustomerIdLike(v);
}

export type ResolveSource =
  | "saved" | "processo" | "funcionario"
  | "asaas_customer" | "asaas_charge"
  | "advbox_client" | "advbox_transaction" | "advbox_lawsuit"
  | "local_tables" | "contraparte" | "pendente"
  | "fallback";

export interface ResolveCustomerNameInput {
  saved?: string | null;
  cliente?: string | null;
  customerName?: string | null;
  personName?: string | null;
  nomeCliente?: string | null;
  pagadorNome?: string | null;
  responsavelNome?: string | null;
  contraparte?: string | null;
  funcionarioNome?: string | null;
  asaasCustomerId?: string | null;
  asaasChargeId?: string | null;
  advboxCustomerId?: number | string | null;
  advboxTransactionId?: number | string | null;
  lawsuitAdvboxId?: number | string | null;
  /** Texto/numérico/uuid — usado pra resolver processo */
  processoId?: string | number | null;
  /** Tipo do lançamento — define o fallback contextual */
  tipo?: string | null;
  /** Campos extras para fallback institucional contextual */
  categoria?: string | null;
  descricao?: string | null;

  asaasCustomerNames?: Map<string, string>;
  asaasChargeNames?: Map<string, string>;
  advboxCustomerNames?: Map<number, string>;
  advboxTransactionNames?: Map<string, string>;
  advboxLawsuitNames?: Map<number, string>;
  /** Map UUID processo_id → cliente_nome (tabela processos) */
  processosLocaisNames?: Map<string, string>;
  centroCustoId?: string | null;
  contaId?: string | null;
  centroCustoNames?: Map<string, string>;
  contaNames?: Map<string, string>;

  /** Override do fallback final — default: institucional */
  fallback?: string;
}

export interface ResolvedName {
  name: string;
  source: ResolveSource;
}

function pickFirstValid(...vals: Array<string | null | undefined>): string | null {
  for (const v of vals) if (!isPlaceholderName(v)) return v!.trim();
  return null;
}

function asNumber(v: number | string | null | undefined): number | null {
  if (v == null) return null;
  const n = typeof v === "string" ? Number(v) : v;
  return Number.isFinite(n) && !Number.isNaN(n) ? n : null;
}

export function resolveCustomerNameDetailed(input: ResolveCustomerNameInput): ResolvedName {
  const {
    saved, cliente, customerName, personName, nomeCliente, pagadorNome, responsavelNome, contraparte, funcionarioNome,
    asaasCustomerId, asaasChargeId, advboxCustomerId, advboxTransactionId, lawsuitAdvboxId,
    processoId, tipo, categoria, descricao,
    asaasCustomerNames, asaasChargeNames,
    advboxCustomerNames, advboxTransactionNames, advboxLawsuitNames,
    processosLocaisNames, centroCustoId, contaId, centroCustoNames, contaNames,
    fallback,
  } = input;

  // Cobranças do Asaas: o nome do escritório/conta NUNCA vale como cliente.
  // Nesses casos a fonte de verdade é o customer do Asaas (blocos 7 abaixo).
  const isAsaasLinked = !!(asaasChargeId || asaasCustomerId);

  // 1) próprio registro
  const direct = pickFirstValid(saved, cliente, customerName, personName, nomeCliente, pagadorNome, responsavelNome, contraparte);
  if (direct && !(isAsaasLinked && isOfficeName(direct))) return { name: direct, source: "saved" };

  if (isAsaasLinked) {
    // 1b) prioridade absoluta: customer oficial do Asaas
    const asaasName = pickFirstValid(
      asaasCustomerId ? asaasCustomerNames?.get(asaasCustomerId) : null,
      asaasChargeId ? asaasChargeNames?.get(asaasChargeId) : null,
    );
    if (asaasName && !isOfficeName(asaasName)) {
      return { name: asaasName, source: asaasCustomerId ? "asaas_customer" : "asaas_charge" };
    }
    // não resolvido → pendência explícita, jamais o nome do escritório
    return { name: UNSYNCED_LABEL, source: "pendente" };
  }


  // 2) processo local (UUID) — antes de integrações para preservar vínculos internos
  if (processoId && processosLocaisNames && typeof processoId === "string"
      && /^[0-9a-f-]{36}$/i.test(processoId)) {
    const v = processosLocaisNames.get(processoId);
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "processo" };
  }

  // 3) ADVBOX cliente — cliente_advbox_id ou advbox_customer_id
  if (advboxCustomerNames) {
    const candidates = [asNumber(advboxCustomerId)].filter((x): x is number => x != null);
    for (const id of candidates) {
      const v = advboxCustomerNames.get(id);
      if (!isPlaceholderName(v)) return { name: v!.trim(), source: "advbox_client" };
    }
  }

  // 4) Transação ADVBOX — recupera nome do raw sync, incluindo parcelas sem cliente direto
  if (advboxTransactionId && advboxTransactionNames) {
    const v = advboxTransactionNames.get(String(advboxTransactionId));
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "advbox_transaction" };
  }

  // 5/6) ADVBOX processo — lawsuit_advbox_id e processo_id numérico
  if (advboxLawsuitNames) {
    const ids: number[] = [];
    const a = asNumber(lawsuitAdvboxId);
    if (a != null) ids.push(a);
    const b = asNumber(processoId as any);
    if (b != null) ids.push(b);
    for (const id of ids) {
      const v = advboxLawsuitNames.get(id);
      if (!isPlaceholderName(v)) return { name: v!.trim(), source: "advbox_lawsuit" };
    }
  }

  // 7) Asaas cliente
  if (asaasCustomerId && asaasCustomerNames) {
    const v = asaasCustomerNames.get(asaasCustomerId);
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "asaas_customer" };
  }

  // 7) Asaas cobrança
  if (asaasChargeId && asaasChargeNames) {
    const v = asaasChargeNames.get(asaasChargeId);
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "asaas_charge" };
  }

  // 8/9) tabelas locais e contraparte válida
  const localTableName = pickFirstValid(
    centroCustoId ? centroCustoNames?.get(centroCustoId) : null,
    contaId ? contaNames?.get(contaId) : null,
  );
  if (localTableName) return { name: localTableName, source: "local_tables" };

  const counterpart = pickFirstValid(funcionarioNome, responsavelNome, contraparte);
  if (counterpart) return { name: counterpart, source: funcionarioNome === counterpart ? "funcionario" : "contraparte" };

  // 9) despesa interna — usa categoria ou trecho da descrição como contraparte operacional
  const isDespesa = String(tipo || "").toLowerCase().startsWith("desp");
  if (isDespesa) {
    const cat = pickFirstValid(categoria);
    if (cat) return { name: cat, source: "contraparte" };
    const desc = pickFirstValid(descricao);
    if (desc) {
      const short = desc.length > 60 ? desc.slice(0, 57).trimEnd() + "…" : desc;
      return { name: short, source: "contraparte" };
    }
  }

  // 9) último recurso — NUNCA traço, NUNCA vazio
  if (fallback && !isPlaceholderName(fallback) && !isOfficeName(fallback)) {
    return { name: fallback, source: "fallback" };
  }
  return { name: PENDING_LABEL, source: "pendente" };
}

export function resolveCustomerName(input: ResolveCustomerNameInput): string {
  return resolveCustomerNameDetailed(input).name;
}

/** Alias com o nome pedido pelo produto */
export const resolveNomeExibicaoLancamento = resolveCustomerNameDetailed;
