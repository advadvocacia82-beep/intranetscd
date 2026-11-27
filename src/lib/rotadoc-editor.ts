/**
 * RotaDoc — motor do editor de PDF ("Editar PDF").
 *
 * Modelo de estado puro (páginas + elementos sobrepostos) e geração do PDF
 * final com pdf-lib. Tudo o que é posicionado no preview usa coordenadas
 * relativas (0..1 medidas do canto superior esquerdo da página visível),
 * portanto PREVIEW = RESULTADO.
 *
 * Limite técnico assumido de forma honesta: o texto que já existe dentro do
 * PDF não é reescrito. Para "editar" um trecho, o editor cobre a área
 * (elemento `redacao`) e insere um texto novo por cima, preservando o resto.
 */
import { PDFDocument, degrees, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { abrirPdfEditavel } from "@/lib/pdf-abrir";
import { baseName, type Progress, type ResultFile } from "./rotadoc-ops";

export type TipoElemento =
  | "texto"
  | "imagem"
  | "assinatura"
  | "retangulo"
  | "elipse"
  | "linha"
  | "redacao";

export interface ElementoEditor {
  id: string;
  tipo: TipoElemento;
  /** id da página do editor onde o elemento está. */
  paginaId: string;
  /** posição/tamanho relativos (0..1) do topo-esquerda da página visível. */
  x: number;
  y: number;
  largura: number;
  altura: number;
  texto?: string;
  /** tamanho da fonte em pontos. */
  fonte?: number;
  negrito?: boolean;
  italico?: boolean;
  alinhamento?: "esquerda" | "centro" | "direita";
  /** cor do texto/traço em hex (#rrggbb). */
  cor?: string;
  /** preenchimento em hex (#rrggbb) — usado por formas e redação. */
  fundo?: string;
  opacidade?: number;
  rotacao?: number;
  /** id do ativo de imagem (para tipo imagem/assinatura). */
  ativoId?: string;
}

export interface PaginaEditor {
  id: string;
  /** índice da página no PDF original; null = página nova em branco. */
  origem: number | null;
  /** rotação acumulada aplicada pelo usuário (0/90/180/270). */
  rotacao: number;
}

export interface NumeracaoEditor {
  ativa: boolean;
  tamanho: number;
  /** posição relativa (0..1) do centro do número. */
  x: number;
  y: number;
  comTotal: boolean;
}

export interface EstadoEditor {
  paginas: PaginaEditor[];
  elementos: ElementoEditor[];
  numeracao: NumeracaoEditor;
}

export interface AtivoImagem {
  id: string;
  bytes: Uint8Array;
  png: boolean;
  largura: number;
  altura: number;
}

export const NUMERACAO_PADRAO: NumeracaoEditor = {
  ativa: false,
  tamanho: 10,
  x: 0.5,
  y: 0.955,
  comTotal: true,
};

export const novoId = (prefixo = "el") =>
  `${prefixo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/* ------------------------------ estado puro ------------------------------ */

export function estadoInicial(totalPaginas: number): EstadoEditor {
  return {
    paginas: Array.from({ length: totalPaginas }, (_, i) => ({
      id: novoId("pg"),
      origem: i,
      rotacao: 0,
    })),
    elementos: [],
    numeracao: { ...NUMERACAO_PADRAO },
  };
}

export function moverPagina(estado: EstadoEditor, de: number, para: number): EstadoEditor {
  if (de === para || de < 0 || de >= estado.paginas.length) return estado;
  const paginas = [...estado.paginas];
  const [p] = paginas.splice(de, 1);
  paginas.splice(Math.max(0, Math.min(para, paginas.length)), 0, p);
  return { ...estado, paginas };
}

export function excluirPagina(estado: EstadoEditor, indice: number): EstadoEditor {
  if (estado.paginas.length <= 1) return estado;
  const alvo = estado.paginas[indice];
  if (!alvo) return estado;
  return {
    ...estado,
    paginas: estado.paginas.filter((_, i) => i !== indice),
    elementos: estado.elementos.filter((e) => e.paginaId !== alvo.id),
  };
}

export function duplicarPagina(estado: EstadoEditor, indice: number): EstadoEditor {
  const alvo = estado.paginas[indice];
  if (!alvo) return estado;
  const clone: PaginaEditor = { ...alvo, id: novoId("pg") };
  const paginas = [...estado.paginas];
  paginas.splice(indice + 1, 0, clone);
  const copias = estado.elementos
    .filter((e) => e.paginaId === alvo.id)
    .map((e) => ({ ...e, id: novoId(), paginaId: clone.id }));
  return { ...estado, paginas, elementos: [...estado.elementos, ...copias] };
}

export function girarPagina(estado: EstadoEditor, indice: number, graus: number): EstadoEditor {
  const paginas = estado.paginas.map((p, i) =>
    i === indice ? { ...p, rotacao: (((p.rotacao + graus) % 360) + 360) % 360 } : p,
  );
  return { ...estado, paginas };
}

export function adicionarPaginaBranca(estado: EstadoEditor, indice: number): EstadoEditor {
  const paginas = [...estado.paginas];
  paginas.splice(indice + 1, 0, { id: novoId("pg"), origem: null, rotacao: 0 });
  return { ...estado, paginas };
}

/* ------------------------------- geometria ------------------------------- */

/** Tamanho visível da página considerando a rotação. */
function tamanhoVisivel(largura: number, altura: number, rotacao: number) {
  return rotacao % 180 === 0
    ? { vw: largura, vh: altura }
    : { vw: altura, vh: largura };
}

function corHex(hex?: string, fallback = "#111827") {
  const v = /^#?[0-9a-f]{6}$/i.test(hex ?? "") ? (hex as string).replace("#", "") : fallback.replace("#", "");
  return rgb(
    parseInt(v.slice(0, 2), 16) / 255,
    parseInt(v.slice(2, 4), 16) / 255,
    parseInt(v.slice(4, 6), 16) / 255,
  );
}

/** Quebra o texto em linhas que caibam na largura disponível. */
export function quebrarLinhas(
  texto: string,
  largura: number,
  medir: (linha: string) => number,
): string[] {
  const linhas: string[] = [];
  for (const bruta of (texto || "").split("\n")) {
    let atual = "";
    for (const palavra of bruta.split(/\s+/)) {
      const teste = atual ? `${atual} ${palavra}` : palavra;
      if (atual && medir(teste) > largura) {
        linhas.push(atual);
        atual = palavra;
      } else {
        atual = teste;
      }
    }
    linhas.push(atual);
  }
  return linhas;
}

/* -------------------------------- geração -------------------------------- */

export interface OpcoesGeracao {
  nomeOriginal: string;
  estado: EstadoEditor;
  ativos: Record<string, AtivoImagem>;
  onProgress?: Progress;
}

/**
 * Gera o PDF final. Cada página do editor é reconstruída: a página original é
 * embutida como XObject e desenhada já rotacionada (a página final sempre tem
 * rotação 0), o que garante que os elementos sejam desenhados exatamente onde
 * o usuário os posicionou no preview.
 */
export async function gerarPdfEditado(
  original: File | Blob,
  { nomeOriginal, estado, ativos, onProgress }: OpcoesGeracao,
): Promise<ResultFile> {
  if (!estado.paginas.length) throw new Error("O documento precisa ter ao menos uma página");

  const src = await abrirPdfEditavel(await original.arrayBuffer());
  const out = await PDFDocument.create();
  const regular = await out.embedFont(StandardFonts.Helvetica);
  const negrito = await out.embedFont(StandardFonts.HelveticaBold);
  const italico = await out.embedFont(StandardFonts.HelveticaOblique);
  const negritoItalico = await out.embedFont(StandardFonts.HelveticaBoldOblique);

  const imagensEmbutidas = new Map<string, Awaited<ReturnType<typeof out.embedPng>>>();
  const embutirAtivo = async (id: string) => {
    if (imagensEmbutidas.has(id)) return imagensEmbutidas.get(id)!;
    const ativo = ativos[id];
    if (!ativo) throw new Error("Imagem inserida não está mais disponível");
    const img = ativo.png ? await out.embedPng(ativo.bytes) : await out.embedJpg(ativo.bytes);
    imagensEmbutidas.set(id, img);
    return img;
  };

  const total = estado.paginas.length;

  for (let i = 0; i < total; i++) {
    const pg = estado.paginas[i];
    let vw = 595.28;
    let vh = 841.89;

    if (pg.origem === null) {
      out.addPage([vw, vh]);
    } else {
      const origem = src.getPage(Math.min(pg.origem, src.getPageCount() - 1));
      const rotBase = ((origem.getRotation().angle % 360) + 360) % 360;
      const rot = (((rotBase + pg.rotacao) % 360) + 360) % 360;
      const lw = origem.getWidth();
      const lh = origem.getHeight();
      const vis = tamanhoVisivel(lw, lh, rot);
      vw = vis.vw;
      vh = vis.vh;

      const embutida = await out.embedPage(origem);
      const nova = out.addPage([vw, vh]);
      if (rot === 90) nova.drawPage(embutida, { x: 0, y: vh, rotate: degrees(-90) });
      else if (rot === 180) nova.drawPage(embutida, { x: lw, y: lh, rotate: degrees(180) });
      else if (rot === 270) nova.drawPage(embutida, { x: lh, y: 0, rotate: degrees(90) });
      else nova.drawPage(embutida, { x: 0, y: 0 });
    }

    const page = out.getPage(i);
    const w = page.getWidth();
    const h = page.getHeight();

    for (const el of estado.elementos.filter((e) => e.paginaId === pg.id)) {
      const px = el.x * w;
      const py = el.y * h;
      const pw = Math.max(1, el.largura * w);
      const ph = Math.max(1, el.altura * h);
      const yBase = h - py - ph;
      const opacity = el.opacidade ?? 1;
      const rotate = degrees(el.rotacao ?? 0);

      if (el.tipo === "imagem" || el.tipo === "assinatura") {
        if (!el.ativoId) continue;
        const img = await embutirAtivo(el.ativoId);
        page.drawImage(img, { x: px, y: yBase, width: pw, height: ph, opacity });
        continue;
      }

      if (el.tipo === "redacao") {
        page.drawRectangle({ x: px, y: yBase, width: pw, height: ph, color: corHex(el.fundo, "#ffffff"), opacity });
        continue;
      }

      if (el.tipo === "retangulo") {
        page.drawRectangle({
          x: px, y: yBase, width: pw, height: ph, opacity,
          borderColor: corHex(el.cor), borderWidth: 1.2,
          ...(el.fundo ? { color: corHex(el.fundo) } : {}),
        });
        continue;
      }

      if (el.tipo === "elipse") {
        page.drawEllipse({
          x: px + pw / 2, y: yBase + ph / 2, xScale: pw / 2, yScale: ph / 2, opacity,
          borderColor: corHex(el.cor), borderWidth: 1.2,
          ...(el.fundo ? { color: corHex(el.fundo) } : {}),
        });
        continue;
      }

      if (el.tipo === "linha") {
        page.drawLine({
          start: { x: px, y: h - py - ph },
          end: { x: px + pw, y: h - py },
          thickness: 1.4,
          color: corHex(el.cor),
          opacity,
        });
        continue;
      }

      // texto / caixa de texto
      const size = Math.max(4, Math.min(96, el.fonte ?? 12));
      const font = el.negrito && el.italico ? negritoItalico : el.negrito ? negrito : el.italico ? italico : regular;
      const linhas = quebrarLinhas(el.texto ?? "", pw, (l) => font.widthOfTextAtSize(l, size));
      const alturaLinha = size * 1.25;
      linhas.forEach((linha, k) => {
        const larguraLinha = font.widthOfTextAtSize(linha, size);
        const offsetX =
          el.alinhamento === "centro" ? (pw - larguraLinha) / 2
          : el.alinhamento === "direita" ? pw - larguraLinha
          : 0;
        page.drawText(linha, {
          x: px + Math.max(0, offsetX),
          y: h - py - alturaLinha * (k + 1) + size * 0.28,
          size,
          font,
          color: corHex(el.cor),
          opacity,
          rotate,
        });
      });
    }

    onProgress?.(((i + 1) / total) * 92, `Montando página ${i + 1}/${total}`);
  }

  if (estado.numeracao.ativa) {
    const size = Math.max(6, Math.min(28, estado.numeracao.tamanho));
    const paginas = out.getPages();
    paginas.forEach((page, i) => {
      const label = estado.numeracao.comTotal ? `${i + 1} / ${paginas.length}` : `${i + 1}`;
      const tw = regular.widthOfTextAtSize(label, size);
      const w = page.getWidth();
      const h = page.getHeight();
      page.drawText(label, {
        x: Math.max(0, Math.min(w - tw, estado.numeracao.x * w - tw / 2)),
        y: Math.max(0, Math.min(h - size, (1 - estado.numeracao.y) * h - size / 2)),
        size,
        font: regular,
        color: rgb(0.35, 0.35, 0.35),
      });
    });
  }

  onProgress?.(96, "Gerando o arquivo final");
  const bytes = await out.save();
  if (!bytes.byteLength) throw new Error("O PDF final não foi gerado");
  onProgress?.(100, "Concluído");
  return {
    name: `${baseName(nomeOriginal || "documento")}-editado.pdf`,
    blob: new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
  };
}

/** Lê uma imagem enviada pelo usuário e devolve o ativo pronto para o editor. */
export async function carregarAtivoImagem(file: File): Promise<AtivoImagem> {
  const png = /png/i.test(file.type) || /\.png$/i.test(file.name);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const dim = await new Promise<{ largura: number; altura: number }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve({ largura: img.width, altura: img.height }); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Imagem inválida")); };
    img.src = url;
  });
  return { id: novoId("img"), bytes, png, ...dim };
}
