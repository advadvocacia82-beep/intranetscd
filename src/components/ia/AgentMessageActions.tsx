import { useState } from "react";
import { Copy, Check, FileDown, FileType, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { baixarDocxAgente, imprimirDocumentoAgente } from "@/lib/agentDocumento";

interface Props {
  agentName: string;
  content: string;
  /** Aplica cabeçalho/rodapé do escritório nos downloads (padrão: true). */
  usarTimbrado?: boolean;
  /** Mantido por compatibilidade — o timbre oficial vem do padrão do escritório. */
  timbrePath?: string | null;
  /** Título do documento exportado. */
  tituloDocumento?: string | null;
  /** Mantido por compatibilidade. */
  exibirTitulo?: boolean;
}

/**
 * Barra de ações reutilizada por todos os chats de agente (Copiar / PDF / Word).
 * Word e PDF passam pela MESMA fonte de timbre do menu Documentos > Modelos,
 * então o papel sai idêntico ao modelo oficial.
 */
export function AgentMessageActions({
  agentName,
  content,
  tituloDocumento,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"pdf" | "docx" | null>(null);

  const titulo = tituloDocumento?.trim() || agentName;

  const baixar = async (kind: "docx" | "pdf") => {
    setBusy(kind);
    try {
      if (kind === "docx") await baixarDocxAgente({ titulo, content });
      else await imprimirDocumentoAgente({ titulo, content });
      toast.success(`Arquivo ${kind.toUpperCase()} gerado`);
    } catch (e: any) {
      console.error("[AgentMessageActions]", e);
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

  const primaryBtn =
    "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50";

  return (
    <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-border/50">
      <button
        onClick={handleCopy}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] bg-violet-600 hover:bg-violet-700 text-white border border-violet-600 transition-colors"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copiado" : "Copiar"}
      </button>
      <button onClick={() => baixar("docx")} disabled={busy === "docx"} className={primaryBtn}>
        {busy === "docx" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileType className="h-3 w-3" />}
        Baixar Word
      </button>
      <button onClick={() => baixar("pdf")} disabled={busy === "pdf"} className={primaryBtn}>
        {busy === "pdf" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}
        Baixar PDF
      </button>
    </div>
  );
}
