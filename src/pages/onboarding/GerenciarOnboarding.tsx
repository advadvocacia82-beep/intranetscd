import { useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { ClipboardList, AlertTriangle, UserPlus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { toast } from "sonner";
import {
  useObSetores, useObModulos, useObAulas, useObDecisoes, useObTrilhas,
} from "@/hooks/useOnboarding";

function useColaboradoresProfiles() {
  return useQuery({
    queryKey: ["ob_profiles_colaboradores"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id, full_name")
        .eq("user_kind", "colaborador")
        .order("full_name");
      if (error) throw error;
      return (data || []) as unknown as { user_id: string; full_name: string | null }[];
    },
  });
}

function useAtribuicoes() {
  return useQuery({
    queryKey: ["ob_atribuicoes_all"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_atribuicoes").select("id, user_id, trilha_id");
      if (error) throw error;
      return (data || []) as unknown as { id: string; user_id: string; trilha_id: string }[];
    },
  });
}

export default function GerenciarOnboarding() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const qc = useQueryClient();
  const { data: setores } = useObSetores();
  const { data: modulos } = useObModulos();
  const { data: aulas } = useObAulas();
  const { data: decisoes } = useObDecisoes();
  const { data: trilhas } = useObTrilhas();
  const { data: profiles } = useColaboradoresProfiles();
  const { data: atribuicoes } = useAtribuicoes();

  const [userId, setUserId] = useState("");
  const [trilhaId, setTrilhaId] = useState("");

  const atribuir = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("ob_atribuicoes")
        .insert({ user_id: userId, trilha_id: trilhaId, atribuido_por: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ob_atribuicoes_all"] });
      toast.success("Trilha atribuída!");
      setTrilhaId("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remover = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ob_atribuicoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ob_atribuicoes_all"] });
      toast.success("Atribuição removida.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const pendentes = useMemo(() => {
    const list: { tipo: string; titulo: string; detalhe: string | null }[] = [];
    (setores || []).filter((s) => s.status === "a_validar").forEach((s) =>
      list.push({ tipo: "Setor", titulo: s.nome, detalhe: s.pendencias }));
    (modulos || []).filter((m) => m.status === "a_validar").forEach((m) =>
      list.push({ tipo: "Módulo", titulo: m.titulo, detalhe: m.pendencias }));
    (aulas || []).filter((a) => a.status === "a_validar").forEach((a) =>
      list.push({ tipo: "Aula", titulo: a.titulo, detalhe: a.pendencias }));
    (decisoes || []).filter((d) => d.status === "a_validar").forEach((d) =>
      list.push({ tipo: "Decisão", titulo: d.pergunta, detalhe: d.pendencias }));
    return list;
  }, [setores, modulos, aulas, decisoes]);

  const nomeUsuario = (id: string) => {
    const p = profiles?.find((x) => x.user_id === id);
    return p?.full_name || id.slice(0, 8);
  };

  if (!isAdmin) {
    return (
      <ModulePage
        title="Gerenciar Onboarding"
        description="Área restrita à administração"
        icon={ClipboardList}
      >
        <p className="text-sm text-muted-foreground">
          Somente a administração pode validar conteúdo e atribuir trilhas.
        </p>
      </ModulePage>
    );
  }

  return (
    <ModulePage
      title="Gerenciar Onboarding"
      description="Conteúdo pendente de validação e trilhas atribuídas por colaborador"
      icon={ClipboardList}
    >
      <Tabs defaultValue="pendentes">
        <TabsList>
          <TabsTrigger value="pendentes">Pendentes de validação ({pendentes.length})</TabsTrigger>
          <TabsTrigger value="trilhas">Trilhas por colaborador</TabsTrigger>
        </TabsList>

        <TabsContent value="pendentes" className="mt-4 space-y-3">
          {pendentes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nada pendente de validação.</p>
          ) : (
            pendentes.map((p, i) => (
              <Card key={i} className="border-amber-500/30">
                <CardContent className="pt-5 flex items-start gap-3">
                  <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{p.tipo}</Badge>
                      <p className="text-sm font-medium">{p.titulo}</p>
                    </div>
                    {p.detalhe && <p className="text-xs text-muted-foreground mt-1">{p.detalhe}</p>}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="trilhas" className="mt-4 space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Atribuir trilha</CardTitle></CardHeader>
            <CardContent className="flex flex-col md:flex-row gap-3 md:items-end">
              <div className="flex-1">
                <Label>Colaborador</Label>
                <Select value={userId} onValueChange={setUserId}>
                  <SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                  <SelectContent>
                    {profiles?.map((p) => (
                      <SelectItem key={p.user_id} value={p.user_id}>
                        {p.full_name || p.user_id.slice(0, 8)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <Label>Trilha</Label>
                <Select value={trilhaId} onValueChange={setTrilhaId}>
                  <SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                  <SelectContent>
                    {trilhas?.filter((t) => !t.nucleo_comum).map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={() => atribuir.mutate()} disabled={!userId || !trilhaId || atribuir.isPending}>
                <UserPlus size={16} className="mr-1" /> Atribuir
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">Atribuições atuais</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {!atribuicoes?.length ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma trilha específica atribuída. Todos já veem o Núcleo Comum.
                </p>
              ) : (
                atribuicoes.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 p-2 border rounded-lg text-sm">
                    <span className="flex-1">{nomeUsuario(a.user_id)}</span>
                    <Badge variant="secondary">{trilhas?.find((t) => t.id === a.trilha_id)?.nome || "—"}</Badge>
                    <Button size="icon" variant="ghost" onClick={() => remover.mutate(a.id)}>
                      <Trash2 size={14} className="text-destructive" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
