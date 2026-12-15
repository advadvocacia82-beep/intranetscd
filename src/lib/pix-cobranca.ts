/**
 * "Gerar Pix" de uma cobrança que já existe no Asaas.
 * O QR Code é sempre buscado na hora pelo servidor (nunca reaproveitamos o salvo):
 * depois do vencimento o valor muda por causa de multa e juros.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { supabase } from "@/integrations/supabase/client";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { fetchPdfFromEdgeFunction } from "@/lib/asaas-pdf";
import { juntarPdfs } from "@/pages/financeiro/notas-fiscais/pdf";
import logoScd from "@/assets/logo-scd.jpeg";
import { dataBR, moedaBR, validadeBR, valorPorExtenso } from "../../supabase/functions/_shared/pix-regras";

export interface PixCobranca {
  asaas_id: string; status: string; billing_type: string | null;
  payload: string; qr_image: string; validade: string | null; gerado_em: string;
  valor: number; valor_original: number; valor_atualizado: boolean; valor_estimado: boolean; dias_atraso: number;
  vencimento: string | null; descricao: string | null;
  cliente_nome: string | null; cliente_telefone: string | null; tem_boleto: boolean;
}

async function chamar(body: Record<string, unknown>, padrao: string) {
  const { data, error } = await supabase.functions.invoke("asaas-pix-cobranca", { body });
  if (error) throw new Error(await getEdgeFunctionErrorMessage(error, padrao));
  return data as any;
}

/** Busca um QR Code novo no Asaas para esta cobrança. */
export async function gerarPix(asaasId: string): Promise<PixCobranca> {
  const r = await chamar({ action: "gerar", asaas_id: asaasId }, "Não foi possível gerar o Pix desta cobrança.");
  if (!r?.pix?.payload) throw new Error("O Asaas não devolveu o Pix desta cobrança.");
  return r.pix as PixCobranca;
}

/** Coloca o Pix na fila do WhatsApp do escritório (uma vez por cobrança e por dia). */
export async function enviarPixWhatsApp(asaasId: string, telefone?: string | null): Promise<{ telefone: string; pix: PixCobranca }> {
  const r = await chamar({ action: "enviar_whatsapp", asaas_id: asaasId, telefone: telefone || null }, "Não foi possível enviar o Pix pelo WhatsApp.");
  return { telefone: String(r?.telefone ?? ""), pix: r?.pix as PixCobranca };
}

/* ───────────── folha para impressão ───────────── */
export type FormatoFolha = "a4" | "meia";
const A4: [number, number] = [595.28, 841.89];
const CINZA = rgb(0.38, 0.4, 0.45);
const PRETO = rgb(0.1, 0.11, 0.13);
const deBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/** As fontes padrão do PDF só têm o alfabeto latino: tira o resto (emoji etc.). */
const limpo = (t: string | null | undefined) => String(t ?? "").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "").replace(/\s+/g, " ").trim();

function quebrar(texto: string, fonte: PDFFont, tam: number, largura: number, maxLinhas = 4): string[] {
  const out: string[] = []; let atual = "";
  for (const palavra of texto.split(" ")) {
    const tent = atual ? `${atual} ${palavra}` : palavra;
    if (fonte.widthOfTextAtSize(tent, tam) <= largura) { atual = tent; continue; }
    if (atual) out.push(atual);
    atual = palavra;
  }
  if (atual) out.push(atual);
  if (out.length > maxLinhas) { const corte = out.slice(0, maxLinhas); corte[maxLinhas - 1] = corte[maxLinhas - 1].replace(/.{0,3}$/, "..."); return corte; }
  return out;
}
function quebrarCodigo(codigo: string, fonte: PDFFont, tam: number, largura: number): string[] {
  const porLinha = Math.max(20, Math.floor(largura / fonte.widthOfTextAtSize("0", tam)));
  const out: string[] = [];
  for (let i = 0; i < codigo.length; i += porLinha) out.push(codigo.slice(i, i + porLinha));
  return out;
}

async function carregarLogo(doc: PDFDocument) {
  try {
    const r = await fetch(logoScd);
    if (!r.ok) return null;
    return await doc.embedJpg(new Uint8Array(await r.arrayBuffer()));
  } catch { return null; }
}

/** Folha A4 (ou meia folha, na metade de cima do A4) com logo, dados da cobrança, QR Code e Copia e Cola. */
export async function montarFolhaPix(pix: PixCobranca, formato: FormatoFolha = "a4"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Pix - ${limpo(pix.cliente_nome) || "cobranca"}`);
  const page: PDFPage = doc.addPage(A4);
  const [normal, negrito, mono] = await Promise.all([
    doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold), doc.embedFont(StandardFonts.Courier),
  ]);
  const meia = formato === "meia";
  const M = meia ? 36 : 48;
  const L = A4[0] - 2 * M;
  const qrLado = meia ? 150 : 230;
  let y = A4[1] - M;

  // Cabeçalho
  const logo = await carregarLogo(doc);
  const logoAlt = meia ? 34 : 46;
  if (logo) page.drawImage(logo, { x: M, y: y - logoAlt, height: logoAlt, width: (logo.width / logo.height) * logoAlt });
  const titulo = "Pagamento por Pix";
  const tt = meia ? 14 : 17;
  page.drawText(titulo, { x: A4[0] - M - negrito.widthOfTextAtSize(titulo, tt), y: y - tt, size: tt, font: negrito, color: PRETO });
  const sub = "ScD Advocacia & Consultoria Jurídica";
  page.drawText(sub, { x: A4[0] - M - normal.widthOfTextAtSize(sub, 9), y: y - tt - 13, size: 9, font: normal, color: CINZA });
  y -= logoAlt + (meia ? 10 : 16);
  page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.8, color: rgb(0.8, 0.82, 0.85) });
  y -= meia ? 16 : 24;

  // QR Code à direita, dados à esquerda
  const topo = y;
  const qr = await doc.embedPng(deBase64(pix.qr_image));
  page.drawImage(qr, { x: A4[0] - M - qrLado, y: topo - qrLado, width: qrLado, height: qrLado });
  const colL = L - qrLado - 24;
  const campo = (rotulo: string, linhas: string[], tam = meia ? 10.5 : 12, fonte = normal) => {
    page.drawText(rotulo.toUpperCase(), { x: M, y, size: 7.5, font: negrito, color: CINZA });
    y -= tam + 3;
    for (const l of linhas) { page.drawText(l, { x: M, y, size: tam, font: fonte, color: PRETO }); y -= tam + 3; }
    y -= meia ? 3 : 8;
  };
  campo("Cliente", quebrar(limpo(pix.cliente_nome) || "-", negrito, meia ? 10.5 : 12, colL, 2), meia ? 10.5 : 12, negrito);
  if (limpo(pix.descricao)) campo("Descrição", quebrar(limpo(pix.descricao), normal, meia ? 9.5 : 11, colL, meia ? 2 : 3), meia ? 9.5 : 11);
  campo("Vencimento", [dataBR(pix.vencimento)]);
  campo(pix.valor_atualizado ? "Valor atualizado" : "Valor", [moedaBR(pix.valor)], meia ? 16 : 21, negrito);
  y += meia ? 3 : 8;
  for (const l of quebrar(`(${limpo(valorPorExtenso(pix.valor))})`, normal, 9, colL, 3)) { page.drawText(l, { x: M, y, size: 9, font: normal, color: CINZA }); y -= 12; }
  if (pix.valor_atualizado) {
    const nota = pix.valor_estimado
      ? `Valor original ${moedaBR(pix.valor_original)} + multa e juros de ${pix.dias_atraso} dia(s) de atraso (estimativa).`
      : `Valor original ${moedaBR(pix.valor_original)}.`;
    for (const l of quebrar(limpo(nota), normal, 8, colL, 2)) { page.drawText(l, { x: M, y, size: 8, font: normal, color: CINZA }); y -= 10.5; }
  }
  const validade = validadeBR(pix.validade);
  if (validade) { y -= 4; page.drawText(limpo(`Código válido até ${validade}`), { x: M, y, size: 8.5, font: normal, color: CINZA }); y -= 12; }
  y = Math.min(y, topo - qrLado) - (meia ? 12 : 22);

  // Copia e Cola
  page.drawText("PIX COPIA E COLA", { x: M, y, size: 7.5, font: negrito, color: CINZA });
  y -= 8;
  const tamCod = meia ? 7.5 : 8.5;
  const linhas = quebrarCodigo(pix.payload, mono, tamCod, L - 16);
  const altCaixa = linhas.length * (tamCod + 3) + 12;
  page.drawRectangle({ x: M, y: y - altCaixa, width: L, height: altCaixa, borderColor: rgb(0.8, 0.82, 0.85), borderWidth: 0.8, color: rgb(0.97, 0.975, 0.98) });
  let yc = y - 8 - tamCod;
  for (const l of linhas) { page.drawText(l, { x: M + 8, y: yc, size: tamCod, font: mono, color: PRETO }); yc -= tamCod + 3; }
  y -= altCaixa + (meia ? 12 : 20);

  for (const l of quebrar("Abra o aplicativo do seu banco, escolha Pix e leia o QR Code ou cole o código acima. A confirmação do pagamento é automática.", normal, 9, L, 3)) {
    page.drawText(l, { x: M, y, size: 9, font: normal, color: CINZA }); y -= 12;
  }

  if (meia) {
    const corte = A4[1] / 2;
    page.drawLine({ start: { x: 18, y: corte }, end: { x: A4[0] - 18, y: corte }, thickness: 0.6, color: CINZA, dashArray: [4, 4] });
    page.drawText("corte aqui", { x: A4[0] / 2 - 18, y: corte + 3, size: 6.5, font: normal, color: CINZA });
  }
  return await doc.save();
}

/** "Boleto + Pix": o PDF oficial do boleto (conferido ao vivo no Asaas) seguido da folha do Pix. */
export async function montarBoletoMaisPix(pix: PixCobranca, lancamentoId?: string | null): Promise<Uint8Array> {
  const boleto = await fetchPdfFromEdgeFunction("asaas-bank-slip-pdf", { payment_id: pix.asaas_id, lancamento_id: lancamentoId ?? null, filename: "boleto.pdf" }, "boleto.pdf");
  const folha = await montarFolhaPix(pix, "a4");
  return juntarPdfs([new Uint8Array(await boleto.arrayBuffer()), folha]);
}
