/**
 * Papel timbrado do escritório: cabeçalho e rodapé configuráveis aplicados
 * em exportações DOCX (header/footer nativos do Word) e PDF (todas as páginas).
 */
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  Header,
  Footer,
  ImageRun,
  PageNumber,
} from "docx";
import jsPDF from "jspdf";
import { saveAs } from "file-saver";
import { supabase } from "@/integrations/supabase/client";

export interface IdentidadeVisual {
  id: string;
  nome_escritorio: string;
  logo_url: string | null;
  cabecalho_html: string;
  rodape_html: string;
  endereco: string | null;
  telefone: string | null;
  email: string | null;
  oab_responsavel: string | null;
  cidade_uf: string | null;
  ativo: boolean;
}

export async function fetchIdentidadeAtiva(): Promise<IdentidadeVisual | null> {
  const { data, error } = await supabase
    .from("escritorio_identidade_visual")
    .select("*")
    .eq("ativo", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[papelTimbrado] erro ao carregar identidade:", error);
    return null;
  }
  return (data as IdentidadeVisual) ?? null;
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export function dataPorExtenso(d = new Date()) {
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

/** Converte HTML simples (do editor) em linhas de texto puro. */
export function htmlToLines(html: string): string[] {
  if (!html) return [];
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .split("\n")
    .map((l) => l.trim())
    .filter((l, i, arr) => !(l === "" && arr[i - 1] === ""));
}

/** Substitui placeholders do rodapé/cabeçalho. */
export function aplicarPlaceholders(text: string, ident?: IdentidadeVisual | null) {
  return text
    .replace(/\[DATA POR EXTENSO\]/gi, dataPorExtenso())
    .replace(/\[CIDADE\]\/?\[UF\]/gi, ident?.cidade_uf || "")
    .replace(/\[CIDADE_UF\]/gi, ident?.cidade_uf || "");
}

const stripMd = (md: string) =>
  md
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, ""))
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

function bodyParagraphs(content: string): Paragraph[] {
  const out: Paragraph[] = [];
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      out.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
      continue;
    }
    const isHeading = /^#{1,3}\s+/.test(raw);
    const text = stripMd(line);
    out.push(
      new Paragraph({
        alignment: isHeading ? AlignmentType.LEFT : AlignmentType.JUSTIFIED,
        spacing: { line: 360, after: 120 },
        children: [
          new TextRun({ text, bold: isHeading, size: 24, font: "Times New Roman" }),
        ],
      }),
    );
  }
  return out;
}

async function fetchLogo(url?: string | null): Promise<{ data: ArrayBuffer; type: "png" | "jpg" } | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const type = /\.jpe?g(\?|$)/i.test(url) ? "jpg" : "png";
    return { data: buf, type };
  } catch {
    return null;
  }
}

export interface TimbradoPayload {
  title: string;
  content: string;
  identidade?: IdentidadeVisual | null;
  /** Quando false, exporta sem cabeçalho/rodapé do escritório. */
  usarTimbrado?: boolean;
}

/** DOCX com header/footer NATIVOS do Word (repetem em todas as páginas). */
export async function exportarDocxTimbrado({
  title,
  content,
  identidade,
  usarTimbrado = true,
}: TimbradoPayload) {
  const ident = usarTimbrado ? identidade ?? (await fetchIdentidadeAtiva()) : null;

  const headerChildren: Paragraph[] = [];
  if (ident) {
    const logo = await fetchLogo(ident.logo_url);
    if (logo) {
      headerChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new ImageRun({
              type: logo.type,
              data: logo.data,
              transformation: { width: 120, height: 120 },
              altText: { title: "Logo", description: "Logomarca do escritório", name: "logo" },
            }),
          ],
        }),
      );
    }
    for (const line of htmlToLines(aplicarPlaceholders(ident.cabecalho_html, ident))) {
      headerChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: line, bold: true, size: 20, font: "Times New Roman" })],
        }),
      );
    }
    const contato = [ident.endereco, ident.telefone, ident.email].filter(Boolean).join(" · ");
    if (contato) {
      headerChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: contato, size: 16, font: "Times New Roman", color: "666666" })],
        }),
      );
    }
  }

  const footerChildren: Paragraph[] = [];
  if (ident) {
    const nome = ident.nome_escritorio || "";
    footerChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({ text: `${nome} — página `, size: 16, font: "Times New Roman", color: "888888" }),
          new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "888888" }),
          new TextRun({ text: " de ", size: 16, color: "888888" }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: "888888" }),
        ],
      }),
    );
  }

  // Bloco de assinatura ao final do corpo
  const assinatura: Paragraph[] = [];
  if (ident) {
    assinatura.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
    for (const line of htmlToLines(aplicarPlaceholders(ident.rodape_html, ident))) {
      const forte = /oab|^[A-ZÁÉÍÓÚÂÊÔÃÕÇ\s.]+$/.test(line) && line.length > 3;
      assinatura.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: line, bold: forte, size: 24, font: "Times New Roman" })],
        }),
      );
    }
  }

  const doc = new Document({
    creator: ident?.nome_escritorio || "Intranet",
    title,
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            // 3cm sup/esq, 2cm inf/dir (padrão jurídico)
            margin: { top: 1701, left: 1701, bottom: 1134, right: 1134 },
          },
        },
        headers: headerChildren.length
          ? { default: new Header({ children: headerChildren }) }
          : undefined,
        footers: footerChildren.length
          ? { default: new Footer({ children: footerChildren }) }
          : undefined,
        children: [...bodyParagraphs(content), ...assinatura],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${slug(title) || "documento"}.docx`);
}

/** PDF com cabeçalho/rodapé em todas as páginas (margens 3/2 cm). */
export async function exportarPdfTimbrado({
  title,
  content,
  identidade,
  usarTimbrado = true,
}: TimbradoPayload) {
  const ident = usarTimbrado ? identidade ?? (await fetchIdentidadeAtiva()) : null;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const mLeft = 30;
  const mRight = 20;
  const mTop = 30;
  const mBottom = 20;
  const usableW = pageW - mLeft - mRight;

  const headerLines = ident ? htmlToLines(aplicarPlaceholders(ident.cabecalho_html, ident)) : [];
  const contato = ident ? [ident.endereco, ident.telefone, ident.email].filter(Boolean).join(" · ") : "";

  let logoData: string | null = null;
  if (ident?.logo_url) {
    try {
      const res = await fetch(ident.logo_url);
      const blob = await res.blob();
      logoData = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = reject;
        fr.readAsDataURL(blob);
      });
    } catch {
      logoData = null;
    }
  }

  const drawHeader = () => {
    let y = 12;
    if (logoData) {
      try {
        doc.addImage(logoData, "PNG", pageW / 2 - 10, 6, 20, 20);
        y = 30;
      } catch {
        /* ignora logo inválida */
      }
    }
    doc.setFont("times", "bold");
    doc.setFontSize(10);
    doc.setTextColor(20, 20, 20);
    for (const line of headerLines) {
      doc.text(line, pageW / 2, y, { align: "center" });
      y += 4.5;
    }
    if (contato) {
      doc.setFont("times", "normal");
      doc.setFontSize(8);
      doc.setTextColor(110);
      doc.text(contato, pageW / 2, y, { align: "center" });
      y += 4;
    }
    doc.setDrawColor(180);
    doc.line(mLeft, y, pageW - mRight, y);
    return Math.max(y + 6, mTop);
  };

  const drawFooters = () => {
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      doc.setFont("times", "normal");
      doc.setFontSize(8);
      doc.setTextColor(140);
      const label = `${ident?.nome_escritorio || ""} — página ${i} de ${total}`.trim();
      doc.text(label, pageW / 2, pageH - 10, { align: "center" });
    }
  };

  let y = ident ? drawHeader() : mTop;
  doc.setFont("times", "normal");
  doc.setFontSize(12);
  doc.setTextColor(20, 20, 20);

  const writeLines = (lines: string[], opts?: { center?: boolean; bold?: boolean }) => {
    doc.setFont("times", opts?.bold ? "bold" : "normal");
    for (const line of lines) {
      if (y > pageH - mBottom - 10) {
        doc.addPage();
        y = ident ? drawHeader() : mTop;
        doc.setFont("times", opts?.bold ? "bold" : "normal");
        doc.setFontSize(12);
        doc.setTextColor(20, 20, 20);
      }
      if (opts?.center) doc.text(line, pageW / 2, y, { align: "center" });
      else doc.text(line, mLeft, y);
      y += 6;
    }
  };

  for (const raw of stripMd(content).split(/\r?\n/)) {
    if (!raw.trim()) {
      y += 4;
      continue;
    }
    writeLines(doc.splitTextToSize(raw, usableW));
  }

  if (ident) {
    y += 8;
    const rodape = htmlToLines(aplicarPlaceholders(ident.rodape_html, ident));
    writeLines(rodape, { center: true });
  }

  drawFooters();
  doc.save(`${slug(title) || "documento"}.pdf`);
}
