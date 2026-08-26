/**
 * Timbrado oficial embutido no código: monta o .docx molde (A4, faixas
 * gráficas no cabeçalho/rodapé) e o entrega já preparado para injeção do
 * corpo da peça (reaproveitando `prepararTimbreDocx`).
 */
import { Document, Packer, Paragraph, Header, Footer, ImageRun, AlignmentType } from "docx";
import { TIMBRE_HEADER_B64, TIMBRE_FOOTER_B64 } from "@/assets/timbre-scd";
import { prepararTimbreDocx } from "@/lib/timbreDocx";

const CM_TWIP = 566.9291338582677; // 1 cm em twips
const cm = (v: number) => Math.round(v * CM_TWIP);

/** Faixa em largura TOTAL da folha A4 (21 cm), em pixels (96 dpi). */
const LARGURA_PX = Math.round((21 / 2.54) * 96); // ≈ 794

const alturaProporcional = (w: number, h: number) => (LARGURA_PX * h) / w;

export function base64ToUint8Array(b64: string): Uint8Array {
  const limpo = b64.replace(/^data:[^,]+,/, "").replace(/\s+/g, "");
  const bin = atob(limpo);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const faixa = (b64: string, w: number, h: number) =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 0 },
    indent: { left: -cm(2), right: -cm(2) },
    children: [
      new ImageRun({
        type: "png",
        data: base64ToUint8Array(b64),
        transformation: { width: LARGURA_PX, height: alturaProporcional(w, h) },
        altText: { title: "Timbre", description: "Faixa gráfica do papel timbrado", name: "timbre" },
      }),
    ],
  });

/** Monta o .docx timbrado oficial e o prepara como molde (com marcador do corpo). */
export async function montarTimbrePadraoScD(): Promise<Blob> {
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: cm(21), height: cm(29.7) },
            margin: {
              top: cm(3.2),
              bottom: cm(2.6),
              left: cm(2),
              right: cm(2),
              header: 0,
              footer: 0,
            },
          },
        },
        headers: { default: new Header({ children: [faixa(TIMBRE_HEADER_B64, 945, 105)] }) },
        footers: { default: new Footer({ children: [faixa(TIMBRE_FOOTER_B64, 945, 61)] }) },
        children: [new Paragraph({ children: [] })],
      },
    ],
  });

  const bruto = await Packer.toBlob(doc);
  return prepararTimbreDocx(bruto);
}
