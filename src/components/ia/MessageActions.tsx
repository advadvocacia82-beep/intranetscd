import { Button } from "@/components/ui/button";
import { Copy, Check, Heart, FileText, FileDown, FileType, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { exportAsWord, exportAsPdf, exportAsText } from "@/lib/agentExports";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface Props {
  agentId: string;
  agentName: string;
  content: string;
  conversationTitle?: string;
  isFavorite?: boolean;
  onFavoriteToggle?: () => void;
}

export function MessageActions({
  agentId,
  agentName,
  content,
  conversationTitle,
  isFavorite,
  onFavoriteToggle,
}: Props) {
  const { user } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const title = conversationTitle?.trim() || `Resposta - ${agentName}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  const wrap = async (kind: string, fn: () => Promise<void> | void) => {
    setBusy(kind);
    try {
      await fn();
      toast.success(`Exportado em ${kind.toUpperCase()}`);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Falha ao exportar");
    } finally {
      setBusy(null);
    }
  };

  const handleFavorite = async () => {
    if (!user?.id) return;
    if (isFavorite) {
      onFavoriteToggle?.();
      return;
    }
    const { error } = await supabase.from("agent_message_favorites").insert({
      user_id: user.id,
      agent_id: agentId,
      message_content: content,
      message_role: "assistant",
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Mensagem favoritada");
      onFavoriteToggle?.();
    }
  };

  const baseBtn =
    "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border border-border bg-muted/40 text-muted-foreground hover:text-foreground transition-colors";

  return (
    <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-border/60">
      <button
        onClick={handleCopy}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] bg-violet-600 hover:bg-violet-700 text-white border border-violet-600 transition-colors"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copiado" : "Copiar"}
      </button>
      <button
        onClick={() => wrap("pdf", () => exportAsPdf({ title, agentName, content }))}
        disabled={busy === "pdf"}
        className={baseBtn}
      >
        {busy === "pdf" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileDown className="h-3 w-3" />}
        Exportar PDF
      </button>
      <button
        onClick={() => wrap("docx", () => exportAsWord({ title, agentName, content }))}
        disabled={busy === "docx"}
        className={baseBtn}
      >
        {busy === "docx" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileType className="h-3 w-3" />}
        Exportar Word
      </button>
      <button
        onClick={() => wrap("txt", () => exportAsText({ title, agentName, content }))}
        disabled={busy === "txt"}
        className={baseBtn}
      >
        {busy === "txt" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileText className="h-3 w-3" />}
        Exportar TXT
      </button>
      <button onClick={handleFavorite} className={baseBtn} title={isFavorite ? "Remover" : "Favoritar"}>
        <Heart className={`h-3 w-3 ${isFavorite ? "fill-destructive text-destructive" : ""}`} />
        Favoritar
      </button>
    </div>
  );
}
