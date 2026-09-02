/**
 * FONTE ÚNICA de timbre para documentos dos Agentes de IA.
 *
 * Reutiliza exatamente o pipeline oficial do menu Documentos > Modelos
 * (`configDocumento` + `exportarDocumento` + `folhaImpressao`). Qualquer
 * alteração do timbre no padrão do escritório reflete automaticamente aqui:
 * o conteúdo da IA entra SÓ no corpo da folha, nunca no cabeçalho/rodapé.
 */
import { supabase } from "@/integrations/supabase/client";
import {
  CONFIG_PADRAO,
  lerMargens,
  MARGENS_PADRAO,
  type ConfigDocumento,
} from "@/lib/modelos/configDocumento";
import {
  baixarDocx,
  imprimirDocumento,
  type SaidaDocumento,
} from "@/lib/modelos/exportarDocumento";
import { htmlFolha } from "@/lib/modelos/folhaImpressao";

export interface DocumentoAgente {
  titulo: string;
  /** Conteúdo em Markdown produzido pelo agente. */
  content: string;
}

const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const inline = (s: string) =>
  escapar(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

/** Markdown do agente → HTML do CORPO do documento (sem timbre). */
export function markdownParaHtmlCorpo(md: string): string {
  const linhas = md.replace(/```/g, "").split(/\r?\n/);
  const partes: string[] = [];
  let lista: "ul" | "ol" | null = null;

  const fechar = () => {
    if (lista) {
      partes.push(`</${lista}>`);
      lista = null;
    }
  };

  for (const bruta of linhas) {
    const linha = bruta.trim();
    if (!linha) {
      fechar();
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(linha);
    if (h) {
      fechar();
      const n = h[1].length;
      partes.push(`<h${n}>${inline(h[2])}</h${n}>`);
      continue;
    }
    if (/^([-*])\s+/.test(linha)) {
      if (lista !== "ul") {
        fechar();
        partes.push("<ul>");
        lista = "ul";
      }
      partes.push(`<li>${inline(linha.replace(/^([-*])\s+/, ""))}</li>`);
      continue;
    }
    if (/^\d+[.)]\s+/.test(linha)) {
      if (lista !== "ol") {
        fechar();
        partes.push("<ol>");
        lista = "ol";
      }
      partes.push(`<li>${inline(linha.replace(/^\d+[.)]\s+/, ""))}</li>`);
      continue;
    }
    if (/^(-{3,}|_{3,}|\*{3,})$/.test(linha)) {
      fechar();
      continue;
    }
    fechar();
    partes.push(`<p style="text-align: justify">${inline(linha)}</p>`);
  }
  fechar();
  return partes.join("\n");
}

/** Padrão documental oficial do escritório (mesma linha usada pelos Modelos). */
export async function carregarConfigOficial(): Promise<ConfigDocumento> {
  const { data, error } = await supabase
    .from("doc_config_global")
    .select(
      "cabecalho_html, rodape_html, timbre_url, logo_url, margens, fonte_padrao, tamanho_fonte, numerar_paginas, formatacao_v2, alinhamento_padrao, entrelinha_padrao, espaco_antes_pt, espaco_depois_pt, recuo_primeira_linha_cm"
    )
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (error || !data) return { ...CONFIG_PADRAO };
  return {
    // Padrão de parágrafo do escritório (Fase 3) entra junto do timbre.
    alinhamento_padrao:
      (data.alinhamento_padrao as ConfigDocumento["alinhamento_padrao"]) ||
      CONFIG_PADRAO.alinhamento_padrao,
    entrelinha_padrao: Number(data.entrelinha_padrao ?? CONFIG_PADRAO.entrelinha_padrao),
    espaco_antes_pt: Number(data.espaco_antes_pt ?? CONFIG_PADRAO.espaco_antes_pt),
    espaco_depois_pt: Number(data.espaco_depois_pt ?? CONFIG_PADRAO.espaco_depois_pt),
    recuo_primeira_linha_cm: Number(
      data.recuo_primeira_linha_cm ?? CONFIG_PADRAO.recuo_primeira_linha_cm
    ),
    cabecalho_html: data.cabecalho_html ?? "",
    rodape_html: data.rodape_html ?? "",
    timbre_url: data.timbre_url ?? null,
    logo_url: data.logo_url ?? null,
    margens: lerMargens(data.margens, MARGENS_PADRAO),
    fonte_padrao: data.fonte_padrao || CONFIG_PADRAO.fonte_padrao,
    tamanho_fonte: data.tamanho_fonte || CONFIG_PADRAO.tamanho_fonte,
    formatacao_v2: !!data.formatacao_v2,
    numerar_paginas: !!data.numerar_paginas,
  };
}

/** Saída pronta (timbre oficial + corpo da IA) no formato dos Modelos. */
export async function saidaDocumentoAgente({
  titulo,
  content,
}: DocumentoAgente): Promise<SaidaDocumento> {
  const config = await carregarConfigOficial();
  return {
    html: markdownParaHtmlCorpo(content),
    titulo: titulo?.trim() || "Documento",
    margens: config.margens,
    orientacao: "retrato",
    usarTimbrado: true,
    config,
  };
}

export async function baixarDocxAgente(doc: DocumentoAgente) {
  await baixarDocx(await saidaDocumentoAgente(doc));
}

/** PDF / impressão pela MESMA folha A4 dos Modelos. */
export async function imprimirDocumentoAgente(doc: DocumentoAgente) {
  await imprimirDocumento(await saidaDocumentoAgente(doc));
}

/** HTML da folha com timbre oficial (prévia). */
export async function htmlFolhaAgente(doc: DocumentoAgente): Promise<string> {
  return htmlFolha(await saidaDocumentoAgente(doc), "previa");
}
