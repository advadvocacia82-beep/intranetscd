// Resolução central do nome do cliente. Nunca retorna ID cru ("cus_...");
// se nada for resolvível, retorna "Cliente não identificado".
//
// Ordem de prioridade:
//   1) nome salvo no próprio lançamento/transação;
//   2) cache de cliente Asaas (Map<string, string> opcional);
//   3) cache de cliente ADVBox (Map<number, string> opcional);
//   4) "Cliente não identificado" (nunca expõe o ID).

const ID_PREFIXES = ["cus_", "customer_"];

export function isCustomerIdLike(value?: string | null): boolean {
  if (!value) return false;
  const v = value.trim().toLowerCase();
  return ID_PREFIXES.some((p) => v.startsWith(p));
}

export function isPlaceholderName(value?: string | null): boolean {
  if (!value) return true;
  const v = value.trim();
  if (!v) return true;
  if (["—", "-", "–", "null", "NULL", "Cliente não identificado", "cliente não identificado"].includes(v)) return true;
  if (v.toLowerCase() === "null") return true;
  return isCustomerIdLike(v);
}

export interface ResolveCustomerNameInput {
  /** Nome salvo no próprio registro (lançamento, cobrança, transação). */
  saved?: string | null;
  /** ID do cliente no Asaas (cus_...). */
  asaasCustomerId?: string | null;
  /** ID do cliente no ADVBox. */
  advboxCustomerId?: number | string | null;
  /** Mapa cus_id → nome (cache em memória vindo de asaas_customers). */
  asaasCustomerNames?: Map<string, string>;
  /** Mapa advbox_id → nome (cache vindo de advbox_clients). */
  advboxCustomerNames?: Map<number, string>;
}

export function resolveCustomerName(input: ResolveCustomerNameInput): string {
  const { saved, asaasCustomerId, advboxCustomerId, asaasCustomerNames, advboxCustomerNames } = input;

  if (!isPlaceholderName(saved)) return saved!.trim();

  if (asaasCustomerId && asaasCustomerNames) {
    const fromAsaas = asaasCustomerNames.get(asaasCustomerId);
    if (!isPlaceholderName(fromAsaas)) return fromAsaas!.trim();
  }

  if (advboxCustomerId != null && advboxCustomerNames) {
    const id = typeof advboxCustomerId === "string" ? Number(advboxCustomerId) : advboxCustomerId;
    if (!Number.isNaN(id)) {
      const fromAdvbox = advboxCustomerNames.get(id);
      if (!isPlaceholderName(fromAdvbox)) return fromAdvbox!.trim();
    }
  }

  return "Cliente não identificado";
}
