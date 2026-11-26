// Proteção global contra cobrança indevida e duplicidade de parcela.
//
// Duas garantias:
// 1) `cobrancaIrmas` identifica todas as cobranças que representam a MESMA
//    parcela do mesmo contrato/cliente (mesmo CPF, mesmo valor, mesmo
//    "Parcela X de Y" e vencimento no mesmo mês), mesmo quando o provedor
//    recebeu registros duplicados em datas ligeiramente diferentes.
// 2) `avaliarCobranca` decide se a cobrança pode ser enviada ao cliente:
//    nunca enviamos quando a parcela já foi paga (aqui, no provedor ou em
//    QUALQUER cobrança irmã), quando a cobrança foi substituída, quando o
//    lançamento foi excluído ou quando o provedor não reconhece a cobrança.

import { PAID_GATEWAY, DEAD_GATEWAY, validarCobranca, mask } from "./asaas-cobranca.ts";

export interface ParcelaRef {
  asaas_id?: string | null;
  customer_cpf_cnpj?: string | null;
  value?: number | string | null;
  due_date?: string | null;
  description?: string | null;
}

/** "Parcela 2 de 3. HONORÁRIOS" → "2/3". Sem parcela explícita → null. */
export function parcelaToken(description?: string | null): string | null {
  const m = String(description ?? "").match(/parcela\s*(\d+)\s*(?:de|\/)\s*(\d+)/i);
  return m ? `${Number(m[1])}/${Number(m[2])}` : null;
}

function digits(v: unknown): string {
  return String(v ?? "").replace(/\D+/g, "");
}

function mesmoMes(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  return String(a).slice(0, 7) === String(b).slice(0, 7);
}

/**
 * Cobranças que representam a mesma parcela (inclui a própria, quando existir).
 * Critério determinístico: CPF + valor + token de parcela + mês de vencimento.
 * Sem CPF ou sem valor não há como afirmar equivalência — retorna vazio.
 */
export async function cobrancasIrmas(service: any, ref: ParcelaRef) {
  const cpf = digits(ref.customer_cpf_cnpj);
  const valor = Number(ref.value);
  if (!cpf || !Number.isFinite(valor) || valor <= 0) return [];

  const { data } = await service
    .from("asaas_charges")
    .select(
      "id, asaas_id, status, value, due_date, description, payment_date, paid_value, replaced_by_charge_id, customer_cpf_cnpj, created_at",
    )
    .eq("customer_cpf_cnpj", cpf)
    .limit(500);

  const token = parcelaToken(ref.description);
  return (data ?? []).filter((c: any) => {
    if (Math.abs(Number(c.value) - valor) > 0.01) return false;
    if (!mesmoMes(c.due_date, ref.due_date)) return false;
    return parcelaToken(c.description) === token;
  });
}

export interface AvaliacaoCobranca {
  permitido: boolean;
  motivo: string | null;
  codigo:
    | "OK"
    | "PARCELA_JA_PAGA"
    | "COBRANCA_SUBSTITUIDA"
    | "LANCAMENTO_EXCLUIDO"
    | "COBRANCA_INEXISTENTE"
    | "COBRANCA_INVALIDA"
    | "COBRANCA_DUPLICADA";
  charge_paga_id?: string | null;
}

/**
 * Guardião obrigatório antes de QUALQUER envio de cobrança ao cliente
 * (WhatsApp, e-mail, manual ou automático).
 * `consultarGateway` desligado só em contextos de altíssimo volume.
 */
export async function avaliarCobranca(
  service: any,
  charge: {
    asaas_id: string;
    status?: string | null;
    value?: number | null;
    due_date?: string | null;
    description?: string | null;
    customer_cpf_cnpj?: string | null;
    replaced_by_charge_id?: string | null;
  },
  opts: { consultarGateway?: boolean; origem?: string } = {},
): Promise<AvaliacaoCobranca> {
  const ok: AvaliacaoCobranca = { permitido: true, motivo: null, codigo: "OK" };

  if (charge.replaced_by_charge_id) {
    return {
      permitido: false,
      codigo: "COBRANCA_SUBSTITUIDA",
      motivo: "Cobrança substituída por outra — não deve ser cobrada.",
    };
  }
  if (charge.status && PAID_GATEWAY.includes(String(charge.status))) {
    return { permitido: false, codigo: "PARCELA_JA_PAGA", motivo: "Cobrança já paga.", charge_paga_id: charge.asaas_id };
  }
  if (charge.status && DEAD_GATEWAY.includes(String(charge.status))) {
    return { permitido: false, codigo: "COBRANCA_INVALIDA", motivo: `Cobrança em estado ${charge.status}.` };
  }

  // Lançamento vinculado: pago ou excluído → nunca cobrar.
  // Pode haver mais de um lançamento apontando para a mesma cobrança (vínculo
  // duplicado). `.maybeSingle()` falharia em silêncio e o guardião deixaria de
  // checar pago/excluído; aqui avaliamos todos: qualquer um pago bloqueia, e
  // só conta como excluído se TODOS estiverem excluídos.
  const { data: lancs } = await service
    .from("fin_lancamentos")
    .select("id, status, deleted_at, data_pagamento")
    .eq("asaas_charge_id", charge.asaas_id);
  const lancLista: any[] = lancs ?? [];
  const lancAtivos = lancLista.filter((l) => !l.deleted_at);
  const lanc: any =
    lancAtivos.find((l) => ["pago", "recebido"].includes(String(l.status)) || l.data_pagamento) ??
    lancAtivos[0] ??
    (lancLista.length > 0 ? lancLista[0] : null);

  if (lanc?.deleted_at) {
    return {
      permitido: false,
      codigo: "LANCAMENTO_EXCLUIDO",
      motivo: "Lançamento vinculado foi excluído — cobrança descontinuada.",
    };
  }
  if (lanc && (["pago", "recebido"].includes(String(lanc.status)) || lanc.data_pagamento)) {
    return {
      permitido: false,
      codigo: "PARCELA_JA_PAGA",
      motivo: "Parcela já quitada no sistema (pagamento registrado).",
      charge_paga_id: charge.asaas_id,
    };
  }

  // Parcela paga em QUALQUER cobrança irmã (duplicidade histórica).
  const irmas = await cobrancasIrmas(service, charge);
  for (const irma of irmas) {
    if (irma.asaas_id === charge.asaas_id) continue;
    if (PAID_GATEWAY.includes(String(irma.status))) {
      return {
        permitido: false,
        codigo: "PARCELA_JA_PAGA",
        motivo: "Esta parcela já foi paga em outra cobrança do mesmo contrato.",
        charge_paga_id: irma.asaas_id,
      };
    }
    const { data: lancsIrma } = await service
      .from("fin_lancamentos")
      .select("status, deleted_at, data_pagamento")
      .eq("asaas_charge_id", irma.asaas_id);
    const lancIrmaPago = (lancsIrma ?? []).some(
      (l: any) => !l.deleted_at && (["pago", "recebido"].includes(String(l.status)) || l.data_pagamento),
    );
    if (lancIrmaPago) {
      return {
        permitido: false,
        codigo: "PARCELA_JA_PAGA",
        motivo: "Esta parcela já consta paga em outro registro do mesmo contrato.",
        charge_paga_id: irma.asaas_id,
      };
    }
  }

  // Duplicidade em aberto: cobrar apenas UMA cobrança por parcela.
  // Canônica = cobrança mais recente em aberto (as anteriores são resíduo de
  // gerações duplicadas). As demais são bloqueadas e registradas.
  const abertas = irmas.filter(
    (c: any) =>
      !c.replaced_by_charge_id &&
      ["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS", "UNDEFINED"].includes(String(c.status)),
  );
  if (abertas.length > 1) {
    const canonica = abertas
      .slice()
      .sort((a: any, b: any) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")))[0];
    if (canonica && canonica.asaas_id !== charge.asaas_id) {
      return {
        permitido: false,
        codigo: "COBRANCA_DUPLICADA",
        motivo: "Existe outra cobrança em aberto para esta mesma parcela — cobrança duplicada não é enviada.",
        charge_paga_id: null,
      };
    }
  }

  // Verdade final: o provedor.
  if (opts.consultarGateway !== false) {
    try {
      const v = await validarCobranca(service, {
        asaasId: charge.asaas_id,
        lancamentoId: lanc?.id ?? null,
        origem: opts.origem ?? "guarda-cobranca",
        userId: null,
      });
      if (v.paga) {
        return {
          permitido: false,
          codigo: "PARCELA_JA_PAGA",
          motivo: "O provedor financeiro confirmou o pagamento desta cobrança.",
          charge_paga_id: charge.asaas_id,
        };
      }
      if (v.status_gateway === "INEXISTENTE") {
        return {
          permitido: false,
          codigo: "COBRANCA_INEXISTENTE",
          motivo: "Cobrança não existe no provedor financeiro.",
        };
      }
      if (!v.valida) {
        return { permitido: false, codigo: "COBRANCA_INVALIDA", motivo: "Cobrança cancelada/estornada no provedor." };
      }
    } catch (e) {
      // Indisponibilidade do provedor não deve gerar cobrança às cegas.
      console.warn("[cobranca-parcela] provedor indisponível para", mask(charge.asaas_id), String(e));
      return {
        permitido: false,
        codigo: "COBRANCA_INVALIDA",
        motivo: "Não foi possível confirmar a cobrança no provedor — envio suspenso por segurança.",
      };
    }
  }

  return ok;
}
