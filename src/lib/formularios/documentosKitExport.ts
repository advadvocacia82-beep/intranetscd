// Exportação Word/PDF com o timbre oficial (cabeçalho e rodapé) — A4, margens do modelo.
import {
  AlignmentType,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import { jsPDF } from "jspdf";
import cabecalho from "@/assets/timbre-cabecalho.png.asset.json";
import rodape from "@/assets/timbre-rodape.png.asset.json";
import serifRegular from "@/assets/serif-regular.ttf.asset.json";
import serifBold from "@/assets/serif-bold.ttf.asset.json";
import { parseConteudo, type Bloco } from "./documentosKit";

let cache: { cab: Uint8Array; rod: Uint8Array; cabUrl: string; rodUrl: string; reg: string; bold: string } | null = null;

function b64(u: Uint8Array) {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

async function carregarTimbre() {
  if (cache) return cache;
  const [a, b, r, n] = await Promise.all(
    [cabecalho.url, rodape.url, serifRegular.url, serifBold.url].map(async (u) => {
      const res = await fetch(u);
      if (!res.ok) throw new Error("Não foi possível carregar o timbre do escritório");
      return new Uint8Array(await res.arrayBuffer());
    }),
  );
  const toUrl = (u: Uint8Array) => `data:image/png;base64,${b64(u)}`;
  cache = { cab: a, rod: b, cabUrl: toUrl(a), rodUrl: toUrl(b), reg: b64(r), bold: b64(n) };
  return cache;
}

export const TIMBRE_URLS = { cabecalho: cabecalho.url, rodape: rodape.url };

// A4: 11906 x 16838 DXA. Margens do modelo ~2cm (1134 DXA).
export async function gerarDocx(conteudo: string): Promise<Blob> {
  const t = await carregarTimbre();
  const blocos = parseConteudo(conteudo);
  const paragrafos: Paragraph[] = [];
  blocos.forEach((b) => {
    // Cada linha vira um parágrafo próprio (evita esticar títulos de cláusula ao justificar).
    b.linhas.forEach((linha, i) => {
      const ultima = i === b.linhas.length - 1;
      const align =
        b.tipo !== "paragrafo"
          ? AlignmentType.CENTER
          : ultima
            ? AlignmentType.JUSTIFIED
            : AlignmentType.LEFT;
      paragrafos.push(
        new Paragraph({
          alignment: align,
          keepNext: !ultima,
          spacing: { after: ultima ? (b.tipo === "titulo" ? 360 : 200) : 0, line: 276 },
          children: linha.map(
            (tr) =>
              new TextRun({
                text: tr.texto,
                bold: tr.negrito || b.tipo === "titulo",
                font: "Times New Roman",
                size: b.tipo === "titulo" ? 24 : 22,
              }),
          ),
        }),
      );
    });
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1700, bottom: 1300, left: 1134, right: 1134, header: 0, footer: 0 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    type: "png",
                    data: t.cab,
                    transformation: { width: 794, height: 88 },
                    altText: { title: "Timbre", description: "Cabeçalho Sueli Dias Advogada", name: "cabecalho" },
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new ImageRun({
                    type: "png",
                    data: t.rod,
                    transformation: { width: 794, height: 51 },
                    altText: { title: "Rodapé", description: "Contatos do escritório", name: "rodape" },
                  }),
                ],
              }),
            ],
          }),
        },
        children: paragrafos,
      },
    ],
  });
  return Packer.toBlob(doc);
}

// ---------- PDF com texto real (não imagem) ----------
const PW = 595.28;
const PH = 841.89;
const ML = 56.7;
const MR = 56.7;
const TOPO = 96;
const BASE = PH - 64;
const CAB_H = (PW * 138) / 1239;
const ROD_H = (PW * 80) / 1239;

interface Palavra { texto: string; negrito: boolean; w: number }

export async function gerarPdf(conteudo: string): Promise<Blob> {
  const t = await carregarTimbre();
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  pdf.addFileToVFS("SerifR.ttf", t.reg);
  pdf.addFont("SerifR.ttf", "serif", "normal");
  pdf.addFileToVFS("SerifB.ttf", t.bold);
  pdf.addFont("SerifB.ttf", "serif", "bold");
  const larg = PW - ML - MR;
  let y = TOPO;

  const timbre = () => {
    pdf.addImage(t.cabUrl, "PNG", 0, 0, PW, CAB_H);
    pdf.addImage(t.rodUrl, "PNG", 0, PH - ROD_H, PW, ROD_H);
  };
  timbre();
  const novaPagina = () => {
    pdf.addPage();
    timbre();
    y = TOPO;
  };

  const blocos: Bloco[] = parseConteudo(conteudo);
  blocos.forEach((b) => {
    const tam = b.tipo === "titulo" ? 12 : 11;
    const lh = tam * 1.3;
    pdf.setFontSize(tam);
    b.linhas.forEach((linha) => {
      const palavras: Palavra[] = [];
      linha.forEach((tr) => {
        const neg = tr.negrito || b.tipo === "titulo";
        pdf.setFont("serif", neg ? "bold" : "normal");
        tr.texto.split(/(\s+)/).forEach((p) => {
          if (!p) return;
          if (/^\s+$/.test(p)) palavras.push({ texto: " ", negrito: neg, w: pdf.getTextWidth(" ") });
          else palavras.push({ texto: p, negrito: neg, w: pdf.getTextWidth(p) });
        });
      });
      // quebra em linhas
      const linhas: Palavra[][] = [];
      let atual: Palavra[] = [];
      let w = 0;
      palavras.forEach((p) => {
        if (p.texto === " ") {
          if (atual.length) { atual.push(p); w += p.w; }
          return;
        }
        if (w + p.w > larg && atual.length) {
          while (atual.length && atual[atual.length - 1].texto === " ") atual.pop();
          linhas.push(atual);
          atual = [];
          w = 0;
        }
        atual.push(p);
        w += p.w;
      });
      while (atual.length && atual[atual.length - 1].texto === " ") atual.pop();
      linhas.push(atual);

      linhas.forEach((l, idx) => {
        if (y + lh > BASE) novaPagina();
        const totalW = l.reduce((s, p) => s + p.w, 0);
        const ultima = idx === linhas.length - 1;
        let x = ML;
        let extra = 0;
        if (b.tipo !== "paragrafo") x = ML + (larg - totalW) / 2;
        else if (!ultima) {
          const espacos = l.filter((p) => p.texto === " ").length;
          if (espacos) extra = Math.max(0, (larg - totalW) / espacos);
        }
        l.forEach((p) => {
          if (p.texto === " ") { x += p.w + extra; return; }
          pdf.setFont("serif", p.negrito ? "bold" : "normal");
          pdf.text(p.texto, x, y);
          x += p.w;
        });
        y += lh;
      });
    });
    y += b.tipo === "titulo" ? 14 : 8;
  });
  return pdf.output("blob");
}

export function nomeArquivo(base: string, cliente: string | null | undefined, ext: "docx" | "pdf") {
  const nome = (cliente || "CLIENTE")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .toUpperCase();
  return `${base}_${nome}.${ext}`;
}
