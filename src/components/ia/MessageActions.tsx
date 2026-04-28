import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Copy, Download, Heart, FileText, FileType, FileCode, FileDown, Loader2 } from "lucide-react";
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
    <div className="flex items-center gap-1 mt-2 opacity-60 hover:opacity-100 transition-opacity">
      <Button size="sm" variant="ghost" className="h-7 px-2" onClick={handleCopy} title="Copiar">
        <Copy className="h-3.5 w-3.5" />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-7 px-2"
        onClick={handleFavorite}
        title={isFavorite ? "Remover dos favoritos" : "Favoritar"}
      >
        <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-destructive text-destructive" : ""}`} />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" className="h-7 px-2" title="Exportar">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Exportar resposta</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => wrap("docx", () => exportAsWord({ title, agentName, content }))}>
            <FileType className="h-4 w-4 mr-2" /> Word (.docx) — ABNT
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => wrap("pdf", () => exportAsPdf({ title, agentName, content }))}>
            <FileDown className="h-4 w-4 mr-2" /> PDF
          </DropdownMenuItem>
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
