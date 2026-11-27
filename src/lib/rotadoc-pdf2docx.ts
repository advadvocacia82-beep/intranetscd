/**
 * RotaDoc — PDF → Word ESTRUTURADO (motor v3, tudo no navegador).
 *
 * Reconstrói o documento com elementos nativos do Word. NUNCA insere a página
 * inteira como imagem.
 *
 *  • Texto: lido do próprio PDF (fonte, tamanho, cor, negrito, itálico) e
 *    montado em parágrafos, títulos, listas, tabelas e colunas editáveis.
 *  • Imagens reais (logotipo, brasão, foto, QR Code…) são extraídas do PDF na
 *    resolução original e posicionadas no lugar certo, sem esticar.
 *  • Desenhos vetoriais (timbres desenhados, carimbos, assinaturas) e, em
 *    páginas escaneadas, tudo o que não é texto, viram imagens RECORTADAS só
 *    na área do elemento.
 *  • Página por página: digital (texto do PDF), digitalizada (OCR em pt-BR com
 *    posição de cada linha) ou mista. Palavras de baixa confiança do OCR ficam
 *    marcadas em amarelo para revisão — o texto nunca é inventado nem corrigido.
 *  • Cabeçalho e rodapé que se repetem viram cabeçalho/rodapé reais do Word,
 *    com número de página automático.
 *
 * Reversão: rotadoc-ops.ts escolhe este motor em pdfToWord(); o motor anterior
 * (rotadoc-pdf2word.ts) continua no projeto sem alterações.
 */
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { escalaSegura } from "@/lib/canvas-seguro";
import JSZip from "jszip";
import {
  AlignmentType,
  BorderStyle,
  ColumnBreak,
  Document,
  Footer,
  Header,
  HorizontalPositionRelativeFrom,
  ImageRun,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  TextWrappingSide,
  TextWrappingType,
  VerticalPositionRelativeFrom,
  WidthType,
} from "docx";
import { linhasDaPagina, detectarTabelas, nomeDaFonte, type LinhaPdf, type Trecho } from "@/lib/rotadoc-pdf2word";
import { checarCancelamento } from "@/lib/rotadoc-guard";

if (!pdfjs.GlobalWorkerOptions.workerSrc) {
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl as string;
}

export type Progresso = (pct: number, label?: string) => void;

const TWIP = 20;
const EMU = 12700;
const PX = 96 / 72;
const ESCALA_PADRAO = 3; // resolução para recortes e OCR (≈216 dpi)
// Ajustada por página (ver conversão): páginas enormes (A3, plantas, scanner) usariam centenas de MB e derrubavam a aba.
// A conversão é sequencial (uma página por vez, um trabalho por vez), então um valor de módulo é seguro aqui.
let ESCALA = ESCALA_PADRAO;
const TINTA = 232;
const CELULA = 3; // pt por célula da grade de detecção de elementos gráficos

type TrechoR = Trecho & { revisar?: boolean; sobrescrito?: boolean };

interface Elemento {
  tipo: "imagem";
  x: number; // pt, a partir da esquerda
  y: number; // pt, a partir do topo
  w: number;
  h: number;
  png: Uint8Array;
  assinatura: string;
  fundo?: boolean; // marca d'água atrás do texto
}

interface Regra {
  x: number;
  y: number;
  w: number;
}

interface Pagina {
  n: number;
  w: number;
  h: number;
  tipo: "digital" | "digitalizada" | "mista";
  linhas: LinhaPdf[]; // coordenadas do PDF (base a partir de baixo)
  colunas: { gutter: number } | null;
  imagens: Elemento[];
  regras: Regra[];
  revisar: string[];
  textoOriginal: string;
}

const respirar = () => new Promise<void>((r) => window.setTimeout(r, 0));

function base(nome: string) {
  return (nome.replace(/\.[^.]+$/, "") || "documento")
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .trim()
    .slice(0, 120);
}

const topo = (l: LinhaPdf, h: number) => h - l.base - l.tamanho * 0.95;
const pe = (l: LinhaPdf, h: number) => h - l.base + l.tamanho * 0.25;

async function canvasParaPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  if (!blob) throw new Error("Não foi possível gerar a imagem do elemento");
  return new Uint8Array(await blob.arrayBuffer());
}

function assinaturaBytes(b: Uint8Array) {
  let h = 2166136261;
  const passo = Math.max(1, Math.floor(b.length / 4096));
  for (let i = 0; i < b.length; i += passo) h = Math.imul(h ^ b[i], 16777619);
  return `${b.length}:${(h >>> 0).toString(16)}`;
}

/* ------------------------- imagens reais do PDF ------------------------- */

function mult(m: number[], t: number[]) {
  return [
    t[0] * m[0] + t[1] * m[2],
    t[0] * m[1] + t[1] * m[3],
    t[2] * m[0] + t[3] * m[2],
    t[2] * m[1] + t[3] * m[3],
    t[4] * m[0] + t[5] * m[2] + m[4],
    t[4] * m[1] + t[5] * m[3] + m[5],
  ];
}

interface ObjImagem {
  width: number;
  height: number;
  bitmap?: ImageBitmap;
  data?: Uint8ClampedArray | Uint8Array;
  kind?: number;
}

function obterObjeto(page: pdfjs.PDFPageProxy, id: string): Promise<ObjImagem | null> {
  const loja = (id.startsWith("g_") ? page.commonObjs : page.objs) as unknown as {
    get: (id: string, cb: (v: unknown) => void) => void;
  };
  return new Promise((resolve) => {
    const t = window.setTimeout(() => resolve(null), 4000);
    try {
      loja.get(id, (v) => {
        window.clearTimeout(t);
        resolve((v as ObjImagem) ?? null);
      });
    } catch {
      window.clearTimeout(t);
      resolve(null);
    }
  });
}

async function pngDoObjeto(img: ObjImagem): Promise<Uint8Array | null> {
  const w = img.width;
  const h = img.height;
  if (!w || !h) return null;
  const maior = Math.max(w, h);
  const f = maior > 2600 ? 2600 / maior : 1;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * f));
  c.height = Math.max(1, Math.round(h * f));
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  if (img.bitmap) {
    ctx.drawImage(img.bitmap, 0, 0, c.width, c.height);
  } else if (img.data) {
    const rgba = new ImageData(w, h);
    const d = img.data;
    const o = rgba.data;
    if (img.kind === 3) o.set(d.subarray(0, w * h * 4));
    else if (img.kind === 2) {
      for (let i = 0, j = 0; i < w * h; i++, j += 3) {
        o[i * 4] = d[j];
        o[i * 4 + 1] = d[j + 1];
        o[i * 4 + 2] = d[j + 2];
        o[i * 4 + 3] = 255;
      }
    } else if (img.kind === 1) {
      const linha = (w + 7) >> 3;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const bit = (d[y * linha + (x >> 3)] >> (7 - (x & 7))) & 1;
          const v = bit ? 255 : 0;
          const k = (y * w + x) * 4;
          o[k] = o[k + 1] = o[k + 2] = v;
          o[k + 3] = 255;
        }
    } else return null;
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    tmp.getContext("2d")?.putImageData(rgba, 0, 0);
    ctx.drawImage(tmp, 0, 0, c.width, c.height);
    tmp.width = tmp.height = 0;
  } else return null;
  const png = await canvasParaPng(c);
  c.width = c.height = 0;
  return png;
}

interface Posicao {
  x: number;
  y: number;
  w: number;
  h: number;
  id?: string;
  inline?: ObjImagem;
  mascara: boolean;
}

async function posicoesDasImagens(page: pdfjs.PDFPageProxy, vp: pdfjs.PageViewport): Promise<Posicao[]> {
  const ops = await page.getOperatorList();
  const O = pdfjs.OPS as unknown as Record<string, number>;
  let ctm = [1, 0, 0, 1, 0, 0];
  const pilha: number[][] = [];
  const out: Posicao[] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const a = ops.argsArray[i] as unknown[];
    if (fn === O.save) pilha.push(ctm.slice());
    else if (fn === O.restore) ctm = pilha.pop() ?? ctm;
    else if (fn === O.transform) ctm = mult(ctm, a as number[]);
    else if (fn === O.paintFormXObjectBegin) {
      pilha.push(ctm.slice());
      if (Array.isArray(a?.[0])) ctm = mult(ctm, a[0] as number[]);
    } else if (fn === O.paintFormXObjectEnd) ctm = pilha.pop() ?? ctm;
    else if (
      fn === O.paintImageXObject ||
      fn === O.paintInlineImageXObject ||
      fn === O.paintImageMaskXObject
    ) {
      const cantos = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ].map(([u, v]) => vp.convertToViewportPoint(ctm[0] * u + ctm[2] * v + ctm[4], ctm[1] * u + ctm[3] * v + ctm[5]));
      const xs = cantos.map((p) => p[0]);
      const ys = cantos.map((p) => p[1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      const w = Math.max(...xs) - x;
      const h = Math.max(...ys) - y;
      if (w < 4 || h < 4) continue;
      const giro = Math.abs(ctm[1]) > 1e-3 || Math.abs(ctm[2]) > 1e-3 || ctm[0] < 0 || ctm[3] < 0;
      const pos: Posicao = { x, y, w, h, mascara: fn === O.paintImageMaskXObject || giro };
      if (fn === O.paintImageXObject && typeof a?.[0] === "string") pos.id = a[0] as string;
      else if (fn === O.paintInlineImageXObject) pos.inline = a?.[0] as ObjImagem;
      out.push(pos);
    }
  }
  // remove repetições do mesmo desenho no mesmo lugar
  return out.filter(
    (p, i) => out.findIndex((q) => Math.abs(q.x - p.x) < 1 && Math.abs(q.y - p.y) < 1 && Math.abs(q.w - p.w) < 1) === i,
  );
}

/* ------------------------------- colunas ------------------------------- */

type ItemTexto = { str?: string; transform?: number[]; width?: number; height?: number; fontName?: string };

function detectarGutter(itens: ItemTexto[], largura: number): number | null {
  const validos = itens.filter((i) => String(i.str ?? "").trim() && (i.width ?? 0) > 0);
  if (validos.length < 16) return null;
  const bins = new Uint16Array(Math.ceil(largura));
  let estreitos = 0;
  for (const i of validos) {
    const x = i.transform?.[4] ?? 0;
    const w = i.width ?? 0;
    if (w > largura * 0.55) continue; // títulos de largura total
    estreitos++;
    for (let b = Math.max(0, Math.floor(x)); b < Math.min(bins.length, Math.ceil(x + w)); b++) bins[b]++;
  }
  if (estreitos < 16) return null;
  let melhor: { ini: number; fim: number } | null = null;
  let ini = -1;
  for (let b = Math.floor(largura * 0.3); b <= Math.ceil(largura * 0.7); b++) {
    if (bins[b] <= 1) {
      if (ini < 0) ini = b;
    } else if (ini >= 0) {
      if (!melhor || b - ini > melhor.fim - melhor.ini) melhor = { ini, fim: b };
      ini = -1;
    }
  }
  if (!melhor || melhor.fim - melhor.ini < 16) return null;
  const g = (melhor.ini + melhor.fim) / 2;
  const esq = validos.filter((i) => (i.transform?.[4] ?? 0) + (i.width ?? 0) <= g).length;
  const dir = validos.filter((i) => (i.transform?.[4] ?? 0) >= g).length;
  if (esq < 8 || dir < 8) return null;
  // precisa haver texto dos dois lados na mesma altura (não é só recuo)
  const alturasEsq = new Set(
    validos.filter((i) => (i.transform?.[4] ?? 0) + (i.width ?? 0) <= g).map((i) => Math.round(i.transform?.[5] ?? 0)),
  );
  const lado = validos.filter((i) => (i.transform?.[4] ?? 0) >= g && alturasEsq.has(Math.round(i.transform?.[5] ?? 0)));
  return lado.length >= 5 ? g : null;
}

/* ------------------------ elementos gráficos ------------------------ */

function regioesGraficas(
  ctx: CanvasRenderingContext2D,
  wpx: number,
  hpx: number,
  apagar: { x: number; y: number; w: number; h: number }[],
): { regioes: { x: number; y: number; w: number; h: number }[]; regras: Regra[] } {
  const gw = Math.ceil(wpx / (CELULA * ESCALA));
  const gh = Math.ceil(hpx / (CELULA * ESCALA));
  const grade = new Uint8Array(gw * gh);
  const img = ctx.getImageData(0, 0, wpx, hpx).data;
  const cel = CELULA * ESCALA;
  for (let y = 0; y < hpx; y += 2)
    for (let x = 0; x < wpx; x += 2) {
      const k = (y * wpx + x) * 4;
      const lum = img[k] * 0.3 + img[k + 1] * 0.59 + img[k + 2] * 0.11;
      if (lum < TINTA) grade[Math.floor(y / cel) * gw + Math.floor(x / cel)] = 1;
    }
  for (const r of apagar) {
    const x0 = Math.max(0, Math.floor(r.x / CELULA));
    const x1 = Math.min(gw - 1, Math.ceil((r.x + r.w) / CELULA));
    const y0 = Math.max(0, Math.floor(r.y / CELULA));
    const y1 = Math.min(gh - 1, Math.ceil((r.y + r.h) / CELULA));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grade[y * gw + x] = 0;
  }
  // componentes conectados (tolerância de 1 célula)
  const visto = new Uint8Array(gw * gh);
  const regioes: { x: number; y: number; w: number; h: number }[] = [];
  const regras: Regra[] = [];
  const fila: number[] = [];
  for (let i = 0; i < grade.length; i++) {
    if (!grade[i] || visto[i]) continue;
    let minX = gw, minY = gh, maxX = 0, maxY = 0, n = 0;
    fila.length = 0;
    fila.push(i);
    visto[i] = 1;
    while (fila.length) {
      const c = fila.pop() as number;
      const cx = c % gw;
      const cy = (c - cx) / gw;
      n++;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const k = ny * gw + nx;
          if (grade[k] && !visto[k]) {
            visto[k] = 1;
            fila.push(k);
          }
        }
    }
    const w = (maxX - minX + 1) * CELULA;
    const h = (maxY - minY + 1) * CELULA;
    if (h <= CELULA * 1.5 && w >= 60) {
      regras.push({ x: minX * CELULA, y: minY * CELULA, w });
      continue;
    }
    if (w < 10 || h < 10 || n < 6) continue;
    regioes.push({ x: minX * CELULA, y: minY * CELULA, w, h });
  }
  return { regioes, regras };
}

async function recortar(canvas: HTMLCanvasElement, r: { x: number; y: number; w: number; h: number }) {
  const c = document.createElement("canvas");
  const folga = 2;
  const x = Math.max(0, Math.round((r.x - folga) * ESCALA));
  const y = Math.max(0, Math.round((r.y - folga) * ESCALA));
  c.width = Math.max(1, Math.min(canvas.width - x, Math.round((r.w + folga * 2) * ESCALA)));
  c.height = Math.max(1, Math.min(canvas.height - y, Math.round((r.h + folga * 2) * ESCALA)));
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");
  ctx.drawImage(canvas, x, y, c.width, c.height, 0, 0, c.width, c.height);
  const png = await canvasParaPng(c);
  const out = { x: x / ESCALA, y: y / ESCALA, w: c.width / ESCALA, h: c.height / ESCALA, png };
  c.width = c.height = 0;
  return out;
}

/* ------------------------------- OCR ------------------------------- */

interface OcrWorker {
  recognize: (img: HTMLCanvasElement, o?: unknown, s?: unknown) => Promise<{ data: unknown }>;
  terminate: () => Promise<unknown>;
}

interface PalavraOcr {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

let medidor: CanvasRenderingContext2D | null = null;
/** Largura do texto em Times New Roman com corpo 1 pt. */
function medir(t: string): number {
  if (!medidor) medidor = document.createElement("canvas").getContext("2d");
  if (!medidor) return 0;
  medidor.font = "100px 'Times New Roman', 'Liberation Serif', Tinos, serif";
  return medidor.measureText(t).width / 100;
}

function linhasDoOcr(data: unknown, alturaPt: number): { linhas: LinhaPdf[]; baixas: number; total: number } {
  const d = data as {
    blocks?: { paragraphs?: { lines?: { words?: PalavraOcr[]; bbox: PalavraOcr["bbox"] }[] }[] }[];
  };
  const linhas: LinhaPdf[] = [];
  let baixas = 0;
  let total = 0;
  for (const b of d.blocks ?? [])
    for (const p of b.paragraphs ?? [])
      for (const l of p.lines ?? []) {
        const palavras = (l.words ?? []).filter((w) => w.text.trim());
        if (!palavras.length) continue;
        const alturas = palavras.map((w) => (w.bbox.y1 - w.bbox.y0) / ESCALA).sort((a, b) => a - b);
        const hMed = alturas[Math.floor(alturas.length / 2)] || 10;
        // descarta "letras" que na verdade são desenhos (logo lido como "O")
        const limpas = palavras.filter((w) => {
          const h = (w.bbox.y1 - w.bbox.y0) / ESCALA;
          return !((w.confidence < 45 && h > hMed * 1.8) || (w.text.trim().length === 1 && palavras.length > 1 && h > hMed * 1.5));
        });
        if (!limpas.length) continue;
        palavras.length = 0;
        palavras.push(...limpas);
        const largura = (palavras[palavras.length - 1].bbox.x1 - palavras[0].bbox.x0) / ESCALA;
        const textoLinha = palavras.map((w) => w.text).join(" ");
        const medido = medir(textoLinha);
        const tamanho = Math.min(36, Math.max(6, Math.round((medido > 0 ? largura / medido : hMed / 0.75) * 2) / 2));
        const trechos: TrechoR[] = [];
        for (const w of palavras) {
          total++;
          const revisar = w.confidence < 62;
          if (revisar) baixas++;
          const x = w.bbox.x0 / ESCALA;
          const fim = w.bbox.x1 / ESCALA;
          const ult = trechos[trechos.length - 1];
          if (ult && Boolean(ult.revisar) === revisar) {
            ult.texto += ` ${w.text}`;
            ult.fim = fim;
          } else {
            if (ult) ult.texto += " ";
            trechos.push({ texto: w.text, x, fim, tamanho, negrito: false, italico: false, fonte: "Times New Roman", revisar });
          }
        }
        const baseY = alturaPt - l.bbox.y1 / ESCALA + tamanho * 0.22;
        linhas.push({
          y: baseY,
          base: baseY,
          x: trechos[0].x,
          fim: trechos[trechos.length - 1].fim,
          tamanho,
          texto: trechos.map((t) => t.texto).join("").replace(/\s{2,}/g, " ").trim(),
          trechos,
        });
      }
  // linhas justificadas "esticam" a medida; alinha ao corpo predominante da página
  const tams = linhas.filter((l) => l.texto.length >= 30).map((l) => l.tamanho).sort((a, b) => a - b);
  const med = tams[Math.floor(tams.length / 2)];
  if (med)
    for (const l of linhas)
      if (Math.abs(l.tamanho - med) / med < 0.3) {
        l.tamanho = med;
        for (const t of l.trechos) t.tamanho = med;
      }
  linhas.sort((a, b) => b.base - a.base);
  return { linhas, baixas, total };
}

/* ------------------------------ análise ------------------------------ */

async function analisar(
  file: File,
  onProgress?: Progresso,
  signal?: AbortSignal,
): Promise<Pagina[]> {
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let ocr: OcrWorker | null = null;
  try {
    const paginas: Pagina[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      checarCancelamento(signal);
      const page = await pdf.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const W = vp.width;
      const H = vp.height;
      const conteudo = await page.getTextContent();
      const estilos = (conteudo as unknown as { styles?: Record<string, { fontFamily?: string }> }).styles ?? {};
      const itens = (conteudo.items as ItemTexto[]).filter((i) => typeof i.str === "string");
      const caracteres = itens.reduce((s, i) => s + String(i.str).replace(/\s/g, "").length, 0);
      const revisar: string[] = [];

      // 1) imagens reais do PDF
      const posicoes = await posicoesDasImagens(page, vp);
      const fundoEscaneado = posicoes.find((p) => p.w * p.h >= W * H * 0.6);

      // 2) desenho da página para análise (NUNCA vai para o Word inteiro)
      ESCALA = escalaSegura(W, H, ESCALA_PADRAO);
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(W * ESCALA);
      canvas.height = Math.ceil(H * ESCALA);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas indisponível para analisar o PDF");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: ESCALA }), canvas } as never).promise;

      // 3) texto: do PDF ou por OCR
      let linhas: LinhaPdf[] = [];
      let colunas: Pagina["colunas"] = null;
      let tipo: Pagina["tipo"] = "digital";
      if (caracteres >= 25) {
        const gutter = detectarGutter(itens, W);
        if (gutter) {
          colunas = { gutter };
          const esq = itens.filter((i) => (i.transform?.[4] ?? 0) + (i.width ?? 0) <= gutter + 2);
          const dir = itens.filter((i) => (i.transform?.[4] ?? 0) >= gutter - 2 && !esq.includes(i));
          const largos = itens.filter((i) => !esq.includes(i) && !dir.includes(i));
          linhas = [
            ...linhasDaPagina(largos as never[], estilos).map((l) => Object.assign(l, { coluna: 0 })),
            ...linhasDaPagina(esq as never[], estilos).map((l) => Object.assign(l, { coluna: 1 })),
            ...linhasDaPagina(dir as never[], estilos).map((l) => Object.assign(l, { coluna: 2 })),
          ];
        } else {
          linhas = linhasDaPagina(itens as never[], estilos);
        }
        tipo = fundoEscaneado ? "mista" : "digital";
        aplicarFontesReais(page, linhas);
        linhas = juntarSobrescritos(linhas);
        // cor real dos trechos
        let amostras = 0;
        for (const l of linhas)
          for (const t of l.trechos) {
            if (amostras++ > 400) break;
            t.cor = corDoTrecho(ctx, t.x, H - l.base - t.tamanho * 0.8, t.fim - t.x, t.tamanho * 0.8);
          }
      } else if (fundoEscaneado || caracteres < 25) {
        tipo = "digitalizada";
        onProgress?.(((n - 0.5) / pdf.numPages) * 88, `Página ${n}: digitalizada — reconhecendo texto (OCR)`);
        if (!ocr) {
          const { createWorker } = await import("tesseract.js");
          ocr = (await createWorker("por")) as unknown as OcrWorker;
        }
        const res = await ocr.recognize(canvas, {}, { blocks: true });
        const lido = linhasDoOcr(res.data, H);
        linhas = lido.linhas;
        if (lido.total && lido.baixas / lido.total > 0.02) {
          revisar.push(`página ${n}: ${lido.baixas} palavra(s) com leitura incerta (marcadas em amarelo)`);
        }
        if (!linhas.length) revisar.push(`página ${n}: nenhum texto reconhecido na imagem`);
      }

      // 4) imagens nativas (exceto fundo escaneado, que não entra inteiro)
      const imagens: Elemento[] = [];
      for (const p of posicoes) {
        if (p === fundoEscaneado) continue;
        let png: Uint8Array | null = null;
        let pos = { x: p.x, y: p.y, w: p.w, h: p.h };
        if (!p.mascara) {
          const obj = p.inline ?? (p.id ? await obterObjeto(page, p.id) : null);
          if (obj) png = await pngDoObjeto(obj).catch(() => null);
        }
        if (!png) {
          const r = await recortar(canvas, p);
          png = r.png;
          pos = r;
        }
        const cobreTexto = linhas.filter((l) => {
          const t = topo(l, H);
          return t > pos.y && t < pos.y + pos.h && l.x < pos.x + pos.w && l.fim > pos.x;
        }).length;
        imagens.push({
          tipo: "imagem",
          ...pos,
          png,
          assinatura: `${Math.round(pos.w)}x${Math.round(pos.h)}:${assinaturaBytes(png)}`,
          fundo: pos.w * pos.h > W * H * 0.2 && cobreTexto >= 3,
        });
      }

      // 5) desenhos vetoriais, carimbos e assinaturas (e, nas escaneadas, logos)
      const apagar = [
        ...linhas.map((l) => ({
          x: l.x - 1.5,
          y: topo(l, H) - 1.5,
          w: l.fim - l.x + 3,
          h: pe(l, H) - topo(l, H) + 3,
        })),
        ...imagens.map((i) => ({ x: i.x - 1, y: i.y - 1, w: i.w + 2, h: i.h + 2 })),
      ];
      const { regioes, regras } = regioesGraficas(ctx, canvas.width, canvas.height, apagar);
      for (const r of regioes) {
        const rec = await recortar(canvas, r);
        imagens.push({ tipo: "imagem", ...rec, assinatura: `${Math.round(rec.w)}x${Math.round(rec.h)}:${assinaturaBytes(rec.png)}` });
      }
      canvas.width = canvas.height = 0;
      page.cleanup();

      paginas.push({
        n,
        w: W,
        h: H,
        tipo,
        linhas,
        colunas,
        imagens,
        regras,
        revisar,
        textoOriginal: linhas.map((l) => l.texto).join(" "),
      });
      onProgress?.((n / pdf.numPages) * 88, `Página ${n}/${pdf.numPages} analisada (${tipo})`);
      await respirar();
    }
    return paginas;
  } finally {
    if (ocr) await ocr.terminate().catch(() => undefined);
    await pdf.destroy();
  }
}

function corDoTrecho(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): string | undefined {
  try {
    const lx = Math.max(0, Math.round(x * ESCALA));
    const ly = Math.max(0, Math.round(y * ESCALA));
    const lw = Math.max(1, Math.min(Math.round(w * ESCALA), ctx.canvas.width - lx));
    const lh = Math.max(1, Math.min(Math.round(h * ESCALA), ctx.canvas.height - ly));
    const d = ctx.getImageData(lx, ly, lw, lh).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 16) {
      const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      if (lum < 180) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        n++;
      }
    }
    if (!n) return undefined;
    r = Math.round(r / n);
    g = Math.round(g / n);
    b = Math.round(b / n);
    if (Math.max(r, g, b) - Math.min(r, g, b) < 40 && Math.max(r, g, b) < 110) return undefined; // preto/cinza escuro
    return [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
  } catch {
    return undefined;
  }
}

/** Negrito/itálico/fonte a partir da fonte real carregada pelo PDF. */
function aplicarFontesReais(page: pdfjs.PDFPageProxy, linhas: LinhaPdf[]) {
  const objs = page.commonObjs as unknown as { has: (id: string) => boolean; get: (id: string) => unknown };
  const cache = new Map<string, { name: string; bold?: boolean; italic?: boolean; black?: boolean } | null>();
  for (const l of linhas)
    for (const t of l.trechos) {
      const id = t.idFonte;
      if (!id) continue;
      if (!cache.has(id)) {
        let f: { name: string; bold?: boolean; italic?: boolean; black?: boolean } | null = null;
        try {
          f = objs.has(id) ? (objs.get(id) as typeof f) : null;
        } catch {
          f = null;
        }
        cache.set(id, f);
      }
      const f = cache.get(id);
      if (!f) continue;
      const nome = String(f.name ?? "");
      if (f.bold || f.black || /bold|black|heavy|semibold|demi/i.test(nome)) t.negrito = true;
      if (f.italic || /italic|oblique/i.test(nome)) t.italico = true;
      const limpo = nome.replace(/^[A-Z]{6}\+/, "");
      if (/liberation ?serif|tinos|times/i.test(limpo)) t.fonte = "Times New Roman";
      else if (/liberation ?sans|arimo|helvetica|arial/i.test(limpo)) t.fonte = "Arial";
      else if (/liberation ?mono|cousine|courier/i.test(limpo)) t.fonte = "Courier New";
      else if (/carlito|calibri/i.test(limpo)) t.fonte = "Calibri";
      else if (/caladea|cambria/i.test(limpo)) t.fonte = "Cambria";
      else if (limpo) t.fonte = nomeDaFonte(limpo, t.fonte);
    }
}

/** Número de nota de rodapé (texto pequeno e elevado) volta para a linha dele. */
function juntarSobrescritos(linhas: LinhaPdf[]): LinhaPdf[] {
  const tam = mediana(linhas.map((l) => l.tamanho)) || 10;
  const fora = new Set<LinhaPdf>();
  for (const s of linhas) {
    if (s.tamanho > tam * 0.8 || s.texto.length > 4) continue;
    const alvo = linhas.find(
      (m) =>
        m !== s &&
        !fora.has(m) &&
        m.tamanho > s.tamanho * 1.2 &&
        s.base > m.base &&
        s.base - m.base < m.tamanho * 0.75 &&
        s.x >= m.x - 2 &&
        s.x <= m.fim + m.tamanho * 2,
    );
    if (!alvo) continue;
    for (const t of s.trechos) alvo.trechos.push({ ...(t as TrechoR), sobrescrito: true, tamanho: alvo.tamanho } as Trecho);
    alvo.trechos.sort((a, b) => a.x - b.x);
    alvo.texto = alvo.trechos.map((t) => t.texto).join("");
    alvo.fim = Math.max(alvo.fim, s.fim);
    fora.add(s);
  }
  return linhas.filter((l) => !fora.has(l));
}

/* ---------------------- cabeçalho e rodapé repetidos ---------------------- */

const normal = (s: string) => s.replace(/\d+/g, "#").replace(/\s+/g, " ").trim().toLowerCase();

interface Repetidos {
  cabecalho: { linhas: LinhaPdf[]; imagens: Elemento[]; pagina: Pagina } | null;
  rodape: { linhas: LinhaPdf[]; imagens: Elemento[]; pagina: Pagina } | null;
}

function separarRepetidos(paginas: Pagina[]): Repetidos {
  const out: Repetidos = { cabecalho: null, rodape: null };
  if (paginas.length < 2) return out;
  const minimo = Math.max(2, Math.ceil(paginas.length * 0.6));
  const zona = (p: Pagina, y: number, h: number) => (y + h < p.h * 0.16 ? "c" : y > p.h * 0.86 ? "r" : null);
  const chaveL = (p: Pagina, l: LinhaPdf) => `${normal(l.texto)}@${Math.round(topo(l, p.h) / 5)}`;
  const chaveI = (i: Elemento) => `${Math.round(i.w / 3)}x${Math.round(i.h / 3)}@${Math.round(i.x / 5)},${Math.round(i.y / 5)}`;
  const contagem = new Map<string, number>();
  for (const p of paginas) {
    const vistos = new Set<string>();
    for (const l of p.linhas) if (zona(p, topo(l, p.h), l.tamanho) && p.tipo !== "digitalizada") vistos.add("L" + chaveL(p, l));
    for (const i of p.imagens) if (zona(p, i.y, i.h)) vistos.add("I" + chaveI(i));
    vistos.forEach((k) => contagem.set(k, (contagem.get(k) ?? 0) + 1));
  }
  const repetido = (k: string) => (contagem.get(k) ?? 0) >= minimo;
  const modelo = paginas.find((p) => p.tipo !== "digitalizada") ?? paginas[0];
  for (const z of ["c", "r"] as const) {
    const linhas = modelo.linhas.filter((l) => zona(modelo, topo(l, modelo.h), l.tamanho) === z && repetido("L" + chaveL(modelo, l)));
    const imagens = modelo.imagens.filter((i) => zona(modelo, i.y, i.h) === z && repetido("I" + chaveI(i)));
    if (!linhas.length && !imagens.length) continue;
    const bloco = { linhas, imagens, pagina: modelo };
    if (z === "c") out.cabecalho = bloco;
    else out.rodape = bloco;
  }
  // remove das páginas
  for (const p of paginas) {
    p.linhas = p.linhas.filter((l) => {
      const z = zona(p, topo(l, p.h), l.tamanho);
      return !(z && (z === "c" ? out.cabecalho : out.rodape) && repetido("L" + chaveL(p, l)));
    });
    p.imagens = p.imagens.filter((i) => {
      const z = zona(p, i.y, i.h);
      return !(z && (z === "c" ? out.cabecalho : out.rodape) && repetido("I" + chaveI(i)));
    });
  }
  return out;
}

/* --------------------------- montagem do Word --------------------------- */

interface Layout {
  esquerda: number;
  direita: number;
  topo: number;
  base: number;
}

function runs(l: LinhaPdf, numeroPagina?: { atual?: string; total?: string }): (TextRun)[] {
  const out: TextRun[] = [];
  l.trechos.forEach((t0, i) => {
    const t = t0 as TrechoR;
    const ant = i > 0 ? l.trechos[i - 1] : null;
    const size = Math.max(10, Math.round(t.tamanho * 2));
    if (ant && !t.sobrescrito && t.x - ant.fim > t.tamanho * 1.2 && !/\s$/.test(ant.texto)) out.push(new TextRun({ text: "\t", size }));
    const fmt = {
      bold: t.negrito,
      italics: t.italico,
      font: t.fonte,
      color: t.cor ?? "000000",
      size,
      highlight: t.revisar ? ("yellow" as const) : undefined,
      superScript: t.sobrescrito || undefined,
    };
    if (numeroPagina && (numeroPagina.atual || numeroPagina.total)) {
      // "Página 3 de 10" → campos automáticos do Word
      const partes = t.texto.split(/(\d+)/);
      let usouAtual = false;
      for (const parte of partes) {
        if (!parte) continue;
        if (/^\d+$/.test(parte) && !usouAtual && parte === numeroPagina.atual) {
          out.push(new TextRun({ ...fmt, children: [PageNumber.CURRENT] }));
          usouAtual = true;
        } else if (/^\d+$/.test(parte) && usouAtual && parte === numeroPagina.total) {
          out.push(new TextRun({ ...fmt, children: [PageNumber.TOTAL_PAGES] }));
        } else out.push(new TextRun({ ...fmt, text: parte }));
      }
    } else out.push(new TextRun({ ...fmt, text: t.texto }));
  });
  return out.length ? out : [new TextRun("")];
}

const mediana = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const MARCADOR = /^([•\-–▪◦●]|\d{1,3}[.)]|[a-zA-Z][.)]|[IVXLC]{1,5}[.)\-–])\s/;

function imagemRun(e: Elemento, floating?: { x: number; dy: number }): ImageRun {
  return new ImageRun({
    type: "png",
    data: e.png,
    transformation: { width: Math.round(e.w * PX), height: Math.round(e.h * PX) },
    altText: { title: "Elemento do PDF", description: "Imagem preservada do PDF original", name: "elemento.png" },
    floating: floating
      ? {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: Math.round(floating.x * EMU) },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: Math.round(floating.dy * EMU) },
          wrap: e.fundo ? { type: TextWrappingType.NONE } : { type: TextWrappingType.SQUARE, side: TextWrappingSide.BOTH_SIDES },
          behindDocument: Boolean(e.fundo),
          allowOverlap: Boolean(e.fundo),
          lockAnchor: true,
          margins: { left: 0, right: Math.round(4 * EMU), top: 0, bottom: 0 },
        }
      : undefined,
  });
}

type Bloco =
  | { tipo: "linha"; y: number; linha: LinhaPdf }
  | { tipo: "imagem"; y: number; e: Elemento }
  | { tipo: "regra"; y: number; r: Regra };

/** Converte a lista vertical de blocos de uma área (página, coluna, cabeçalho). */
function montarArea(
  blocos: Bloco[],
  H: number,
  area: { x0: number; x1: number; yInicio: number },
  lay: Layout,
  numeroPagina?: { atual?: string; total?: string },
): (Paragraph | Table)[] {
  const saida: (Paragraph | Table)[] = [];
  blocos.sort((a, b) => a.y - b.y);
  const larg = Math.max(1, area.x1 - area.x0);
  const linhasTodas = blocos.filter((b): b is Extract<Bloco, { tipo: "linha" }> => b.tipo === "linha").map((b) => b.linha);

  // imagens ao lado de texto viram flutuantes ancoradas na linha vizinha
  const flutuantes = new Map<LinhaPdf, Elemento[]>();
  const restantes: Bloco[] = [];
  for (const b of blocos) {
    if (b.tipo !== "imagem") {
      restantes.push(b);
      continue;
    }
    const e = b.e;
    const vizinha = linhasTodas.find((l) => {
      const t = topo(l, H);
      return t < e.y + e.h && pe(l, H) > e.y;
    });
    if (vizinha || e.fundo) {
      const alvo = vizinha ?? linhasTodas.find((l) => topo(l, H) >= e.y) ?? linhasTodas[linhasTodas.length - 1];
      if (alvo) {
        flutuantes.set(alvo, [...(flutuantes.get(alvo) ?? []), e]);
        continue;
      }
    }
    restantes.push(b);
  }

  let cursor = area.yInicio;
  let i = 0;
  const tabelas = detectarTabelas(linhasTodas);
  const idxLinha = new Map(linhasTodas.map((l, k) => [l, k]));

  while (i < restantes.length) {
    const b = restantes[i];
    if (b.tipo === "regra") {
      const antes = Math.max(0, b.y - cursor - 2);
      saida.push(
        new Paragraph({
          spacing: { before: Math.round(Math.min(antes, 300) * TWIP), after: 0, line: 20, lineRule: "exact" as never },
          indent: {
            left: Math.round(Math.max(0, b.r.x - area.x0) * TWIP),
            right: Math.round(Math.max(0, area.x1 - (b.r.x + b.r.w)) * TWIP),
          },
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000", space: 0 } },
          children: [],
        }),
      );
      cursor = b.y + 1;
      i++;
      continue;
    }
    if (b.tipo === "imagem") {
      const antes = Math.max(0, b.y - cursor);
      const e = b.e;
      const centro = Math.abs(e.x + e.w / 2 - (area.x0 + area.x1) / 2) < 12;
      saida.push(
        new Paragraph({
          alignment: centro ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { before: Math.round(Math.min(antes, 500) * TWIP), after: 0, line: 240, lineRule: "auto" as never },
          indent: !centro && e.x - area.x0 > 1 ? { left: Math.round((e.x - area.x0) * TWIP) } : undefined,
          children: [imagemRun(e)],
        }),
      );
      cursor = e.y + e.h;
      i++;
      continue;
    }
    // tabela?
    const k = idxLinha.get(b.linha) ?? -1;
    const tabela = tabelas.find((t) => t.inicio === k);
    if (tabela) {
      const grupo = linhasTodas.slice(tabela.inicio, tabela.fim + 1);
      const antes = Math.max(0, topo(grupo[0], H) - cursor);
      if (antes > 2) saida.push(new Paragraph({ spacing: { before: 0, after: 0, line: Math.round(Math.min(antes, 300) * TWIP), lineRule: "exact" as never }, children: [] }));
      saida.push(tabelaDoGrupo(grupo, tabela.colunas, area));
      cursor = topo(grupo[0], H) + grupo.reduce((acc, l) => acc + Math.max(l.tamanho * 1.15 + 1, 0), 0);
      while (i < restantes.length && restantes[i].tipo === "linha" && (idxLinha.get((restantes[i] as { linha: LinhaPdf }).linha) ?? -1) <= tabela.fim) i++;
      continue;
    }
    // parágrafo: junta linhas enquanto a anterior chega perto da margem direita
    const grupo: LinhaPdf[] = [b.linha];
    let j = i + 1;
    while (j < restantes.length && restantes[j].tipo === "linha") {
      const atual = (restantes[j] as { linha: LinhaPdf }).linha;
      const ant = grupo[grupo.length - 1];
      const salto = ant.base - atual.base;
      const cheia = (ant.fim - area.x0) / larg > 0.8;
      if (
        !cheia ||
        Math.abs(ant.tamanho - atual.tamanho) > 1.2 ||
        salto <= 0 ||
        salto > ant.tamanho * 1.9 ||
        MARCADOR.test(atual.texto) ||
        tabelas.some((t) => t.inicio === idxLinha.get(atual)) ||
        flutuantes.has(atual)
      )
        break;
      grupo.push(atual);
      j++;
    }
    const feito = paragrafo(grupo, H, area, cursor, flutuantes.get(grupo[0]) ?? [], numeroPagina, larg);
    saida.push(feito.p);
    // avança pela altura que o Word vai usar (evita que o texto "escorregue" para a página seguinte)
    cursor = Math.max(cursor, topo(grupo[0], H)) + feito.altura;
    i = j;
  }
  void lay;
  return saida;
}

function paragrafo(
  grupo: LinhaPdf[],
  H: number,
  area: { x0: number; x1: number },
  cursor: number,
  flut: Elemento[],
  numeroPagina: { atual?: string; total?: string } | undefined,
  larg: number,
): { p: Paragraph; altura: number } {
  const primeira = grupo[0];
  const tam = mediana(grupo.map((l) => l.tamanho)) || primeira.tamanho;
  const saltos: number[] = [];
  for (let k = 1; k < grupo.length; k++) saltos.push(grupo[k - 1].base - grupo[k].base);
  const entre = mediana(saltos) || tam * 1.18;
  const multiplo = Math.min(2.5, Math.max(1, entre / (tam * 1.15)));
  const antes = Math.max(0, topo(primeira, H) - cursor);
  const esq = Math.min(...grupo.map((l) => l.x));
  const recuo = Math.max(0, esq - area.x0);
  const ocup = grupo.map((l) => (l.fim - area.x0) / larg);
  const internas = grupo.length > 1 ? ocup.slice(0, -1) : ocup;

  let alinhamento: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT;
  let primeiraLinha = 0;
  let pendente = 0;
  const centro = (area.x0 + area.x1) / 2;
  if (grupo.length > 1 && internas.filter((o) => o > 0.9).length >= Math.ceil(internas.length * 0.6)) {
    alinhamento = AlignmentType.JUSTIFIED;
    const dif = primeira.x - esq;
    if (dif > 3) primeiraLinha = dif;
    if (MARCADOR.test(primeira.texto) && grupo[1] && grupo[1].x - primeira.x > 3) pendente = grupo[1].x - primeira.x;
  } else if (grupo.every((l) => Math.abs((l.x + l.fim) / 2 - centro) < 10 && l.x - area.x0 > 16)) {
    alinhamento = AlignmentType.CENTER;
  } else if (grupo.every((l) => area.x1 - l.fim < 8 && l.x - area.x0 > larg * 0.3)) {
    alinhamento = AlignmentType.RIGHT;
  } else if (grupo.length === 1 && ocup[0] > 0.93) {
    alinhamento = AlignmentType.JUSTIFIED;
  }
  const semRecuo = alinhamento === AlignmentType.CENTER || alinhamento === AlignmentType.RIGHT;

  const children: (TextRun | ImageRun)[] = [];
  for (const e of flut) children.push(imagemRun(e, { x: e.x, dy: e.y - (topo(primeira, H) - Math.min(antes, 500)) }));
  grupo.forEach((l, k) => {
    if (k > 0 && !/-$/.test(grupo[k - 1].texto)) children.push(new TextRun({ text: " ", size: Math.round(tam * 2) }));
    children.push(...runs(l, numeroPagina));
  });

  const altura = grupo.length * multiplo * tam * 1.15;
  const p = new Paragraph({
    alignment: alinhamento,
    spacing: {
      before: Math.round(Math.min(antes, 500) * TWIP),
      after: 0,
      line: Math.round(multiplo * 240),
      lineRule: "auto" as never,
    },
    indent: semRecuo
      ? undefined
      : {
          left: recuo > 1 ? Math.round((recuo + pendente) * TWIP) : pendente ? Math.round(pendente * TWIP) : undefined,
          firstLine: primeiraLinha > 1 ? Math.round(primeiraLinha * TWIP) : undefined,
          hanging: pendente ? Math.round(pendente * TWIP) : undefined,
        },
    children,
  });
  return { p, altura };
}

function tabelaDoGrupo(grupo: LinhaPdf[], colunas: number[], area: { x0: number; x1: number }): Table {
  const limites = [...colunas.slice(1), area.x1];
  const larguras = colunas.map((x, k) => Math.max(500, Math.round((limites[k] - x) * TWIP)));
  const borda = { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF" };
  const bordas = { top: borda, bottom: borda, left: borda, right: borda };
  const rows = grupo.map(
    (l) =>
      new TableRow({
        children: colunas.map((x, k) => {
          const prox = k + 1 < colunas.length ? colunas[k + 1] : Infinity;
          const trechos = l.trechos.filter((t) => t.x >= x - 10 && t.x < prox - 6);
          return new TableCell({
            borders: bordas,
            width: { size: larguras[k], type: WidthType.DXA },
            margins: { top: 0, bottom: 0, left: 60, right: 60 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: trechos.length ? runs({ ...l, trechos, texto: trechos.map((t) => t.texto).join(" ") }) : [new TextRun("")],
              }),
            ],
          });
        }),
      }),
  );
  return new Table({
    width: { size: larguras.reduce((s, v) => s + v, 0), type: WidthType.DXA },
    columnWidths: larguras,
    indent: { size: Math.max(0, Math.round((colunas[0] - area.x0) * TWIP)), type: WidthType.DXA },
    rows,
  });
}

/* ------------------------------ validação ------------------------------ */

const soLetras = (s: string) => s.replace(/[\s\u00a0\t]+/g, "").normalize("NFC");

async function textoDoDocx(blob: Blob): Promise<{ texto: string; imagensGrandes: number }> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  let texto = "";
  const arquivos = Object.keys(zip.files).filter((f) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(f));
  for (const f of arquivos) {
    const xml = (await zip.file(f)?.async("string")) ?? "";
    texto += (xml.match(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "")).join("");
  }
  const decod = texto.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const doc = (await zip.file("word/document.xml")?.async("string")) ?? "";
  const extents = [...doc.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)].map((m) => Number(m[1]) * Number(m[2]));
  const imagensGrandes = extents.filter((a) => a > 7_000_000 * 9_500_000 * 0.8).length;
  return { texto: decod, imagensGrandes };
}

/* ------------------------------ entrada ------------------------------ */

export interface ResultadoEstruturado {
  name: string;
  blob: Blob;
  paginas: number;
  resumo: { digitais: number; digitalizadas: number; mistas: number; imagens: number; tabelas: number };
  revisar: string[];
  textoConferido: boolean;
  nota: string;
}

export async function pdfParaWordEstruturado(
  file: File,
  opts: { onProgress?: Progresso; signal?: AbortSignal } = {},
): Promise<ResultadoEstruturado> {
  const { onProgress, signal } = opts;
  onProgress?.(2, "Validando o PDF");
  const paginas = await analisar(file, onProgress, signal);
  if (!paginas.length) throw new Error("Não foi possível ler nenhuma página deste PDF.");
  checarCancelamento(signal);
  onProgress?.(90, "Reconstruindo o documento no Word");

  const repetidos = separarRepetidos(paginas);
  const textoEsperado = [
    ...[repetidos.cabecalho, repetidos.rodape].flatMap((b) => (b ? b.linhas.map((l) => l.texto.replace(/\d+/g, " ").trim()) : [])),
    ...paginas.flatMap((p) => p.linhas.map((l) => l.texto)),
  ];

  // margens: mediana dos limites do texto nas páginas
  const esquerdas = paginas.flatMap((p) => p.linhas.map((l) => l.x));
  const direitas = paginas.flatMap((p) => p.linhas.map((l) => p.w - l.fim));
  const lay: Layout = {
    esquerda: Math.min(Math.max(esquerdas.length ? Math.min(...esquerdas.filter((x) => x > 5)) : 70, 18), 150),
    direita: Math.min(Math.max(direitas.length ? Math.min(...direitas.filter((x) => x > 5)) : 56, 18), 150),
    topo: 0,
    base: 0,
  };

  const alturaZona = (b: Repetidos["cabecalho"], z: "c" | "r") => {
    if (!b) return 0;
    const p = b.pagina;
    const ys = [
      ...b.linhas.map((l) => (z === "c" ? pe(l, p.h) : p.h - topo(l, p.h))),
      ...b.imagens.map((i) => (z === "c" ? i.y + i.h : p.h - i.y)),
    ];
    return Math.max(...ys) + 6;
  };
  lay.topo = Math.max(28, alturaZona(repetidos.cabecalho, "c"));
  lay.base = Math.max(24, alturaZona(repetidos.rodape, "r"));

  const areaCabecalho = (b: Repetidos["cabecalho"], z: "c" | "r") => {
    if (!b) return undefined;
    const p = b.pagina;
    const blocos: Bloco[] = [
      ...b.linhas.map((l) => ({ tipo: "linha" as const, y: topo(l, p.h), linha: l })),
      ...b.imagens.map((e) => ({ tipo: "imagem" as const, y: e.y, e })),
    ];
    const inicio = z === "c" ? 0 : p.h - lay.base;
    const textoN = b.linhas.map((l) => l.texto).join(" ");
    const temNumero = /\d/.test(textoN);
    const children = montarArea(
      blocos,
      p.h,
      { x0: lay.esquerda, x1: p.w - lay.direita, yInicio: inicio },
      lay,
      temNumero ? { atual: String(p.n), total: String(paginas.length) } : undefined,
    );
    return children.filter((c): c is Paragraph => c instanceof Paragraph);
  };
  const header = areaCabecalho(repetidos.cabecalho, "c");
  const footer = areaCabecalho(repetidos.rodape, "r");

  type Secao = {
    properties: Record<string, unknown>;
    headers?: { default: Header };
    footers?: { default: Footer };
    children: (Paragraph | Table)[];
  };
  const secoes: Secao[] = [];
  let tabelas = 0;
  let totalImagens = 0;

  paginas.forEach((p, idx) => {
    const x0 = lay.esquerda;
    const x1 = p.w - lay.direita;
    const imgs = p.imagens.map((e) => ({ tipo: "imagem" as const, y: e.y, e }));
    const regras = p.regras
      .filter((r) => r.y > lay.topo && r.y < p.h - lay.base)
      .map((r) => ({ tipo: "regra" as const, y: r.y, r }));
    totalImagens += p.imagens.length;
    const linhaB = (l: LinhaPdf) => ({ tipo: "linha" as const, y: topo(l, p.h), linha: l });
    const tipoSecao = idx === 0 ? undefined : SectionType.NEXT_PAGE;
    const papel = {
      size: {
        width: Math.round(p.w * TWIP),
        height: Math.round(p.h * TWIP),
        orientation: p.w > p.h ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
      },
      margin: {
        top: Math.round(lay.topo * TWIP),
        bottom: Math.round(lay.base * TWIP),
        left: Math.round(lay.esquerda * TWIP),
        right: Math.round(lay.direita * TWIP),
        header: 0,
        footer: 0,
      },
    };

    if (!p.colunas) {
      const blocos: Bloco[] = [...p.linhas.map(linhaB), ...imgs, ...regras];
      const children = montarArea(blocos, p.h, { x0, x1, yInicio: lay.topo }, lay);
      tabelas += children.filter((c) => c instanceof Table).length;
      const anterior = secoes[secoes.length - 1];
      const mesmoPapel =
        anterior &&
        !(anterior.properties as { column?: unknown }).column &&
        (anterior.properties as { page: typeof papel }).page.size.width === papel.size.width &&
        (anterior.properties as { page: typeof papel }).page.size.height === papel.size.height;
      if (mesmoPapel) {
        anterior.children.push(
          new Paragraph({ pageBreakBefore: true, spacing: { before: 0, after: 0, line: 20, lineRule: "exact" as never }, children: [] }),
          ...children,
        );
      } else {
        secoes.push({ properties: { type: tipoSecao, page: papel }, children });
      }
      return;
    }

    // página com duas colunas: bloco de largura total + colunas
    const g = p.colunas.gutter;
    const col = (c: number) => p.linhas.filter((l) => (l as LinhaPdf & { coluna?: number }).coluna === c);
    const largos = col(0);
    const inicioColunas = Math.min(...[...col(1), ...col(2)].map((l) => topo(l, p.h)));
    const acima = largos.filter((l) => topo(l, p.h) < inicioColunas);
    const abaixo = largos.filter((l) => topo(l, p.h) >= inicioColunas);
    const imgAcima = imgs.filter((b) => b.y < inicioColunas && b.e.w > (x1 - x0) * 0.5);
    const imgResto = imgs.filter((b) => !imgAcima.includes(b));
    const topoChildren = montarArea([...acima.map(linhaB), ...imgAcima], p.h, { x0, x1, yInicio: lay.topo }, lay);
    if (topoChildren.length) secoes.push({ properties: { type: tipoSecao, page: papel }, children: topoChildren });
    const esquerda = montarArea(
      [...col(1).map(linhaB), ...abaixo.map(linhaB), ...imgResto.filter((b) => b.e.x < g)],
      p.h,
      { x0, x1: g - 6, yInicio: inicioColunas },
      lay,
    );
    const direita = montarArea(
      [...col(2).map(linhaB), ...imgResto.filter((b) => b.e.x >= g)],
      p.h,
      { x0: g + 6, x1, yInicio: inicioColunas },
      lay,
    );
    tabelas += [...esquerda, ...direita].filter((c) => c instanceof Table).length;
    secoes.push({
      properties: {
        type: topoChildren.length ? SectionType.CONTINUOUS : tipoSecao,
        page: papel,
        column: { count: 2, space: Math.round(12 * TWIP), equalWidth: true },
      },
      children: [...esquerda, new Paragraph({ children: [new ColumnBreak()] }), ...direita],
    });
  });

  if (secoes.length) {
    if (header) secoes[0].headers = { default: new Header({ children: header }) };
    if (footer) secoes[0].footers = { default: new Footer({ children: footer }) };
  }

  const doc = new Document({
    styles: { default: { document: { run: { font: "Times New Roman", size: 24 } } } },
    sections: secoes as never,
  });
  const blob = await Packer.toBlob(doc);

  // ---- validação automática ----
  onProgress?.(95, "Conferindo o arquivo gerado");
  const revisar = paginas.flatMap((p) => p.revisar);
  const { texto, imagensGrandes } = await textoDoDocx(blob);
  const docTexto = soLetras(texto);
  let pos = 0;
  const faltando: string[] = [];
  for (const l of textoEsperado) {
    // campos automáticos (número de página) não aparecem como texto no XML
    const alvo = soLetras(l).split(/\s/)[0];
    if (!alvo) continue;
    const achou = docTexto.indexOf(alvo, Math.max(0, pos - 400));
    if (achou < 0 && !docTexto.includes(alvo)) faltando.push(l.slice(0, 60));
    else if (achou >= 0) pos = achou + alvo.length;
  }
  const textoConferido = faltando.length === 0;
  if (!textoConferido) revisar.push(`${faltando.length} trecho(s) não conferem com o PDF, por exemplo: “${faltando[0]}”`);
  if (imagensGrandes) revisar.push("uma imagem ocupa quase a página inteira — confira se é uma marca d’água");
  if (docTexto.length < 10 && textoEsperado.length) revisar.push("o Word ficou sem texto editável");

  const resumo = {
    digitais: paginas.filter((p) => p.tipo === "digital").length,
    digitalizadas: paginas.filter((p) => p.tipo === "digitalizada").length,
    mistas: paginas.filter((p) => p.tipo === "mista").length,
    imagens: totalImagens + (repetidos.cabecalho?.imagens.length ?? 0) + (repetidos.rodape?.imagens.length ?? 0),
    tabelas,
  };
  onProgress?.(100, "Word editável gerado");
  const partes = [
    `${paginas.length} página(s): ${resumo.digitais} digital(is), ${resumo.digitalizadas} digitalizada(s), ${resumo.mistas} mista(s).`,
    `Texto editável, ${resumo.imagens} elemento(s) gráfico(s) preservado(s)${resumo.tabelas ? `, ${resumo.tabelas} tabela(s)` : ""}${
      repetidos.cabecalho || repetidos.rodape ? ", cabeçalho/rodapé do Word" : ""
    }.`,
    textoConferido ? "Conferência: todo o texto do PDF está no Word, na mesma ordem." : "",
    resumo.digitalizadas ? "Páginas digitalizadas passaram por reconhecimento de texto (OCR); palavras incertas ficam marcadas em amarelo." : "",
    "A conversão cria um arquivo novo e não mantém a validade de assinatura digital (ex.: Gov.br).",
  ];
  return {
    name: `${base(file.name)}_convertido.docx`,
    blob,
    paginas: paginas.length,
    resumo,
    revisar,
    textoConferido,
    nota: partes.filter(Boolean).join(" "),
  };
}
