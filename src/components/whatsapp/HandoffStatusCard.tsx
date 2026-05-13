import { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

const HANDOFF_REASONS: Record<string, string> = {
  human_request: "Cliente pediu falar com humano",
  complaint: "Reclamação detectada",
  legal_complex: "Caso jurídico complexo",
  ai_uncertain: "IA sem confiança na resposta",
  payment: "Questão financeira sensível",
  manual: "Marcado manualmente",
};

interface Props {
  conversation: {
    id: string;
    conversation_state?: Record<string, any> | null;
  };
}

export default function HandoffStatusCard({ conversation }: Props) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const state = (conversation.conversation_state || {}) as any;
  const needs = Boolean(state?.needs_human_attention);
  if (!needs) return null;

  const reason = state?.handoff_reason as string | undefined;
  const handoffAt = state?.handoff_at as string | undefined;

  async function resolve() {
    setLoading(true);
    try {
      const newState = {
        ...(state || {}),
        needs_human_attention: false,
        handoff_resolved_at: new Date().toISOString(),
        handoff_resolved_by: user?.id,
      };
      const { error } = await supabase
        .from("whatsapp_conversations")
        .update({ conversation_state: newState })
        .eq("id", conversation.id);
      if (error) throw error;
      toast.success("Atendimento marcado como resolvido");
    } catch (e: any) {
      toast.error(e.message || "Erro ao resolver");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
      <div className="flex items-start gap-2">
        <AlertTriangle size={16} className="text-amber-500 mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-amber-200">Transferida para humano</p>
          <p className="text-xs text-amber-100/80 mt-0.5">
            {(reason && HANDOFF_REASONS[reason]) || "Atenção humana solicitada"}
          </p>
          {handoffAt && (
            <p className="text-[10px] text-amber-100/60 mt-1">
              {formatDistanceToNow(new Date(handoffAt), { locale: ptBR, addSuffix: true })}
            </p>
          )}
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="w-full h-7 text-xs border-amber-500/40 hover:bg-amber-500/20"
        onClick={resolve}
        disabled={loading}
      >
        <CheckCircle2 size={12} className="mr-1" />
        Marcar como resolvido
      </Button>
    </div>
  );
}
