// Ligações reais do endereço do tomador (Asaas, cadastro de clientes do ADVBox, consulta de CEP e banco).
import { asaasFetch } from "./asaas-client.ts";
import { registrarEvento } from "./asaas-nfse.ts";
import { ADVBOX_BASE } from "./advbox.ts";
import type { DepsEndereco } from "./nfse-endereco.ts";
import { digitos, ehErroDeEndereco } from "./nfse-endereco-regras.ts";

const CAMPOS_ADVBOX = "advbox_id, name, cpf_digits, cnpj, document, raw";

/** Consulta direta ao ADVBox pelo CPF/CNPJ (mesma chamada do cadastro de clientes), para quem ainda não está na cópia local. */
async function advboxAoVivo(doc: string): Promise<any[]> {
  const token = Deno.env.get("ADVBOX_API_TOKEN");
  if (!token) return [];
  try {
    const r = await fetch(`${ADVBOX_BASE}/customers?identification=${encodeURIComponent(doc)}&limit=50`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) { console.error("[nfse endereço] ADVBox", r.status); return []; }
    const j = await r.json().catch(() => null);
    const lista = Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : Array.isArray(j?.customers) ? j.customers : [];
    return lista.filter((c: any) => c?.id && digitos(c.identification) === doc).map((c: any) => ({ advbox_id: Number(c.id), name: c.name, raw: c }));
  } catch (e) { console.error("[nfse endereço] ADVBox:", (e as Error).message); return []; }
}

/** `aoVivo`: sem resultado na cópia local, pergunta direto ao ADVBox (não usado na atualização em lote, para poupar o limite de consultas). */
export function depsEndereco(sb: any, opts: { aoVivo?: boolean } = {}): DepsEndereco {
  return {
    asaas: (path, init) => asaasFetch(path, init),
    advboxPorDocumento: async (doc) => {
      const { data } = await sb.from("advbox_clients").select(CAMPOS_ADVBOX).or(`cpf_digits.eq.${doc},document.eq.${doc},cnpj.eq.${doc}`).limit(20);
      if (data?.length || !opts.aoVivo) return data ?? [];
      return advboxAoVivo(doc);
    },
    advboxPorNome: async (nome) => {
      const partes = String(nome).trim().replace(/[%_,()]/g, " ").split(/\s+/).filter(Boolean);
      if (partes.length < 2) return [];
      const { data } = await sb.from("advbox_clients").select(CAMPOS_ADVBOX).ilike("name", `${partes[0]}%${partes[partes.length - 1]}`).limit(50);
      return data ?? [];
    },
    cep: async (cep) => {
      try {
        const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(4000) });
        const j = await r.json();
        return j?.erro || !j?.localidade ? null : { logradouro: j.logradouro ?? "", bairro: j.bairro ?? "", cidade: j.localidade, uf: j.uf ?? "" };
      } catch { return null; }
    },
    evento: async (e) => { await registrarEvento(sb, e); },
    guardarCliente: async (c) => { await sb.from("asaas_customers").update({ raw_payload: c, updated_at: new Date().toISOString() }).eq("asaas_id", c.id); },
  };
}

const TIPOS = ["ENDERECO_DO_ADVBOX", "ENDERECO_DIGITADO"];
/** O endereço foi confirmado antes de a nota existir: liga o registro ao histórico da nota emitida em seguida. */
export async function vincularEnderecoANota(sb: any, customer: string | null | undefined, notaId: string | null | undefined) {
  if (!customer || !notaId) return;
  const desde = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { error } = await sb.from("fin_notas_fiscais_eventos").update({ nota_id: notaId })
    .is("nota_id", null).in("tipo", TIPOS).eq("detalhes->>customer", customer).gte("created_at", desde);
  if (error) console.error("[nfse endereço] vínculo:", error.message);
}

/**
 * Emissão automática parada por falta de endereço: a nota aparece em "Precisam de atenção" (nada foi ao Asaas).
 * Um aviso por cobrança: se já existe, só atualiza o texto.
 */
export async function registrarPendenciaDeEndereco(sb: any, p: {
  payment: string; customer: string | null; customer_name: string | null; valor: number; data_efetiva: string; motivo: string;
  cfg: { descricao_padrao?: string | null; observacoes_padrao?: string | null; municipal_service_code?: string | null; municipal_service_id?: string | null; municipal_service_name?: string | null; impostos?: unknown };
}) {
  const { data: ja } = await sb.from("fin_notas_fiscais").select("id, erro").eq("asaas_payment_id", p.payment).eq("status", "FALHA_ENVIO").eq("origem", "automatica").is("asaas_invoice_id", null);
  const existente = (ja ?? []).find((n: any) => ehErroDeEndereco(n.erro));
  if (existente) { await sb.from("fin_notas_fiscais").update({ erro: p.motivo, updated_at: new Date().toISOString() }).eq("id", existente.id); return existente.id; }
  const { data: nova, error } = await sb.from("fin_notas_fiscais").insert({
    asaas_payment_id: p.payment, asaas_customer_id: p.customer, customer_name: p.customer_name, origem: "automatica", status: "FALHA_ENVIO",
    valor: p.valor, data_efetiva: p.data_efetiva, descricao_servico: p.cfg.descricao_padrao ?? null, observacoes: p.cfg.observacoes_padrao ?? null,
    municipal_service_code: p.cfg.municipal_service_code || null, municipal_service_id: p.cfg.municipal_service_id || null,
    municipal_service_name: p.cfg.municipal_service_name || null, impostos: p.cfg.impostos ?? {}, erro: p.motivo,
  }).select("id").maybeSingle();
  if (error) { console.error("[nfse endereço] pendência:", error.message); return null; }
  await registrarEvento(sb, { nota_id: nova?.id ?? null, tipo: "ENDERECO_PENDENTE", status_novo: "FALHA_ENVIO", mensagem: p.motivo });
  return nova?.id ?? null;
}
