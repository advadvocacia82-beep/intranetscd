import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Copy, Heart, FileText, FileCode, FileDown, FileType, Loader2, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { exportAsWord, exportAsPdf, exportAsText, exportAsMarkdown } from "@/lib/agentExports";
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
  const title = conversationTitle?.trim() || `Resposta - ${agentName}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("Copiado");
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

  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-2">
      <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs gap-1.5" onClick={handleCopy}>
        <Copy className="h-3.5 w-3.5" /> Copiar
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="h-8 px-2.5 text-xs gap-1.5"
        onClick={() => wrap("pdf", () => exportAsPdf({ title, agentName, content }))}
        disabled={busy === "pdf"}
      >
        {busy === "pdf" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
        Exportar PDF
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="h-8 px-2.5 text-xs gap-1.5"
        onClick={() => wrap("docx", () => exportAsWord({ title, agentName, content }))}
        disabled={busy === "docx"}
      >
        {busy === "docx" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileType className="h-3.5 w-3.5" />}
        Exportar Word
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-8 px-2 text-xs"
        onClick={handleFavorite}
        title={isFavorite ? "Remover dos favoritos" : "Favoritar"}
      >
        <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-destructive text-destructive" : ""}`} />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" className="h-8 px-2 text-xs" title="Mais opções">
            <MoreHorizontal className="h-3.5 w-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => wrap("md", () => exportAsMarkdown({ title, agentName, content }))}>
            <FileCode className="h-4 w-4 mr-2" /> Markdown (.md)
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => wrap("txt", () => exportAsText({ title, agentName, content }))}>
            <FileText className="h-4 w-4 mr-2" /> Texto (.txt)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
