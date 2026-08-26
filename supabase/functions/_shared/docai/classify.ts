// docai/classify.ts — classificação jurídica leve do documento lido.
import { chat, GatewayBlocked } from "./ai.ts";

const MODEL = "google/gemini-3.1-flash-lite";

export const TIPOS_DOCUMENTO = [
  "procuracao", "contrato", "peticao_inicial", "contestacao", "sentenca", "acordao",
  "decisao", "despacho", "recurso", "laudo_medico", "atestado", "exame",
  "documento_pessoal", "comprovante_residencia", "comprovante_pagamento",
  "extrato_bancario", "cnis_inss", "carteira_trabalho", "holerite",
  "certidao", "ata", "email_mensagem", "planilha", "outro",
] as const;

export interface Classificacao {
  document_type: string;
  doc_date: string | null;
  resumo: string;
  partes: string[];
  numero_processo: string | null;
}

function dataValida(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + "T00:00:00Z");
  if (isNaN(d.getTime())) return null;
  const ano = d.getUTCFullYear();
  if (ano < 1950 || ano > new Date().getUTCFullYear() + 1) return null;
  return s;
}

/** Classifica o documento a partir do início do texto real. Nunca lança (exceto bloqueio de IA). */
export async function classificar(
  nomeArquivo: string,
  caminho: string,
  texto: string,
): Promise<Classificacao> {
  const fallback: Classificacao = {
    document_type: "outro", doc_date: null, resumo: "", partes: [], numero_processo: null,
  };
  const amostra = texto.slice(0, 6000);
  if (amostra.replace(/\s/g, "").length < 40) return fallback;

  try {
    const bruto = await chat({
      model: MODEL,
      messages: [
        {
          role: "system",
          content:
            "Você classifica documentos jurídicos brasileiros. Responda SOMENTE com JSON válido, sem markdown. " +
            `Campos: document_type (um de: ${TIPOS_DOCUMENTO.join(", ")}), doc_date (AAAA-MM-DD da data do documento ou null), ` +
            "resumo (1 frase objetiva, máx 200 caracteres), partes (array com até 4 nomes de pessoas/empresas citadas), " +
            "numero_processo (número CNJ se houver, senão null). Não invente dados ausentes.",
        },
        {
          role: "user",
          content: `Arquivo: ${nomeArquivo}\nPasta: ${caminho}\n\nTrecho inicial:\n${amostra}`,
        },
      ],
      response_format: { type: "json_object" },
    }, { tentativas: 2 });

    const json = JSON.parse(bruto.replace(/^```json\s*|\s*```$/g, "").trim());
    const tipo = String(json.document_type || "").toLowerCase().trim();
    return {
      document_type: (TIPOS_DOCUMENTO as readonly string[]).includes(tipo) ? tipo : "outro",
      doc_date: dataValida(json.doc_date),
      resumo: String(json.resumo || "").slice(0, 300),
      partes: Array.isArray(json.partes) ? json.partes.slice(0, 4).map((p: unknown) => String(p).slice(0, 120)) : [],
      numero_processo: json.numero_processo ? String(json.numero_processo).slice(0, 40) : null,
    };
  } catch (e) {
    if (e instanceof GatewayBlocked) throw e;
    console.warn("[docai/classify] falhou:", (e as Error).message);
    return fallback;
  }
}
