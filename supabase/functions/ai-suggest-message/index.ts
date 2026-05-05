import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TONE_INSTRUCTIONS: Record<string, string> = {
  formal: "Use linguagem formal, profissional e cordial, adequada para um escritório de advocacia.",
  casual: "Use linguagem leve, amigável e descontraída, mas sempre profissional.",
  curto: "Seja MUITO breve e objetivo: no máximo 1 ou 2 frases curtas.",
  detalhado: "Seja completo e claro, explicando o necessário em até 4 frases.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    // Auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: userData, error: authErr } = await supabase.auth.getUser(
      authHeader.replace("Bearer ", "")
    );
    if (authErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const context = String(body.context || "").trim();
    const tone = String(body.tone || "casual");
    const history = Array.isArray(body.conversationHistory)
      ? body.conversationHistory.slice(-6).map((m: any) => String(m).slice(0, 300))
      : [];

    if (!context) {
      return new Response(JSON.stringify({ error: "Descreva o que você quer dizer." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const toneInstruction = TONE_INSTRUCTIONS[tone] || TONE_INSTRUCTIONS.casual;

    const systemPrompt = `Você é um assistente que ajuda funcionários de um escritório de advocacia a redigir mensagens curtas e claras para o chat interno da equipe.

Regras:
- Sempre responda em português do Brasil.
- ${toneInstruction}
- Não use saudações genéricas longas (evite "Espero que esteja bem", etc.) a menos que o pedido peça.
- Não invente nomes, datas, números de processo ou fatos que não foram fornecidos.
- Não use emojis, a menos que o pedido peça explicitamente.
- Responda APENAS com o texto da mensagem, sem aspas, sem explicações, sem cabeçalhos.`;

    const userPrompt = [
      history.length > 0
        ? `Contexto da conversa recente (últimas mensagens):\n${history.join("\n")}\n`
        : "",
      `Pedido: ${context}`,
      `\nGere a mensagem agora:`,
    ].filter(Boolean).join("\n");

    const { callAI, aiErrorStatus } = await import("../_shared/ai-client.ts");
    try {
      const result = await callAI({
        system: systemPrompt,
        prompt: userPrompt,
        maxTokens: 500,
        fallbackModel: "google/gemini-2.5-flash",
      });
      const suggestion = result.text.trim().replace(/^["'`]+|["'`]+$/g, "").trim();
      return new Response(JSON.stringify({ suggestion, provider: result.provider }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } catch (err: any) {
      const msg = err?.message || "Erro desconhecido";
      const errorMsg = msg === "RATE_LIMIT" ? "Muitas solicitações. Tente novamente em alguns segundos."
        : msg === "PAYMENT_REQUIRED" ? "Créditos de IA esgotados."
        : "Erro no gateway de IA";
      return new Response(JSON.stringify({ error: errorMsg }), {
        status: aiErrorStatus(msg),
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } catch (e) {
    console.error("ai-suggest-message error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
