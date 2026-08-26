/**
 * Saídas do documento gerado: .docx (Word nativo), PDF por rota de impressão e
 * impressão direta. Todas partem do MESMO HTML já limpo por `editorParaSaida`,
 * então o que sai no papel é exatamente o que ela vê na folha.
 */
import {
  AlignmentType,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
  PageOrientation,
  BorderStyle,
} from "docx";
import { saveAs } from "file-saver";
import type { IdentidadeVisual } from "@/lib/papelTimbrado";
import { htmlToLines, aplicarPlaceholders } from "@/lib/papelTimbrado";

export interface MargensCm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type Orientacao = "retrato" | "paisagem";

export interface SaidaDocumento {
  html: string;
  titulo: string;
  margens: MargensCm;
  orientacao: Orientacao;
  identidade?: IdentidadeVisual | null;
  usarTimbrado: boolean;
}

const TWIPS_POR_CM = 566.93;
const cmParaTwips = (cm: number) => Math.round(Math.max(cm, 0) * TWIPS_POR_CM);

/* ----------------------------------------------------------- HTML → docx */

interface EstiloInline {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  highlightHex?: string;
  size?: number;
}

function corHex(valor: string | null): string | undefined {
  if (!valor) return undefined;
  const v = valor.trim();
  const hex = /^#?([0-9a-f]{6})$/i.exec(v);
  if (hex) return hex[1].toUpperCase();
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(v);
  if (rgb) {
    return [rgb[1], rgb[2], rgb[3]]
      .map((n) => Number(n).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }
  return undefined;
}

function estiloDoElemento(el: HTMLElement, base: EstiloInline): EstiloInline {
  const tag = el.tagName.toLowerCase();
  const novo: EstiloInline = { ...base };
  if (tag === "strong" || tag === "b") novo.bold = true;
  if (tag === "em" || tag === "i") novo.italics = true;
  if (tag === "u") novo.underline = true;
  if (tag === "s" || tag === "strike" || tag === "del") novo.strike = true;
  const style = el.getAttribute("style") ?? "";
  const cor = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(style);
  if (cor) novo.color = corHex(cor[1]) ?? novo.color;
  const fundo = /background-color\s*:\s*([^;]+)/i.exec(style);
  if (fundo) novo.highlightHex = corHex(fundo[1]) ?? novo.highlightHex;
  const tamanho = /font-size\s*:\s*([\d.]+)pt/i.exec(style);
  if (tamanho) novo.size = Math.round(Number(tamanho[1]) * 2);
  return novo;
}

function runs(no: Node, estilo: EstiloInline): TextRun[] {
  if (no.nodeType === Node.TEXT_NODE) {
    const texto = (no.textContent ?? "").replace(/\u00a0/g, " ");
    if (!texto) return [];
    return [
      new TextRun({
        text: texto,
        bold: estilo.bold,
        italics: estilo.italics,
        strike: estilo.strike,
        underline: estilo.underline ? { type: UnderlineType.SINGLE } : undefined,
        color: estilo.color,
        highlight: estilo.highlightHex ? undefined : undefined,
        shading: estilo.highlightHex
          ? { fill: estilo.highlightHex, type: "clear", color: "auto" }
          : undefined,
        size: estilo.size ?? 24,
        font: "Times New Roman",
      }),
    ];
  }
  if (no.nodeType !== Node.ELEMENT_NODE) return [];
  const el = no as HTMLElement;
  if (el.tagName.toLowerCase() === "br") {
    return [new TextRun({ break: 1, font: "Times New Roman", size: estilo.size ?? 24 })];
  }
  const proprio = estiloDoElemento(el, estilo);
  return [...el.childNodes].flatMap((filho) => runs(filho, proprio));
}

function alinhamento(el: HTMLElement): (typeof AlignmentType)[keyof typeof AlignmentType] {
  const style = el.getAttribute("style") ?? "";
  const m = /text-align\s*:\s*(left|right|center|justify)/i.exec(style);
  switch ((m?.[1] ?? "").toLowerCase()) {
    case "center":
      return AlignmentType.CENTER;
    case "right":
      return AlignmentType.RIGHT;
    case "justify":
      return AlignmentType.JUSTIFIED;
    default:
      return AlignmentType.LEFT;
  }
}

const NIVEIS = {
  h1: HeadingLevel.HEADING_1,
  h2: HeadingLevel.HEADING_2,
  h3: HeadingLevel.HEADING_3,
} as const;

function paragrafo(el: HTMLElement, extras: Partial<ConstructorParameters<typeof Paragraph>[0]> = {}) {
  const filhos = runs(el, {});
  return new Paragraph({
    alignment: alinhamento(el),
    spacing: { line: 360, after: 120 },
    children: filhos.length ? filhos : [new TextRun({ text: "", font: "Times New Roman", size: 24 })],
    ...extras,
  });
}

const bordaCelula = { style: BorderStyle.SINGLE, size: 1, color: "9CA3AF" };

function tabela(el: HTMLTableElement): Table {
  const linhas = [...el.querySelectorAll("tr")];
  const colunas = Math.max(1, ...linhas.map((tr) => tr.children.length));
  const largura = 9026; // A4 com margens padrão
  const largColuna = Math.floor(largura / colunas);
  return new Table({
    width: { size: largura, type: WidthType.DXA },
    columnWidths: Array.from({ length: colunas }, () => largColuna),
    rows: linhas.map(
      (tr) =>
        new TableRow({
          children: [...tr.children].map(
            (celula) =>
              new TableCell({
                width: { size: largColuna, type: WidthType.DXA },
                margins: { top: 80, bottom: 80, left: 120, right: 120 },
                borders: {
                  top: bordaCelula,
                  bottom: bordaCelula,
                  left: bordaCelula,
                  right: bordaCelula,
                },
                children: [paragrafo(celula as HTMLElement)],
              })
          ),
        })
    ),
  });
}

function blocos(raiz: HTMLElement): Array<Paragraph | Table> {
  const saida: Array<Paragraph | Table> = [];
  for (const filho of [...raiz.children]) {
    const el = filho as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "p" || tag === "div") {
      saida.push(paragrafo(el));
    } else if (tag in NIVEIS) {
      saida.push(paragrafo(el, { heading: NIVEIS[tag as keyof typeof NIVEIS] }));
    } else if (tag === "ul" || tag === "ol") {
      for (const li of [...el.querySelectorAll(":scope > li")]) {
        saida.push(
          paragrafo(li as HTMLElement, {
            numbering: { reference: tag === "ol" ? "numeros" : "marcadores", level: 0 },
          })
        );
      }
    } else if (tag === "table") {
      saida.push(tabela(el as HTMLTableElement));
      saida.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
    } else if (tag === "blockquote" || tag === "section" || tag === "article") {
      saida.push(...blocos(el));
    } else {
      saida.push(paragrafo(el));
    }
  }
  if (!saida.length) saida.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
  return saida;
}

async function logoDoEscritorio(url?: string | null) {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return {
      data: await res.arrayBuffer(),
      type: (/\.jpe?g(\?|$)/i.test(url) ? "jpg" : "png") as "jpg" | "png",
    };
  } catch {
    return null;
  }
}

export const nomeArquivo = (titulo: string) =>
  (titulo || "documento")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .toLowerCase() || "documento";

export async function baixarDocx({
  html,
  titulo,
  margens,
  orientacao,
  identidade,
  usarTimbrado,
}: SaidaDocumento) {
  const doc = new DOMParser().parseFromString(`<div id="raiz">${html}</div>`, "text/html");
  const raiz = doc.getElementById("raiz")!;

  const ident = usarTimbrado ? identidade ?? null : null;

  const cabecalho: Paragraph[] = [];
  const rodape: Paragraph[] = [];
  if (ident) {
    const logo = await logoDoEscritorio(ident.logo_url);
    if (logo) {
      cabecalho.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new ImageRun({
              type: logo.type,
              data: logo.data,
              transformation: { width: 110, height: 110 },
              altText: { title: "Logo", description: "Logomarca do escritório", name: "logo" },
            }),
          ],
        })
      );
    }
    for (const linha of htmlToLines(aplicarPlaceholders(ident.cabecalho_html, ident))) {
      cabecalho.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: linha, bold: true, size: 20, font: "Times New Roman" })],
        })
      );
    }
    for (const linha of htmlToLines(aplicarPlaceholders(ident.rodape_html, ident))) {
      rodape.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: linha, size: 16, font: "Times New Roman", color: "666666" })],
        })
      );
    }
  }

  const arquivo = new Document({
    creator: ident?.nome_escritorio || "ScD Advocacia",
    title: titulo,
    numbering: {
      config: [
        {
          reference: "marcadores",
          levels: [
            {
              level: 0,
              format: "bullet",
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
        {
          reference: "numeros",
          levels: [
            {
              level: 0,
              format: "decimal",
              text: "%1.",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906,
              height: 16838,
              orientation:
                orientacao === "paisagem" ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: cmParaTwips(margens.top),
              right: cmParaTwips(margens.right),
              bottom: cmParaTwips(margens.bottom),
              left: cmParaTwips(margens.left),
            },
          },
        },
        headers: cabecalho.length ? { default: new Header({ children: cabecalho }) } : undefined,
        footers: rodape.length ? { default: new Footer({ children: rodape }) } : undefined,
        children: blocos(raiz),
      },
    ],
  });

  const blob = await Packer.toBlob(arquivo);
  saveAs(blob, `${nomeArquivo(titulo)}.docx`);
}

/* ------------------------------------------------- PDF / impressão (@page) */

export function htmlDeImpressao({
  html,
  titulo,
  margens,
  orientacao,
  identidade,
  usarTimbrado,
}: SaidaDocumento): string {
  const ident = usarTimbrado ? identidade ?? null : null;
  const cabecalho = ident?.cabecalho_html
    ? `<header class="timbre">${aplicarPlaceholders(ident.cabecalho_html, ident)}</header>`
    : "";
  const rodape = ident?.rodape_html
    ? `<footer class="timbre">${aplicarPlaceholders(ident.rodape_html, ident)}</footer>`
    : "";

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<title>${titulo.replace(/[<>&]/g, "")}</title>
<style>
  @page {
    size: A4 ${orientacao === "paisagem" ? "landscape" : "portrait"};
    margin: ${margens.top}cm ${margens.right}cm ${margens.bottom}cm ${margens.left}cm;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Times New Roman", serif; font-size: 12pt; line-height: 1.5; color: #111; }
  p { margin: 0 0 0.35rem; text-align: justify; }
  h1 { font-size: 18pt; } h2 { font-size: 15pt; } h3 { font-size: 13pt; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #999; padding: 4px 6px; vertical-align: top; }
  img { max-width: 100%; height: auto; }
  header.timbre { text-align: center; margin-bottom: 1rem; }
  footer.timbre { text-align: center; margin-top: 1.5rem; border-top: 1px solid #ccc; padding-top: 0.4rem; font-size: 9pt; color: #444; }
</style></head>
<body>${cabecalho}<main>${html}</main>${rodape}</body></html>`;
}

/** Abre a folha em janela de impressão limpa (sem nenhum elemento de interface). */
export function imprimirDocumento(saida: SaidaDocumento) {
  const janela = window.open("", "_blank", "width=900,height=1000");
  if (!janela) {
    throw new Error("O navegador bloqueou a janela de impressão. Libere os pop-ups deste site.");
  }
  janela.document.open();
  janela.document.write(htmlDeImpressao(saida));
  janela.document.close();
  janela.focus();
  janela.onload = () => {
    janela.print();
  };
  // Fallback: alguns navegadores não disparam onload em document.write.
  window.setTimeout(() => {
    try {
      janela.print();
    } catch {
      /* já impresso */
    }
  }, 600);
}
