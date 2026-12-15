/** Impressão e download do PDF OFICIAL (DANFSe) das notas. Nunca desenha layout próprio de nota. */
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import { chamar } from "./comum";

export interface ArquivoNota { nota_id: string; nome: string; bytes: Uint8Array }

const deBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Busca os PDFs pelo servidor (sem CORS), em lotes pequenos. */
export async function buscarPdfs(ids: string[], aoAvancar?: (feitos: number, total: number) => void): Promise<{ arquivos: ArquivoNota[]; erros: { nota_id: string; erro: string }[] }> {
  const arquivos: ArquivoNota[] = []; const erros: { nota_id: string; erro: string }[] = [];
  for (let i = 0; i < ids.length; i += 8) {
    const r = await chamar("asaas-invoice-pdf", { nota_ids: ids.slice(i, i + 8) });
    for (const a of r?.arquivos ?? []) arquivos.push({ nota_id: a.nota_id, nome: a.nome, bytes: deBase64(a.base64) });
    erros.push(...(r?.erros ?? []));
    aoAvancar?.(Math.min(i + 8, ids.length), ids.length);
  }
  return { arquivos, erros };
}

export async function juntarPdfs(lista: Uint8Array[]): Promise<Uint8Array> {
  if (lista.length === 1) return lista[0];
  const final = await PDFDocument.create();
  for (const b of lista) {
    const doc = await PDFDocument.load(b, { ignoreEncryption: true });
    (await final.copyPages(doc, doc.getPageIndices())).forEach((p) => final.addPage(p));
  }
  return await final.save();
}

const ehCelular = () => typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Abre direto a janela de impressão (iframe oculto, sem aba nova). No celular, abre o PDF. */
export function imprimirPdf(bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  if (ehCelular()) { window.open(url, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000); return; }
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  iframe.src = url;
  iframe.onload = () => { try { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); } catch { window.open(url, "_blank", "noopener"); } };
  document.body.appendChild(iframe);
  setTimeout(() => { iframe.remove(); URL.revokeObjectURL(url); }, 10 * 60_000);
}

export function salvarArquivo(bytes: Uint8Array | Blob, nome: string, tipo = "application/pdf") {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function baixarZip(arquivos: ArquivoNota[], nomeZip: string) {
  const zip = new JSZip(); const usados = new Set<string>();
  for (const a of arquivos) {
    let nome = a.nome; let i = 2;
    while (usados.has(nome)) nome = a.nome.replace(/\.pdf$/, `_${i++}.pdf`);
    usados.add(nome); zip.file(nome, a.bytes);
  }
  salvarArquivo(await zip.generateAsync({ type: "blob" }), nomeZip, "application/zip");
}
