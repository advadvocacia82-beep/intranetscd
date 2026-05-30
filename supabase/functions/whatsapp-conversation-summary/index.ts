// Edge function: whatsapp-conversation-summary
// Generates an AI summary for a WhatsApp conversation, with caching.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const ANTHROPIC_MODEL = "claude-sonnet-4-5-20250929";
const SYSTEM_PROMPT =
  "Voce e um assistente que resume conversas de WhatsApp de um escritorio de advocacia (ScD Advocacia). Gere um resumo objetivo em portugues, 3-5 paragrafos, foco em: 1) demandas/duvidas do cliente, 2) decisoes tomadas, 3) pendencias e proximos passos, 4) sinais de urgencia ou risco. Nao invente informacao.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json(401, { error: "Unauthorized" });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabaseAuth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: claimsErr } = await supabaseAuth.auth.getClaims(token);
    if (claimsErr || !claims?.claims) {
      return json(401, { error: "Unauthorized" });
    }
    const userId = claims.claims.sub as string;

    let body: any;
    try {
      body = await req.json();
    } catch {
      return json(400, { error: "Invalid JSON body" });
    }
    const conversationId: string | undefined = body?.conversation_id;
    const force: boolean = Boolean(body?.force);
    if (!conversationId || typeof conversationId !== "string") {
      return json(400, { error: "conversation_id required" });
    }

    // RLS-applied lookup using auth client
    const { data: conv, error: convErr } = await supabaseAuth
      .from("whatsapp_conversations")
      .select("id, contact_name, contact_phone")
      .eq("id", conversationId)
      .maybeSingle();
    if (convErr) {
      console.error("[summary] conv lookup error", convErr);
      return json(500, { error: "Erro ao buscar conversa" });
    }
    if (!conv) return json(404, { error: "Conversa nao encontrada" });

    // Fetch last 50 messages
    const { data: lastMsgs, error: msgsErr } = await supabaseAuth
      .from("whatsapp_messages")
      .select("content, is_from_contact, created_at, message_type")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (msgsErr) {
      console.error("[summary] msgs error", msgsErr);
      return json(500, { error: "Erro ao buscar mensagens" });
    }
    const messages = (lastMsgs ?? []).slice().reverse();
    const messageCount = messages.length;

    // Service-role client for cache read/write (table writes managed server-side)
    const supabaseSrv = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: cached } = await supabaseSrv
      .from("whatsapp_conversation_summaries")
      .select("*")
      .eq("conversation_id", conversationId)
      .maybeSingle();

    if (
      !force &&
      cached &&
      Number(cached.message_count_at_generation) === messageCount
    ) {
      return json(200, {
        summary: cached.summary,
        cached: true,
        generated_at: cached.updated_at ?? cached.created_at,
        message_count: messageCount,
      });
    }

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return json(503, {
        error:
          "Anthropic API key nao configurada. Cadastre ANTHROPIC_API_KEY ou LOVABLE_API_KEY nos secrets",
      });
    }

    if (messageCount === 0) {
      return json(400, { error: "Conversa sem mensagens para resumir" });
    }

    const formatted = messages
      .map((m: any) => {
        const role = m.is_from_contact ? "Cliente" : "Atendente";
        const content =
          m.content && String(m.content).trim().length > 0
            ? String(m.content).trim()
            : `[${m.message_type || "midia"}]`;
        return `${role}: ${content}`;
      })
      .join("\n");

    const userContent = `Conversa com ${conv.contact_name || conv.contact_phone} (${messageCount} mensagens):\n\n${formatted}`;

    const aResp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userContent }],
      }),
    });

    if (!aResp.ok) {
      const errText = await aResp.text();
      console.error(`[summary] Anthropic ${aResp.status}:`, errText);
      if (aResp.status === 429) {
        return json(429, {
          error: "Limite da Anthropic atingido. Tente novamente em alguns minutos.",
        });
      }
      if (aResp.status === 401 || aResp.status === 403) {
        return json(503, { error: "Chave Anthropic invalida ou sem permissao." });
      }
      return json(500, { error: `Erro na Anthropic (${aResp.status})` });
    }

    const aData = await aResp.json();
    const summary: string = aData?.content?.[0]?.text;
    if (!summary) {
      console.error("[summary] empty response", aData);
      return json(500, { error: "Resposta vazia da IA" });
    }
    const tokenIn = aData?.usage?.input_tokens ?? null;
    const tokenOut = aData?.usage?.output_tokens ?? null;

    const { error: upsertErr } = await supabaseSrv
      .from("whatsapp_conversation_summaries")
      .upsert(
        {
          conversation_id: conversationId,
          summary,
          message_count_at_generation: messageCount,
          model_used: ANTHROPIC_MODEL,
          token_count_input: tokenIn,
          token_count_output: tokenOut,
          generated_by: userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "conversation_id" },
      );
    if (upsertErr) {
      console.error("[summary] upsert error", upsertErr);
    }

    return json(200, {
      summary,
      cached: false,
      generated_at: new Date().toISOString(),
      message_count: messageCount,
      token_count_input: tokenIn,
      token_count_output: tokenOut,
    });
  } catch (e: any) {
    console.error("[summary] fatal", e);
    return json(500, { error: e?.message || "Erro interno" });
  }
});
