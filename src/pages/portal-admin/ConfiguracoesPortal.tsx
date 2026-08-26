import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw, Stethoscope, Sparkles } from "lucide-react";
import ExplicacoesPanel from "./ExplicacoesPanel";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

function maskCPF(v?: string | null) {
  if (!v) return "—";
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length !== 11) return v;
  return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

const MOTIVO_LABEL: Record<string, { label: string; color: string; neutro?: boolean }> = {
  ok: { label: "Vinculado", color: "bg-emerald-600" },
  cpf_invalido: { label: "CPF inválido", color: "bg-red-600" },
  cliente_nao_encontrado_advbox: { label: "Sem cadastro no ADVBox", color: "bg-red-600" },
  sem_processos_no_advbox: { label: "Sem processos no ADVBox", color: "bg-slate-500", neutro: true },
  sem_cnj: { label: "Sem processo com CNJ", color: "bg-slate-500", neutro: true },
  sync_pendente: { label: "Sync pendente", color: "bg-amber-600" },
  duplicado: { label: "CPF duplicado no ADVBox", color: "bg-red-600" },
};


function DiagnosticoTab() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const { data = [], isLoading } = useQuery({
    queryKey: ["portal-diagnostico"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("v_portal_diagnostico" as any)
        .select("*")
        .order("processos_vinculados", { ascending: true });
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const resyncOne = async (id: string) => {
    setBusy(true);
    try {
      const { error } = await supabase.functions.invoke("portal-sync-processos", { body: { portal_cliente_id: id } });
      if (error) throw error;
      toast.success("Sync disparado");
      qc.invalidateQueries({ queryKey: ["portal-diagnostico"] });
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const semVinculo = data.filter((d) => {
    const m = MOTIVO_LABEL[d.motivo_provavel];
    return (d.processos_vinculados ?? 0) === 0 && !m?.neutro && d.motivo_provavel !== 'ok';
  }).length;


  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 items-center">
        <div className="flex-1 min-w-[200px]">
          <p className="text-sm text-muted-foreground">
            {semVinculo > 0 ? (
              <span className="text-destructive font-medium">{semVinculo} cliente(s) sem processo vinculado.</span>
            ) : (
              <span className="text-emerald-600 font-medium">Todos os clientes têm processos vinculados.</span>
            )}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => qc.invalidateQueries({ queryKey: ["portal-diagnostico"] })}>
          <RefreshCw className="w-4 h-4 mr-1" /> Atualizar
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-2">{Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : data.length === 0 ? (
            <p className="text-center text-muted-foreground py-12">Nenhum cliente no Portal ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>CPF</TableHead>
                    <TableHead>Cliente ADVBox</TableHead>
                    <TableHead className="text-center">Processos vinculados</TableHead>
                    <TableHead className="text-center">Processos no ADVBox</TableHead>
                    <TableHead>Motivo provável</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.map((d) => {
                    const motivo = MOTIVO_LABEL[d.motivo_provavel] || { label: d.motivo_provavel, color: "bg-muted" };
                    return (
                      <TableRow key={d.portal_cliente_id}>
                        <TableCell className="font-medium">{d.nome}</TableCell>
                        <TableCell className="font-mono text-xs">{maskCPF(d.cpf)}</TableCell>
                        <TableCell className="text-sm">
                          {d.advbox_client_id ? (
                            <span>{d.advbox_client_name || d.advbox_client_id}</span>
                          ) : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell className="text-center">{d.processos_vinculados ?? 0}</TableCell>
                        <TableCell className="text-center">{d.processos_advbox ?? 0}</TableCell>
                        <TableCell><Badge className={motivo.color}>{motivo.label}</Badge></TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => resyncOne(d.portal_cliente_id)}>
                            <RefreshCw className="w-3 h-3 mr-1" /> Ressincronizar
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function GeralTab() {
  const [busy, setBusy] = useState(false);

  const syncGlobal = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("portal-cron-sync", { body: {} });
      if (error) throw error;
      toast.success(`Sync disparado: ${(data as any)?.processed ?? 0} clientes processados`);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Sincronização</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">A sincronização horária roda automaticamente. Use o botão abaixo para disparar manualmente uma rodada completa (buscar processos ADVBox, detectar novas movimentações e enviar WhatsApp).</p>
          <Button onClick={syncGlobal} disabled={busy}><RefreshCw className={`w-4 h-4 mr-2 ${busy && "animate-spin"}`} /> Rodar sync global agora</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Segurança</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>• Código de verificação: 6 dígitos, validade 10 min, uso único, limite 5 tentativas por código, máx. 3 códigos ativos por 10 min.</p>
          <p>• Sessão do cliente é isolada da intranet; políticas RLS bloqueiam acesso cruzado entre clientes.</p>
          <p>• Documentos ficam em bucket privado; links assinados válidos por 60 s.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Tradução por IA</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>Cada movimentação relevante do ADVBox é reescrita pelo agente <strong>Tradutor Jurídico do Portal do Cliente</strong> em linguagem simples (Lovable AI Gateway · openai/gpt-5.6-sol). O texto original fica salvo para uso interno.</p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ConfiguracoesPortal() {
  return (
    <Tabs defaultValue="geral" className="w-full">
      <TabsList>
        <TabsTrigger value="geral">Geral</TabsTrigger>
        <TabsTrigger value="diagnostico">
          <Stethoscope className="w-4 h-4 mr-1" /> Diagnóstico de vínculos
        </TabsTrigger>
        <TabsTrigger value="explicacoes">
          <Sparkles className="w-4 h-4 mr-1" /> Explicações
        </TabsTrigger>
      </TabsList>
      <TabsContent value="geral" className="mt-4"><GeralTab /></TabsContent>
      <TabsContent value="diagnostico" className="mt-4"><DiagnosticoTab /></TabsContent>
      <TabsContent value="explicacoes" className="mt-4"><ExplicacoesPanel /></TabsContent>
    </Tabs>
  );
}
