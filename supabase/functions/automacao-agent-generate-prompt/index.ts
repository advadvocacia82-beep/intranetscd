// Gera prompt otimizado para agentes do módulo Automação via Anthropic Claude.
// Entrada: { agent_type, goal, office_context, sector }
// Saída JSON: { system_prompt }
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: claims, error: authErr } = await supabase.auth.getClaims(authHeader.replace("Bearer ", ""));
    if (authErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const body = await req.json().catch(() => ({}));
    const { agent_type, goal, office_context, sector } = body || {};
    if (!agent_type || !goal) {
      return new Response(JSON.stringify({ error: "agent_type e goal são obrigatórios" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY ausente" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const sectorLabel = sector === "atendimento"
      ? "atendimento (suporte ao cliente já em atendimento)"
      : "comercial (pré-atendimento e qualificação de leads)";

    const system = "Você é arquiteto sênior de prompts para agentes de WhatsApp de um escritório de advocacia brasileiro (TEA, Previdenciário, Trabalhista, Bancário). " +
      "Gere um SYSTEM PROMPT em português brasileiro, em Markdown, com seções: ## Identidade, ## Objetivo, ## Tom de Voz, ## Fluxo de Qualificação, ## Direcionamento (quando encaminhar humano), ## Limites. " +
      "Mensagens devem ser adequadas a WhatsApp (curtas, sem markdown pesado). Nunca prometer resultado processual. Respeitar LGPD. Retorne APENAS o prompt final, sem preâmbulo.";

    const user = `Tipo de agente: ${agent_type}\nSetor: ${sectorLabel}\nObjetivo: ${goal}\n${office_context ? `Contexto adicional: ${office_context}` : ""}`;

    const aiResp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-4-6", max_tokens: 3000, system, messages: [{ role: "user", content: user }] }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("Anthropic error", aiResp.status, t);
      return new Response(JSON.stringify({ error: `Anthropic ${aiResp.status}` }), { status: aiResp.status === 429 ? 429 : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const data = await aiResp.json();
    const text = data?.content?.[0]?.text || "";
    return new Response(JSON.stringify({ system_prompt: text }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
