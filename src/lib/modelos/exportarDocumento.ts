/**
 * Saídas do documento: .docx (Word nativo), PDF por rota de impressão e
 * impressão direta. Todas partem do MESMO HTML da folha, então o papel sai
 * igual à tela: formatação, tabelas, imagens, timbre, margens, quebras de
 * página e numeração.
 */
import {
  AlignmentType,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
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
import type { ConfigDocumento, MargensCm } from "@/lib/modelos/configDocumento";
import { CONVERSOES, docxDefaults } from "@/lib/modelos/estiloDocumento";
import { htmlFolha, aguardarRecursos } from "@/lib/modelos/folhaImpressao";

export type { MargensCm } from "@/lib/modelos/configDocumento";

export type Orientacao = "retrato" | "paisagem";

export interface SaidaDocumento {
  html: string;
  titulo: string;
  margens: MargensCm;
  orientacao: Orientacao;
  identidade?: IdentidadeVisual | null;
  usarTimbrado: boolean;
  /** Identidade documental resolvida (modelo → global). Tem prioridade. */
  config?: ConfigDocumento | null;
}

const TWIPS_POR_CM = CONVERSOES.cmParaTwip;
const cmParaTwips = (cm: number) => Math.round(Math.max(cm, 0) * TWIPS_POR_CM);
/** Entrelinha e espaço depois do parágrafo vêm da fonte única de tipografia. */
const DOCX_PADRAO = docxDefaults();

/** Famílias genéricas do CSS → família real que o Word conhece. */
const FAMILIAS_DOCX: Record<string, string> = {
  serif: "Times New Roman",
  "sans-serif": "Arial",
  monospace: "Courier New",
  cursive: "Comic Sans MS",
  system_ui: "Calibri",
  "system-ui": "Calibri",
  inter: "Calibri",
};

/** Primeira família declarada, sem aspas, traduzida quando é genérica. */
export function familiaDocx(bruta: string | null | undefined, padrao = "Times New Roman"): string {
  if (!bruta) return padrao;
  for (const parte of bruta.split(",")) {
    const nome = parte.replace(/["']/g, "").trim();
    if (!nome) continue;
    const mapeada = FAMILIAS_DOCX[nome.toLowerCase()];
    if (mapeada) return mapeada;
    return nome;
  }
  return padrao;
}

/** Tamanho declarado em pt/px/rem/em → half-points do docx. */
export function tamanhoDocx(valor: string, base = 12): number | undefined {
  const m = /^\s*([\d.]+)\s*(pt|px|rem|em)?\s*$/i.exec(valor);
  if (!m) return undefined;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  const unidade = (m[2] ?? "pt").toLowerCase();
  const pt = unidade === "pt" ? n : unidade === "px" ? n * 0.75 : n * base;
  return Math.round(pt * 2);
}

function fonteBase(saida: SaidaDocumento): string {
  return familiaDocx(saida.config?.fonte_padrao ?? "Times New Roman");
}

function tamanhoBase(saida: SaidaDocumento): number {
  const pt = Number.parseFloat((saida.config?.tamanho_fonte ?? "12pt").replace(/[^\d.]/g, ""));
  return Math.round((Number.isFinite(pt) && pt > 0 ? pt : 12) * 2);
}

/* ----------------------------------------------------------- HTML → docx */

interface EstiloInline {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  highlightHex?: string;
  size?: number;
  /** Fonte herdada por trecho (span com font-family), não só a global. */
  font?: string;
}

interface ContextoDocx {
  fonte: string;
  tamanho: number;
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
  if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(style)) novo.bold = true;
  if (/font-style\s*:\s*italic/i.test(style)) novo.italics = true;
  const cor = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(style);
  if (cor) novo.color = corHex(cor[1]) ?? novo.color;
  const fundo = /background-color\s*:\s*([^;]+)/i.exec(style);
  if (fundo) novo.highlightHex = corHex(fundo[1]) ?? novo.highlightHex;
  const familia = /(?:^|;)\s*font-family\s*:\s*([^;]+)/i.exec(style);
  if (familia) novo.font = familiaDocx(familia[1], novo.font ?? "Times New Roman");
  const tamanho = /font-size\s*:\s*([^;]+)/i.exec(style);
  if (tamanho) novo.size = tamanhoDocx(tamanho[1]) ?? novo.size;
  return novo;
}

/** data URL → bytes, para embutir a imagem no .docx. */
function bytesDaDataUrl(src: string): { data: Uint8Array; type: "png" | "jpg" } | null {
  const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/i.exec(src.trim());
  if (!m) return null;
  try {
    const binario = atob(m[2]);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
    return { data: bytes, type: /png/i.test(m[1]) ? "png" : "jpg" };
  } catch {
    return null;
  }
}

const PX_POR_PONTO = 0.75;

function imagemRun(el: HTMLImageElement): ImageRun | null {
  const bruto = bytesDaDataUrl(el.getAttribute("src") ?? "");
  if (!bruto) return null;
  const larguraCss =
    Number.parseInt((el.getAttribute("style") ?? "").replace(/[\s\S]*width\s*:\s*(\d+)px[\s\S]*/i, "$1"), 10) ||
    Number.parseInt(el.getAttribute("width") ?? "", 10) ||
    460;
  const naturalRatio = (() => {
    const h = Number.parseInt(el.getAttribute("height") ?? "", 10);
    const w = Number.parseInt(el.getAttribute("width") ?? "", 10);
    return h && w ? h / w : null;
  })();
  const largura = Math.round(Math.min(larguraCss, 620) * PX_POR_PONTO * (4 / 3));
  const altura = Math.round(largura * (naturalRatio ?? 0.66));
  return new ImageRun({
    type: bruto.type,
    data: bruto.data,
    transformation: { width: largura, height: altura },
    altText: {
      title: el.getAttribute("alt") || "Imagem",
      description: el.getAttribute("alt") || "Imagem do documento",
      name: "imagem",
    },
  });
}

function runs(no: Node, estilo: EstiloInline, ctx: ContextoDocx): (TextRun | ImageRun)[] {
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
        shading: estilo.highlightHex
          ? { fill: estilo.highlightHex, type: "clear", color: "auto" }
          : undefined,
        size: estilo.size ?? ctx.tamanho,
        font: estilo.font ?? ctx.fonte,
      }),
    ];
  }
  if (no.nodeType !== Node.ELEMENT_NODE) return [];
  const el = no as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === "br") {
    return [
      new TextRun({ break: 1, font: estilo.font ?? ctx.fonte, size: estilo.size ?? ctx.tamanho }),
    ];
  }
  if (tag === "img") {
    const run = imagemRun(el as HTMLImageElement);
    return run ? [run] : [];
  }
  const proprio = estiloDoElemento(el, estilo);
  return [...el.childNodes].flatMap((filho) => runs(filho, proprio, ctx));
}

function alinhamento(el: HTMLElement): (typeof AlignmentType)[keyof typeof AlignmentType] {
  const style = el.getAttribute("style") ?? "";
  const m = /text-align\s*:\s*(left|right|center|justify)/i.exec(style);
  const dado = el.getAttribute("data-alinhamento");
  switch ((m?.[1] ?? dado ?? "").toLowerCase()) {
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

function recuoDoElemento(el: HTMLElement): { left: number } | undefined {
  const style = el.getAttribute("style") ?? "";
  const m = /(?:margin-left|padding-left)\s*:\s*([\d.]+)(cm|px|pt)/i.exec(style);
  if (!m) return undefined;
  const valor = Number(m[1]);
  const cm = m[2] === "cm" ? valor : m[2] === "pt" ? valor / 28.35 : valor / 37.8;
  const twips = cmParaTwips(cm);
  return twips > 0 ? { left: twips } : undefined;
}

function paragrafo(el: HTMLElement, ctx: ContextoDocx, extras: Record<string, unknown> = {}) {
  const filhos = runs(el, {}, ctx);
  /**
   * O TipTap grava a entrelinha no <span> interno, não no parágrafo. Enquanto a
   * correção definitiva da extensão não vem (Fase 3), lemos o parágrafo e, se
   * ele não declarar nada, o primeiro span/filho com line-height.
   */
  const linhaDeclarada = (alvo: Element | null): number | null => {
    const m = /line-height\s*:\s*([\d.]+)/i.exec(alvo?.getAttribute("style") ?? "");
    return m ? Math.round(Number(m[1]) * CONVERSOES.entrelinhaParaLine) : null;
  };
  const linha =
    linhaDeclarada(el) ??
    linhaDeclarada(el.querySelector("[style*='line-height']")) ??
    DOCX_PADRAO.line;
  return new Paragraph({
    alignment: alinhamento(el),
    spacing: { line: linha, after: DOCX_PADRAO.after },
    indent: recuoDoElemento(el),
    children: filhos.length
      ? filhos
      : [new TextRun({ text: "", font: ctx.fonte, size: ctx.tamanho })],
    ...(extras as object),
  });
}

const bordaCelula = { style: BorderStyle.SINGLE, size: 1, color: "9CA3AF" };

function tabela(el: HTMLTableElement, ctx: ContextoDocx, larguraUtil: number): Table {
  const linhas = [...el.querySelectorAll("tr")];
  const colunas = Math.max(1, ...linhas.map((tr) => tr.children.length));
  const largColuna = Math.floor(larguraUtil / colunas);
  return new Table({
    width: { size: largColuna * colunas, type: WidthType.DXA },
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
                children: [...celula.children].length
                  ? blocos(celula as HTMLElement, ctx, largColuna)
                  : [paragrafo(celula as HTMLElement, ctx)],
              })
          ),
        })
    ),
  });
}

const TAGS_BLOCO = "p,div,table,ul,ol,h1,h2,h3,blockquote,section,article,figure,hr";

/** div/wrapper que embrulha outros blocos precisa ser percorrido, não achatado. */
function ehEmbrulho(el: HTMLElement): boolean {
  return !!el.querySelector(":scope > " + TAGS_BLOCO.split(",").join(", :scope > "));
}

function blocos(raiz: HTMLElement, ctx: ContextoDocx, larguraUtil: number): Array<Paragraph | Table> {
  const saida: Array<Paragraph | Table> = [];

  // Texto solto na raiz (HTML sem <p>) viraria documento em branco.
  if (!raiz.children.length) {
    const texto = (raiz.textContent ?? "").trim();
    return [
      texto
        ? new Paragraph({ children: runs(raiz, {}, ctx) })
        : new Paragraph({ children: [new TextRun({ text: "", font: ctx.fonte, size: ctx.tamanho })] }),
    ];
  }

  for (const filho of [...raiz.childNodes]) {
    if (filho.nodeType === Node.TEXT_NODE) {
      if ((filho.textContent ?? "").trim()) {
        saida.push(
          new Paragraph({
            spacing: { line: DOCX_PADRAO.line, after: DOCX_PADRAO.after },
            children: runs(filho, {}, ctx),
          })
        );
      }
      continue;
    }
    if (filho.nodeType !== Node.ELEMENT_NODE) continue;
    const el = filho as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (el.hasAttribute("data-quebra-pagina")) {
      saida.push(new Paragraph({ pageBreakBefore: true, children: [] }));
      continue;
    }
    if (tag === "img") {
      saida.push(
        new Paragraph({
          alignment: alinhamento(el),
          children: runs(el, {}, ctx),
        })
      );
    } else if (tag === "div" && ehEmbrulho(el)) {
      saida.push(...blocos(el, ctx, larguraUtil));
    } else if (tag === "p" || tag === "div") {
      saida.push(paragrafo(el, ctx));
    } else if (tag in NIVEIS) {
      saida.push(paragrafo(el, ctx, { heading: NIVEIS[tag as keyof typeof NIVEIS] }));
    } else if (tag === "ul" || tag === "ol") {
      for (const li of [...el.querySelectorAll(":scope > li")]) {
        saida.push(
          paragrafo(li as HTMLElement, ctx, {
            numbering: { reference: tag === "ol" ? "numeros" : "marcadores", level: 0 },
          })
        );
      }
    } else if (tag === "table") {
      saida.push(tabela(el as HTMLTableElement, ctx, larguraUtil));
      saida.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
    } else if (tag === "hr") {
      saida.push(
        new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 1 } },
          children: [],
        })
      );
    } else if (tag === "blockquote" || tag === "section" || tag === "article" || tag === "figure") {
      saida.push(...blocos(el, ctx, larguraUtil));
    } else {
      saida.push(paragrafo(el, ctx));
    }
  }
  if (!saida.length) saida.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
  return saida;
}


async function bytesDeUrl(url?: string | null) {
  if (!url) return null;
  const direto = bytesDaDataUrl(url);
  if (direto) return direto;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buffer = new Uint8Array(await res.arrayBuffer());
    return { data: buffer, type: (/\.jpe?g(\?|$)/i.test(url) ? "jpg" : "png") as "jpg" | "png" };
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

/** Linhas de texto de um HTML de cabeçalho/rodapé, já com placeholders. */
function linhasDoHtml(html: string, ident?: IdentidadeVisual | null): string[] {
  if (!html) return [];
  return htmlToLines(ident ? aplicarPlaceholders(html, ident) : html);
}

/** URLs das faixas gráficas (imagens) presentes no HTML de cabeçalho/rodapé. */
function imagensDoHtml(html: string): string[] {
  if (!html) return [];
  return [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]);
}

/**
 * A faixa do timbre ocupa a LARGURA TOTAL da folha A4 (sangria), não só a
 * área útil: usamos a largura da página e recuos negativos iguais às margens
 * para a imagem tocar as bordas, como no papel original do escritório.
 */
const larguraFaixaPx = (orientacao: "retrato" | "paisagem") =>
  Math.round(((orientacao === "paisagem" ? 29.7 : 21) / 2.54) * 96);

async function faixasDoHtml(
  html: string,
  margens: MargensCm,
  orientacao: "retrato" | "paisagem" = "retrato"
): Promise<Paragraph[]> {
  const largura = larguraFaixaPx(orientacao);
  const saida: Paragraph[] = [];
  for (const url of imagensDoHtml(html)) {
    const bruto = await bytesDeUrl(url);
    if (!bruto) continue;
    const proporcao = await proporcaoImagem(url);
    saida.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 0 },
        indent: { left: -cmParaTwips(margens.left), right: -cmParaTwips(margens.right) },
        children: [
          new ImageRun({
            type: bruto.type,
            data: bruto.data,
            transformation: { width: largura, height: Math.round(largura * proporcao) },
            altText: { title: "Timbre", description: "Faixa gráfica do papel timbrado", name: "timbre" },
          }),
        ],
      })
    );
  }
  return saida;
}

/** Proporção altura/largura da imagem (fallback conservador se falhar). */
function proporcaoImagem(url: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.15);
    img.onerror = () => resolve(0.15);
    img.src = url;
  });
}


export async function baixarDocx(saida: SaidaDocumento) {
  const { html, titulo, margens, orientacao, identidade, usarTimbrado, config } = saida;
  const doc = new DOMParser().parseFromString(`<div id="raiz">${html}</div>`, "text/html");
  const raiz = doc.getElementById("raiz")!;

  const ident = usarTimbrado ? identidade ?? null : null;
  const ctx: ContextoDocx = { fonte: fonteBase(saida), tamanho: tamanhoBase(saida) };

  const cabecalho: Paragraph[] = [];
  const rodape: Paragraph[] = [];

  if (usarTimbrado) {
    const htmlCabecalho = config?.cabecalho_html ?? ident?.cabecalho_html ?? "";
    const htmlRodape = config?.rodape_html ?? ident?.rodape_html ?? "";
    const faixasTopo = await faixasDoHtml(htmlCabecalho, margens, orientacao);
    const faixasBase = await faixasDoHtml(htmlRodape, margens, orientacao);

    // Faixa gráfica substitui a logo isolada, para não duplicar a marca.
    const logo = faixasTopo.length
      ? null
      : await bytesDeUrl(config?.logo_url ?? ident?.logo_url ?? null);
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
    cabecalho.push(...faixasTopo);
    for (const linha of linhasDoHtml(htmlCabecalho, ident)) {
      cabecalho.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: linha, bold: true, size: 20, font: ctx.fonte })],
        })
      );
    }
    for (const linha of linhasDoHtml(htmlRodape, ident)) {
      rodape.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: linha, size: 16, font: ctx.fonte, color: "666666" })],
        })
      );
    }
    rodape.push(...faixasBase);

  }

  if (config?.numerar_paginas) {
    rodape.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({ text: "Página ", size: 16, font: ctx.fonte, color: "666666" }),
          new TextRun({ children: [PageNumber.CURRENT], size: 16, font: ctx.fonte, color: "666666" }),
          new TextRun({ text: " de ", size: 16, font: ctx.fonte, color: "666666" }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, font: ctx.fonte, color: "666666" }),
        ],
      })
    );
  }

  const larguraPagina = orientacao === "paisagem" ? 16838 : 11906;
  const larguraUtil = Math.max(
    2000,
    larguraPagina - cmParaTwips(margens.left) - cmParaTwips(margens.right)
  );

  const arquivo = new Document({
    creator: identidade?.nome_escritorio || "ScD Advocacia",
    title: titulo,
    styles: { default: { document: { run: { font: ctx.fonte, size: ctx.tamanho } } } },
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
              header: 0,
              footer: 0,
            },
          },
        },
        headers: cabecalho.length ? { default: new Header({ children: cabecalho }) } : undefined,
        footers: rodape.length ? { default: new Footer({ children: rodape }) } : undefined,
        children: blocos(raiz, ctx, larguraUtil),
      },
    ],
  });

  const blob = await Packer.toBlob(arquivo);
  saveAs(blob, `${nomeArquivo(titulo)}.docx`);
}

/* ----------------------------------------------- PDF / impressão (@page) */

/**
 * HTML de impressão = MESMA folha do editor (ver folhaImpressao.ts).
 * Mantido aqui só como reexport para não quebrar quem já importava.
 */
export function htmlDeImpressao(saida: SaidaDocumento): string {
  return htmlFolha(saida, "impressao");
}

/**
 * Imprime a folha num iframe oculto, com o HTML/CSS idêntico ao editor.
 * Só dispara o print depois que fontes e imagens estiverem carregadas — assim
 * o timbre nunca sai em branco nem reduzido.
 */
export async function imprimirDocumento(saida: SaidaDocumento) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText =
    "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  iframe.srcdoc = htmlFolha(saida, "impressao");

  await new Promise<void>((resolve) => {
    iframe.onload = () => resolve();
    document.body.appendChild(iframe);
  });

  const janela = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (janela && doc) {
    await aguardarRecursos(doc);
    try {
      janela.focus();
      janela.print();
    } catch {
      /* navegador bloqueou */
    }
  }
  window.setTimeout(() => iframe.remove(), 1500);
}


