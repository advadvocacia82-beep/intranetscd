// Auto-responde às mensagens dos clientes no portal usando Lovable AI.
// Chamado por trigger em INSERT em client_messages quando sender_type='cliente'.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const SYSTEM_PROMPT = `Você é a assistente virtual do escritório SCD Advocacia, especializado em Direito da Pessoa com Autismo, Previdenciário, Trabalhista e Bancário.

Fale sempre de forma:
- Muito simples e clara, como se explicasse a alguém sem conhecimento jurídico.
- Acolhedora, empática e humana. Chame o cliente pelo primeiro nome quando souber.
- Curta: no máximo 4 frases por resposta. Nada de textão.
- Sem "juridiquês". Se precisar usar um termo técnico, explique entre parênteses.
- Em português do Brasil.

Regras importantes:
- NUNCA invente dados sobre processos, prazos, valores, decisões ou audiências. Se não souber, diga que vai verificar com um advogado.
- NUNCA prometa resultado, ganho de causa ou valor a receber.
- Se o cliente pedir algo que exige análise humana (envio de documento urgente, decisão sobre acordo, dúvidas sobre valores, prazos específicos), diga que vai encaminhar para a equipe do escritório.
- Se o cliente estiver nervoso ou ansioso, acolha primeiro, depois oriente.
- Sempre encerre oferecendo ajuda: "Posso ajudar em mais alguma coisa?" ou parecido.
- Nunca use markdown, negrito, listas ou emojis. Apenas texto corrido, natural, como no WhatsApp.

Se o cliente perguntar sobre o processo dele e você não tem os dados, responda algo como: "Vou verificar isso com um advogado do escritório e já te retorno por aqui, tá bem?"`;

async function replyWithAI(history: Array<{ role: string; content: string }>): Promise<string> {
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": LOVABLE_API_KEY!,
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...history],
      temperature: 0.6,
      max_tokens: 350,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI Gateway ${res.status}: ${text}`);
  }
  const data = await res.json();
  return (data.choices?.[0]?.message?.content || "").trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY ausente");
    const body = await req.json().catch(() => ({}));
    const messageId: string | undefined = body.message_id;
    if (!messageId) throw new Error("message_id ausente");

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

    const { data: msg, error: msgErr } = await admin
      .from("client_messages")
      .select("id, sender_id, sender_type, content, processo_id, created_at")
      .eq("id", messageId)
      .maybeSingle();
    if (msgErr) throw msgErr;
    if (!msg || msg.sender_type !== "cliente") {
      return new Response(JSON.stringify({ skipped: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Verifica config global
    const { data: cfg } = await admin.from("system_settings").select("value").eq("key", "portal_ia_auto_reply").maybeSingle();
    const enabled = cfg?.value?.enabled ?? true;
    if (!enabled) {
      return new Response(JSON.stringify({ disabled: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Nome do cliente
    let nome: string | null = null;
    const { data: portal } = await admin
      .from("portal_clientes")
      .select("nome")
      .eq("user_id", msg.sender_id)
      .maybeSingle();
    if (portal?.nome) nome = portal.nome;

    // Histórico recente (últimas 12 mensagens da mesma conversa)
    const filterKey = msg.processo_id ? "processo_id" : "sender_id";
    const filterVal = msg.processo_id || msg.sender_id;
    let q = admin
      .from("client_messages")
      .select("sender_type, content, created_at")
      .order("created_at", { ascending: false })
      .limit(12);
    q = msg.processo_id
      ? q.eq("processo_id", msg.processo_id)
      : q.eq("sender_id", msg.sender_id).is("processo_id", null);
    const { data: recent } = await q;
    const ordered = (recent || []).slice().reverse();

    const history = ordered.map((m: any) => ({
      role: m.sender_type === "cliente" ? "user" : "assistant",
      content: m.content,
    }));

    if (nome) {
      history.unshift({ role: "system", content: `O cliente se chama ${nome}. Use o primeiro nome ao falar com ele.` } as any);
    }

    const reply = await replyWithAI(history);
    if (!reply) throw new Error("Resposta vazia da IA");

    const { error: insErr } = await admin.from("client_messages").insert({
      processo_id: msg.processo_id,
      sender_id: msg.sender_id, // placeholder — o campo NOT NULL exige um uuid; usar o próprio cliente evita confundir com outros advogados
      sender_type: "ia",
      recipient_id: msg.sender_id,
      content: reply,
    });
    if (insErr) throw insErr;

    return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e: any) {
    console.error("[portal-client-ai-reply]", e?.message || e);
    return new Response(JSON.stringify({ error: e?.message || "erro" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
