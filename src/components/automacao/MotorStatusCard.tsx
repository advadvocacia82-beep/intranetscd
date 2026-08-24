/**
 * Controle do modo do motor de automação + saúde do último ciclo.
 *
 * Modos:
 * - desligado: o motor não faz nada
 * - simulação: executa toda a lógica e registra os eventos, sem criar nada no ADVBOX
 * - ativo: cria as tarefas de verdade no ADVBOX
 *
 * A virada para "ativo" é decisão humana e só administradores podem fazer.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, PauseCircle, PlayCircle, TestTube2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { toast } from "sonner";

const db = supabase as any;

type Modo = "desligado" | "simulacao" | "ativo";

interface MotorEstado {
  modo: Modo;
  pausaMotivo: string | null;
  ultimoCiclo: string | null;
  duracaoMs: number | null;
  itensProcessados: number | null;
  chamadasJanela: number | null;
  orcamentoJanela: number | null;
}

const ROTULOS: Record<Modo, { texto: string; explica: string; icone: typeof Activity }> = {
  desligado: {
    texto: "Desligado",
    explica: "O motor não está fazendo nada. Nenhuma tarefa é criada.",
    icone: PauseCircle,
  },
  simulacao: {
    texto: "Simulação",
    explica:
      "O motor percorre os fluxos e registra tudo o que faria, mas não cria nada no ADVBOX. Bom para conferir antes de valer de verdade.",
    icone: TestTube2,
  },
  ativo: {
    texto: "Ativo",
    explica: "O motor está criando as tarefas de verdade no ADVBOX.",
    icone: PlayCircle,
  },
};

function useMotorEstado() {
  return useQuery({
    queryKey: ["automacao", "motor-estado"],
    queryFn: async (): Promise<MotorEstado> => {
      const [cfg, estado] = await Promise.all([
        db
          .from("flow_engine_config")
          .select("modo, pausa_motivo, orcamento_chamadas_por_janela")
          .eq("id", "global")
          .maybeSingle(),
        db
          .from("flow_sync_state")
          .select("last_run_at, last_run_duration_ms, itens_processados, chamadas_janela")
          .eq("id", "flow-engine")
          .maybeSingle(),
      ]);
      if (cfg.error) throw cfg.error;
      return {
        modo: (cfg.data?.modo ?? "desligado") as Modo,
        pausaMotivo: cfg.data?.pausa_motivo ?? null,
        ultimoCiclo: estado.data?.last_run_at ?? null,
        duracaoMs: estado.data?.last_run_duration_ms ?? null,
        itensProcessados: estado.data?.itens_processados ?? null,
        chamadasJanela: estado.data?.chamadas_janela ?? null,
        orcamentoJanela: cfg.data?.orcamento_chamadas_por_janela ?? null,
      };
    },
    staleTime: 1000 * 30,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function MotorStatusCard() {
  const { isAdmin } = useUserRole();
  const { data, isLoading } = useMotorEstado();
  const queryClient = useQueryClient();

  const trocar = useMutation({
    mutationFn: async (modo: Modo) => {
      const { error } = await db
        .from("flow_engine_config")
        .update({ modo, updated_at: new Date().toISOString() })
        .eq("id", "global");
      if (error) throw error;
      return modo;
    },
    onSuccess: (modo) => {
      queryClient.invalidateQueries({ queryKey: ["automacao"] });
      toast.success(`Motor agora está em modo ${ROTULOS[modo].texto.toLowerCase()}.`);
    },
    onError: () =>
      toast.error("Não foi possível mudar o modo do motor. Só administradores podem fazer isso."),
  });

  const modo = data?.modo ?? "desligado";
  const rotulo = ROTULOS[modo];
  const Icone = rotulo.icone;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Icone className="h-4 w-4 text-primary" />
          Motor de automação
          {isLoading ? (
            <Skeleton className="h-5 w-20" />
          ) : (
            <Badge
              variant={modo === "ativo" ? "default" : modo === "simulacao" ? "secondary" : "outline"}
            >
              {rotulo.texto}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{rotulo.explica}</p>

        {data?.pausaMotivo && (
          <p className="flex items-start gap-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {data.pausaMotivo}
          </p>
        )}

        <dl className="grid gap-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Último ciclo</dt>
            <dd className="font-medium">
              {data?.ultimoCiclo
                ? new Date(data.ultimoCiclo).toLocaleString("pt-BR")
                : "Ainda não executou"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Duração</dt>
            <dd className="font-medium tabular-nums">
              {data?.duracaoMs != null ? `${(data.duracaoMs / 1000).toFixed(1)}s` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Itens no ciclo</dt>
            <dd className="font-medium tabular-nums">{data?.itensProcessados ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Chamadas ADVBOX (hora)</dt>
            <dd className="font-medium tabular-nums">
              {data?.chamadasJanela ?? 0}
              {data?.orcamentoJanela ? ` / ${data.orcamentoJanela}` : ""}
            </dd>
          </div>
        </dl>

        {isAdmin && (
          <div className="flex flex-wrap gap-2 pt-1">
            {(["desligado", "simulacao", "ativo"] as Modo[]).map((m) => (
              <Button
                key={m}
                size="sm"
                variant={m === modo ? "default" : "outline"}
                disabled={trocar.isPending || m === modo}
                onClick={() => trocar.mutate(m)}
              >
                {ROTULOS[m].texto}
              </Button>
            ))}
          </div>
        )}
        {!isAdmin && (
          <p className="text-xs text-muted-foreground">
            Só administradores podem ligar ou desligar o motor.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
