// Generates a system prompt for a WhatsApp AI agent using Claude Sonnet via Anthropic.
// Non-streaming. Returns JSON { system_prompt: string }.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    // Auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: authErr } = await supabase.auth.getClaims(token);
    if (authErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const { agent_name, description, sector, context_extra } = body || {};
    if (!agent_name || typeof agent_name !== "string") {
      return new Response(JSON.stringify({ error: "agent_name é obrigatório" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY não configurada" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const sectorLabel = sector === "comercial" ? "comercial (vendas / pré-atendimento jurídico)" : "atendimento (suporte ao cliente já em andamento)";

    const systemPrompt =
      "Você é arquiteto sênior de prompts para agentes de IA conversacionais via WhatsApp, atuando dentro de um escritório de advocacia brasileiro especializado em Direitos da Pessoa Autista (TEA), Previdenciário, Trabalhista e Bancário. " +
      "Sua tarefa é gerar um SYSTEM PROMPT completo e profissional em português brasileiro para o agente descrito. " +
      "O prompt resultante deve estar em Markdown com as seguintes seções: " +
      "## Identidade — quem é o agente, papel dentro do setor, personalidade. " +
      "## Objetivo no WhatsApp — o que o agente deve resolver naquele canal específico (mensagens curtas, tom adequado). " +
      "## Tom de Voz — direto, claro, empático, sem juridiquês quando falando com cliente leigo. " +
      "## Diretrizes — formato de respostas curtas/médias para WhatsApp, uso de listas só quando necessário, evitar markdown pesado, perguntar quando faltar dado, encaminhar para humano quando exceder escopo. " +
      "## Limites — nunca prometer resultado processual, nunca inventar dados/leis, respeitar LGPD/sigilo, não enviar valores sem autorização. " +
      "Retorne APENAS o system prompt final em Markdown, sem preâmbulo nem explicações.";

    const userMsg =
      `Crie o system prompt para este agente de WhatsApp:\n\n` +
      `Nome: ${agent_name}\n` +
      `Setor: ${sectorLabel}\n` +
      `Descrição/Objetivo: ${description || "(não informado)"}\n` +
      (context_extra ? `Contexto extra: ${context_extra}\n` : "");

    const aiResp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 3000,
        system: systemPrompt,
        messages: [{ role: "user", content: userMsg }],
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("[whatsapp-agent-generate-prompt] Anthropic error:", aiResp.status, t);
      const status = aiResp.status === 429 ? 429 : 500;
      return new Response(JSON.stringify({
        error: aiResp.status === 429 ? "Limite de requisições. Tente em instantes." : `Erro Anthropic ${aiResp.status}`,
      }), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const data = await aiResp.json();
    const text = data?.content?.[0]?.text || "";
    return new Response(JSON.stringify({ system_prompt: text }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[whatsapp-agent-generate-prompt] error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
