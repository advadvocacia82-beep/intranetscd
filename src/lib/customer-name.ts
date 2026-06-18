// Resolução central do nome do cliente/contraparte de um lançamento financeiro.
//
// REGRA ABSOLUTA do projeto:
//   NUNCA exibir "Cliente não identificado" / "Cliente desconhecido" / NULL / IDs crus.
//
// Ordem de busca (configurável via input):
//   1) Nome salvo no próprio registro (cliente_nome / customer_name / payer_name)
//   2) Nome do funcionário (despesas — folha/diárias/reembolsos)
//   3) Cache asaas_customers por asaas_customer_id (cus_xxx)
//   4) Cache asaas_charges por asaas_charge_id (cobrança específica)
//   5) Cache advbox_clients por cliente_advbox_id
//   6) Cache advbox_lawsuits → cliente, por lawsuit_advbox_id
//   7) Fallback configurável (default: "—")

const ID_PREFIXES = ["cus_", "customer_", "pay_"];

const PLACEHOLDER_VALUES = new Set([
  "—", "-", "–", "null", "n/a", "na",
  "cliente não identificado", "cliente nao identificado",
  "cliente desconhecido", "cliente indefinido", "sem cliente",
]);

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
  | "fallback";

export interface ResolveCustomerNameInput {
  saved?: string | null;
  funcionarioNome?: string | null;
  asaasCustomerId?: string | null;
  asaasChargeId?: string | null;
  advboxCustomerId?: number | string | null;
  lawsuitAdvboxId?: number | string | null;
  asaasCustomerNames?: Map<string, string>;
  asaasChargeNames?: Map<string, string>;
  advboxCustomerNames?: Map<number, string>;
  advboxLawsuitNames?: Map<number, string>;
  /** Texto exibido quando nada for resolvível. Default: "—" */
  fallback?: string;
}

export interface ResolvedName {
  name: string;
  source: ResolveSource;
}

export function resolveCustomerNameDetailed(input: ResolveCustomerNameInput): ResolvedName {
  const {
    saved, funcionarioNome,
    asaasCustomerId, asaasChargeId, advboxCustomerId, lawsuitAdvboxId,
    asaasCustomerNames, asaasChargeNames, advboxCustomerNames, advboxLawsuitNames,
    fallback = "—",
  } = input;

  if (!isPlaceholderName(saved)) return { name: saved!.trim(), source: "saved" };

  if (asaasCustomerId && asaasCustomerNames) {
    const v = asaasCustomerNames.get(asaasCustomerId);
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "asaas_customer" };
  }

  if (asaasChargeId && asaasChargeNames) {
    const v = asaasChargeNames.get(asaasChargeId);
    if (!isPlaceholderName(v)) return { name: v!.trim(), source: "asaas_charge" };
  }

  if (advboxCustomerId != null && advboxCustomerNames) {
    const id = typeof advboxCustomerId === "string" ? Number(advboxCustomerId) : advboxCustomerId;
    if (!Number.isNaN(id)) {
      const v = advboxCustomerNames.get(id);
      if (!isPlaceholderName(v)) return { name: v!.trim(), source: "advbox_client" };
    }
  }

  if (lawsuitAdvboxId != null && advboxLawsuitNames) {
    const id = typeof lawsuitAdvboxId === "string" ? Number(lawsuitAdvboxId) : lawsuitAdvboxId;
    if (!Number.isNaN(id)) {
      const v = advboxLawsuitNames.get(id);
      if (!isPlaceholderName(v)) return { name: v!.trim(), source: "advbox_lawsuit" };
    }
  }

  if (!isPlaceholderName(funcionarioNome)) return { name: funcionarioNome!.trim(), source: "funcionario" };

  return { name: fallback, source: "fallback" };
}

export function resolveCustomerName(input: ResolveCustomerNameInput): string {
  return resolveCustomerNameDetailed(input).name;
}
