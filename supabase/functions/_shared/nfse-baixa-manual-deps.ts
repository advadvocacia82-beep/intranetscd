// Ligações reais da nota por baixa manual (Asaas, banco e endereço do ADVBox), usadas por quem dá a baixa
// (`asaas-baixa-manual`, `asaas-update-charge`) e pela conferência da fila (`asaas-invoices`).
// A nota é emitida NA HORA da baixa; a conferência agendada é só a rede de segurança.
import { asaasFetch } from "./asaas-client.ts";
import { emitirNota, registrarEvento } from "./asaas-nfse.ts";
import { processarFila, processarNota, type Deps, type Desfecho, type NotaNaFila } from "./nfse-baixa-manual.ts";
import { completarAutomatico } from "./nfse-endereco.ts";
import { depsEndereco } from "./nfse-endereco-deps.ts";

export const CAMPOS_FILA = "id, status, lancamento_id, asaas_payment_id, asaas_customer_id, customer_name, valor, descricao_servico, observacoes, municipal_service_code, municipal_service_id, municipal_service_name, impostos, baixa_por, tentativas";
export const hojeFortaleza = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
/** Reserva de quem está processando: outra chamada só pega a nota depois deste tempo. */
const TRAVA_MS = 10 * 60_000;

export function depsBaixa(sb: any): Deps {
  return {
    asaas: (path, init) => asaasFetch(path, init),
    emitir: (input, notaId, userId) => emitirNota(sb, input, "baixa_manual", userId, { notaId }) as any,
    hoje: hojeFortaleza,
    endereco: async (customer, nota) => {
      const r = await completarAutomatico(customer, { notaId: nota.id, userId: null }, depsEndereco(sb, { aoVivo: true }));
      return r.ok === false ? { ok: false, motivo: r.motivo } : { ok: true };
    },
    repo: {
      config: async () => (await sb.from("fin_notas_config").select("emissao_automatica, incluir_baixas_manuais").eq("id", 1).maybeSingle()).data,
      lancamento: async (id) => (await sb.from("fin_lancamentos")
        .select("id, tipo, status, deleted_at, valor, data_pagamento, cliente_nome, cliente_advbox_id, advbox_customer_id").eq("id", id).maybeSingle()).data,
      clienteDoLancamento: async (advboxId) => {
        const { data: c } = await sb.from("advbox_clients").select("name, cpf, cnpj, cpf_digits, document, email, phone").eq("advbox_id", advboxId).maybeSingle();
        return c ? { nome: c.name, documento: c.cpf_digits || c.cpf || c.cnpj || c.document, email: c.email, telefone: c.phone } : null;
      },
      clienteAsaasPorDocumento: async (doc) => {
        const formatado = doc.length === 11 ? doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
        const { data } = await sb.from("asaas_customers").select("asaas_id").in("cpf_cnpj", [doc, formatado]).order("updated_at", { ascending: false }).limit(1);
        return data?.[0]?.asaas_id ?? null;
      },
      mudarSeNaFila: async (id, campos) => {
        const { data } = await sb.from("fin_notas_fiscais").update({ ...campos, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "AGENDADA_BAIXA").select("id");
        return (data ?? []).length > 0;
      },
      evento: async (e) => { await registrarEvento(sb, e); },
    },
  };
}

/** Fila geral: reserva (uma de cada vez, sem repetir) as notas de baixa manual que ninguém está processando e emite. */
export async function processarBaixasManuais(sb: any, limite = 5) {
  const agora = new Date();
  const travaVelha = new Date(agora.getTime() - TRAVA_MS).toISOString();
  const { data: cand } = await sb.from("fin_notas_fiscais").select("id").eq("status", "AGENDADA_BAIXA")
    .lte("enviar_apos", agora.toISOString()).or(`processando_em.is.null,processando_em.lt.${travaVelha}`).order("enviar_apos").limit(limite);
  const reservadas: NotaNaFila[] = [];
  for (const c of cand ?? []) {
    const { data: r } = await sb.from("fin_notas_fiscais").update({ processando_em: agora.toISOString() }).eq("id", c.id).eq("status", "AGENDADA_BAIXA")
      .or(`processando_em.is.null,processando_em.lt.${travaVelha}`).select(CAMPOS_FILA).maybeSingle();
    if (r) reservadas.push(r as NotaNaFila);
  }
  return { na_fila: reservadas.length, ...(await processarFila(reservadas, depsBaixa(sb))) };
}

/**
 * Emite AGORA a nota que a própria baixa acabou de registrar (quem registrou já a deixou reservada).
 * Nunca lança: a baixa não pode falhar por causa da nota — se algo der errado, a conferência da fila tenta depois.
 */
export async function emitirNotaDaBaixaAgora(sb: any, notaId: string | null | undefined, opts: { confiarNoAsaas?: boolean } = {}): Promise<Desfecho | null> {
  if (!notaId) return null;
  try {
    const { data: nota } = await sb.from("fin_notas_fiscais").update({ processando_em: new Date().toISOString() })
      .eq("id", notaId).eq("status", "AGENDADA_BAIXA").select(CAMPOS_FILA).maybeSingle();
    if (!nota) return null;
    return await processarNota(nota as NotaNaFila, depsBaixa(sb), opts);
  } catch (e) {
    console.error("[nfse baixa manual] emissão imediata:", (e as Error).message);
    await sb.from("fin_notas_fiscais").update({ processando_em: null }).eq("id", notaId).eq("status", "AGENDADA_BAIXA");
    return null;
  }
}
