// Regras únicas para emitir documentos de cobrança (2ª via da parcela e carnê).
// Princípio: o identificador é SEMPRE o payment_id do Asaas. Nada de buscar
// parcela por nome, valor, vencimento ou competência/mês.
import { asaasLer } from "./asaas-leitura.ts";
import { PAID_GATEWAY, DEAD_GATEWAY, mask } from "./asaas-cobranca.ts";

/** Data de hoje em America/Fortaleza (YYYY-MM-DD), independente do fuso do servidor. */
export function hojeFortaleza(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Competência (YYYY-MM) de hoje em America/Fortaleza. */
export function competenciaFortaleza(): string {
  return hojeFortaleza().slice(0, 7);
}

export type MotivoBloqueio =
  | "COBRANCA_INEXISTENTE"
  | "PARCELA_PAGA"
  | "PARCELA_CANCELADA"
  | "DIVERGENCIA"
  | "SEM_BOLETO"
  | "SEM_CARNE";

export interface AvaliacaoParcela {
  pode_emitir: boolean;
  codigo?: MotivoBloqueio;
  mensagem?: string;
  status_gateway: string | null;
  paga: boolean;
}

/** Decide, a partir do status real do provedor, se a 2ª via pode ser emitida. */
export function avaliarParcela(payment: Record<string, any> | null): AvaliacaoParcela {
  if (!payment?.id) {
    return {
      pode_emitir: false,
      codigo: "COBRANCA_INEXISTENTE",
      mensagem:
        "Não foi possível confirmar esta cobrança no Asaas. Atualize a situação ou solicite a correção.",
      status_gateway: null,
      paga: false,
    };
  }
  const status = String(payment.status ?? "").toUpperCase();
  if (PAID_GATEWAY.includes(status)) {
    return {
      pode_emitir: false,
      codigo: "PARCELA_PAGA",
      mensagem: "Esta parcela já está paga no Asaas. A 2ª via não pode ser emitida.",
      status_gateway: status,
      paga: true,
    };
  }
  if (DEAD_GATEWAY.includes(status) || payment.deleted === true) {
    return {
      pode_emitir: false,
      codigo: "PARCELA_CANCELADA",
      mensagem:
        status === "REFUNDED" || status === "REFUND_REQUESTED"
          ? "Esta cobrança foi estornada no Asaas. Não é possível emitir boleto."
          : "Esta cobrança está cancelada/excluída no Asaas. Não é possível emitir boleto.",
      status_gateway: status,
      paga: false,
    };
  }
  return { pode_emitir: true, status_gateway: status, paga: false };
}

/** Confere se a cobrança do Asaas é exatamente a parcela selecionada na Intranet. */
export function conferirIdentidade(
  payment: Record<string, any>,
  esperado: { due_date?: string | null; value?: number | null; customer_id?: string | null },
): { ok: boolean; divergencias: string[] } {
  const divergencias: string[] = [];
  const venc = String(payment.dueDate ?? "").slice(0, 10);
  if (esperado.due_date && venc && venc !== String(esperado.due_date).slice(0, 10)) {
    divergencias.push("vencimento");
  }
  if (
    typeof esperado.value === "number" &&
    Number.isFinite(esperado.value) &&
    Math.abs(Number(payment.value ?? 0) - esperado.value) > 0.009
  ) {
    divergencias.push("valor");
  }
  if (esperado.customer_id && payment.customer && payment.customer !== esperado.customer_id) {
    divergencias.push("cliente");
  }
  return { ok: divergencias.length === 0, divergencias };
}

/** Assinatura do PDF: muda sempre que status, vencimento, valor ou tipo mudam. */
export function assinaturaParcela(payment: Record<string, any>): string {
  return [
    payment.id,
    String(payment.status ?? ""),
    String(payment.dueDate ?? "").slice(0, 10),
    Number(payment.value ?? 0).toFixed(2),
    String(payment.billingType ?? ""),
  ].join("|");
}

/** Assinatura do carnê: muda quando qualquer parcela do carnê muda. */
export function assinaturaCarne(payments: Record<string, any>[]): string {
  return payments
    .map((p) => assinaturaParcela(p))
    .sort()
    .join(";");
}

/** Hash curto e estável (djb2) usado no nome do arquivo em cache. */
export function hashCurto(texto: string): string {
  let h = 5381;
  for (let i = 0; i < texto.length; i += 1) {
    h = ((h << 5) + h + texto.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

/** Busca a cobrança ao vivo no Asaas pelo ID exato. */
export async function buscarPayment(paymentId: string): Promise<Record<string, any> | null> {
  const r = await asaasLer(`/payments/${encodeURIComponent(paymentId)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.data?.errors?.[0]?.description || "Falha ao consultar o Asaas.");
  return r.data ?? null;
}

/** Lista todas as parcelas de um carnê (installment) diretamente no Asaas. */
export async function listarParcelasCarne(installmentId: string): Promise<Record<string, any>[]> {
  const out: Record<string, any>[] = [];
  for (let offset = 0; offset < 500; offset += 100) {
    const r = await asaasLer(
      `/payments?installment=${encodeURIComponent(installmentId)}&limit=100&offset=${offset}`,
    );
    if (!r.ok) throw new Error("Falha ao listar as parcelas do carnê no Asaas.");
    const data: Record<string, any>[] = r.data?.data ?? [];
    out.push(...data);
    if (!r.data?.hasMore) break;
  }
  return out;
}

/** Auditoria: nunca gravamos chave de API, token ou linha digitável completa. */
export async function logDocumento(
  service: any,
  entrada: {
    user_id?: string | null;
    operacao: "segunda_via" | "carne" | "cancelar_parcela";
    asaas_id?: string | null;
    installment_id?: string | null;
    lancamento_id?: string | null;
    customer_name?: string | null;
    installment_number?: number | null;
    due_date?: string | null;
    value?: number | null;
    status_gateway?: string | null;
    resultado: "ok" | "bloqueado" | "erro";
    motivo?: string | null;
    duracao_ms?: number | null;
  },
) {
  try {
    await service.from("asaas_documento_log").insert({
      ...entrada,
      user_id: entrada.user_id && entrada.user_id !== "service-role" ? entrada.user_id : null,
    });
  } catch (e) {
    console.warn("[asaas-documento] log falhou", String(e));
  }
  console.log("[asaas-documento]", entrada.operacao, {
    asaas_id: mask(entrada.asaas_id),
    installment_id: mask(entrada.installment_id),
    status: entrada.status_gateway,
    resultado: entrada.resultado,
    motivo: entrada.motivo ?? null,
    duracao_ms: entrada.duracao_ms ?? null,
  });
}

/** Busca o cliente no Asaas (somente leitura) para conferência de identidade. */
export async function buscarCustomer(customerId: string): Promise<Record<string, any> | null> {
  if (!customerId) return null;
  const r = await asaasLer(`/customers/${encodeURIComponent(customerId)}`);
  if (!r.ok) return null;
  return r.data ?? null;
}

/** CPF/CNPJ parcialmente oculto: só os últimos dígitos ficam visíveis. */
export function cpfMascarado(doc?: string | null): string | null {
  const d = String(doc ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 11) return `***.***.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14) return `**.***.${d.slice(5, 8)}/****-${d.slice(12)}`;
  return `***${d.slice(-3)}`;
}

/** Registra o caso na aba Inconsistências (nunca cria nem altera cobrança). */
export async function registrarInconsistencia(
  service: any,
  entrada: {
    tipo: string;
    asaas_id?: string | null;
    lancamento_id?: string | null;
    cliente_nome?: string | null;
    descricao?: string | null;
    vencimento?: string | null;
    valor_sistema?: number | null;
    valor_gateway?: number | null;
    status_sistema?: string | null;
    status_gateway?: string | null;
    divergencia?: string | null;
    detalhes?: Record<string, unknown> | null;
  },
) {
  try {
    await service.from("fin_inconsistencias").insert({
      ...entrada,
      situacao: "aberta",
      detectado_em: new Date().toISOString(),
    });
  } catch (e) {
    console.warn("[asaas-documento] inconsistência não registrada", String(e));
  }
}
