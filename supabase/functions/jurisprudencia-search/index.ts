import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

async function fetchWithRetry(url: string, options: RequestInit, retries = 1): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url, options);
      if (resp.ok || attempt === retries) return resp;
      console.warn(`API attempt ${attempt + 1} failed with status ${resp.status}, retrying...`);
    } catch (err) {
      if (attempt === retries) throw err;
      console.warn(`API attempt ${attempt + 1} threw error, retrying...`, err);
    }
  }
  throw new Error("Unexpected retry flow");
}

async function fallbackToAI(filters: string): Promise<string> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY não configurada");

  const systemPrompt = `Você é um pesquisador jurídico avançado. Com base na consulta fornecida:
1. Apresente jurisprudências relevantes organizadas por relevância
2. Inclua tribunal, número do processo, relator, data e ementa
3. Para cada resultado, forneça um resumo da decisão
4. Identifique a **tendência jurisprudencial** (ex: "80% das decisões similares foram favoráveis ao autor")
5. Sugira **jurisprudência relacionada** que pode ser útil
6. Apresente uma **análise de tendências** com dados quantitativos quando possível
7. Destaque argumentos-chave de cada decisão

Formate em markdown com seções claras. Use tabelas quando apropriado. Responda em português brasileiro.`;

  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: filters },
      ],
      stream: false,
    }),
  });

  if (!response.ok) {
    if (response.status === 429) throw new Error("RATE_LIMIT");
    if (response.status === 402) throw new Error("CREDITS_EXHAUSTED");
    throw new Error("Erro no fallback de IA");
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || "";
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const { query, tribunal, tipoProcesso, relator, periodoInicio, periodoFim, assunto, excluirTermos } = await req.json();

    if (!query || !query.trim()) {
      return new Response(
        JSON.stringify({ error: "Termo de pesquisa é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const JURISPRUDENCIA_API_URL = Deno.env.get("JURISPRUDENCIA_API_URL");
    const JURISPRUDENCIA_API_KEY = Deno.env.get("JURISPRUDENCIA_API_KEY");

    // Build filter text for AI fallback
    const filterParts = [
      `Pesquise jurisprudência sobre: "${query}"`,
      tribunal && tribunal !== "todos" ? `Tribunal: ${tribunal}` : null,
      tipoProcesso && tipoProcesso !== "todos" ? `Tipo de Processo: ${tipoProcesso}` : null,
      relator ? `Relator: ${relator}` : null,
      periodoInicio ? `Período Inicial: ${periodoInicio}` : null,
      periodoFim ? `Período Final: ${periodoFim}` : null,
      assunto ? `Assunto/Tags: ${assunto}` : null,
      excluirTermos ? `Excluir termos: ${excluirTermos}` : null,
      "\nApresente os resultados mais relevantes com análise de tendências.",
    ].filter(Boolean).join("\n");

    // Try external API if configured
    if (JURISPRUDENCIA_API_URL && JURISPRUDENCIA_API_KEY) {
      try {
        const apiResponse = await fetchWithRetry(JURISPRUDENCIA_API_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${JURISPRUDENCIA_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            query,
            tribunal: tribunal !== "todos" ? tribunal : undefined,
            tipoProcesso: tipoProcesso !== "todos" ? tipoProcesso : undefined,
            relator: relator || undefined,
            periodoInicio: periodoInicio || undefined,
            periodoFim: periodoFim || undefined,
            assunto: assunto || undefined,
            excluirTermos: excluirTermos || undefined,
          }),
        });

        if (apiResponse.ok) {
          const apiData = await apiResponse.json();

          // If API returns results, return them
          if (apiData && (apiData.result || apiData.results || apiData.data)) {
            const result = apiData.result || apiData.results || apiData.data;
            const resultText = typeof result === "string" ? result : JSON.stringify(result, null, 2);

            return new Response(
              JSON.stringify({ result: resultText, source: "api" }),
              { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }

          // Empty results from API - fallback to AI
          console.log("API returned empty results, falling back to AI");
        } else {
          console.warn("External API failed with status", apiResponse.status, "- falling back to AI");
          await apiResponse.text(); // consume body
        }
      } catch (apiErr) {
        console.warn("External API error, falling back to AI:", apiErr);
      }
    } else {
      console.log("No external API configured, using AI directly");
    }

    // Fallback: use Lovable AI
    const aiResult = await fallbackToAI(filterParts);

    if (!aiResult) {
      return new Response(
        JSON.stringify({ result: "", source: "ai", empty: true }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ result: aiResult, source: "ai" }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("jurisprudencia-search error:", e);

    if (e instanceof Error) {
      if (e.message === "RATE_LIMIT") {
        return new Response(
          JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em alguns minutos." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (e.message === "CREDITS_EXHAUSTED") {
        return new Response(
          JSON.stringify({ error: "Créditos insuficientes. Adicione créditos ao workspace." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido na pesquisa" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
