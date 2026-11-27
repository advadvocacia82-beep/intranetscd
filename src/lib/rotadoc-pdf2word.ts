/**
 * RotaDoc — PDF → Word em MODO HÍBRIDO (tudo no navegador, nada sai do computador).
 *
 * O QUE FOI CORRIGIDO NESTA VERSÃO
 * --------------------------------
 *  • Altura de linha volta a ser proporcional ("auto"): editar uma palavra faz o
 *    texto refluir normalmente, em vez de inchar a linha e desmontar a página.
 *  • Negrito, itálico, cor, tamanho e fonte são guardados POR TRECHO dentro do
 *    parágrafo ("OUTORGANTE:" fica em negrito e o nome ao lado, não).
 *  • A fonte usada é a fonte real declarada no PDF, não um "chute" serif/sans.
 *  • Tabelas viram tabela de verdade no Word, não linha corrida com tabulações.
 *  • O alinhamento é decidido por PARÁGRAFO INTEIRO — a última linha curta de um
 *    parágrafo justificado não sai mais desalinhada do resto.
 *  • Um único bloco de seção para todo o documento (seção nova só quando muda
 *    tamanho/orientação da página): o arquivo não incha nem repete o timbre.
 *  • A detecção de timbre/rodapé ficou mais flexível e pode ser desligada.
 *  • A varredura de pixels roda em Web Worker: a aba não trava com arquivos grandes.
 */
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  PageBreak,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import InkWorker from "@/workers/inkAnalysis.worker?worker";
import type { RespostaTinta } from "@/workers/inkAnalysis.worker";
import { checarCancelamento } from "@/lib/rotadoc-guard";

if (!pdfjs.GlobalWorkerOptions.workerSrc) {
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl as string;
}

const TWIP = 20; // twips por ponto
const PX_PER_PT = 96 / 72;
const ESCALA = 2.5; // resolução de análise/recorte das bandas gráficas
const LIMITE_TINTA = 242;
const MAX_AMOSTRAS_COR = 320;

export type Progresso = (pct: number, label?: string) => void;

/** Um pedaço de texto com formatação própria dentro da linha. */
export interface Trecho {
  texto: string;
  x: number;
  fim: number;
  tamanho: number;
  negrito: boolean;
  italico: boolean;
  fonte: string;
  cor?: string;
  /** Identificador interno da fonte no PDF (usado para descobrir o negrito). */
  idFonte?: string;
}

export interface LinhaPdf {
  y: number;
  base: number;
  x: number;
  fim: number;
  tamanho: number;
  texto: string;
  trechos: Trecho[];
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

/* --------------------------- fontes e formatação -------------------------- */

/**
 * Usa a fonte REAL declarada no PDF (ex.: "ABCDEF+TimesNewRomanPS-BoldMT")
 * e devolve o nome que o Word entende, sem chutar serif/sans.
 */
export function nomeDaFonte(familia: string, fallback = "Arial"): string {
  const bruto = String(familia || "").replace(/^[A-Z]{6}\+/, "").replace(/["']/g, "").trim();
  if (!bruto) return fallback;
  const primeira = bruto.split(",")[0].trim();
  const generico = primeira.toLowerCase();
  if (generico === "serif") return "Times New Roman";
  if (generico === "sans-serif") return "Arial";
  if (generico === "monospace") return "Courier New";
  // remove sufixos de estilo do nome PostScript: -BoldMT, PSMT, -Italic…
  const limpo = primeira
    .replace(/[-,](bold|black|heavy|semibold|light|medium|regular|italic|oblique|mt|ps|psmt)+/gi, "")
    .replace(/(MT|PS|PSMT)$/i, "")
    // "Times New Roman Bold" → "Times New Roman" (o estilo vai no run, não no nome)
    .replace(/\s+(bold|black|heavy|semibold|light|medium|regular|italic|oblique)\b/gi, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s{2,}/g, " ")
    .trim();
  const conhecido: Record<string, string> = {
    "times new roman": "Times New Roman",
    "times": "Times New Roman",
    "timesnewroman": "Times New Roman",
    "arial": "Arial",
    "helvetica": "Arial",
    "calibri": "Calibri",
    "cambria": "Cambria",
    "courier": "Courier New",
    "courier new": "Courier New",
    "verdana": "Verdana",
    "georgia": "Georgia",
    "garamond": "Garamond",
    "tahoma": "Tahoma",
    "book antiqua": "Book Antiqua",
  };
  return conhecido[limpo.toLowerCase()] ?? (limpo || fallback);
}

function mesmoEstilo(a: Trecho, b: Trecho) {
  return a.negrito === b.negrito && a.italico === b.italico && a.fonte === b.fonte
    && (a.idFonte ?? "") === (b.idFonte ?? "")
    && Math.abs(a.tamanho - b.tamanho) < 0.6 && a.cor === b.cor;
}

/** Lê as linhas da página guardando formatação por trecho (não por linha). */
export function linhasDaPagina(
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
    const idFonte = String(item.fontName ?? "");
    const familia = String(estilos?.[idFonte]?.fontFamily ?? idFonte);
    const negrito = /bold|black|heavy|semibold/i.test(familia) || /bold/i.test(idFonte);
    const italico = /italic|oblique/i.test(familia) || /italic|oblique/i.test(idFonte)
      || Math.abs(t[1] ?? 0) > 0.08 || Math.abs(t[2] ?? 0) > 0.08;
    const trecho: Trecho = {
      texto,
      x,
      fim: x + (item.width ?? 0),
      tamanho,
      negrito,
      italico,
      fonte: nomeDaFonte(familia),
      idFonte,
    };

    const atual = linhas.find((l) => Math.abs(l.base - y) < Math.max(2, tamanho * 0.35));
    if (atual) {
      const ultimo = atual.trechos[atual.trechos.length - 1];
      const espaco = x - ultimo.fim;
      // Falta de espaço entre "OUTORGANTE:" e o nome: o PDF costuma sobrepor as
      // caixas, então o espaço é decidido pelo vão OU pela pontuação anterior.
      const precisaEspaco =
        !/\s$/.test(ultimo.texto) && !/^\s/.test(texto)
        && (espaco > tamanho * 0.18 || (/[:;,.)\]]$/.test(ultimo.texto) && /^[A-Za-zÀ-ÿ0-9(]/.test(texto)));
      if (mesmoEstilo(ultimo, trecho) && espaco < tamanho * 1.2) {
        if (precisaEspaco) ultimo.texto += " ";
        ultimo.texto += texto;
        ultimo.fim = Math.max(ultimo.fim, trecho.fim);
      } else {
        if (precisaEspaco && espaco < tamanho * 1.2) ultimo.texto += " ";
        atual.trechos.push(trecho);
      }
      atual.fim = Math.max(atual.fim, trecho.fim);
      atual.x = Math.min(atual.x, x);
      atual.tamanho = Math.max(atual.tamanho, tamanho);
    } else {
      linhas.push({ y, base: y, x, fim: trecho.fim, tamanho, texto, trechos: [trecho] });
    }
  }
  return linhas
    .map((l) => {
      l.trechos = l.trechos
        .map((t) => ({ ...t, texto: t.texto.replace(/[ ]{2,}/g, " ") }))
        .filter((t) => t.texto.trim().length > 0)
        .sort((a, b) => a.x - b.x);
      l.texto = l.trechos.map((t) => t.texto).join(" ").replace(/\s{2,}/g, " ").trim();
      return l;
    })
    .filter((l) => Boolean(l.texto))
    .sort((a, b) => b.y - a.y);
}

/* ----------------------------- análise de tinta --------------------------- */

function varrerTintaLocal(dados: Uint8ClampedArray, width: number, height: number): RespostaTinta {
  const tinta = new Uint8Array(height);
  const primeira = new Int32Array(height).fill(-1);
  const ultima = new Int32Array(height).fill(-1);
  for (let y = 0; y < height; y++) {
    const inicio = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = inicio + x * 4;
      const lum = 0.299 * dados[i] + 0.587 * dados[i + 1] + 0.114 * dados[i + 2];
      if (lum < LIMITE_TINTA) {
        tinta[y] = 1;
        if (primeira[y] < 0) primeira[y] = x;
        ultima[y] = x;
      }
    }
  }
  return { tinta, primeira, ultima };
}

/** Varre a página em Web Worker (a aba não trava); cai para local se faltar Worker. */
async function varrerTinta(imagem: ImageData): Promise<RespostaTinta> {
  const { width, height } = imagem;
  if (typeof Worker === "undefined") {
    return varrerTintaLocal(imagem.data, width, height);
  }
  let worker: Worker | null = null;
  try {
    worker = new InkWorker();
    const buffer = imagem.data.buffer.slice(0) as ArrayBuffer;
    const resposta = await new Promise<RespostaTinta>((resolve, reject) => {
      worker!.onmessage = (ev: MessageEvent<RespostaTinta>) => resolve(ev.data);
      worker!.onerror = (e) => reject(new Error(e.message || "Falha ao analisar a página"));
      worker!.postMessage({ buffer, width, height, limite: LIMITE_TINTA }, [buffer]);
    });
    return resposta;
  } catch {
    return varrerTintaLocal(imagem.data, width, height);
  } finally {
    worker?.terminate();
  }
}

/** Marca as faixas de pixels ocupadas por texto (para separar texto de gráfico). */
function marcarTexto(linhas: LinhaPdf[], height: number, alturaPt: number): Uint8Array {
  const textoRow = new Uint8Array(height);
  for (const l of linhas) {
    const baseY = (alturaPt - l.base) * ESCALA;
    const topo = Math.max(0, Math.floor(baseY - l.tamanho * 1.35 * ESCALA));
    const fim = Math.min(height - 1, Math.ceil(baseY + l.tamanho * 0.42 * ESCALA));
    for (let y = topo; y <= fim; y++) textoRow[y] = 1;
  }
  return textoRow;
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

/** Cor real do texto: pega o pixel mais escuro do trecho já renderizado. */
function corDoTrecho(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): string | undefined {
  try {
    const lx = Math.max(0, Math.floor(x));
    const ly = Math.max(0, Math.floor(y));
    const lw = Math.max(1, Math.min(Math.round(w), ctx.canvas.width - lx));
    const lh = Math.max(1, Math.min(Math.round(h), ctx.canvas.height - ly));
    const d = ctx.getImageData(lx, ly, lw, lh).data;
    let melhor = -1;
    let cor = "";
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > 200) continue;
      if (melhor < 0 || lum < melhor) {
        melhor = lum;
        cor = [d[i], d[i + 1], d[i + 2]]
          .map((v) => v.toString(16).padStart(2, "0"))
          .join("");
      }
    }
    if (!cor) return undefined;
    // preto/quase preto fica com o padrão do Word (evita cor "quase igual")
    return /^0[0-4]0[0-4]0[0-4]$/.test(cor) || cor === "000000" ? undefined : cor.toUpperCase();
  } catch {
    return undefined;
  }
}

/**
 * O leitor de PDF quase nunca informa negrito (a família chega como "serif"),
 * então medimos a espessura real do traço na página já desenhada: a fonte do
 * corpo serve de referência e as fontes com traço mais grosso viram negrito.
 */
export function refinarNegrito(
  ctx: CanvasRenderingContext2D,
  linhas: LinhaPdf[],
  alturaPt: number,
  escala = ESCALA,
) {
  const porFonte = new Map<string, { escuro: number; area: number; letras: number }>();
  const medir = (t: Trecho, base: number) => {
    const lx = Math.max(0, Math.floor(t.x * escala));
    const ly = Math.max(0, Math.floor((alturaPt - base) * escala - t.tamanho * 0.78 * escala));
    const lw = Math.max(1, Math.min(Math.round((t.fim - t.x) * escala), ctx.canvas.width - lx));
    const lh = Math.max(1, Math.min(Math.round(t.tamanho * 0.92 * escala), ctx.canvas.height - ly));
    if (lw < 3 || lh < 3) return null;
    const d = ctx.getImageData(lx, ly, lw, lh).data;
    let escuro = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] < LIMITE_TINTA) escuro++;
    }
    return { escuro, area: lw * lh };
  };

  const medidos: Array<{ trecho: Trecho; escuro: number; area: number }> = [];
  for (const l of linhas) {
    for (const t of l.trechos) {
      const letras = t.texto.replace(/\s/g, "").length;
      if (letras < 2 || !t.idFonte) continue;
      const m = medir(t, l.base);
      if (!m) continue;
      medidos.push({ trecho: t, ...m });
      const acc = porFonte.get(t.idFonte) ?? { escuro: 0, area: 0, letras: 0 };
      acc.escuro += m.escuro;
      acc.area += m.area;
      acc.letras += letras;
      porFonte.set(t.idFonte, acc);
    }
  }
  if (porFonte.size < 2) return;

  // Fonte com mais letras = corpo do documento (referência de traço normal).
  const referencia = [...porFonte.entries()].sort((a, b) => b[1].letras - a[1].letras)[0];
  const base = referencia[1].escuro / Math.max(1, referencia[1].area);
  if (!base) return;
  const grossas = new Set<string>();
  for (const [id, v] of porFonte) {
    if (id === referencia[0]) continue;
    if (v.escuro / Math.max(1, v.area) > base * 1.14) grossas.add(id);
  }
  for (const { trecho } of medidos) {
    if (trecho.idFonte && grossas.has(trecho.idFonte)) trecho.negrito = true;
  }
}



export interface OpcoesAnalise {
  detectarCabecalho?: boolean;
}

async function analisarPdf(
  file: File,
  onProgress?: Progresso,
  signal?: AbortSignal,
  opcoes: OpcoesAnalise = {},
): Promise<{ paginas: PaginaHibrida[]; temTexto: boolean }> {
  const detectarCabecalho = opcoes.detectarCabecalho !== false;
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
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas indisponível para renderizar o PDF");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: render, canvas } as never).promise;

      const width = canvas.width;
      const height = canvas.height;
      const imagem = ctx.getImageData(0, 0, width, height);
      const { tinta, primeira: primeiraCol, ultima: ultimaCol } = await varrerTinta(imagem);
      const textoRow = marcarTexto(linhas, height, viewport.height);
      const graficoRow = new Uint8Array(height);
      for (let y = 0; y < height; y++) graficoRow[y] = tinta[y] && !textoRow[y] ? 1 : 0;

      // Cor real de cada trecho (limitada para não pesar em documentos longos)
      let amostras = 0;
      for (const l of linhas) {
        for (const t of l.trechos) {
          if (amostras++ > MAX_AMOSTRAS_COR) break;
          const baseY = (viewport.height - l.base) * ESCALA;
          t.cor = corDoTrecho(
            ctx,
            t.x * ESCALA,
            baseY - t.tamanho * ESCALA,
            Math.max(2, (t.fim - t.x) * ESCALA),
            t.tamanho * 1.25 * ESCALA,
          );
        }
      }

      // Negrito real ("OUTORGANTE:") medido na página desenhada.
      refinarNegrito(ctx, linhas, viewport.height);



      const tolerancia = Math.round(6 * ESCALA);
      const todas = agrupar(tinta, 0, height - 1, tolerancia);
      // PROBLEMA 7: limites flexibilizados — procuração com timbre + título +
      // parágrafo contínuo passava a ser reprovada e o timbre virava texto.
      const limiteTopo = height * 0.35;
      const limiteBase = height * 0.74;

      let cabecalho: BlocoImagem | undefined;
      let rodape: BlocoImagem | undefined;
      const primeira = todas[0];
      const ultima = todas[todas.length - 1];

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

      const linhasNaBanda = (b: Banda) =>
        linhas.filter((l) => {
          const y = (viewport.height - l.base) * ESCALA;
          return y >= b.topoPx - 2 && y <= b.basePx + 2;
        }).length;
      const linhasAbaixo = (b: Banda) =>
        linhas.filter((l) => (viewport.height - l.base) * ESCALA > b.basePx + 2).length;

      if (
        detectarCabecalho &&
        primeira &&
        primeira.basePx < limiteTopo &&
        primeira.basePx - primeira.topoPx < height * 0.22 &&
        linhasNaBanda(primeira) <= 10 &&
        linhasAbaixo(primeira) > 0
      ) {
        cabecalho = recorte(primeira, "cabecalho");
      }
      if (
        detectarCabecalho &&
        ultima &&
        ultima !== primeira &&
        ultima.topoPx > limiteBase &&
        ultima.basePx - ultima.topoPx < height * 0.16 &&
        linhasNaBanda(ultima) <= 8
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
      const margemEsquerdaPt = textoCorpo.length ? Math.min(...textoCorpo.map((b) => b.linha.x)) : 56.7;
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

/* --------------------------- montagem do documento ------------------------ */

function imagemParagrafo(bloco: BlocoImagem, recuoPt = 0, nome = "elemento", antesPt = 0): Paragraph {
  return new Paragraph({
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

function runsDaLinha(l: LinhaPdf): TextRun[] {
  const runs: TextRun[] = [];
  l.trechos.forEach((t, i) => {
    const anterior = i > 0 ? l.trechos[i - 1] : null;
    // vão horizontal grande entre trechos: separa com espaços, sem tabulação
    if (anterior && t.x - anterior.fim > t.tamanho * 1.2 && !/\s$/.test(anterior.texto)) {
      runs.push(new TextRun({ text: "  ", size: Math.max(12, Math.round(t.tamanho * 2)) }));
    }
    runs.push(
      new TextRun({
        text: t.texto,
        bold: t.negrito,
        italics: t.italico,
        font: t.fonte,
        color: t.cor,
        size: Math.max(12, Math.round(t.tamanho * 2)),
      }),
    );
  });
  return runs.length ? runs : [new TextRun({ text: "" })];
}

const mediana = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * PROBLEMA 9: alinhamento por PARÁGRAFO INTEIRO. Uma linha justificada seguida
 * de uma última linha curta forma um único parágrafo justificado — antes cada
 * linha decidia sozinha e o texto saía picotado.
 */
function paragrafoDoGrupo(grupo: LinhaPdf[], pagina: PaginaHibrida, antesPt: number): Paragraph {
  const larguraTexto = Math.max(1, pagina.larguraPt - pagina.margemEsquerdaPt - pagina.margemDireitaPt);
  const ocupacoes = grupo.map((l) => (l.fim - l.x) / larguraTexto);
  const esquerdaMin = Math.min(...grupo.map((l) => l.x));
  const recuoEsq = Math.max(0, esquerdaMin - pagina.margemEsquerdaPt);
  const primeiraLinha = grupo[0];

  let alinhamento: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT;
  let recuoPrimeira = 0;

  const linhasInternas = grupo.length > 1 ? ocupacoes.slice(0, -1) : ocupacoes;
  const cheias = linhasInternas.filter((o) => o > 0.86).length;

  if (grupo.length > 1 && cheias >= Math.max(1, Math.floor(linhasInternas.length * 0.6))) {
    alinhamento = AlignmentType.JUSTIFIED;
    recuoPrimeira = Math.max(0, primeiraLinha.x - esquerdaMin);
  } else if (grupo.length === 1 && ocupacoes[0] > 0.9) {
    alinhamento = AlignmentType.JUSTIFIED;
  } else {
    const centrado = grupo.every((l) => {
      const centro = (l.x + l.fim) / 2;
      return Math.abs(centro - pagina.larguraPt / 2) < 16 && l.x - pagina.margemEsquerdaPt > 14;
    });
    const direita = grupo.every(
      (l) => pagina.larguraPt - l.fim - pagina.margemDireitaPt < 14 && l.x - pagina.margemEsquerdaPt > larguraTexto * 0.3,
    );
    if (centrado) alinhamento = AlignmentType.CENTER;
    else if (direita) alinhamento = AlignmentType.RIGHT;
    else recuoPrimeira = Math.max(0, primeiraLinha.x - esquerdaMin);
  }

  // Entrelinha medida no PDF, aplicada como MÚLTIPLO (lineRule "auto"):
  // PROBLEMA 2 — com "exact" o texto não reflui ao editar.
  const tamanho = mediana(grupo.map((l) => l.tamanho)) || primeiraLinha.tamanho;
  const saltos: number[] = [];
  for (let i = 1; i < grupo.length; i++) saltos.push(grupo[i - 1].base - grupo[i].base);
  const multiplo = Math.min(2.5, Math.max(1, (mediana(saltos) || tamanho * 1.2) / Math.max(1, tamanho)));

  const children: TextRun[] = [];
  grupo.forEach((l, i) => {
    if (i > 0) children.push(new TextRun({ text: " ", size: Math.max(12, Math.round(tamanho * 2)) }));
    children.push(...runsDaLinha(l));
  });

  return new Paragraph({
    alignment: alinhamento,
    indent:
      recuoEsq > 4 || recuoPrimeira > 4
        ? {
            left: recuoEsq > 4 ? Math.round(recuoEsq * TWIP) : undefined,
            firstLine: recuoPrimeira > 4 ? Math.round(recuoPrimeira * TWIP) : undefined,
          }
        : undefined,
    spacing: {
      before: Math.round(Math.min(Math.max(antesPt, 0), 60) * TWIP),
      after: 0,
      line: Math.round(multiplo * 240),
      lineRule: "auto" as never,
    },
    children,
  });
}

/* ------------------------------- tabelas ---------------------------------- */

interface FaixaTabela {
  inicio: number;
  fim: number;
  colunas: number[];
}

/**
 * PROBLEMA 6: detecta tabela real (colunas alinhadas em linhas consecutivas)
 * em vez de despejar tabulações que o Word transforma em linha corrida.
 */
export function detectarTabelas(linhas: LinhaPdf[]): FaixaTabela[] {
  const faixas: FaixaTabela[] = [];
  let i = 0;
  const colunasDe = (l: LinhaPdf) => {
    const xs: number[] = [];
    l.trechos.forEach((t, idx) => {
      if (idx === 0) xs.push(t.x);
      else if (t.x - l.trechos[idx - 1].fim > t.tamanho * 1.6) xs.push(t.x);
    });
    return xs;
  };

  while (i < linhas.length) {
    const colBase = colunasDe(linhas[i]);
    if (colBase.length < 2) {
      i++;
      continue;
    }
    let j = i + 1;
    const todas = [...colBase];
    while (j < linhas.length) {
      const col = colunasDe(linhas[j]);
      if (col.length < 2) break;
      const casa = col.filter((x) => colBase.some((b) => Math.abs(b - x) <= 10)).length;
      if (casa < Math.min(2, col.length)) break;
      todas.push(...col);
      j++;
    }
    if (j - i >= 2) {
      const ordenadas = [...new Set(todas.map((x) => Math.round(x)))].sort((a, b) => a - b);
      const colunas: number[] = [];
      for (const x of ordenadas) {
        if (!colunas.length || x - colunas[colunas.length - 1] > 12) colunas.push(x);
      }
      if (colunas.length >= 2) {
        faixas.push({ inicio: i, fim: j - 1, colunas });
        i = j;
        continue;
      }
    }
    i++;
  }
  return faixas;
}

function tabelaDoGrupo(grupo: LinhaPdf[], colunas: number[], pagina: PaginaHibrida): Table {
  const larguraTexto = Math.max(1, pagina.larguraPt - pagina.margemEsquerdaPt - pagina.margemDireitaPt);
  const limites = [...colunas, pagina.larguraPt - pagina.margemDireitaPt];
  const larguras = colunas.map((x, i) =>
    Math.max(400, Math.round(((limites[i + 1] - x) / larguraTexto) * larguraTexto * TWIP)),
  );
  const larguraTotal = larguras.reduce((s, v) => s + v, 0);
  const semBorda = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const bordas = { top: semBorda, bottom: semBorda, left: semBorda, right: semBorda };

  const rows = grupo.map((l) => {
    const celulas = colunas.map((x, idx) => {
      const proximo = idx + 1 < colunas.length ? colunas[idx + 1] : Infinity;
      const trechos = l.trechos.filter((t) => t.x >= x - 10 && t.x < proximo - 6);
      const linhaCelula: LinhaPdf = { ...l, trechos, texto: trechos.map((t) => t.texto).join(" ") };
      return new TableCell({
        borders: bordas,
        width: { size: larguras[idx], type: WidthType.DXA },
        margins: { top: 20, bottom: 20, left: 40, right: 40 },
        children: [
          new Paragraph({
            spacing: { before: 0, after: 0, line: 240, lineRule: "auto" as never },
            children: trechos.length ? runsDaLinha(linhaCelula) : [new TextRun({ text: "" })],
          }),
        ],
      });
    });
    return new TableRow({ children: celulas });
  });

  return new Table({
    width: { size: larguraTotal, type: WidthType.DXA },
    columnWidths: larguras,
    rows,
  });
}

/* --------------------------- corpo de cada página ------------------------- */

function conteudoDaPagina(pagina: PaginaHibrida): (Paragraph | Table)[] {
  const saida: (Paragraph | Table)[] = [];
  let ultimoYPx = pagina.cabecalho ? pagina.cabecalho.alturaPt * ESCALA : 0;

  // separa a página em segmentos de texto contínuo, cortados pelas imagens
  let buffer: BlocoTexto[] = [];

  const despejarTexto = () => {
    if (!buffer.length) return;
    const linhas = buffer.map((b) => b.linha);
    const tabelas = detectarTabelas(linhas);
    let idx = 0;
    let anterior: LinhaPdf | null = null;

    const espacoAntes = (l: LinhaPdf) =>
      anterior ? Math.max(0, anterior.base - l.base - l.tamanho * 1.35) : 0;

    while (idx < linhas.length) {
      const tabela = tabelas.find((t) => t.inicio === idx);
      if (tabela) {
        const grupo = linhas.slice(tabela.inicio, tabela.fim + 1);
        saida.push(tabelaDoGrupo(grupo, tabela.colunas, pagina));
        anterior = grupo[grupo.length - 1];
        idx = tabela.fim + 1;
        continue;
      }
      // agrupa linhas em um parágrafo: continua enquanto a linha anterior chega
      // perto da margem direita e a distância vertical é de entrelinha simples
      const larguraTexto = Math.max(1, pagina.larguraPt - pagina.margemEsquerdaPt - pagina.margemDireitaPt);
      const grupo: LinhaPdf[] = [linhas[idx]];
      const antes = espacoAntes(linhas[idx]);
      let k = idx + 1;
      while (k < linhas.length && !tabelas.some((t) => t.inicio === k)) {
        const prev = grupo[grupo.length - 1];
        const atual = linhas[k];
        const salto = prev.base - atual.base;
        const prevCheia = (prev.fim - prev.x) / larguraTexto > 0.84;
        const mesmoTamanho = Math.abs(prev.tamanho - atual.tamanho) < 1.2;
        if (!prevCheia || !mesmoTamanho || salto > prev.tamanho * 1.9 || salto <= 0) break;
        grupo.push(atual);
        k++;
      }
      saida.push(paragrafoDoGrupo(grupo, pagina, antes));
      anterior = grupo[grupo.length - 1];
      idx = k;
    }
    buffer = [];
  };

  for (const b of pagina.blocos) {
    if (b.tipo === "texto") {
      buffer.push(b);
      ultimoYPx = b.yPx;
      continue;
    }
    despejarTexto();
    const folgaPt = Math.max(0, (b.yPx - ultimoYPx) / ESCALA - 4);
    ultimoYPx = b.yPx + b.alturaPt * ESCALA;
    saida.push(imagemParagrafo(b, b.esquerdaPt - pagina.margemEsquerdaPt, "elemento-grafico", Math.min(folgaPt, 200)));
  }
  despejarTexto();

  if (!saida.length) saida.push(new Paragraph({ children: [new TextRun("")] }));
  return saida;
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
    detectarCabecalho?: boolean;
    ocrPorPagina?: (f: File, p?: Progresso, s?: AbortSignal) => Promise<string[][]>;
  } = {},
): Promise<ResultadoPdfWord> {
  const { onProgress, signal, ocrPorPagina, detectarCabecalho } = opts;
  const { paginas, temTexto } = await analisarPdf(file, (p, l) => onProgress?.(p * 0.8, l), signal, {
    detectarCabecalho,
  });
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

  /**
   * PROBLEMA 8: uma seção por PÁGINA gerava 20 seções e 20 timbres em um
   * documento de 20 páginas — arquivo inchado e Word lento. Agora abrimos seção
   * nova só quando muda o tamanho ou a orientação do papel; dentro da seção as
   * páginas são separadas por quebra de página.
   */
  const mesmoPapel = (a: PaginaHibrida, b: PaginaHibrida) =>
    Math.abs(a.larguraPt - b.larguraPt) < 2 &&
    Math.abs(a.alturaPt - b.alturaPt) < 2 &&
    Math.abs(a.margemEsquerdaPt - b.margemEsquerdaPt) < 24 &&
    Math.abs(a.margemDireitaPt - b.margemDireitaPt) < 24;

  const grupos: PaginaHibrida[][] = [];
  paginas.forEach((p, i) => {
    if (i === 0 || !mesmoPapel(paginas[i - 1], p)) grupos.push([p]);
    else grupos[grupos.length - 1].push(p);
  });

  const sections = grupos.map((grupo, gi) => {
    const modelo = grupo[0];
    const topoPt = modelo.cabecalho ? modelo.cabecalho.alturaPt + 4 : 42;
    const basePt = modelo.rodape ? modelo.rodape.alturaPt + 4 : 42;
    const recuoCabecalho = -modelo.margemEsquerdaPt;

    const children: (Paragraph | Table)[] = [];
    grupo.forEach((pagina, i) => {
      if (i > 0) children.push(new Paragraph({ children: [new PageBreak()] }));
      const inicioGlobal = grupos.slice(0, gi).reduce((s, g) => s + g.length, 0);
      if (ocrLinhas) {
        const linhas = ocrLinhas[inicioGlobal + i] ?? [];
        const paragrafos = linhas.map(
          (t) =>
            new Paragraph({
              spacing: { after: 0, line: 276, lineRule: "auto" as never },
              children: [new TextRun({ text: t, font: "Arial", size: 22 })],
            }),
        );
        children.push(...(paragrafos.length ? paragrafos : [new Paragraph({ children: [new TextRun("")] })]));
      } else {
        children.push(...conteudoDaPagina(pagina));
      }
    });

    return {
      properties: {
        page: {
          size: {
            width: Math.round(modelo.larguraPt * TWIP),
            height: Math.round(modelo.alturaPt * TWIP),
            orientation:
              modelo.larguraPt > modelo.alturaPt ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
          },
          margin: {
            top: Math.round(topoPt * TWIP),
            bottom: Math.round(basePt * TWIP),
            left: Math.round(modelo.margemEsquerdaPt * TWIP),
            right: Math.round(modelo.margemDireitaPt * TWIP),
            header: 0,
            footer: 0,
          },
        },
      },
      headers: modelo.cabecalho
        ? { default: new Header({ children: [imagemParagrafo(modelo.cabecalho, recuoCabecalho, "cabecalho")] }) }
        : undefined,
      footers: modelo.rodape
        ? { default: new Footer({ children: [imagemParagrafo(modelo.rodape, recuoCabecalho, "rodape")] }) }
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
      : "Timbre, logomarca, rodapé e assinaturas preservados como imagem; o corpo do texto é editável, com negrito, itálico, fonte e tabelas do original. A conversão gera um arquivo novo e não mantém a validade criptográfica de assinatura digital (ex.: Gov.br).",
  };
}
