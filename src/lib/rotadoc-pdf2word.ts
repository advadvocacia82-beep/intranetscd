/**
 * RotaDoc — PDF → Word em MODO HÍBRIDO (tudo no navegador).
 *
 * CAUSA RAIZ DO PROBLEMA ANTIGO
 * -----------------------------
 * A conversão anterior lia apenas o TEXTO do PDF e recriava o documento como
 * uma sequência de parágrafos soltos. Consequências observadas:
 *   • logomarca, papel timbrado, barras de contato e assinaturas simplesmente
 *     desapareciam (não havia extração de imagem nenhuma);
 *   • o cabeçalho virava parágrafo comum e empurrava o corpo para baixo,
 *     criando o "espaço enorme no topo";
 *   • o rodapé subia para o meio da página;
 *   • fonte, tamanho, negrito, recuo e alinhamento eram fixos (Arial 10),
 *     mudando toda a aparência do documento jurídico.
 *
 * COMO FICOU
 * ----------
 * Cada página é renderizada em alta resolução e analisada por faixas ("bandas")
 * de tinta:
 *   • a banda de topo (timbre/logo/contatos) é recortada como IMAGEM e entra na
 *     seção real de CABEÇALHO do Word;
 *   • a banda de base entra na seção real de RODAPÉ;
 *   • as bandas gráficas do meio (assinaturas, selos, fotos) entram como imagem
 *     na posição correta, sem cobrir nem deslocar o texto;
 *   • o corpo é reconstruído como TEXTO REALMENTE EDITÁVEL, preservando
 *     tamanho, negrito, família aproximada, alinhamento, recuo e espaçamento
 *     medidos no PDF;
 *   • margens da página derivadas das bandas, para o corpo começar exatamente
 *     onde começava no original.
 */
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  AlignmentType,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  TextRun,
} from "docx";
import { checarCancelamento } from "@/lib/rotadoc-guard";

if (!pdfjs.GlobalWorkerOptions.workerSrc) {
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl as string;
}

const TWIP = 20; // twips por ponto
const PX_PER_PT = 96 / 72;
const ESCALA = 2.5; // resolução de análise/recorte das bandas gráficas

export type Progresso = (pct: number, label?: string) => void;

export interface LinhaPdf {
  y: number;
  base: number;
  x: number;
  fim: number;
  tamanho: number;
  negrito: boolean;
  serif: boolean;
  texto: string;
}

interface Banda {
  topoPx: number;
  basePx: number;
}

interface BlocoImagem {
  tipo: "imagem";
  yPx: number;
  bytes: Uint8Array;
  larguraPt: number;
  alturaPt: number;
  esquerdaPt: number;
}

interface BlocoTexto {
  tipo: "texto";
  yPx: number;
  linha: LinhaPdf;
}

export interface PaginaHibrida {
  larguraPt: number;
  alturaPt: number;
  cabecalho?: BlocoImagem;
  rodape?: BlocoImagem;
  blocos: (BlocoTexto | BlocoImagem)[];
  margemEsquerdaPt: number;
  margemDireitaPt: number;
}

const respirar = () => new Promise<void>((r) => window.setTimeout(r, 0));

function liberar(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

function base(nome: string) {
  return (nome.replace(/\.[^.]+$/, "") || "documento")
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .trim()
    .slice(0, 120);
}

function pngDaRegiao(origem: HTMLCanvasElement, x: number, y: number, w: number, h: number): Uint8Array {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível para recortar a página");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(origem, Math.round(x), Math.round(y), c.width, c.height, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL("image/png");
  liberar(c);
  const b64 = dataUrl.split(",")[1];
  if (!b64) throw new Error("Não foi possível recortar a região da página");
  return Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
}

/** Lê as linhas de texto de uma página, com posição, tamanho e negrito reais. */
function linhasDaPagina(
  itens: Array<{ str?: string; transform?: number[]; width?: number; height?: number; fontName?: string }>,
  estilos: Record<string, { fontFamily?: string }>,
): LinhaPdf[] {
  const linhas: LinhaPdf[] = [];
  for (const item of itens) {
    const texto = String(item.str ?? "");
    if (!texto.trim()) continue;
    const t = item.transform ?? [1, 0, 0, 1, 0, 0];
    const tamanho = Math.abs(t[3]) || Math.hypot(t[1], t[3]) || 10;
    const x = t[4] ?? 0;
    const y = t[5] ?? 0;
    const familia = String(estilos?.[String(item.fontName ?? "")]?.fontFamily ?? item.fontName ?? "");
    const negrito = /bold|black|heavy|semibold/i.test(familia) || /bold/i.test(String(item.fontName ?? ""));
    const serif = /serif|times|georgia|garamond|book/i.test(familia) && !/sans/i.test(familia);
    const atual = linhas.find((l) => Math.abs(l.base - y) < Math.max(2, tamanho * 0.35));
    if (atual) {
      const espaco = x - atual.fim;
      if (espaco > tamanho * 1.6) atual.texto += "\t";
      else if (espaco > tamanho * 0.18 && !/\s$/.test(atual.texto)) atual.texto += " ";
      atual.texto += texto;
      atual.fim = Math.max(atual.fim, x + (item.width ?? 0));
      atual.x = Math.min(atual.x, x);
      atual.tamanho = Math.max(atual.tamanho, tamanho);
      atual.negrito = atual.negrito && negrito;
    } else {
      linhas.push({
        y,
        base: y,
        x,
        fim: x + (item.width ?? 0),
        tamanho,
        negrito,
        serif,
        texto,
      });
    }
  }
  return linhas
    .map((l) => ({ ...l, texto: l.texto.replace(/[ ]{2,}/g, " ").trim() }))
    .filter((l) => Boolean(l.texto))
    .sort((a, b) => b.y - a.y);
}

/** Marca quais linhas de pixels têm tinta e quais estão cobertas por texto. */
function analisarTinta(canvas: HTMLCanvasElement, linhas: LinhaPdf[], alturaPt: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível para analisar a página");
  const { width, height } = canvas;
  const dados = ctx.getImageData(0, 0, width, height).data;
  const tinta = new Uint8Array(height);
  const primeiraCol = new Int32Array(height).fill(-1);
  const ultimaCol = new Int32Array(height).fill(-1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const lum = 0.299 * dados[i] + 0.587 * dados[i + 1] + 0.114 * dados[i + 2];
      if (lum < 242) {
        tinta[y] = 1;
        if (primeiraCol[y] < 0) primeiraCol[y] = x;
        ultimaCol[y] = x;
      }
    }
  }
  const textoRow = new Uint8Array(height);
  for (const l of linhas) {
    const baseY = (alturaPt - l.base) * ESCALA;
    const topo = Math.max(0, Math.floor(baseY - l.tamanho * 1.35 * ESCALA));
    const fim = Math.min(height - 1, Math.ceil(baseY + l.tamanho * 0.42 * ESCALA));
    for (let y = topo; y <= fim; y++) textoRow[y] = 1;
  }
  return { tinta, textoRow, primeiraCol, ultimaCol, width, height };
}

/** Agrupa faixas contíguas de linhas marcadas, tolerando pequenos vazios. */
function agrupar(mascara: Uint8Array, inicio: number, fim: number, tolerancia: number): Banda[] {
  const bandas: Banda[] = [];
  let atual: Banda | null = null;
  let vazio = 0;
  for (let y = inicio; y <= fim; y++) {
    if (mascara[y]) {
      if (!atual) atual = { topoPx: y, basePx: y };
      atual.basePx = y;
      vazio = 0;
    } else if (atual) {
      vazio++;
      if (vazio > tolerancia) {
        bandas.push(atual);
        atual = null;
      }
    }
  }
  if (atual) bandas.push(atual);
  return bandas;
}

async function analisarPdf(
  file: File,
  onProgress?: Progresso,
  signal?: AbortSignal,
): Promise<{ paginas: PaginaHibrida[]; temTexto: boolean }> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  try {
    const paginas: PaginaHibrida[] = [];
    let caracteres = 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      checarCancelamento(signal);
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const conteudo = await page.getTextContent();
      const linhas = linhasDaPagina(
        conteudo.items as never[],
        (conteudo as unknown as { styles?: Record<string, { fontFamily?: string }> }).styles ?? {},
      );
      caracteres += linhas.reduce((s, l) => s + l.texto.length, 0);

      const render = page.getViewport({ scale: ESCALA });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(render.width);
      canvas.height = Math.ceil(render.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível para renderizar o PDF");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: render, canvas } as never).promise;

      const { tinta, textoRow, primeiraCol, ultimaCol, width, height } = analisarTinta(canvas, linhas, viewport.height);
      const graficoRow = new Uint8Array(height);
      for (let y = 0; y < height; y++) graficoRow[y] = tinta[y] && !textoRow[y] ? 1 : 0;

      const tolerancia = Math.round(6 * ESCALA);
      const todas = agrupar(tinta, 0, height - 1, tolerancia);
      const limiteTopo = height * 0.26;
      const limiteBase = height * 0.76;

      let cabecalho: BlocoImagem | undefined;
      let rodape: BlocoImagem | undefined;
      const primeira = todas[0];
      const ultima = todas[todas.length - 1];

      // O recorte do timbre começa na BORDA da página (topo real) e o do rodapé
      // termina na borda inferior: assim a margem branca original é preservada
      // e o Word não sobe a faixa de contatos para fora da página.
      const recorte = (b: Banda, tipo: "cabecalho" | "rodape"): BlocoImagem => {
        const topoPx = tipo === "cabecalho" ? 0 : b.topoPx;
        const basePx = tipo === "rodape" ? height - 1 : b.basePx;
        const alturaPx = basePx - topoPx + 1;
        return {
          tipo: "imagem",
          yPx: topoPx,
          bytes: pngDaRegiao(canvas, 0, topoPx, width, alturaPx),
          larguraPt: width / ESCALA,
          alturaPt: alturaPx / ESCALA,
          esquerdaPt: 0,
        };
      };

      // Cabeçalho: primeira banda, apenas quando ela realmente parece um
      // timbre — faixa curta, no topo, com poucas linhas e separada do corpo.
      // (Sem essa checagem, documentos sem timbre tinham o corpo inteiro
      // engolido pelo cabeçalho e o Word saía vazio.)
      const linhasNaBanda = (b: Banda) =>
        linhas.filter((l) => {
          const y = (viewport.height - l.base) * ESCALA;
          return y >= b.topoPx - 2 && y <= b.basePx + 2;
        }).length;
      const proxima = todas[1];
      const folgaAposTopo = primeira && proxima ? proxima.topoPx - primeira.basePx : Infinity;
      if (
        primeira &&
        primeira.basePx < limiteTopo &&
        primeira.basePx - primeira.topoPx < height * 0.17 &&
        linhasNaBanda(primeira) <= 6 &&
        folgaAposTopo > 10 * ESCALA
      ) {
        cabecalho = recorte(primeira, "cabecalho");
      }
      // Rodapé: última banda, quando começa na faixa inferior.
      if (
        ultima &&
        ultima !== primeira &&
        ultima.topoPx > limiteBase &&
        ultima.basePx - ultima.topoPx < height * 0.14 &&
        linhasNaBanda(ultima) <= 6
      ) {
        rodape = recorte(ultima, "rodape");
      }

      const corpoTopoPx = cabecalho ? cabecalho.alturaPt * ESCALA + 1 : 0;
      const corpoBasePx = rodape ? rodape.yPx - 1 : height - 1;

      const blocos: (BlocoTexto | BlocoImagem)[] = [];
      for (const l of linhas) {
        const yPx = (viewport.height - l.base) * ESCALA;
        if (yPx < corpoTopoPx || yPx > corpoBasePx) continue;
        blocos.push({ tipo: "texto", yPx, linha: l });
      }
      // Assinaturas/selos/imagens do corpo entram como imagem, na ordem certa.
      for (const b of agrupar(graficoRow, Math.floor(corpoTopoPx), Math.floor(corpoBasePx), tolerancia)) {
        const alturaPx = b.basePx - b.topoPx + 1;
        if (alturaPx < 8 * ESCALA) continue; // linhas finas/ruído
        let x0 = width;
        let x1 = 0;
        for (let y = b.topoPx; y <= b.basePx; y++) {
          if (primeiraCol[y] >= 0) x0 = Math.min(x0, primeiraCol[y]);
          if (ultimaCol[y] >= 0) x1 = Math.max(x1, ultimaCol[y]);
        }
        if (x1 <= x0) continue;
        const larguraPx = x1 - x0 + 1;
        blocos.push({
          tipo: "imagem",
          yPx: b.topoPx,
          bytes: pngDaRegiao(canvas, x0, b.topoPx, larguraPx, alturaPx),
          larguraPt: larguraPx / ESCALA,
          alturaPt: alturaPx / ESCALA,
          esquerdaPt: x0 / ESCALA,
        });
      }
      blocos.sort((a, b) => a.yPx - b.yPx);

      const textoCorpo = blocos.filter((b): b is BlocoTexto => b.tipo === "texto");
      const margemEsquerdaPt = textoCorpo.length
        ? Math.min(...textoCorpo.map((b) => b.linha.x))
        : 56.7;
      const margemDireitaPt = textoCorpo.length
        ? Math.max(28, viewport.width - Math.max(...textoCorpo.map((b) => b.linha.fim)))
        : 56.7;

      paginas.push({
        larguraPt: viewport.width,
        alturaPt: viewport.height,
        cabecalho,
        rodape,
        blocos,
        margemEsquerdaPt: Math.min(Math.max(margemEsquerdaPt, 20), 160),
        margemDireitaPt: Math.min(Math.max(margemDireitaPt, 20), 160),
      });

      liberar(canvas);
      page.cleanup();
      onProgress?.((n / pdf.numPages) * 80, `Analisando página ${n}/${pdf.numPages}`);
      await respirar();
    }
    return { paginas, temTexto: caracteres > 40 };
  } finally {
    await pdf.destroy();
  }
}

function imagemParagrafo(bloco: BlocoImagem, recuoPt = 0, nome = "elemento", antesPt = 0): Paragraph {
  return new Paragraph({
    // Sem "line/lineRule exact": altura de linha fixa CORTAVA a imagem do
    // timbre e do rodapé no Word (só aparecia a última faixa).
    spacing: { before: Math.round(antesPt * TWIP), after: 0 },
    indent: Math.abs(recuoPt) > 1 ? { left: Math.round(recuoPt * TWIP) } : undefined,
    children: [
      new ImageRun({
        type: "png",
        data: bloco.bytes,
        transformation: {
          width: Math.round(bloco.larguraPt * PX_PER_PT),
          height: Math.round(bloco.alturaPt * PX_PER_PT),
        },
        altText: { title: nome, description: `Imagem preservada do PDF original (${nome})`, name: `${nome}.png` },
      }),
    ],
  });
}

/** Converte uma linha do PDF em parágrafo editável com formatação equivalente. */
function textoParagrafo(bloco: BlocoTexto, pagina: PaginaHibrida, anterior: BlocoTexto | null): Paragraph {
  const l = bloco.linha;
  const centroLinha = (l.x + l.fim) / 2;
  const centroPagina = pagina.larguraPt / 2;
  const larguraTexto = pagina.larguraPt - pagina.margemEsquerdaPt - pagina.margemDireitaPt;
  const ocupa = (l.fim - l.x) / Math.max(1, larguraTexto);

  let alinhamento: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT;
  let recuo = Math.max(0, l.x - pagina.margemEsquerdaPt);
  if (ocupa > 0.86) {
    alinhamento = AlignmentType.JUSTIFIED;
    recuo = 0;
  } else if (Math.abs(centroLinha - centroPagina) < 14 && recuo > 16) {
    alinhamento = AlignmentType.CENTER;
    recuo = 0;
  } else if (recuo > larguraTexto * 0.45 && pagina.larguraPt - l.fim - pagina.margemDireitaPt < 14) {
    alinhamento = AlignmentType.RIGHT;
    recuo = 0;
  }

  const espacoAntes = anterior
    ? Math.max(0, (anterior.linha.base - l.base) - l.tamanho * 1.25)
    : 0;

  const partes = l.texto.split("\t");
  const children = partes.flatMap((parte, i) => {
    const run = new TextRun({
      text: parte,
      bold: l.negrito,
      font: l.serif ? "Times New Roman" : "Arial",
      size: Math.max(12, Math.round(l.tamanho * 2)),
    });
    return i === 0 ? [run] : [new TextRun({ text: "   ", size: Math.round(l.tamanho * 2) }), run];
  });

  return new Paragraph({
    alignment: alinhamento,
    indent: recuo > 4 ? { left: Math.round(recuo * TWIP) } : undefined,
    spacing: {
      before: Math.round(Math.min(espacoAntes, 40) * TWIP),
      after: 0,
      line: Math.round(l.tamanho * 1.25 * TWIP),
      lineRule: "exact" as never,
    },
    children,
  });
}

export interface ResultadoPdfWord {
  name: string;
  blob: Blob;
  nota?: string;
  paginas: number;
  ocr: boolean;
}

/**
 * PDF → Word híbrido: gráficos preservados como imagem, corpo editável.
 * `ocrPorPagina` é injetado pelo chamador para evitar dependência circular.
 */
export async function pdfParaWordHibrido(
  file: File,
  opts: {
    onProgress?: Progresso;
    signal?: AbortSignal;
    ocrPorPagina?: (f: File, p?: Progresso, s?: AbortSignal) => Promise<string[][]>;
  } = {},
): Promise<ResultadoPdfWord> {
  const { onProgress, signal, ocrPorPagina } = opts;
  const { paginas, temTexto } = await analisarPdf(file, (p, l) => onProgress?.(p * 0.8, l), signal);
  if (!paginas.length) throw new Error("Não foi possível ler nenhuma página deste PDF.");

  let ocrLinhas: string[][] | null = null;
  if (!temTexto) {
    if (!ocrPorPagina) {
      throw new Error("Este PDF é digitalizado (somente imagem) e o reconhecimento de texto não está disponível aqui.");
    }
    onProgress?.(82, "PDF digitalizado — reconhecendo texto em português");
    ocrLinhas = await ocrPorPagina(file, (p, l) => onProgress?.(82 + p * 0.12, l), signal);
    if (!ocrLinhas.some((linhas) => linhas.join("").trim().length > 10)) {
      throw new Error(
        "Este PDF é digitalizado e o reconhecimento de texto não conseguiu ler o conteúdo (imagem com pouca nitidez). Use o modo “Cópia fiel (imagem)”.",
      );
    }
  }

  const sections = paginas.map((pagina, idx) => {
    const topoPt = pagina.cabecalho ? pagina.cabecalho.alturaPt + 4 : 42;
    const basePt = pagina.rodape ? pagina.rodape.alturaPt + 4 : 42;
    const recuoCabecalho = -Math.round(pagina.margemEsquerdaPt * TWIP);

    let children: Paragraph[];
    if (ocrLinhas) {
      children = (ocrLinhas[idx] ?? []).map(
        (t) =>
          new Paragraph({
            spacing: { after: 0, line: 260, lineRule: "exact" as never },
            children: [new TextRun({ text: t, font: "Arial", size: 22 })],
          }),
      );
      if (!children.length) children = [new Paragraph({ children: [new TextRun("")] })];
    } else {
      let anterior: BlocoTexto | null = null;
      let ultimoYPx = pagina.cabecalho ? pagina.cabecalho.alturaPt * ESCALA : 0;
      children = pagina.blocos.map((b) => {
        if (b.tipo === "imagem") {
          const folgaPt = Math.max(0, (b.yPx - ultimoYPx) / ESCALA - 4);
          ultimoYPx = b.yPx + b.alturaPt * ESCALA;
          return imagemParagrafo(
            b,
            b.esquerdaPt - pagina.margemEsquerdaPt,
            "elemento-grafico",
            Math.min(folgaPt, 220),
          );
        }
        const p = textoParagrafo(b, pagina, anterior);
        anterior = b;
        ultimoYPx = b.yPx;
        return p;
      });
      if (!children.length) children = [new Paragraph({ children: [new TextRun("")] })];
    }

    return {
      properties: {
        page: {
          size: {
            width: Math.round(pagina.larguraPt * TWIP),
            height: Math.round(pagina.alturaPt * TWIP),
            orientation:
              pagina.larguraPt > pagina.alturaPt ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
          },
          margin: {
            top: Math.round(topoPt * TWIP),
            bottom: Math.round(basePt * TWIP),
            left: Math.round(pagina.margemEsquerdaPt * TWIP),
            right: Math.round(pagina.margemDireitaPt * TWIP),
            header: 0,
            footer: 0,
          },
        },
      },
      headers: pagina.cabecalho
        ? {
            default: new Header({
              children: [imagemParagrafo(pagina.cabecalho, recuoCabecalho / TWIP, "cabecalho")],
            }),
          }
        : undefined,
      footers: pagina.rodape
        ? {
            default: new Footer({
              children: [imagemParagrafo(pagina.rodape, recuoCabecalho / TWIP, "rodape")],
            }),
          }
        : undefined,
      children,
    };
  });

  const doc = new Document({
    styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
    sections,
  });
  const blob = await Packer.toBlob(doc);
  onProgress?.(100, "Word híbrido gerado");
  return {
    name: `${base(file.name)}_convertido.docx`,
    blob,
    paginas: paginas.length,
    ocr: Boolean(ocrLinhas),
    nota: ocrLinhas
      ? "PDF digitalizado: o texto veio de reconhecimento automático (OCR) e precisa de revisão. Para ter timbre e assinatura exatamente como na imagem, gere também a versão “Cópia fiel (imagem)”."
      : "Timbre, logomarca, rodapé e assinaturas preservados como imagem; o corpo do texto é editável. A conversão gera um arquivo novo e não mantém a validade criptográfica de assinatura digital (ex.: Gov.br).",
  };
}
