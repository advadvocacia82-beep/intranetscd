// Edge function: detectar-ia
// Analisa um texto e devolve probabilidade estimada de conteúdo gerado por IA.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_CHARS = 30000;

function riskLabel(p: number): string {
  if (p <= 30) return "Baixo";
  if (p <= 60) return "Moderado";
  return "Alto";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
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
      { global: { headers: { Authorization: authHeader } } },
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const texto: string = (body.texto ?? "").toString();
    if (!texto.trim()) {
      return new Response(JSON.stringify({ error: "Texto vazio" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const cortado = texto.slice(0, MAX_CHARS);

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY não configurada" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const model = Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-4-6";

    const system =
      "Você é um analista linguístico especializado em identificar textos gerados por modelos de IA em português brasileiro. Analise o texto do usuário e devolva UM ÚNICO objeto JSON válido (sem Markdown, sem comentários, sem cercas de código) exatamente neste formato: {\"probabilidade_ia\": <inteiro 0-100>, \"probabilidade_humana\": <inteiro 0-100>, \"nivel_risco\": \"Baixo|Moderado|Alto\", \"trechos_artificiais\": [\"...\", \"...\"], \"sugestoes\": [\"...\", \"...\"]}. A soma das probabilidades deve ser 100. Liste no máximo 5 trechos e 5 sugestões, cada um com até 240 caracteres. Se o texto for muito curto, informe risco Baixo e listas vazias.";

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1500,
        system,
        messages: [{ role: "user", content: cortado }],
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error("[detectar-ia] Claude error", resp.status, errText);
      return new Response(
        JSON.stringify({ error: "Falha na análise", detail: errText.slice(0, 300) }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const data = await resp.json();
    const raw = (data?.content?.[0]?.text ?? "").trim();
    // extrai JSON
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) {
      return new Response(JSON.stringify({ error: "Resposta inválida", raw }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    let parsed: any;
    try {
      parsed = JSON.parse(match[0]);
    } catch {
      return new Response(JSON.stringify({ error: "JSON inválido", raw }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const pIA = Math.max(0, Math.min(100, Number(parsed.probabilidade_ia) || 0));
    const pHum = Math.max(0, Math.min(100, Number(parsed.probabilidade_humana) || (100 - pIA)));
    const nivel = parsed.nivel_risco || riskLabel(pIA);
    const trechos = Array.isArray(parsed.trechos_artificiais)
      ? parsed.trechos_artificiais.slice(0, 5).map((s: any) => String(s).slice(0, 300))
      : [];
    const sugestoes = Array.isArray(parsed.sugestoes)
      ? parsed.sugestoes.slice(0, 5).map((s: any) => String(s).slice(0, 300))
      : [];

    return new Response(
      JSON.stringify({
        probabilidade_ia: pIA,
        probabilidade_humana: pHum,
        nivel_risco: nivel,
        trechos_artificiais: trechos,
        sugestoes,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("[detectar-ia] fatal", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
