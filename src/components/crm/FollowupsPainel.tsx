import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, Check, Loader2, MessageCircle, Mic, RotateCcw, Send, Settings2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useUserRole } from "@/hooks/useUserRole";
import { useSendMessage } from "@/hooks/useWhatsapp";
import { arquivoComoBase64, useRespostasRapidas } from "@/hooks/useRespostasRapidas";
import { preencherVariaveis, tipoDeEnvio } from "@/lib/whatsapp/respostasRapidas";
import { agruparFollowups, diaMais, isoFortaleza, ROTULO_STATUS } from "@/lib/crm/followups";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { FunilAutomacaoConfig } from "./FunilAutomacaoConfig";

export interface FollowupLinha {
  id: string;
  lead_id: string;
  agendado_para: string;
  resposta_id: string | null;
  mensagem: string | null;
  observacao: string | null;
  status: string;
  motivo: string | null;
  origem: string;
  etapa: string | null;
  automatico: boolean;
  concluido_em: string | null;
  crm_leads: { nome: string | null; telefone: string | null; etapa: string | null; whatsapp_conversation_id: string | null } | null;
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function useFollowups() {
  return useQuery({
    queryKey: ["crm-followups"],
    refetchOnMount: "always",
    refetchInterval: 60_000,
    queryFn: async () => {
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      const desde = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const ativos = await fetchAllPaginated((from, to) =>
        (supabase.from("crm_followups" as any) as any)
          .select("*, crm_leads(nome, telefone, etapa, whatsapp_conversation_id)")
          .in("status", ["pendente", "enviando"])
          .order("agendado_para").order("id").range(from, to));
      const recentes = await fetchAllPaginated((from, to) =>
        (supabase.from("crm_followups" as any) as any)
          .select("*, crm_leads(nome, telefone, etapa, whatsapp_conversation_id)")
          .not("status", "in", "(pendente,enviando)")
          .gte("concluido_em", desde)
          .order("concluido_em", { ascending: false }).order("id").range(from, to));
      return [...(ativos as FollowupLinha[]), ...(recentes as FollowupLinha[])];
    },
  });
}

/** Painel de follow-ups do CRM: atrasados, hoje, próximos e concluídos, com envio em 1 clique. */
export function FollowupsPainel({ stageLabels }: { stageLabels: Record<string, string> }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { profile } = useProfile();
  const { isAdmin } = useUserRole();
  const { data = [], isLoading } = useFollowups();
  const { respostas } = useRespostasRapidas("comercial");
  const send = useSendMessage();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [configAberta, setConfigAberta] = useState(false);
  const grupos = useMemo(() => agruparFollowups(data), [data]);
  const respPorId = useMemo(() => new Map(respostas.map((r) => [r.id, r])), [respostas]);

  const atualizar = (id: string, patch: Record<string, unknown>) =>
    (supabase.from("crm_followups" as any) as any).update(patch).eq("id", id);

  const concluir = async (f: FollowupLinha, status: "feito" | "cancelado", motivo?: string) => {
    const { error } = await atualizar(f.id, { status, motivo: motivo ?? null, concluido_em: new Date().toISOString(), concluido_por: user?.id });
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["crm-followups"] });
  };
  const reagendar = async (f: FollowupLinha, dias: number) => {
    const { error } = await atualizar(f.id, { agendado_para: isoFortaleza(diaMais(dias), "09:00"), lembrete_em: null });
    if (error) toast.error(error.message);
    else toast.success(`Reagendado para ${dias === 1 ? "amanhã" : `daqui a ${dias} dias`} às 09:00`);
    qc.invalidateQueries({ queryKey: ["crm-followups"] });
  };

  /** Envio em 1 clique pelo WhatsApp Comercial (a conversa do lead). */
  const enviar = async (f: FollowupLinha) => {
    const lead = f.crm_leads;
    const r = f.resposta_id ? respPorId.get(f.resposta_id) : null;
    if (!r && !f.mensagem?.trim()) return toast.error("Este follow-up não tem mensagem. Abra a conversa e escreva.");
    setOcupado(f.id);
    try {
      // trava: evita dois cliques / duas pessoas enviando o mesmo follow-up
      const { data: trava } = await (supabase.from("crm_followups" as any) as any)
        .update({ status: "enviando" }).eq("id", f.id).eq("status", "pendente").select("id");
      if (!trava?.length) { toast.info("Este follow-up já está sendo enviado."); return; }

      let convId = lead?.whatsapp_conversation_id || null;
      if (!convId && lead?.telefone) {
        const { data: aberta, error } = await supabase.functions.invoke("zapi-contatos", {
          body: { acao: "abrir", sector: "comercial", telefone: lead.telefone, nome: lead.nome },
        });
        if (error || (aberta as any)?.error) throw new Error((aberta as any)?.error || "Não foi possível abrir a conversa do lead");
        convId = (aberta as any).conversation_id;
        await (supabase.from("crm_leads") as any).update({ whatsapp_conversation_id: convId }).eq("id", f.lead_id).is("whatsapp_conversation_id", null);
      }
      if (!convId) throw new Error("Lead sem telefone nem conversa no WhatsApp");
      const { data: conv } = await supabase.from("whatsapp_conversations")
        .select("id, contact_phone, contact_lid, contact_name").eq("id", convId).maybeSingle();
      if (!conv) throw new Error("Conversa do lead não encontrada");

      const vars = { nome: lead?.nome || (conv as any).contact_name, atendente: (profile as any)?.full_name };
      if (r) {
        const tipo = tipoDeEnvio(r);
        const base = { conversationId: conv.id, phone: (conv as any).contact_phone, lid: (conv as any).contact_lid, sector: "comercial" as const };
        if (tipo === "text") {
          await send.mutateAsync({ ...base, content: preencherVariaveis(r.conteudo, vars) } as any);
        } else {
          const { base64 } = await arquivoComoBase64(r.arquivo_path!);
          await send.mutateAsync({
            ...base, content: tipo === "audio" ? "" : preencherVariaveis(r.conteudo || "", vars),
            messageType: tipo, fileBase64: base64, fileName: r.arquivo_nome || undefined,
          } as any);
        }
      } else {
        await send.mutateAsync({
          conversationId: conv.id, phone: (conv as any).contact_phone, lid: (conv as any).contact_lid,
          content: preencherVariaveis(f.mensagem!, vars), sector: "comercial",
        } as any);
      }
      await atualizar(f.id, { status: "enviado", concluido_em: new Date().toISOString(), concluido_por: user?.id, motivo: null });
      toast.success(`Follow-up enviado para ${lead?.nome || "o lead"}`);
    } catch (e: any) {
      await atualizar(f.id, { status: "pendente", motivo: `Falha no envio: ${e?.message || e}`.slice(0, 400) });
      toast.error(e?.message || String(e));
    } finally {
      setOcupado(null);
      qc.invalidateQueries({ queryKey: ["crm-followups"] });
    }
  };

  const Linha = ({ f, ativo }: { f: FollowupLinha; ativo: boolean }) => {
    const r = f.resposta_id ? respPorId.get(f.resposta_id) : null;
    const texto = r ? (r.tipo === "texto" ? r.conteudo : `${r.tipo === "audio" ? "🎤 Áudio" : "📎 Arquivo"}: ${r.arquivo_nome}`) : f.mensagem;
    return (
      <div className="flex flex-wrap items-start gap-3 rounded-lg border bg-card p-3">
        <div className="flex-1 min-w-[220px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-sm">{f.crm_leads?.nome || "Lead"}</span>
            {f.crm_leads?.etapa && <Badge variant="outline" className="text-[10px]">{stageLabels[f.crm_leads.etapa] || f.crm_leads.etapa}</Badge>}
            {f.origem === "funil" && <Badge variant="secondary" className="text-[10px]">automático do funil</Badge>}
            {f.automatico && ativo && <Badge className="text-[10px]">sai sozinho</Badge>}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">
            {fmt(f.agendado_para)} · {f.crm_leads?.telefone || "sem telefone"}
            {r && <> · <span className="font-mono">/{r.codigo}</span></>}
          </div>
          {texto && <p className="text-xs mt-1 line-clamp-2">{texto}</p>}
          {f.observacao && <p className="text-xs mt-1 text-muted-foreground italic">{f.observacao}</p>}
          {f.motivo && <p className={`text-xs mt-1 ${/falh/i.test(f.motivo) ? "text-destructive" : "text-muted-foreground"}`}>{f.motivo}</p>}
        </div>
        {ativo ? (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" className="h-8" onClick={() => enviar(f)} disabled={!!ocupado || (!r && !f.mensagem)}>
              {ocupado === f.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : r?.tipo === "audio" ? <Mic className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
              <span className="ml-1">Enviar</span>
            </Button>
            <Button size="sm" variant="outline" className="h-8" onClick={() => concluir(f, "feito", "Contato feito por outro meio")} title="Já falei com o lead">
              <Check className="h-3.5 w-3.5" /><span className="ml-1">Feito</span>
            </Button>
            <Button size="sm" variant="outline" className="h-8" onClick={() => reagendar(f, 1)} title="Reagendar para amanhã 09:00">
              <RotateCcw className="h-3.5 w-3.5" /><span className="ml-1">Amanhã</span>
            </Button>
            <Button size="sm" variant="ghost" className="h-8" onClick={() => concluir(f, "cancelado")} title="Cancelar">
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <Badge variant={f.status === "enviado" ? "secondary" : "outline"}>{ROTULO_STATUS[f.status] || f.status}</Badge>
        )}
      </div>
    );
  };

  const Secao = ({ titulo, itens, icone, ativo = true }: { titulo: string; itens: FollowupLinha[]; icone: React.ReactNode; ativo?: boolean }) => (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">{icone}{titulo}<Badge variant="outline">{itens.length}</Badge></CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {itens.length === 0 ? <p className="text-xs text-muted-foreground">Nada aqui.</p> : itens.map((f) => <Linha key={f.id} f={f} ativo={ativo} />)}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Lead sem resposta passa sozinho por Follow-up 1 → 2 → 3 → Reativação; se responder, volta para “Em atendimento”.
        </p>
        <div className="flex gap-2">
          <Link to="/comercial/whatsapp"><Button variant="outline" size="sm"><MessageCircle className="h-3.5 w-3.5 mr-1" />WhatsApp</Button></Link>
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={() => setConfigAberta(true)}>
              <Settings2 className="h-3.5 w-3.5 mr-1" />Automação do funil
            </Button>
          )}
        </div>
      </div>
      {isLoading ? (
        <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          <Secao titulo="Atrasados / vencidos" itens={grupos.atrasados} icone={<AlertTriangle className="h-4 w-4 text-destructive" />} />
          <Secao titulo="Mais tarde hoje" itens={grupos.hoje} icone={<CalendarClock className="h-4 w-4 text-primary" />} />
          <Secao titulo="Próximos dias" itens={grupos.proximos} icone={<CalendarClock className="h-4 w-4 text-muted-foreground" />} />
          <Secao titulo="Concluídos (7 dias)" itens={grupos.concluidos} icone={<Check className="h-4 w-4 text-emerald-600" />} ativo={false} />
        </div>
      )}
      {configAberta && <FunilAutomacaoConfig onClose={() => setConfigAberta(false)} stageLabels={stageLabels} />}
    </div>
  );
}
