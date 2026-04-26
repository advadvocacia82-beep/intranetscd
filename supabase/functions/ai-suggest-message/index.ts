import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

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
    const { data: claims, error: authErr } = await supabase.auth.getClaims(
      authHeader.replace("Bearer ", "")
    );
    if (authErr || !claims?.claims) {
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

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY não configurada" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (aiResp.status === 429) {
      return new Response(
        JSON.stringify({ error: "Muitas solicitações. Tente novamente em alguns segundos." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (aiResp.status === 402) {
      return new Response(
        JSON.stringify({ error: "Créditos de IA esgotados. Adicione créditos no workspace." }),
        { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("AI error:", aiResp.status, t);
      return new Response(JSON.stringify({ error: "Erro no gateway de IA" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await aiResp.json();
    let suggestion = String(data?.choices?.[0]?.message?.content || "").trim();
    // Remove eventuais aspas envolvendo a resposta
    suggestion = suggestion.replace(/^["'`]+|["'`]+$/g, "").trim();

    return new Response(JSON.stringify({ suggestion }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("ai-suggest-message error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
