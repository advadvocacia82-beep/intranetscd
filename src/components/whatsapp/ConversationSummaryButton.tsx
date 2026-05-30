import { useState } from "react";
import { Sparkles, Loader2, RefreshCw } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface SummaryResult {
  summary: string;
  cached: boolean;
  generated_at: string;
  message_count: number;
  token_count_input?: number | null;
  token_count_output?: number | null;
}

interface Props {
  conversationId: string;
}

export default function ConversationSummaryButton({ conversationId }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SummaryResult | null>(null);

  const run = async (force: boolean) => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "whatsapp-conversation-summary",
        { body: { conversation_id: conversationId, force } },
      );
      if (error) {
        const ctx: any = (error as any).context;
        let msg = error.message || "Erro ao gerar resumo";
        let status = 0;
        if (ctx && typeof ctx.json === "function") {
          try {
            const parsed = await ctx.json();
            if (parsed?.error) msg = parsed.error;
            status = ctx.status || 0;
          } catch {}
        }
        if (status === 401) msg = "Sessao expirada. Faca login novamente.";
        else if (status === 404) msg = "Conversa nao encontrada.";
        else if (status === 429) msg = "Limite de IA atingido. Tente em alguns minutos.";
        else if (status === 503) msg = msg || "Servico de IA indisponivel.";
        toast({ title: "Resumo IA", description: msg, variant: "destructive" });
        return;
      }
      setResult(data as SummaryResult);
    } catch (e: any) {
      toast({
        title: "Resumo IA",
        description: e?.message || "Erro inesperado",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next && !result && !loading) run(false);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-[hsl(var(--wa-accent-blue))] hover:bg-[hsl(var(--wa-accent-blue))]/10"
                disabled={loading}
                aria-label="Resumo IA da conversa"
              >
                {loading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Sparkles size={14} />
                )}
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>Resumo IA da conversa</TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <PopoverContent align="end" className="w-[420px] max-w-[92vw] p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-[hsl(var(--wa-accent-blue))]" />
            <h4 className="font-semibold text-sm">Resumo IA</h4>
            {result && (
              <Badge
                variant="outline"
                className={
                  result.cached
                    ? "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-300"
                    : "border-green-500/40 bg-green-500/10 text-green-600 dark:text-green-300"
                }
              >
                {result.cached ? "Cache" : "Novo"}
              </Badge>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 text-xs"
            disabled={loading}
            onClick={() => run(true)}
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            Regenerar
          </Button>
        </div>

        <ScrollArea className="max-h-[60vh]">
          <div className="p-4 space-y-3">
            {loading && !result && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
                <Loader2 size={14} className="animate-spin" /> Gerando resumo...
              </div>
            )}
            {result && (
              <>
                <div className="text-xs text-muted-foreground flex flex-wrap gap-3">
                  <span>{result.message_count} mensagens</span>
                  <span>
                    {formatDistanceToNow(new Date(result.generated_at), {
                      locale: ptBR,
                      addSuffix: true,
                    })}
                  </span>
                </div>
                <div className="text-sm whitespace-pre-wrap leading-relaxed">
                  {result.summary}
                </div>
              </>
            )}
            {!loading && !result && (
              <p className="text-sm text-muted-foreground">
                Clique no botao para gerar um resumo.
              </p>
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
