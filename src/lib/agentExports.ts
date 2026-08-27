/**
 * Exportações dos Agentes de IA.
 *
 * Word/PDF usam a MESMA fonte de timbre do menu Documentos > Modelos
 * (`@/lib/agentDocumento`), então cabeçalho, rodapé, logomarca, margens e
 * paginação saem idênticos ao modelo oficial.
 */
import { saveAs } from "file-saver";
import { baixarDocxAgente, imprimirDocumentoAgente } from "@/lib/agentDocumento";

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

export async function exportAsWord({ title, content }: ExportPayload) {
  await baixarDocxAgente({ titulo: title, content });
}

export async function exportAsPdf({ title, content }: ExportPayload) {
  await imprimirDocumentoAgente({ titulo: title, content });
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
