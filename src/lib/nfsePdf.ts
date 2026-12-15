// Impressão e download do PDF OFICIAL da NFS-e (DANFSe do Asaas/prefeitura).
// Os bytes vêm da função "asaas-invoice-pdf" (o navegador não consegue buscar no Asaas por CORS).
// Nada aqui desenha nota: só junta (pdf-lib), compacta (JSZip), imprime e baixa os PDFs oficiais.
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export interface ArquivoNota { nota_id: string; nome: string; bytes: Uint8Array }
export interface ResultadoPdfs { arquivos: ArquivoNota[]; falhas: { nota_id: string; motivo: string }[] }

const POR_CHAMADA = 20;

function deBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Busca os PDFs oficiais das notas (em blocos, para não estourar o tamanho da resposta). */
export async function buscarPdfs(notaIds: string[], aoAvancar?: (feitas: number, total: number) => void): Promise<ResultadoPdfs> {
  const out: ResultadoPdfs = { arquivos: [], falhas: [] };
  const ids = [...new Set(notaIds)];
  for (let i = 0; i < ids.length; i += POR_CHAMADA) {
    const bloco = ids.slice(i, i + POR_CHAMADA);
    const { data, error } = await supabase.functions.invoke("asaas-invoice-pdf", { body: { nota_ids: bloco } });
    if (error) {
      let falhas: any[] | null = null;
      let msg = error.message;
      if (error instanceof FunctionsHttpError) {
        try { const j = await error.context.json(); msg = j?.error || msg; falhas = Array.isArray(j?.falhas) ? j.falhas : null; } catch { /* mantém */ }
      }
      out.falhas.push(...(falhas ?? bloco.map((nota_id) => ({ nota_id, motivo: msg }))));
    } else {
      for (const a of (data as any)?.arquivos ?? []) out.arquivos.push({ nota_id: a.nota_id, nome: a.nome, bytes: deBase64(a.base64) });
      out.falhas.push(...(((data as any)?.falhas ?? []) as any[]));
    }
    aoAvancar?.(Math.min(i + POR_CHAMADA, ids.length), ids.length);
  }
  return out;
}

/** Junta vários PDFs oficiais num só, na ordem recebida (para uma única impressão). */
export async function juntarPdfs(arquivos: { bytes: Uint8Array }[]): Promise<Uint8Array> {
  if (arquivos.length === 1) return arquivos[0].bytes;
  const final = await PDFDocument.create();
  for (const a of arquivos) {
    const doc = await PDFDocument.load(a.bytes, { ignoreEncryption: true });
    const paginas = await final.copyPages(doc, doc.getPageIndices());
    paginas.forEach((p) => final.addPage(p));
  }
  return await final.save();
}

/** Nomes repetidos no .zip ganham sufixo (2), (3)… para nenhum arquivo sobrescrever outro. */
export function nomesUnicos(nomes: string[]): string[] {
  const vistos = new Map<string, number>();
  return nomes.map((n) => {
    const qtd = (vistos.get(n) ?? 0) + 1;
    vistos.set(n, qtd);
    return qtd === 1 ? n : n.replace(/(\.pdf)?$/i, ` (${qtd})$1`);
  });
}

export async function montarZip(arquivos: ArquivoNota[]): Promise<Blob> {
  const zip = new JSZip();
  const nomes = nomesUnicos(arquivos.map((a) => a.nome));
  arquivos.forEach((a, i) => zip.file(nomes[i], a.bytes));
  return await zip.generateAsync({ type: "blob" });
}

export function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: "application/pdf" });

const ehCelular = () => typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/**
 * Abre direto a janela de impressão do PDF, num iframe oculto (sem aba nova).
 * No celular o navegador não imprime PDF em iframe: abre o PDF para a pessoa imprimir/compartilhar.
 */
export function imprimirPdf(bytes: Uint8Array): Promise<void> {
  const url = URL.createObjectURL(pdfBlob(bytes));
  if (ehCelular()) {
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    document.getElementById("nfse-impressao")?.remove();
    const iframe = document.createElement("iframe");
    iframe.id = "nfse-impressao";
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        resolve();
      } catch (e) {
        // Navegador sem leitor de PDF embutido: abre o arquivo em vez de falhar em silêncio.
        window.open(url, "_blank", "noopener");
        reject(e instanceof Error ? e : new Error("Não foi possível abrir a impressão."));
      }
      setTimeout(() => { iframe.remove(); URL.revokeObjectURL(url); }, 10 * 60_000);
    };
    iframe.onerror = () => reject(new Error("Não foi possível carregar o PDF para impressão."));
    iframe.src = url;
    document.body.appendChild(iframe);
  });
}
