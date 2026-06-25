import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface Acao {
  tipo: string;
  mensagem?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const { data: regras, error } = await supabase
      .from("comercial_automacoes")
      .select("*")
      .eq("ativo", true);
    if (error) throw error;

    let executed = 0;
    let actions = 0;

    for (const regra of regras || []) {
      const dias = Number(regra.condicoes?.dias || 7);
      const cutoff = new Date(Date.now() - dias * 86400000).toISOString();
      let alvos: any[] = [];

      if (regra.gatilho === "lead_parado") {
        const { data } = await supabase
          .from("crm_leads")
          .select("id,nome,telefone,status,updated_at")
          .lt("updated_at", cutoff)
          .not("status", "in", "(convertido,perdido)")
          .limit(50);
        alvos = data || [];
      } else if (regra.gatilho === "oportunidade_ganha") {
        const since = regra.ultima_execucao || cutoff;
        const { data } = await supabase
          .from("crm_oportunidades")
          .select("id,nome,cliente_id,updated_at")
          .eq("status", "ganha")
          .gt("updated_at", since)
          .limit(50);
        alvos = data || [];
      } else if (regra.gatilho === "sem_resposta_dias") {
        const { data } = await supabase
          .from("whatsapp_conversations")
          .select("id,contact_phone,contact_name,last_message_at")
          .lt("last_message_at", cutoff)
          .limit(50);
        alvos = data || [];
      }

      for (const alvo of alvos) {
        for (const acao of (regra.acoes as Acao[]) || []) {
          try {
            if (acao.tipo === "enviar_whatsapp_template" && alvo.telefone) {
              await supabase.functions.invoke("whatsapp-send-message", {
                body: { phone: alvo.telefone, message: acao.mensagem },
              });
              actions++;
            } else if (acao.tipo === "notificar_user" && regra.created_by) {
              await supabase.from("notifications").insert({
                user_id: regra.created_by,
                type: "comercial_automacao",
                title: `Automação: ${regra.nome}`,
                body: `Alvo: ${alvo.nome || alvo.contact_name || alvo.id}`,
                link: "/comercial/automacoes",
              });
              actions++;
            }
            await supabase.from("comercial_automacoes_logs").insert({
              automacao_id: regra.id,
              status: "success",
              alvo_tipo: regra.gatilho,
              alvo_id: alvo.id,
              detalhes: { acao: acao.tipo },
            });
          } catch (err: any) {
            await supabase.from("comercial_automacoes_logs").insert({
              automacao_id: regra.id,
              status: "error",
              alvo_id: alvo.id,
              erro: String(err?.message || err),
            });
          }
        }
      }

      await supabase
        .from("comercial_automacoes")
        .update({
          ultima_execucao: new Date().toISOString(),
          total_execucoes: (regra.total_execucoes || 0) + alvos.length,
        })
        .eq("id", regra.id);
      executed++;
    }

    return new Response(JSON.stringify({ executed, actions }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("[comercial-automacoes-run]", e);
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
