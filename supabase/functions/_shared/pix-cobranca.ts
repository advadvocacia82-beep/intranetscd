// Fluxo do "Gerar Pix" de uma cobrança que JÁ EXISTE no Asaas.
// Nunca cria cobrança, nunca dá baixa e nunca usa chave avulsa: só lê o QR Code
// da própria cobrança (GET /payments/{id}/pixQrCode). As chamadas externas entram por `deps`
// para os testes rodarem sem Asaas nem Z-API.
import {
  chaveEnvioPix, montarMensagemPix, normalizarTelefone, podeGerarPix, valorAtualizado, validadeParaBanco,
} from "./pix-regras.ts";

export interface QrPix { ok: boolean; http: number; payload: string | null; encodedImage: string | null; expirationDate: string | null; corpo?: any; codigo?: string; mensagem?: string }

export interface DepsPix {
  /** Cobrança ao vivo no Asaas; null quando não existe. */
  buscarPayment: (asaasId: string) => Promise<Record<string, any> | null>;
  /** QR Code dinâmico da própria cobrança. */
  buscarQr: (asaasId: string) => Promise<QrPix>;
  /** Hoje em Fortaleza (AAAA-MM-DD). */
  hoje: () => string;
  agora: () => Date;
  /** true = tem WhatsApp, false = não tem, null = não foi possível conferir. */
  validarTelefone?: (telefone: string) => Promise<boolean | null>;
}

export interface PixGerado {
  asaas_id: string; status: string; billing_type: string | null;
  payload: string; qr_image: string; validade: string | null; gerado_em: string;
  valor: number; valor_original: number; valor_atualizado: boolean; valor_estimado: boolean; dias_atraso: number;
  vencimento: string | null; descricao: string | null;
  cliente_nome: string | null; cliente_telefone: string | null; tem_boleto: boolean;
}
export type Falha = { ok: false; http: number; codigo: string; erro: string };

const falha = (http: number, codigo: string, erro: string): Falha => ({ ok: false, http, codigo, erro });

/** Busca o QR Code na hora, grava na cobrança e devolve tudo. Sempre gera um novo. */
export async function gerarPixDaCobranca(sb: any, deps: DepsPix, asaasId: string): Promise<{ ok: true; pix: PixGerado } | Falha> {
  const payment = await deps.buscarPayment(asaasId);
  if (!payment?.id) return falha(404, "COBRANCA_INEXISTENTE", "Esta cobrança não existe no Asaas. Atualize a situação da cobrança.");
  const av = podeGerarPix(payment.status, payment.deleted === true);
  if (!av.pode) return falha(409, av.codigo!, av.motivo!);

  const qr = await deps.buscarQr(asaasId);
  if (!qr.ok || !qr.payload || !qr.encodedImage) {
    return falha(422, qr.codigo ?? "ASAAS_RECUSOU", qr.mensagem ?? "O Asaas não devolveu o QR Code desta cobrança.");
  }

  const { data: local } = await sb.from("asaas_charges")
    .select("customer_name, customer_phone, asaas_customer_id, description").eq("asaas_id", asaasId).maybeSingle();
  const clienteId = payment.customer ?? local?.asaas_customer_id ?? null;
  const { data: cliente } = clienteId
    ? await sb.from("asaas_customers").select("name, mobile_phone, phone").eq("asaas_id", clienteId).maybeSingle()
    : { data: null };

  const geradoEm = deps.agora().toISOString();
  const { error } = await sb.from("asaas_charges").update({
    pix_qr_code: qr.payload, pix_copia_cola: qr.payload, pix_qr_image: qr.encodedImage,
    pix_expiration_date: validadeParaBanco(qr.expirationDate), pix_gerado_em: geradoEm,
  }).eq("asaas_id", asaasId);
  if (error) console.warn("[pix-cobranca] Pix gerado, mas não gravado na cobrança", error.code);

  const v = valorAtualizado(payment, deps.hoje(), qr.payload);
  return {
    ok: true,
    pix: {
      asaas_id: asaasId, status: String(payment.status), billing_type: payment.billingType ?? null,
      payload: qr.payload, qr_image: qr.encodedImage, validade: qr.expirationDate ?? null, gerado_em: geradoEm,
      valor: v.valor, valor_original: v.original, valor_atualizado: v.atualizado, valor_estimado: v.estimado, dias_atraso: v.diasAtraso,
      vencimento: payment.dueDate ?? null, descricao: payment.description ?? local?.description ?? null,
      cliente_nome: cliente?.name ?? local?.customer_name ?? null,
      cliente_telefone: cliente?.mobile_phone || cliente?.phone || local?.customer_phone || null,
      tem_boleto: !!payment.bankSlipUrl,
    },
  };
}

/**
 * Coloca na fila do WhatsApp do escritório a imagem do QR Code + mensagem com o Copia e Cola.
 * Gera um Pix novo antes, e a chave única (cobrança + dia) impede enviar duas vezes no mesmo dia.
 */
export async function enfileirarPixWhatsApp(sb: any, deps: DepsPix, o: { asaasId: string; telefone?: string | null; userId?: string | null }): Promise<{ ok: true; telefone: string; mensagem: string; pix: PixGerado } | Falha> {
  const g = await gerarPixDaCobranca(sb, deps, o.asaasId);
  if (g.ok === false) return g;
  const pix = g.pix;
  const telefone = normalizarTelefone(o.telefone || pix.cliente_telefone);
  if (!telefone) return falha(400, "SEM_TELEFONE", "Informe um telefone válido com DDD para enviar o Pix.");
  if (deps.validarTelefone && (await deps.validarTelefone(telefone)) === false) {
    return falha(400, "SEM_WHATSAPP", "Este número não tem WhatsApp. Confira o telefone do cliente.");
  }
  const mensagem = montarMensagemPix({ nome: pix.cliente_nome, descricao: pix.descricao, valor: pix.valor, vencimento: pix.vencimento, payload: pix.payload, validade: pix.validade });
  const chave = chaveEnvioPix(o.asaasId, deps.hoje());
  const item = {
    phone: telefone, message: mensagem, message_type: "image", sector: "atendimento",
    media_url: `data:image/png;base64,${pix.qr_image}`, caption: mensagem, category: "pix_cobranca",
    origin_table: "asaas_charges", origin_id: o.asaasId, dedupe_key: chave,
    vary_text: false, scheduled_at: deps.agora().toISOString(), created_by: o.userId ?? null,
  };
  let { error } = await sb.from("whatsapp_send_queue").insert(item);
  if (error?.code === "23505") {
    // Envio de hoje que FALHOU não chegou ao cliente: libera uma nova tentativa.
    const { data: liberados } = await sb.from("whatsapp_send_queue")
      .update({ status: "cancelled", last_error: "Substituído por nova tentativa de envio do Pix" })
      .eq("dedupe_key", chave).eq("status", "failed").select("id");
    if (liberados?.length) ({ error } = await sb.from("whatsapp_send_queue").insert(item));
  }
  if (error) {
    if (error.code === "23505") return falha(409, "JA_ENVIADO_HOJE", "O Pix desta cobrança já foi enviado hoje pelo WhatsApp (ou está na fila). Amanhã é possível enviar de novo.");
    return falha(500, "FILA_ERRO", "Não foi possível colocar a mensagem na fila do WhatsApp.");
  }
  return { ok: true, telefone, mensagem, pix };
}

/** No instante do envio: cobrança que já foi paga ou cancelada não recebe o Pix. */
export async function pixAindaPodeSerEnviado(sb: any, asaasId: string): Promise<{ ok: boolean; motivo?: string }> {
  const { data } = await sb.from("asaas_charges").select("status").eq("asaas_id", asaasId).maybeSingle();
  if (!data) return { ok: false, motivo: "Cobrança não encontrada." };
  const av = podeGerarPix(data.status);
  return av.pode ? { ok: true } : { ok: false, motivo: av.motivo };
}
