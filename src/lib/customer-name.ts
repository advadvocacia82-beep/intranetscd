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

const INSTITUTIONAL_FALLBACK = "Escritório Sueli Pereira Dias";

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
  return isCustomerIdLike(v);
}

export type ResolveSource =
  | "saved" | "funcionario"
  | "asaas_customer" | "asaas_charge"
  | "advbox_client" | "advbox_lawsuit"
  | "processo_local" | "categoria_descricao"
  | "fallback";

export interface ResolveCustomerNameInput {
  saved?: string | null;
  funcionarioNome?: string | null;
  asaasCustomerId?: string | null;
  asaasChargeId?: string | null;
  advboxCustomerId?: number | string | null;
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
  advboxLawsuitNames?: Map<number, string>;
  /** Map UUID processo_id → cliente_nome (tabela processos) */
  processosLocaisNames?: Map<string, string>;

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
    saved, funcionarioNome,
    asaasCustomerId, asaasChargeId, advboxCustomerId, lawsuitAdvboxId,
    processoId, tipo, categoria, descricao,
    asaasCustomerNames, asaasChargeNames,
    advboxCustomerNames, advboxLawsuitNames,
    processosLocaisNames,
    fallback,
  } = input;

  // 1) próprio registro
  const direct = pickFirstValid(saved);
  if (direct) return { name: direct, source: "saved" };

  // 2) Asaas cliente
  if (asaasCustomerId && asaasCustomerNames) {
    const v = asaasCustomerNames.get(asaasCustomerId);
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "asaas_customer" };
  }

  // 3) Asaas cobrança
  if (asaasChargeId && asaasChargeNames) {
    const v = asaasChargeNames.get(asaasChargeId);
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "asaas_charge" };
  }

  // 4) ADVBOX cliente — tenta cliente_advbox_id e depois advbox_customer_id
  if (advboxCustomerNames) {
    const candidates = [asNumber(advboxCustomerId)].filter((x): x is number => x != null);
    for (const id of candidates) {
      const v = advboxCustomerNames.get(id);
      if (!isPlaceholderName(v)) return { name: v!.trim(), source: "advbox_client" };
    }
  }

  // 5) ADVBOX processo — lawsuit_advbox_id e processo_id numérico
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

  // 6) processo local (UUID)
  if (processoId && processosLocaisNames && typeof processoId === "string"
      && /^[0-9a-f-]{36}$/i.test(processoId)) {
    const v = processosLocaisNames.get(processoId);
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "processo_local" };
  }

  // 7) funcionário
  const fnNome = pickFirstValid(funcionarioNome);
  if (fnNome) return { name: fnNome, source: "funcionario" };

  // 8) despesa interna — usa categoria ou trecho da descrição
  const isDespesa = String(tipo || "").toLowerCase().startsWith("desp");
  if (isDespesa) {
    const cat = pickFirstValid(categoria);
    if (cat) return { name: cat, source: "categoria_descricao" };
    const desc = pickFirstValid(descricao);
    if (desc) {
      const short = desc.length > 60 ? desc.slice(0, 57).trimEnd() + "…" : desc;
      return { name: short, source: "categoria_descricao" };
    }
  }

  // 9) último recurso — NUNCA traço, NUNCA vazio
  return { name: fallback && !isPlaceholderName(fallback) ? fallback : INSTITUTIONAL_FALLBACK, source: "fallback" };
}

export function resolveCustomerName(input: ResolveCustomerNameInput): string {
  return resolveCustomerNameDetailed(input).name;
}

/** Alias com o nome pedido pelo produto */
export const resolveNomeExibicaoLancamento = resolveCustomerNameDetailed;
