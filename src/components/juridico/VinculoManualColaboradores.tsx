import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ColaboradorAdvbox } from "@/hooks/useColaboradoresAdvbox";

const SEM = "__sem__";

/** Admin: vincula manualmente um colaborador do ADVBOX a um usuário aprovado da Intranet. */
export default function VinculoManualColaboradores({ colaboradores }: { colaboradores: ColaboradorAdvbox[] }) {
  const qc = useQueryClient();
  const [salvando, setSalvando] = useState<string | null>(null);
  const { data: perfis = [] } = useQuery({
    queryKey: ["perfis-aprovados-vinculo"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_all_profiles");
      if (error) throw error;
      return ((data || []) as any[]).filter((p) => p.approved && p.full_name)
        .sort((a, b) => String(a.full_name).localeCompare(String(b.full_name), "pt-BR"));
    },
    staleTime: 5 * 60_000,
  });
  const nomePerfil = useMemo(() => new Map(perfis.map((p: any) => [p.user_id, p.full_name as string])), [perfis]);
  const lista = useMemo(() => colaboradores
    .filter((c) => c.ativo && c.advbox_ativo && c.nome && !/SUPORTE/i.test(c.nome))
    .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR")), [colaboradores]);

  const salvar = async (c: ColaboradorAdvbox, userId: string) => {
    const novo = userId === SEM ? null : userId;
    if (novo && colaboradores.some((o) => o.id !== c.id && o.intranet_user_id === novo)) {
      toast.error("Esse usuário da Intranet já está vinculado a outro colaborador do ADVBOX.");
      return;
    }
    setSalvando(c.id);
    const { error } = await supabase.from("colaboradores_advbox").update({
      intranet_user_id: novo, intranet_ativo: !!novo,
      vinculo_origem: novo ? "manual" : null, advbox_vinculo_origem: novo ? "manual" : null,
      vinculo_confirmado: !!novo,
    }).eq("id", c.id);
    setSalvando(null);
    if (error) { toast.error(`Não foi possível salvar: ${error.message}`); return; }
    toast.success(novo ? `${c.nome} vinculado a ${nomePerfil.get(novo) ?? "usuário"}` : `Vínculo de ${c.nome} removido`);
    qc.invalidateQueries({ queryKey: ["colaboradores-advbox"] });
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div>
          <p className="font-semibold text-foreground flex items-center gap-2"><Link2 className="h-4 w-4 text-primary" />Vínculo manual Intranet ↔ ADVBOX</p>
          <p className="text-xs text-muted-foreground mt-0.5">Use quando a sincronização não encontrar o usuário certo. O vínculo manual é mantido nas próximas sincronizações.</p>
        </div>
        <div className="divide-y divide-border rounded-lg border border-border">
          {lista.map((c) => (
            <div key={c.id} className="flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{c.nome}</p>
                <p className="text-[11px] text-muted-foreground">ADVBOX ID {c.advbox_user_id}
                  {c.vinculo_origem === "manual" && <Badge variant="outline" className="ml-2 text-[10px]">Manual</Badge>}
                  {!c.intranet_user_id && <Badge variant="destructive" className="ml-2 text-[10px]">Sem vínculo</Badge>}
                </p>
              </div>
              <div className="flex items-center gap-2 sm:w-[300px]">
                <Select value={c.intranet_user_id || SEM} onValueChange={(v) => salvar(c, v)} disabled={salvando === c.id}>
                  <SelectTrigger className="h-9 text-sm" aria-label={`Usuário da Intranet para ${c.nome}`}><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value={SEM}>— Sem vínculo —</SelectItem>
                    {c.intranet_user_id && !nomePerfil.has(c.intranet_user_id) && (
                      <SelectItem value={c.intranet_user_id}>Usuário atual (não aprovado ou inativo)</SelectItem>
                    )}
                    {perfis.map((p: any) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}
                  </SelectContent>
                </Select>
                {salvando === c.id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
