import { useState } from "react";
import { Copy, Check, FileDown, FileType, Loader2 } from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
} from "docx";
import { saveAs } from "file-saver";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { exportarDocxTimbrado, exportarPdfTimbrado } from "@/lib/papelTimbrado";
import {
  exportarDocxComTimbre,
  exportarPdfComTimbre,
  resolverTimbrePath,
} from "@/lib/timbreDocx";

interface Props {
  agentName: string;
  content: string;
  /** Aplica cabeçalho/rodapé do escritório nos downloads (padrão: true). */
  usarTimbrado?: boolean;
  /** Caminho do .docx timbrado do agente (bucket report-templates). */
  timbrePath?: string | null;
  /** Título do documento exportado. */
  tituloDocumento?: string | null;
  /** Exibir o título no topo do documento. */
  exibirTitulo?: boolean;
}

const FIRM_NAME = "ScD Advocacia & Consultoria Jurídica";

const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/**
 * Global actions bar reused by every agent chat (Copy / PDF / Word).
 * Always visible (no hover required). Any new agent inherits this automatically.
 */
export function AgentMessageActions({
  agentName,
  content,
  usarTimbrado = true,
  timbrePath,
  tituloDocumento,
  exibirTitulo = false,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"pdf" | "docx" | "pdf-timbrado" | "docx-timbrado" | null>(null);

  const baixarTimbrado = async (kind: "docx" | "pdf") => {
    setBusy(kind === "docx" ? "docx-timbrado" : "pdf-timbrado");
    try {
      const titulo = tituloDocumento?.trim() || agentName;
      // Timbre por ARQUIVO .docx: agente → padrão do escritório → sem timbre.
      const { path } = usarTimbrado ? await resolverTimbrePath(timbrePath) : { path: null };
      if (path) {
        const payload = { timbrePath: path, titulo, content, exibirTitulo };
        if (kind === "docx") await exportarDocxComTimbre(payload);
        else await exportarPdfComTimbre(payload);
      } else {
        const payload = { title: titulo, content, usarTimbrado: false };
        if (kind === "docx") await exportarDocxTimbrado(payload);
        else await exportarPdfTimbrado(payload);
      }
      toast.success(`Arquivo ${kind.toUpperCase()} gerado`);
    } catch (e: any) {
      console.error("[AgentMessageActions] timbrado", e);
      toast.error(e?.message || "Falha ao gerar o arquivo");
    } finally {
      setBusy(null);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  const handleExportPDF = () => {
    setBusy("pdf");
    try {
      const doc = new jsPDF({ format: "a4", unit: "mm" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 20;
      let y = 0;

      // Cabeçalho roxo
      doc.setFillColor(124, 58, 237);
      doc.rect(0, 0, pageWidth, 14, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.text(`${FIRM_NAME} · ScD Connect`, margin, 9);
      y = 24;

      // Nome do agente
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(15);
      doc.setFont("helvetica", "bold");
      doc.text(agentName, margin, y);
      y += 7;

      // Data
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(120, 120, 120);
      doc.text(
        `Gerado em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`,
        margin,
        y
      );
      y += 6;

      // Linha separadora
      doc.setDrawColor(200, 200, 200);
      doc.line(margin, y, pageWidth - margin, y);
      y += 8;

      // Conteúdo
      doc.setTextColor(30, 30, 30);
      doc.setFontSize(11);
      const cleanText = content
        .replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, ""))
        .replace(/#{1,6}\s/g, "")
        .replace(/[*`_~>]/g, "")
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
      const lines = doc.splitTextToSize(cleanText, pageWidth - margin * 2);
      lines.forEach((line: string) => {
        if (y > pageHeight - 20) {
          doc.addPage();
          // Repetir faixa roxa fina nas próximas páginas
          doc.setFillColor(124, 58, 237);
          doc.rect(0, 0, pageWidth, 4, "F");
          doc.setTextColor(30, 30, 30);
          doc.setFontSize(11);
          y = 20;
        }
        doc.text(line, margin, y);
        y += 6;
      });

      // Rodapé em todas as páginas
      const total = doc.getNumberOfPages();
      for (let i = 1; i <= total; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150, 150, 150);
        doc.text(
          `Gerado por ScD Connect · ${FIRM_NAME} · página ${i}/${total}`,
          margin,
          pageHeight - 10
        );
      }

      doc.save(
        `${slug(agentName) || "resposta"}-${format(new Date(), "yyyy-MM-dd-HHmm")}.pdf`
      );
      toast.success("PDF exportado");
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Falha ao exportar PDF");
    } finally {
      setBusy(null);
    }
  };

  const parseMarkdownToDocx = (markdown: string): Paragraph[] => {
    const paragraphs: Paragraph[] = [];
    const lines = markdown.split("\n");

    const runsFromInline = (s: string): TextRun[] => {
      const out: TextRun[] = [];
      const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
      let last = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) {
        if (m.index > last) out.push(new TextRun({ text: s.slice(last, m.index), size: 22 }));
        const tk = m[0];
        if (tk.startsWith("**")) out.push(new TextRun({ text: tk.slice(2, -2), bold: true, size: 22 }));
        else if (tk.startsWith("`")) out.push(new TextRun({ text: tk.slice(1, -1), size: 22, font: "Courier New" }));
        else out.push(new TextRun({ text: tk.slice(1, -1), italics: true, size: 22 }));
        last = m.index + tk.length;
      }
      if (last < s.length) out.push(new TextRun({ text: s.slice(last), size: 22 }));
      return out.length ? out : [new TextRun({ text: s, size: 22 })];
    };

    for (const raw of lines) {
      const line = raw.trimEnd();
      if (!line.trim()) {
        paragraphs.push(new Paragraph({ children: [new TextRun({ text: "" })] }));
        continue;
      }
      if (line.startsWith("### ")) {
        paragraphs.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            children: [new TextRun({ text: line.slice(4), bold: true, size: 22 })],
          })
        );
      } else if (line.startsWith("## ")) {
        paragraphs.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: line.slice(3), bold: true, size: 24 })],
          })
        );
      } else if (line.startsWith("# ")) {
        paragraphs.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: line.slice(2), bold: true, size: 26 })],
          })
        );
      } else if (/^\s*[-*]\s+/.test(line)) {
        paragraphs.push(
          new Paragraph({
            bullet: { level: 0 },
            children: runsFromInline(line.replace(/^\s*[-*]\s+/, "")),
          })
        );
      } else if (/^\s*\d+\.\s+/.test(line)) {
        paragraphs.push(
          new Paragraph({
            children: runsFromInline(line.replace(/^\s*\d+\.\s+/, "")),
          })
        );
      } else {
        paragraphs.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: runsFromInline(line),
          })
        );
      }
    }
    return paragraphs;
  };

  const handleExportWord = async () => {
    setBusy("docx");
    try {
      const doc = new Document({
        creator: "ScD Connect",
        title: agentName,
        sections: [
          {
            properties: {
              page: {
                size: { width: 11906, height: 16838 }, // A4
                // ABNT: top 25mm, bottom 25mm, left 30mm, right 20mm (twips)
                margin: { top: 1418, right: 1134, bottom: 1418, left: 1701 },
              },
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: FIRM_NAME, bold: true, size: 24, color: "7c3aed" }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: agentName, italics: true, size: 22 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `Gerado em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`,
                    size: 18,
                    color: "999999",
                  }),
                ],
              }),
              new Paragraph({ children: [new TextRun({ text: "" })] }),
              ...parseMarkdownToDocx(content),
              new Paragraph({ children: [new TextRun({ text: "" })] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `Gerado por ScD Connect · ${FIRM_NAME}`,
                    size: 16,
                    color: "aaaaaa",
                    italics: true,
                  }),
                ],
              }),
            ],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      saveAs(
        blob,
        `${slug(agentName) || "resposta"}-${format(new Date(), "yyyy-MM-dd-HHmm")}.docx`
      );
      toast.success("Word exportado");
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Falha ao exportar Word");
    } finally {
      setBusy(null);
    }
  };

  const primaryBtn =
    "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50";

  const baseBtn =
    "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border border-border bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50";

  return (
    <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-border/50">
      <button
        onClick={handleCopy}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] bg-violet-600 hover:bg-violet-700 text-white border border-violet-600 transition-colors"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copiado" : "Copiar"}
      </button>
      <button onClick={() => baixarTimbrado("docx")} disabled={busy === "docx-timbrado"} className={primaryBtn}>
        {busy === "docx-timbrado" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileType className="h-3 w-3" />}
        Baixar Word
      </button>
      <button onClick={() => baixarTimbrado("pdf")} disabled={busy === "pdf-timbrado"} className={primaryBtn}>
        {busy === "pdf-timbrado" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}
        Baixar PDF
      </button>
      <button onClick={handleExportPDF} disabled={busy === "pdf"} className={baseBtn}>
        {busy === "pdf" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}
        PDF simples
      </button>
      <button onClick={handleExportWord} disabled={busy === "docx"} className={baseBtn}>
        {busy === "docx" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileType className="h-3 w-3" />}
        Word simples
      </button>
    </div>
  );
}
