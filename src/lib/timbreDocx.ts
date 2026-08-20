/**
 * Papel timbrado por ARQUIVO .docx (molde).
 *
 * Em vez de recriar cabeçalho/rodapé por campos de texto, usamos um .docx
 * timbrado real como molde: o corpo da peça é injetado no lugar do marcador
 * `<!--CORPO_DA_PETICAO-->`, preservando header/footer/logomarca/margens
 * originais do arquivo (word/header*.xml, word/footer*.xml, word/media/*).
 */
import JSZip from "jszip";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import { supabase } from "@/integrations/supabase/client";

export const TIMBRE_BUCKET = "report-templates";
export const MARCADOR_CORPO = "<!--CORPO_DA_PETICAO-->";
export const TIMBRE_PADRAO_PATH = "timbres/_padrao.docx";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const timbrePathDoAgente = (agentId: string) => `timbres/${agentId}.docx`;

/* ------------------------------------------------------------------ utils */

const TWIPS_POR_MM = 56.6929; // 1 mm = 56,6929 twips (twips ÷ 566.93 = cm)
const EMU_POR_MM = 36000;

const escapeXml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const slugArquivo = (s: string) =>
  (s || "documento")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "documento";

/* ------------------------------------------- 5. impedir timbre duplicado */

const PISTAS_TIMBRE =
  /(oab|cnpj|cpf\s|telefone|tel\.|fone|whats|e-?mail|@|www\.|https?:\/\/|instagram|rua\s|avenida\s|av\.\s|cep\s?\d|\d{5}-?\d{3})/i;

const REGEX_ENDERECAMENTO = /(excelent[íi]ssim|exmo|ex\.?mo|ao\s+ju[íi]zo|mm\.?\s*ju[íi]z|meritíssim)/i;

/**
 * A IA às vezes reproduz o timbre do escritório dentro do texto da peça.
 * Descarta as linhas anteriores ao endereçamento quando elas têm pistas de timbre.
 */
export function sanitizarCorpoPeticao(content: string): string {
  const linhas = (content ?? "").split(/\r?\n/);
  const limite = Math.min(15, linhas.length);
  let idx = -1;
  for (let i = 0; i < limite; i++) {
    if (REGEX_ENDERECAMENTO.test(linhas[i])) {
      idx = i;
      break;
    }
  }
  if (idx <= 0) return content ?? "";
  const anteriores = linhas.slice(0, idx).filter((l) => l.trim());
  if (!anteriores.length) return linhas.slice(idx).join("\n");
  const temPistas = anteriores.some((l) => PISTAS_TIMBRE.test(l));
  return temPistas ? linhas.slice(idx).join("\n") : content ?? "";
}

/* --------------------------------------- 2. preparação do .docx enviado */

/**
 * Esvazia o `<w:body>` do .docx preservando o `<w:sectPr>` (margens e
 * referências de header/footer) e insere o marcador do corpo.
 */
export async function prepararTimbreDocx(file: File | Blob): Promise<Blob> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docEntry = zip.file("word/document.xml");
  if (!docEntry) throw new Error("Arquivo inválido: não parece ser um .docx do Word");
  const xml = await docEntry.async("string");

  const sectPr =
    xml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/)?.[0] ??
    xml.match(/<w:sectPr[^>]*\/>/)?.[0] ??
    "";

  const bodyRegex = /<w:body>[\s\S]*<\/w:body>/;
  if (!bodyRegex.test(xml)) throw new Error("Arquivo .docx sem corpo (<w:body>) reconhecível");

  const novo = xml.replace(bodyRegex, `<w:body>${MARCADOR_CORPO}${sectPr}</w:body>`);
  zip.file("word/document.xml", novo);
  return zip.generateAsync({ type: "blob", mimeType: DOCX_MIME });
}

/* ------------------------------------------------ resolução do timbre */

export interface ResolucaoTimbre {
  path: string | null;
  origem: "agente" | "padrao" | "nenhum";
}

/** Usa o timbre do agente; senão o padrão do escritório; senão nenhum. */
export async function resolverTimbrePath(agentTimbrePath?: string | null): Promise<ResolucaoTimbre> {
  if (agentTimbrePath) return { path: agentTimbrePath, origem: "agente" };
  const { data } = await supabase
    .from("escritorio_identidade_visual")
    .select("timbre_docx_path")
    .eq("ativo", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const padrao = (data as any)?.timbre_docx_path as string | null | undefined;
  if (padrao) return { path: padrao, origem: "padrao" };
  return { path: null, origem: "nenhum" };
}

export async function baixarTimbre(path: string): Promise<ArrayBuffer> {
  const { data, error } = await supabase.storage.from(TIMBRE_BUCKET).download(path);
  if (error || !data) throw new Error(error?.message || "Não foi possível baixar o timbre");
  return data.arrayBuffer();
}

export async function urlAssinadaTimbre(path: string, segundos = 600) {
  const { data, error } = await supabase.storage.from(TIMBRE_BUCKET).createSignedUrl(path, segundos);
  if (error || !data?.signedUrl) throw new Error(error?.message || "Falha ao gerar link do timbre");
  return data.signedUrl;
}

/* ---------------------------------------------- 3. corpo da peça (OOXML) */

interface EstiloCorpo {
  fonte?: string;
  tamanhoPt?: number;
  entrelinha?: number; // 1.5 = 360
  recuoPrimeiraLinhaTwips?: number;
}

const runsOoxml = (texto: string, base: { fonte: string; half: number }, boldAll = false) => {
  const partes = texto.split(/(\*\*[^*]+\*\*|(?<!\*)\*[^*]+\*(?!\*))/g).filter((p) => p !== "" && p !== undefined);
  if (!partes.length) return "";
  return partes
    .map((p) => {
      let bold = boldAll;
      let italic = false;
      let t = p;
      if (/^\*\*[\s\S]+\*\*$/.test(p)) {
        bold = true;
        t = p.slice(2, -2);
      } else if (/^\*[\s\S]+\*$/.test(p)) {
        italic = true;
        t = p.slice(1, -1);
      }
      const rPr =
        `<w:rPr><w:rFonts w:ascii="${base.fonte}" w:hAnsi="${base.fonte}"/>` +
        `${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}<w:sz w:val="${base.half}"/><w:szCs w:val="${base.half}"/></w:rPr>`;
      return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(t)}</w:t></w:r>`;
    })
    .join("");
};

/** Gera o corpo da peça como parágrafos OOXML (`<w:p>`). */
export function gerarCorpoOoxml(
  content: string,
  opts: { titulo?: string | null; exibirTitulo?: boolean; estilo?: EstiloCorpo } = {},
): string {
  const fonte = opts.estilo?.fonte ?? "Times New Roman";
  const half = Math.round((opts.estilo?.tamanhoPt ?? 12) * 2);
  const linha = Math.round((opts.estilo?.entrelinha ?? 1.5) * 240);
  const recuo = opts.estilo?.recuoPrimeiraLinhaTwips ?? 708;
  const base = { fonte, half };
  const out: string[] = [];

  if (opts.exibirTitulo && opts.titulo?.trim()) {
    out.push(
      `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:line="${linha}" w:lineRule="auto" w:after="240"/></w:pPr>` +
        runsOoxml(opts.titulo.trim().toUpperCase(), base, true) +
        `</w:p>`,
    );
  }

  for (const raw of (content ?? "").split(/\r?\n/)) {
    const linhaTexto = raw.trim();
    if (!linhaTexto) {
      out.push(`<w:p><w:pPr><w:spacing w:line="${linha}" w:lineRule="auto"/></w:pPr></w:p>`);
      continue;
    }
    const heading = /^#{1,6}\s+/.test(linhaTexto);
    const texto = heading ? linhaTexto.replace(/^#{1,6}\s+/, "") : linhaTexto;
    const lista = /^([-*•]\s+|\d+[.)]\s+)/.test(texto);
    const jc = heading ? "center" : "both";
    const ind = heading || lista ? (lista ? `<w:ind w:left="${recuo}" w:hanging="283"/>` : "") : `<w:ind w:firstLine="${recuo}"/>`;
    out.push(
      `<w:p><w:pPr><w:jc w:val="${jc}"/><w:spacing w:line="${linha}" w:lineRule="auto" w:after="120"/>${ind}</w:pPr>` +
        runsOoxml(texto, base, heading) +
        `</w:p>`,
    );
  }
  return out.join("");
}

/* -------------------------------------------------- 3. exportar em Word */

export interface ExportPayload {
  timbrePath: string;
  titulo: string;
  content: string;
  exibirTitulo?: boolean;
  nomeArquivo?: string;
}

export async function exportarDocxComTimbre({
  timbrePath,
  titulo,
  content,
  exibirTitulo = false,
  nomeArquivo,
}: ExportPayload) {
  const bytes = await baixarTimbre(timbrePath);
  const zip = await JSZip.loadAsync(bytes);
  const entry = zip.file("word/document.xml");
  if (!entry) throw new Error("Timbre inválido (document.xml ausente)");
  let xml = await entry.async("string");

  const corpo = gerarCorpoOoxml(sanitizarCorpoPeticao(content), { titulo, exibirTitulo });

  if (xml.includes(MARCADOR_CORPO)) {
    xml = xml.replace(MARCADOR_CORPO, corpo);
  } else if (/<w:sectPr/.test(xml)) {
    // Timbre antigo/não preparado: injeta antes do sectPr, preservando-o.
    xml = xml.replace(/<w:body>[\s\S]*?(<w:sectPr)/, `<w:body>${corpo}$1`);
  } else {
    xml = xml.replace(/<w:body>[\s\S]*<\/w:body>/, `<w:body>${corpo}</w:body>`);
  }

  zip.file("word/document.xml", xml);
  const blob = await zip.generateAsync({ type: "blob", mimeType: DOCX_MIME });
  saveAs(blob, `${slugArquivo(nomeArquivo || titulo)}.docx`);
}

/* --------------------------------- 4. extração visual do timbre p/ PDF */

/** Faixa de timbre (cabeçalho ou rodapé): imagem OU linhas de texto. */
export interface TimbreFaixa {
  imagemDataUrl: string | null;
  larguraMm: number | null;
  alturaMm: number | null;
  /** razão altura/largura real da imagem (cy/cx do <wp:extent>) */
  razao: number | null;
  linhas: string[];
}

export interface TimbreVisual {
  header: TimbreFaixa;
  footer: TimbreFaixa;
  /** @deprecated use header.imagemDataUrl */
  logoDataUrl: string | null;
  logoLarguraMm: number | null;
  logoAlturaMm: number | null;
  /** @deprecated use footer.linhas */
  rodapeLinhas: string[];
  margens: { topo: number; base: number; esquerda: number; direita: number; header: number; footer: number };
}

const MARGENS_PADRAO = { topo: 30, base: 20, esquerda: 30, direita: 20, header: 10, footer: 10 };

const faixaVazia = (): TimbreFaixa => ({
  imagemDataUrl: null,
  larguraMm: null,
  alturaMm: null,
  razao: null,
  linhas: [],
});

const mimePorExt = (p: string) => {
  const ext = (p.split(".").pop() || "").toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "emf" || ext === "wmf") return "";
  return "image/png";
};

const textoDosParagrafos = (xml: string): string[] => {
  const paras = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? [];
  const linhas = paras.map((p) => {
    const ts = p.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) ?? [];
    return ts
      .map((t) => t.replace(/<[^>]+>/g, ""))
      .join("")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#\d+;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  });
  const vistas = new Set<string>();
  const out: string[] = [];
  for (const l of linhas) {
    if (!l) continue;
    const key = l.toLowerCase();
    if (vistas.has(key)) continue; // mc:AlternateContent duplica linhas
    vistas.add(key);
    out.push(l);
  }
  return out;
};

/**
 * Lê uma faixa (header* ou footer*) do .docx: primeiro tenta a IMAGEM
 * (`r:embed` → rels → word/media), e só cai no texto quando não há imagem.
 */
async function extrairFaixa(zip: JSZip, prefixo: "header" | "footer"): Promise<TimbreFaixa> {
  const faixa = faixaVazia();
  const partes = Object.keys(zip.files)
    .filter((n) => new RegExp(`^word/${prefixo}\\d*\\.xml$`).test(n))
    .sort();

  for (const parte of partes) {
    const xml = await zip.file(parte)?.async("string");
    if (!xml) continue;

    if (!faixa.imagemDataUrl) {
      const embed = xml.match(/r:(?:embed|link)="([^"]+)"/)?.[1];
      const relsPath = parte.replace(/^word\//, "word/_rels/") + ".rels";
      const rels = embed ? await zip.file(relsPath)?.async("string") : undefined;
      const rel = rels ? rels.match(new RegExp(`Id="${embed}"[^>]*Target="([^"]+)"`))?.[1] : undefined;
      const media = rel ? `word/${rel.replace(/^\.\.\//, "")}` : null;
      const mime = media ? mimePorExt(media) : "";
      const arquivo = media ? zip.file(media) : null;
      if (arquivo && mime) {
        faixa.imagemDataUrl = `data:${mime};base64,${await arquivo.async("base64")}`;
        const ext = xml.match(/<wp:extent[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
        if (ext) {
          const cx = Number(ext[1]);
          const cy = Number(ext[2]);
          faixa.larguraMm = cx / EMU_POR_MM;
          faixa.alturaMm = cy / EMU_POR_MM;
          faixa.razao = cx > 0 ? cy / cx : null;
        }
      }
    }

    for (const l of textoDosParagrafos(xml)) {
      if (!faixa.linhas.some((x) => x.toLowerCase() === l.toLowerCase())) faixa.linhas.push(l);
    }
  }

  // precedência: imagem vence o texto
  if (faixa.imagemDataUrl) faixa.linhas = [];
  return faixa;
}

/** Lê cabeçalho, rodapé e margens do .docx timbrado para desenhar no PDF/prévia. */
export async function extrairTimbreVisual(bytes: ArrayBuffer): Promise<TimbreVisual> {
  const zip = await JSZip.loadAsync(bytes);

  // --- margens
  let margens = { ...MARGENS_PADRAO };
  const docXml = await zip.file("word/document.xml")?.async("string");
  const pgMar = docXml?.match(/<w:pgMar[^>]*\/?>/)?.[0];
  if (pgMar) {
    const at = (n: string) => {
      const m = pgMar.match(new RegExp(`w:${n}="(-?\\d+)"`));
      return m ? Math.abs(Number(m[1])) / TWIPS_POR_MM : undefined;
    };
    margens = {
      topo: at("top") ?? MARGENS_PADRAO.topo,
      base: at("bottom") ?? MARGENS_PADRAO.base,
      esquerda: at("left") ?? MARGENS_PADRAO.esquerda,
      direita: at("right") ?? MARGENS_PADRAO.direita,
      header: at("header") ?? MARGENS_PADRAO.header,
      footer: at("footer") ?? MARGENS_PADRAO.footer,
    };
  }

  const header = await extrairFaixa(zip, "header");
  const footer = await extrairFaixa(zip, "footer");

  return {
    header,
    footer,
    logoDataUrl: header.imagemDataUrl,
    logoLarguraMm: header.larguraMm,
    logoAlturaMm: header.alturaMm,
    rodapeLinhas: footer.linhas,
    margens,
  };
}


/* --------------------------------------------------- 4. exportar em PDF */

/**
 * Normaliza imagens do DOCX pelo decodificador nativo do navegador.
 * O jsPDF não suporta de forma confiável alguns PNGs de paleta/zlib; JPEG é
 * embutido diretamente. O fundo branco evita áreas pretas onde havia alpha.
 */
async function normalizarFaixaParaJpeg(dataUrl: string | null): Promise<string | null> {
  if (!dataUrl) return null;
  return new Promise((resolve, reject) => {
    const imagem = new Image();
    imagem.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = imagem.naturalWidth;
        canvas.height = imagem.naturalHeight;
        const contexto = canvas.getContext("2d");
        if (!contexto || !canvas.width || !canvas.height) {
          reject(new Error("Não foi possível preparar a faixa do timbre para o PDF"));
          return;
        }
        contexto.fillStyle = "#ffffff";
        contexto.fillRect(0, 0, canvas.width, canvas.height);
        contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.92));
      } catch (erro) {
        reject(erro);
      }
    };
    imagem.onerror = () => reject(new Error("O navegador não conseguiu decodificar a faixa do timbre"));
    imagem.src = dataUrl;
  });
}

export async function exportarPdfComTimbre({
  timbrePath,
  titulo,
  content,
  exibirTitulo = false,
  nomeArquivo,
}: ExportPayload) {
  const bytes = await baixarTimbre(timbrePath);
  const visual = await extrairTimbreVisual(bytes);
  // Converte cada faixa uma única vez e reutiliza o JPEG em todas as páginas.
  const [headerJpeg, footerJpeg] = await Promise.all([
    normalizarFaixaParaJpeg(visual.header.imagemDataUrl),
    normalizarFaixaParaJpeg(visual.footer.imagemDataUrl),
  ]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const { topo, base, esquerda, direita, header, footer } = visual.margens;
  const usableW = pageW - esquerda - direita;

  // Faixas gráficas: largura útil inteira, altura pela proporção real da imagem.
  const alturaFaixa = (f: TimbreFaixa) => {
    if (!f.imagemDataUrl) return 0;
    const razao = f.razao ?? (f.larguraMm && f.alturaMm ? f.alturaMm / f.larguraMm : 0.18);
    return usableW * (razao || 0.18);
  };
  const headerImgH = alturaFaixa(visual.header);
  const footerImgH = alturaFaixa(visual.footer);

  const rodapeLinhas = visual.footer.linhas;
  const alturaRodapeTexto = rodapeLinhas.length ? rodapeLinhas.length * 4 + 2 : 0;
  const topoHeader = Math.max(header, 4);
  const baseFooter = Math.max(footer, 4);

  // Área de texto reserva as faixas para o corpo nunca invadi-las.
  const limiteInferior = pageH - Math.max(base, baseFooter + Math.max(footerImgH, alturaRodapeTexto) + 4);

  const desenharFaixa = (jpegDataUrl: string | null, y: number, h: number, rotulo: string) => {
    if (!jpegDataUrl || !h) return false;
    try {
      doc.addImage(jpegDataUrl, "JPEG", esquerda, y, usableW, h);
      return true;
    } catch (e) {
      console.error(`[timbreDocx] falha ao desenhar a faixa do ${rotulo}`, e);
      return false;
    }
  };

  const desenharTimbre = () => {
    const okHeader = desenharFaixa(headerJpeg, topoHeader, headerImgH, "cabeçalho");
    const okFooter = desenharFaixa(
      footerJpeg,
      pageH - baseFooter - footerImgH,
      footerImgH,
      "rodapé",
    );
    if (!okFooter && rodapeLinhas.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(90);
      let y = pageH - baseFooter - alturaRodapeTexto + 4;
      for (const l of rodapeLinhas) {
        doc.text(l, pageW / 2, y, { align: "center" });
        y += 4;
      }
    }
    console.info(
      `[timbreDocx] página ${doc.getNumberOfPages()} — cabeçalho: ${okHeader ? "desenhado" : "não"} / rodapé: ${
        okFooter ? "imagem" : rodapeLinhas.length ? "texto" : "não"
      }`,
    );
  };

  const inicioCorpo = Math.max(topo, visual.header.imagemDataUrl ? topoHeader + headerImgH + 6 : 0);
  desenharTimbre();



  let y = inicioCorpo;
  const escreverBloco = (texto: string, opts: { bold?: boolean; center?: boolean; size?: number }) => {
    doc.setFont("times", opts.bold ? "bold" : "normal");
    doc.setFontSize(opts.size ?? 12);
    doc.setTextColor(20);
    const linhas = doc.splitTextToSize(texto, usableW);
    for (const l of linhas) {
      if (y > limiteInferior) {
        doc.addPage();
        desenharTimbre();
        y = inicioCorpo;
        doc.setFont("times", opts.bold ? "bold" : "normal");
        doc.setFontSize(opts.size ?? 12);
        doc.setTextColor(20);
      }
      if (opts.center) doc.text(l, pageW / 2, y, { align: "center" });
      else doc.text(l, esquerda, y, { align: "left", maxWidth: usableW });
      y += 6;
    }
  };

  if (exibirTitulo && titulo?.trim()) {
    escreverBloco(titulo.trim().toUpperCase(), { bold: true, center: true, size: 13 });
    y += 4;
  }

  const limpo = sanitizarCorpoPeticao(content);
  const semMd = (s: string) => s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "$1").replace(/`/g, "");
  for (const raw of limpo.split(/\r?\n/)) {
    const linha = raw.trim();
    if (!linha) {
      y += 4;
      continue;
    }
    const heading = /^#{1,6}\s+/.test(linha);
    escreverBloco(semMd(heading ? linha.replace(/^#{1,6}\s+/, "") : linha), {
      bold: heading,
      center: heading,
    });
    y += 2;
  }

  doc.save(`${slugArquivo(nomeArquivo || titulo)}.pdf`);
}

/* ------------------------------------------------ upload / cópia física */

/** Prepara e envia um .docx de timbre para o caminho informado. */
export async function enviarTimbre(path: string, file: File | Blob) {
  const preparado = await prepararTimbreDocx(file);
  const { error } = await supabase.storage
    .from(TIMBRE_BUCKET)
    .upload(path, preparado, { contentType: DOCX_MIME, upsert: true });
  if (error) throw error;
  return path;
}

/** Cópia FÍSICA do timbre (nunca compartilhar o mesmo arquivo entre agentes). */
export async function copiarTimbre(origem: string, destino: string) {
  const { data, error } = await supabase.storage.from(TIMBRE_BUCKET).download(origem);
  if (error || !data) throw new Error(error?.message || "Timbre de origem não encontrado");
  const { error: upErr } = await supabase.storage
    .from(TIMBRE_BUCKET)
    .upload(destino, data, { contentType: DOCX_MIME, upsert: true });
  if (upErr) throw upErr;
  return destino;
}

export async function removerTimbre(path: string) {
  await supabase.storage.from(TIMBRE_BUCKET).remove([path]);
}
