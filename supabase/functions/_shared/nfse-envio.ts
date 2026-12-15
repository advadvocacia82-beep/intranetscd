// Agente de envio da NFS-e ao cliente — ligações reais (Asaas, Z-API do escritório, IA, PrintNode).
// A lógica fica em nfse-envio-core.ts; aqui só entram as dependências do servidor.
import { asaasFetch } from "./asaas-client.ts";
import { callAI } from "./ai-client.ts";
import { getZapiCredentials, phoneExists } from "./zapi-client.ts";
import { imprimirNoPrintNode } from "./printnode.ts";
import { saudacaoIaValida } from "./nfse-envio-regras.ts";
import {
  cancelarEnvioPendente, enviarAoCliente, guardarPdf, prepararEnvioCore, type EnvioDeps,
} from "./nfse-envio-core.ts";

/** Baixa o PDF oficial e confere a assinatura do arquivo (%PDF). */
export async function baixarPdfOficial(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { headers: { Accept: "application/pdf", "User-Agent": "IntranetSCD/1.0" }, redirect: "follow" });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 5 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return null;
    return bytes;
  } catch (e) {
    console.error("[nfse-envio] baixarPdf:", (e as Error).message);
    return null;
  }
}

export const depsReais: EnvioDeps = {
  async buscarInvoice(id) {
    const r = await asaasFetch(`/invoices/${encodeURIComponent(id)}`);
    return r.ok ? r.data : null;
  },
  baixarPdf: baixarPdfOficial,
  async telefoneExiste(telefone) {
    const r = await phoneExists(getZapiCredentials("atendimento"), telefone);
    return r.checked ? r.exists : null;
  },
  // A IA escreve SÓ a saudação. Número, valor, datas e dados da nota vêm sempre do banco (montarMensagem).
  async saudacaoIa(nome) {
    const r = await callAI({
      system: "Você escreve apenas uma saudação curta e cordial, em português do Brasil, para um cliente de um escritório de advocacia. " +
        "Responda com UMA frase de no máximo 12 palavras, sem números, sem valores, sem datas, sem emojis e sem assinatura.",
      prompt: `Nome do cliente: ${nome}. Escreva somente a saudação (ex.: "Olá, ${nome}, tudo bem?").`,
      maxTokens: 60, temperature: 0.7,
    });
    const t = String(r.text ?? "").trim().replace(/^["“]|["”]$/g, "");
    return saudacaoIaValida(t) ? t : null;
  },
  imprimirDireto: imprimirNoPrintNode,
  agora: () => new Date(),
};

/** Chamar sempre que a nota passar para AUTHORIZED. Nunca lança. */
export function prepararEnvio(sb: any, notaId: string) {
  return prepararEnvioCore(sb, notaId, depsReais);
}
export { cancelarEnvioPendente, enviarAoCliente, guardarPdf };
