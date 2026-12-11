import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, ClipboardCheck, Loader2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { diaFortaleza, fmtDia } from "../../../supabase/functions/_shared/tarefas-painel-core";
import { chamarAssistente } from "./AssistenteIa";

const CAMPOS_HORA = [
  { c: "hora_plano", r: "Plano do dia" }, { c: "atualizacao_inicio", r: "Atualizações: de" }, { c: "atualizacao_fim", r: "até" },
  { c: "hora_fechamento", r: "Fechamento do dia" }, { c: "hora_semanal", r: "Relatório da semana (sexta)" },
] as const;

/** Configuração do Assistente de Tarefas (IA): agenda, modelo, limite de custo e envio por WhatsApp. */
export function AssistenteIaConfig() {
  const [cfg, setCfg] = useState<any | null>(null);
  const [salvando, setSalvando] = useState(false);
  const hoje = diaFortaleza();

  const { data: cfgDb, error, refetch } = useQuery({
    queryKey: ["tarefas-ia-config"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase.from("tarefas_ia_config" as any) as any).select("*").eq("id", 1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => { if (cfgDb) setCfg(cfgDb); }, [cfgDb]);

  const { data: uso } = useQuery({
    queryKey: ["tarefas-ia-uso", hoje],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data } = await (supabase.from("tarefas_ia_uso" as any) as any)
        .select("tipo, origem, ok, tokens_entrada, tokens_saida, criado_em, erro").eq("dia", hoje).order("criado_em", { ascending: false }).limit(500);
      const linhas = (data || []) as any[];
      return {
        chamadas: linhas.length,
        erros: linhas.filter((l) => !l.ok).length,
        entrada: linhas.reduce((s, l) => s + (l.tokens_entrada || 0), 0),
        saida: linhas.reduce((s, l) => s + (l.tokens_saida || 0), 0),
        ultimoErro: linhas.find((l) => !l.ok)?.erro as string | undefined,
      };
    },
  });

  const set = (patch: Record<string, unknown>) => setCfg((c: any) => ({ ...c, ...patch }));
  const salvar = async () => {
    if (!cfg) return;
    setSalvando(true);
    try {
      const { id: _id, atualizado_em: _a, atualizado_por: _p, ...patch } = cfg;
      patch.modelo = String(patch.modelo || "gpt-4o-mini").trim();
      patch.limite_diario = Math.max(0, Math.min(5000, Number(patch.limite_diario) || 0));
      const { error } = await (supabase.from("tarefas_ia_config" as any) as any).update(patch).eq("id", 1);
      if (error) throw error;
      toast.success("Configuração do assistente salva.");
      refetch();
    } catch (e: any) { toast.error(e?.message || String(e)); }
    finally { setSalvando(false); }
  };

  if (error) {
    return (
      <Card><CardContent className="p-4 text-sm text-destructive">
        Assistente de Tarefas: a migration 20261212090000 ainda não foi aplicada no banco ({String((error as any)?.message || error)}).
      </CardContent></Card>
    );
  }
  if (!cfg) return <Card><CardContent className="p-4 text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Carregando assistente…</CardContent></Card>;

  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base flex items-center gap-2">
          <Bot className="h-4 w-4 text-primary" /> Assistente de Tarefas (IA)
          <Badge variant={cfg.automatico ? "default" : "outline"}>{cfg.automatico ? "Rodando sozinho" : "Só manual"}</Badge>
          <Badge variant={cfg.enviar_whatsapp ? (cfg.modo_teste ? "outline" : "destructive") : "secondary"}>
            WhatsApp: {cfg.enviar_whatsapp ? (cfg.modo_teste ? "ligado em MODO TESTE" : "LIGADO (envia de verdade)") : "desligado"}
          </Badge>
        </CardTitle>
        <Button size="sm" onClick={salvar} disabled={salvando}>
          {salvando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}Salvar
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="flex items-center gap-3">
          <Switch checked={!!cfg.automatico} onCheckedChange={(v) => set({ automatico: v })} />
          <div>
            <p className="font-medium">Gerar sozinho nos dias úteis</p>
            <p className="text-xs text-muted-foreground">Plano do dia, atualizações (só quando algo muda), fechamento e relatório da semana. O resultado fica só na intranet. A IA não altera nada no ADVBox.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {CAMPOS_HORA.map((h) => (
            <div key={h.c}><Label className="text-xs">{h.r}</Label><Input type="time" className="h-9" value={cfg[h.c] || ""} onChange={(e) => set({ [h.c]: e.target.value })} /></div>
          ))}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div><Label className="text-xs">Atualização a cada (horas)</Label><Input type="number" min={1} max={6} className="h-9" value={cfg.atualizacao_intervalo_h ?? 2} onChange={(e) => set({ atualizacao_intervalo_h: Number(e.target.value) })} /></div>
          <div><Label className="text-xs">Modelo (OpenAI)</Label><Input className="h-9" value={cfg.modelo || ""} onChange={(e) => set({ modelo: e.target.value })} placeholder="gpt-4o-mini" /></div>
          <div><Label className="text-xs">Limite de chamadas por dia</Label><Input type="number" min={0} max={5000} className="h-9" value={cfg.limite_diario ?? 0} onChange={(e) => set({ limite_diario: Number(e.target.value) })} /></div>
          <div className="rounded-md border border-border bg-muted/40 p-2 text-xs">
            <p className="font-medium">Uso de hoje ({fmtDia(hoje).slice(0, 5)})</p>
            <p><b>{uso?.chamadas ?? 0}</b> de {cfg.limite_diario} chamadas{uso?.erros ? ` · ${uso.erros} com erro` : ""}</p>
            <p className="text-muted-foreground">{(uso?.entrada ?? 0).toLocaleString("pt-BR")} tokens de entrada · {(uso?.saida ?? 0).toLocaleString("pt-BR")} de saída</p>
          </div>
        </div>
        {uso?.ultimoErro && <p className="text-xs text-destructive break-words">Último erro da IA hoje: {uso.ultimoErro}</p>}

        <div className="rounded-lg border border-border p-3 space-y-3">
          <div className="flex items-center gap-3">
            <Switch checked={!!cfg.enviar_whatsapp} onCheckedChange={(v) => set({ enviar_whatsapp: v })} />
            <div>
              <p className="font-medium">Enviar por WhatsApp</p>
              <p className="text-xs text-muted-foreground">Começa desligado. Cada mensagem pode ser pré-visualizada no card do assistente antes de ligar.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Switch checked={!!cfg.modo_teste} onCheckedChange={(v) => set({ modo_teste: v })} />
            <div>
              <p className="font-medium">Modo teste</p>
              <p className="text-xs text-muted-foreground">Ligado: tudo vai SÓ para o telefone de teste, com o aviso “seria enviado para…”.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><Label className="text-xs">Telefone de teste</Label><Input className="h-9" value={cfg.telefone_teste || ""} onChange={(e) => set({ telefone_teste: e.target.value })} placeholder="(85) 9 9999-9999" /></div>
            <div><Label className="text-xs">WhatsApp da gestão (resumo semanal da equipe)</Label><Input className="h-9" value={cfg.telefone_gestao || ""} onChange={(e) => set({ telefone_gestao: e.target.value })} placeholder="Dra. Sueli — (85) 9 9999-9999" /></div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            {[["enviar_plano", "Plano do dia → colaborador"], ["enviar_fechamento", "Fechamento → colaborador"], ["enviar_semanal", "Relatório da semana → colaborador"], ["enviar_gestao", "Resumo semanal → gestão"]].map(([c, r]) => (
              <label key={c} className="flex items-center gap-2"><Switch checked={!!cfg[c]} onCheckedChange={(v) => set({ [c]: v })} />{r}</label>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** Conferência (somente leitura): os números que devem bater entre Painel, Minhas Tarefas e Agenda. */
export function ConferenciaTarefas() {
  const [r, setR] = useState<any | null>(null);
  const [carregando, setCarregando] = useState(false);
  const conferir = async () => {
    setCarregando(true);
    try { setR(await chamarAssistente({ acao: "conferencia" })); }
    catch (e: any) { toast.error(e?.message || String(e)); }
    finally { setCarregando(false); }
  };
  const igual = (p: any) => ["atrasadas", "hoje", "amanha", "proximos3"].every((k) => p.painel[k] === p.minhas_tarefas[k])
    && ["hoje", "amanha", "proximos3"].every((k) => p.painel[k] === p.agenda[k]);
  const dep = r?.contagem?.depois;
  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base flex items-center gap-2"><ClipboardCheck className="h-4 w-4 text-primary" /> Conferência dos números</CardTitle>
        <Button size="sm" variant="outline" onClick={conferir} disabled={carregando}>
          {carregando ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />}Conferir agora
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!r && <p className="text-xs text-muted-foreground">Mostra a contagem por tipo, o status da coleta, os números de Sueli, Cleciana e Leonardo nas três telas, as concluídas das últimas 4 semanas e os agendamentos. Não envia nada.</p>}
        {r && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-md border border-border p-3">
                <p className="font-semibold mb-1">Contagem por tipo</p>
                <p className="text-xs text-muted-foreground">Antes: {r.contagem.antes.tudo_contado_como_tarefa_pendente ?? "?"} registros contados como “tarefa pendente” ({r.contagem.antes.total_no_cache ?? "?"} no total).</p>
                <table className="mt-2 w-full text-xs">
                  <thead><tr className="text-muted-foreground"><th className="text-left font-medium">Depois</th><th className="text-right font-medium">Pendentes</th><th className="text-right font-medium">Concluídas</th></tr></thead>
                  <tbody>
                    {[["tarefa", "Tarefas reais"], ["comentario", "Comentários/menções"], ["alerta", "Alertas de tarefa excluída"]].map(([k, n]) => (
                      <tr key={k}><td>{n}</td><td className="text-right tabular-nums">{dep?.[k]?.pendentes ?? "—"}</td><td className="text-right tabular-nums">{dep?.[k]?.concluidas ?? "—"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="rounded-md border border-border p-3 text-xs space-y-1">
                <p className="font-semibold text-sm">Coleta e avisos</p>
                <p>Última coleta: <b>{r.coleta?.status === "success" ? "Completa" : r.coleta?.status === "partial" ? "Parcial" : r.coleta?.status ?? "sem registro"}</b> · {r.coleta?.payload?.received ?? r.coleta?.records_synced ?? 0} registros{r.coleta?.payload?.total_anunciado ? ` (o ADVBox anuncia ${r.coleta.payload.total_anunciado})` : ""}</p>
                {r.coleta?.error_message && <p className="text-destructive break-words">{r.coleta.error_message}</p>}
                <p>Avisos por WhatsApp: ativo = <b>{String(r.avisos_config?.ativo)}</b> · modo_teste = <b>{String(r.avisos_config?.modo_teste)}</b></p>
                <p>IA: automático = <b>{String(r.ia_config.automatico)}</b> · WhatsApp = <b>{String(r.ia_config.enviar_whatsapp)}</b> · modo_teste = <b>{String(r.ia_config.modo_teste)}</b> · {r.uso_ia_hoje}/{r.ia_config.limite_diario} chamadas hoje</p>
                <p>Agendamentos: {Array.isArray(r.agendamentos) ? (r.agendamentos.length ? r.agendamentos.map((j: any) => `${j.jobname} (${j.schedule}${j.active ? "" : ", inativo"})`).join(" · ") : <b className="text-destructive">nenhum criado</b>) : <span className="text-destructive">{r.agendamentos?.erro}</span>}</p>
              </div>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="font-semibold mb-1">Mesmos números nas três telas <span className="text-xs font-normal text-muted-foreground">(próximos 3 dias = {fmtDia(r.proximos3_intervalo.de).slice(0, 5)} a {fmtDia(r.proximos3_intervalo.ate).slice(0, 5)})</span></p>
              <table className="w-full text-xs">
                <thead><tr className="text-muted-foreground"><th className="text-left font-medium">Colaborador</th><th className="text-left font-medium">Tela</th><th className="text-right font-medium">Atrasadas</th><th className="text-right font-medium">Hoje</th><th className="text-right font-medium">Amanhã</th><th className="text-right font-medium">Próx. 3 dias</th><th className="text-right font-medium">Confere?</th></tr></thead>
                <tbody>
                  {(r.por_pessoa || []).flatMap((p: any) => [["Painel", p.painel], ["Minhas Tarefas", p.minhas_tarefas], ["Agenda", p.agenda]].map(([tela, n]: any, i: number) => (
                    <tr key={p.nome + tela} className={i === 0 ? "border-t border-border" : ""}>
                      <td className="font-medium">{i === 0 ? p.nome : ""}</td><td>{tela}</td>
                      <td className="text-right tabular-nums">{n.atrasadas ?? "—"}</td><td className="text-right tabular-nums">{n.hoje}</td>
                      <td className="text-right tabular-nums">{n.amanha}</td><td className="text-right tabular-nums">{n.proximos3}</td>
                      <td className="text-right">{i === 0 ? (igual(p) ? "✅" : "❌") : ""}</td>
                    </tr>
                  )))}
                </tbody>
              </table>
              {(r.por_pessoa || []).length === 0 && <p className="text-xs text-muted-foreground">Nenhum dos colaboradores (Sueli, Cleciana, Leonardo) foi encontrado entre os ativos.</p>}
              <p className="mt-1 text-[11px] text-muted-foreground">A Agenda não tem coluna de atrasadas (mostra por dia da semana).</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="font-semibold mb-1">Concluídas nas últimas 4 semanas (tarefas reais)</p>
              <ul className="text-xs space-y-0.5">
                {(r.concluidas_4_semanas || []).map((s: any) => <li key={s.semana}>{s.semana}: <b>{s.concluidas}</b> ({s.com_data_do_advbox} com a data informada pelo ADVBox)</li>)}
              </ul>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
