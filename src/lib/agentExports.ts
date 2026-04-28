import { Document, Packer, Paragraph, HeadingLevel, AlignmentType, TextRun, convertInchesToTwip } from "docx";
import jsPDF from "jspdf";
import { saveAs } from "file-saver";

interface ExportPayload {
  title: string;
  agentName: string;
  content: string;
}

const sanitize = (s: string) => s.replace(/[^\p{L}\p{N}\-_ ]+/gu, "").slice(0, 80);

const stripMd = (md: string) =>
  md
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, ""))
    .replace(/[*_~`>#]/g, "")
    .replace(/\!\[([^\]]*)\]\([^\)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");

/** Parse markdown into ordered docx Paragraphs. Supports H1-H3, bullets, numbered lists and bold. */
function mdToDocxParagraphs(md: string): Paragraph[] {
  const lines = md.split(/\r?\n/);
  const out: Paragraph[] = [];

  const runsFromInline = (s: string): TextRun[] => {
    const runs: TextRun[] = [];
    const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      if (m.index > last) runs.push(new TextRun({ text: s.slice(last, m.index) }));
      const token = m[0];
      if (token.startsWith("**")) runs.push(new TextRun({ text: token.slice(2, -2), bold: true }));
      else runs.push(new TextRun({ text: token.slice(1, -1), italics: true }));
      last = m.index + token.length;
    }
    if (last < s.length) runs.push(new TextRun({ text: s.slice(last) }));
    return runs.length ? runs : [new TextRun({ text: s })];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      out.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
      continue;
    }
    if (line.startsWith("### ")) {
      out.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: runsFromInline(line.slice(4)) }));
    } else if (line.startsWith("## ")) {
      out.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: runsFromInline(line.slice(3)) }));
    } else if (line.startsWith("# ")) {
      out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: runsFromInline(line.slice(2)) }));
    } else if (/^\s*[-*]\s+/.test(line)) {
      out.push(
        new Paragraph({
          bullet: { level: 0 },
          children: runsFromInline(line.replace(/^\s*[-*]\s+/, "")),
        })
      );
    } else if (/^\s*\d+\.\s+/.test(line)) {
      out.push(
        new Paragraph({
          numbering: { reference: "default-numbering", level: 0 },
          children: runsFromInline(line.replace(/^\s*\d+\.\s+/, "")),
        })
      );
    } else {
      out.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          children: runsFromInline(line),
        })
      );
    }
  }
  return out;
}

export async function exportAsWord({ title, agentName, content }: ExportPayload) {
  const today = new Date().toLocaleDateString("pt-BR");
  const doc = new Document({
    creator: "ScD Connect",
    title,
    description: `Resposta gerada por ${agentName}`,
    numbering: {
      config: [
        {
          reference: "default-numbering",
          levels: [
            { level: 0, format: "decimal", text: "%1.", alignment: AlignmentType.START },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            // ABNT margins: top 25mm, bottom 25mm, left 30mm, right 20mm
            margin: {
              top: 1440,    // ~25mm
              bottom: 1440, // ~25mm
              left: 1701,   // ~30mm
              right: 1134,  // ~20mm
            },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: "ScD Advocacia & Consultoria Jurídica", bold: true, size: 28 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: agentName, italics: true, size: 22 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: today, size: 20, color: "666666" })],
          }),
          new Paragraph({ children: [new TextRun({ text: "" })] }),
          ...mdToDocxParagraphs(content),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${sanitize(title) || "resposta"}.docx`);
}

export function exportAsPdf({ title, agentName, content }: ExportPayload) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 56;
  const today = new Date().toLocaleDateString("pt-BR");

  // Purple header bar #7c3aed
  const headerH = 64;
  doc.setFillColor(124, 58, 237);
  doc.rect(0, 0, pageW, headerH, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("ScD Advocacia & Consultoria Jurídica", marginX, 26);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(agentName, marginX, 44);
  doc.text(today, pageW - marginX, 44, { align: "right" });

  // Body
  let y = headerH + 32;
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);

  const text = stripMd(content);
  const lines = doc.splitTextToSize(text, pageW - marginX * 2);
  for (const line of lines) {
    if (y > pageH - 56) {
      doc.addPage();
      // Repeat thin top bar on subsequent pages
      doc.setFillColor(124, 58, 237);
      doc.rect(0, 0, pageW, 8, "F");
      doc.setTextColor(20, 20, 20);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      y = 48;
    }
    doc.text(line, marginX, y);
    y += 15;
  }

  // footer
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(9);
    doc.setTextColor(140);
    doc.text(`ScD Connect • ${today} • página ${i}/${pages}`, pageW / 2, pageH - 24, {
      align: "center",
    });
  }

  doc.save(`${sanitize(title) || "resposta"}.pdf`);
}

export function exportAsText({ title, agentName, content }: ExportPayload) {
  const today = new Date().toLocaleDateString("pt-BR");
  const header = `${agentName}\n${today}\n${"=".repeat(40)}\n\n`;
  const blob = new Blob([header + stripMd(content)], { type: "text/plain;charset=utf-8" });
  saveAs(blob, `${sanitize(title) || "resposta"}.txt`);
}

export function exportAsMarkdown({ title, content }: ExportPayload) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  saveAs(blob, `${sanitize(title) || "resposta"}.md`);
}
