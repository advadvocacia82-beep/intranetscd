import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, Bot, Cog, User } from "lucide-react";
import { format } from "date-fns";

type Row = {
  id: string;
  from_stage: string | null;
  to_stage: string | null;
  source: string;
  changed_by: string | null;
  created_at: string;
};

const SOURCE_META: Record<string, { label: string; icon: typeof User }> = {
  manual: { label: "Movido manualmente", icon: User },
  ai: { label: "Movido pela IA", icon: Bot },
  automation: { label: "Movido por automação", icon: Cog },
};

export default function LeadStageHistoryDialog({
  leadId,
  leadName,
  stageLabels,
  onClose,
}: {
  leadId: string | null;
  leadName?: string | null;
  stageLabels: Record<string, string>;
  onClose: () => void;
}) {
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["crm-lead-stage-history", leadId],
    enabled: !!leadId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_lead_stage_history")
        .select("id,from_stage,to_stage,source,changed_by,created_at")
        .eq("lead_id", leadId!)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  const userIds = Array.from(new Set(rows.map((r) => r.changed_by).filter(Boolean))) as string[];
  const { data: names = {} } = useQuery({
    queryKey: ["crm-history-users", userIds],
    enabled: userIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("id,full_name").in("id", userIds);
      return Object.fromEntries((data ?? []).map((p: any) => [p.id, p.full_name])) as Record<string, string>;
    },
  });

  const label = (slug: string | null) => (slug ? stageLabels[slug] || slug : "—");

  return (
    <Dialog open={!!leadId} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Histórico do lead</DialogTitle>
          <DialogDescription>{leadName || "Movimentações entre etapas do funil"}</DialogDescription>
        </DialogHeader>

        {isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {!isLoading && rows.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma movimentação registrada ainda.</p>
        )}

        <div className="space-y-2">
          {rows.map((r) => {
            const meta = SOURCE_META[r.source] ?? SOURCE_META.automation;
            const Icon = meta.icon;
            const who = r.changed_by ? names[r.changed_by] : null;
            return (
              <div key={r.id} className="rounded-xl border border-border/60 p-3">
                <p className="text-[11px] text-muted-foreground">
                  {format(new Date(r.created_at), "dd/MM/yyyy HH:mm")}
                </p>
                <p className="text-sm font-medium flex items-center gap-1.5 mt-0.5">
                  {label(r.from_stage)} <ArrowRight size={13} className="text-muted-foreground" /> {label(r.to_stage)}
                </p>
                <Badge variant="outline" className="mt-1.5 text-[10px] gap-1">
                  <Icon size={11} />
                  {meta.label}
                  {who ? ` por ${who}` : ""}
                </Badge>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
