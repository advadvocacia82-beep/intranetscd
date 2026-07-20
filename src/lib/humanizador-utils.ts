// Sanitização client-side: garante que asteriscos, markdown, tags e frases-lixo
// nunca cheguem à interface, mesmo que a IA insista em devolvê-los.
export function limparTextoHumanizado(texto: string): string {
  if (!texto) return "";
  let t = texto;
  // blocos de código
  t = t.replace(/```[\s\S]*?```/g, (m) => m.replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, ""));
  t = t.replace(/`+/g, "");
  // headings
  t = t.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  // negrito/italico
  t = t.replace(/\*\*([^*]+)\*\*/g, "$1");
  t = t.replace(/\*([^*\n]+)\*/g, "$1");
  t = t.replace(/__([^_]+)__/g, "$1");
  t = t.replace(/~~([^~]+)~~/g, "$1");
  // bullets no início da linha — preserva numeração jurídica (1., 2., I -, a))
  t = t.replace(/^\s*[-*•]\s+/gm, "");
  // separadores
  t = t.replace(/^\s*[-–—]{3,}\s*$/gm, "");
  // tags HTML
  t = t.replace(/<\/?[a-zA-Z][^>]*>/g, "");
  // frases-lixo
  const bad = [
    /^(aqui (est[aá]|vai) (o|a) (texto|vers[aã]o)[^\n]*:?\s*)/i,
    /^(segue (abaixo|o texto)[^\n]*:?\s*)/i,
    /^(texto humanizado\s*:?\s*)/i,
    /^(vers[aã]o humanizada\s*:?\s*)/i,
    /^(claro[!,.]\s*)/i,
    /\n\s*(espero que (ajude|isso ajude)[^\n]*)$/i,
  ];
  for (const rx of bad) t = t.replace(rx, "");
  // espaços/linhas
  t = t.replace(/[ \t]+\n/g, "\n");
  t = t.replace(/\n{3,}/g, "\n\n");
  return t.trim();
}

export function stampFileName(base: string, ext: string): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  return `${base}-${stamp}.${ext}`;
}

// Word (.docx) — Times New Roman 12, justificado, 1.5, margens 2,5cm.
export async function exportHumanizadoWord(texto: string): Promise<void> {
  const { Document, Packer, Paragraph, TextRun, AlignmentType } = await import("docx");
  const { saveAs } = await import("file-saver");
  const clean = limparTextoHumanizado(texto);
  const paragraphs = clean.split(/\n{2,}/).map((block) => {
    const lines = block.split(/\n/);
    return new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { line: 360, after: 200 }, // 1.5x, espaço após parágrafo
      children: lines.flatMap((line, i) => {
        const runs: any[] = [new TextRun({ text: line, font: "Times New Roman", size: 24 })];
        if (i < lines.length - 1) runs.push(new TextRun({ break: 1 }));
        return runs;
      }),
    });
  });
  const doc = new Document({
    creator: "ScD Connect — Humanizador",
    title: "Texto humanizado",
    styles: {
      default: {
        document: { run: { font: "Times New Roman", size: 24 } },
      },
    },
    sections: [
      {
        properties: {
          page: {
            // 2,5cm ≈ 1417 twips
            margin: { top: 1417, bottom: 1417, left: 1417, right: 1417 },
          },
        },
        children: paragraphs.length ? paragraphs : [new Paragraph({ children: [new TextRun("")] })],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  saveAs(blob, stampFileName("texto-humanizado", "docx"));
}

// PDF — Times, 12pt, justificado, margens 2,5cm, quebra automática.
export async function exportHumanizadoPdf(texto: string): Promise<void> {
  const jsPDFMod = await import("jspdf");
  const jsPDF = jsPDFMod.default;
  const clean = limparTextoHumanizado(texto);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  // 2,5cm ≈ 70.87pt
  const margin = 70.87;
  const contentW = pageW - margin * 2;
  const lineH = 18; // 12pt * 1.5
  doc.setFont("times", "normal");
  doc.setFontSize(12);
  doc.setTextColor(20, 20, 20);

  let y = margin;
  const paragraphs = clean.split(/\n{2,}/);
  for (const p of paragraphs) {
    const subLines = p.split(/\n/);
    for (const sub of subLines) {
      const wrapped = doc.splitTextToSize(sub || " ", contentW);
      for (const wl of wrapped) {
        if (y > pageH - margin) {
          doc.addPage();
          y = margin;
        }
        // justify: usa align "justify" quando a linha não é a última do parágrafo
        try {
          doc.text(wl, margin, y, { align: "justify", maxWidth: contentW });
        } catch {
          doc.text(wl, margin, y);
        }
        y += lineH;
      }
    }
    y += lineH * 0.5; // espaço entre parágrafos
  }

  // rodapé simples
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(130);
    doc.text(`Página ${i} de ${total}`, pageW / 2, pageH - 24, { align: "center" });
  }
  doc.save(stampFileName("texto-humanizado", "pdf"));
}
