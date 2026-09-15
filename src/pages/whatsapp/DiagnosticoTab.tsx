import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Webhook,
  XCircle,
} from "lucide-react";

type Sector = "atendimento" | "comercial";

async function chamar(action: string, extra: Record<string, unknown> = {}, sector: Sector = "atendimento") {
  const { data, error } = await supabase.functions.invoke("zapi-diagnostico", {
    body: { action, sector, ...extra },
  });
  if (error) {
    const detalhe = (error as any)?.context?.text
      ? await (error as any).context.text()
      : error.message;
    throw new Error(detalhe || error.message);
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as any;
}

function Sim({ valor }: { valor: boolean | null | undefined }) {
  if (valor === null || valor === undefined)
    return <Badge variant="outline">desconhecido</Badge>;
  return valor ? (
    <Badge className="bg-emerald-600 hover:bg-emerald-600">
      <CheckCircle2 className="mr-1 h-3 w-3" /> sim
    </Badge>
  ) : (
    <Badge variant="destructive">
      <XCircle className="mr-1 h-3 w-3" /> não
    </Badge>
  );
}

/** Painel administrativo de diagnóstico da integração Z-API. Nunca exibe tokens. */
export default function DiagnosticoTab({ sector = "atendimento" as Sector }) {
  const { isAdmin, loading } = useUserRole();
  const queryClient = useQueryClient();
  const [telefone, setTelefone] = useState("");
  const [mensagem, setMensagem] = useState("Teste de envio da intranet.");
  const [resultadoEnvio, setResultadoEnvio] = useState<any>(null);

  const visao = useQuery({
    queryKey: ["zapi-diagnostico", "overview", sector],
    queryFn: () => chamar("overview", {}, sector),
    enabled: isAdmin,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });

  const logs = useQuery({
    queryKey: ["zapi-diagnostico", "logs", sector],
    queryFn: () => chamar("logs", { limite: 20 }, sector),
    enabled: isAdmin,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });

  const envios = useQuery({
    queryKey: ["zapi-diagnostico", "envio-log", sector],
    queryFn: () => chamar("envio-log", { limite: 15 }, sector),
    enabled: isAdmin,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });

  const saude = useQuery({
    queryKey: ["zapi-diagnostico", "saude", sector],
    queryFn: () => chamar("saude-dados", {}, sector),
    enabled: isAdmin,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });

  const verificar = useMutation({
    mutationFn: () => chamar("verificar-numero", { phone: telefone }, sector),
    onSuccess: (d) =>
      toast({
        title: d.exists === true ? "Número tem WhatsApp" : d.exists === false ? "Número sem WhatsApp" : "Não foi possível confirmar",
      }),
    onError: (e: any) => toast({ title: "Erro na verificação", description: e.message, variant: "destructive" }),
  });

  const enviar = useMutation({
    mutationFn: () => chamar("envio-teste", { phone: telefone, mensagem }, sector),
    onSuccess: (d) => {
      setResultadoEnvio(d);
      toast({
        title: d.enviado ? "Mensagem entregue à Z-API" : "Envio não confirmado",
        description: d.enviado ? `messageId ${d.messageId}` : d.motivo || d.resposta?.erro,
        variant: d.enviado ? undefined : "destructive",
      });
      queryClient.invalidateQueries({ queryKey: ["zapi-diagnostico", "envio-log", sector] });
    },
    onError: (e: any) => {
      setResultadoEnvio({ erro: e.message });
      toast({ title: "Erro no teste de envio", description: e.message, variant: "destructive" });
    },
  });

  const reprocessar = useMutation({
    mutationFn: (logId: string) => chamar("reprocessar", { logId }, sector),
    onSuccess: (d) => toast({ title: `Evento reprocessado (HTTP ${d.http})` }),
    onError: (e: any) => toast({ title: "Falha ao reprocessar", description: e.message, variant: "destructive" }),
  });

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Carregando…</div>;
  if (!isAdmin)
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Esta tela é restrita a administradores.
      </div>
    );

  const v = visao.data;

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Diagnóstico Z-API</h1>
          <p className="text-sm text-muted-foreground">
            Conta do {sector === "comercial" ? "Comercial" : "Escritório"} — sem exibir tokens.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            visao.refetch();
            logs.refetch();
            envios.refetch();
            saude.refetch();
          }}
        >
          <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
        </Button>
      </div>

      {visao.isError && (
        <Card className="border-destructive">
          <CardContent className="flex items-start gap-2 p-4 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-destructive" />
            <span>{(visao.error as any)?.message}</span>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4" /> Instância
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {visao.isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span>Conectada</span>
                  <Sim valor={v?.instancia?.conectado} />
                </div>
                <div className="flex items-center justify-between">
                  <span>Celular conectado</span>
                  <Sim valor={v?.instancia?.celular_conectado} />
                </div>
                <div className="flex items-center justify-between">
                  <span>Nome</span>
                  <span className="text-muted-foreground">{v?.instancia?.nome || "—"}</span>
                </div>
                <div className="rounded-md bg-muted/50 p-2 font-mono text-xs">
                  <div>instância: {v?.identidade?.instance_id_mascarado}</div>
                  <div>token: {v?.identidade?.token_mascarado}</div>
                  <div>client-token: {v?.identidade?.client_token_mascarado}</div>
                </div>
                <div className="space-y-1">
                  {(v?.secrets || []).map((s: any) => (
                    <div key={s.secret} className="flex items-center justify-between">
                      <span className="font-mono text-xs">{s.secret}</span>
                      <Sim valor={s.configurado} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Webhook className="h-4 w-4" /> Webhooks e eventos
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="space-y-1">
              {Object.entries(v?.webhooks || {}).map(([k, val]) => (
                <div key={k} className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs">{k}</span>
                  <Sim valor={Boolean(val)} />
                </div>
              ))}
            </div>
            <div className="rounded-md bg-muted/50 p-2 text-xs">
              <div>Último evento: {v?.eventos?.ultimo_em || "—"}</div>
              <div>Amostra: {v?.eventos?.total_amostra ?? 0} eventos</div>
              <div>Com erro: {v?.eventos?.com_erro ?? 0}</div>
              <div className="mt-1">
                {Object.entries(v?.eventos?.por_tipo || {}).map(([t, n]) => (
                  <Badge key={t} variant="outline" className="mr-1">
                    {t}: {String(n)}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4" /> Saúde dos dados
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            {saude.isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <div>Conversas visíveis: {saude.data?.conversas_visiveis ?? 0}</div>
                <div>Com ID no nome: {saude.data?.conversas_com_lid_no_nome ?? 0}</div>
                <div>Sem nome: {saude.data?.conversas_sem_nome ?? 0}</div>
                <div>Enviadas sem messageId: {saude.data?.mensagens_enviadas_sem_message_id ?? 0}</div>
                <div>Duplicidades detectadas: {saude.data?.duplicidades_detectadas ?? 0}</div>
                <div className="mt-2 space-y-1">
                  {(saude.data?.exemplos_pendentes || []).map((c: any) => (
                    <div key={c.id} className="rounded bg-muted/50 p-1 font-mono text-xs">
                      {c.contact_name || "(sem nome)"} · {c.contact_phone} · lid {c.contact_lid || "—"}
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Send className="h-4 w-4" /> Teste de envio controlado
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Input
              placeholder="Telefone com DDI 55 (ex.: 5598985188867)"
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
              inputMode="numeric"
            />
            <Textarea
              rows={2}
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              placeholder="Texto do teste"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => verificar.mutate()}
                disabled={!telefone || verificar.isPending}
              >
                {verificar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Verificar número
              </Button>
              <Button onClick={() => enviar.mutate()} disabled={!telefone || enviar.isPending}>
                {enviar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Enviar teste
              </Button>
            </div>
            {verificar.data && (
              <div className="rounded bg-muted/50 p-2 text-xs">
                Verificação: {String(verificar.data.exists)} (HTTP {verificar.data.http})
              </div>
            )}
            {resultadoEnvio && (
              <pre className="max-h-52 overflow-auto rounded bg-muted/50 p-2 text-xs">
                {JSON.stringify(resultadoEnvio, null, 2)}
              </pre>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Últimos eventos recebidos</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-xs">
          {(logs.data?.logs || []).map((l: any) => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/40 p-2">
              <span className="font-mono">{l.received_at}</span>
              <span>{l.event_type}</span>
              <Badge variant={l.processing_status === "error" ? "destructive" : "outline"}>
                {l.processing_status || "—"}
              </Badge>
              <span className="text-muted-foreground">{l.processing_ms ?? "—"} ms</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => reprocessar.mutate(l.id)}
                disabled={reprocessar.isPending}
              >
                Reprocessar
              </Button>
            </div>
          ))}
          {!logs.isLoading && !(logs.data?.logs || []).length && (
            <div className="text-muted-foreground">Nenhum evento registrado.</div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Últimos envios</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-xs">
          {(envios.data?.logs || []).map((l: any) => (
            <div key={l.id} className="rounded bg-muted/40 p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono">{l.created_at}</span>
                <span className="font-mono">{l.phone_to}</span>
                <Badge variant={l.error_text ? "destructive" : "outline"}>HTTP {l.status_http}</Badge>
                <span className="text-muted-foreground">{l.latency_ms ?? "—"} ms</span>
              </div>
              {l.error_text && <div className="mt-1 text-destructive">{l.error_text}</div>}
            </div>
          ))}
          {!envios.isLoading && !(envios.data?.logs || []).length && (
            <div className="text-muted-foreground">Nenhum envio registrado.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
