// Simulador de agente — executa o prompt do agente com uma mensagem de teste.
// Entrada: { agent_id, user_message, history? }
// Saída: { reply }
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

    const { agent_id, user_message, history } = await req.json().catch(() => ({}));
    if (!agent_id || !user_message) {
      return new Response(JSON.stringify({ error: "agent_id e user_message são obrigatórios" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: agent, error } = await service.from("whatsapp_ai_agents_pack")
      .select("name, system_prompt, modelo, temperatura").eq("id", agent_id).maybeSingle();
    if (error || !agent) {
      return new Response(JSON.stringify({ error: "Agente não encontrado" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY ausente" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const msgs: Array<{ role: "user" | "assistant"; content: string }> = Array.isArray(history) ? history.slice(-10) : [];
    msgs.push({ role: "user", content: String(user_message).slice(0, 4000) });

    const model = (agent.modelo || "").startsWith("claude") ? agent.modelo : "claude-sonnet-4-6";
    const aiResp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        temperature: Number(agent.temperatura) || 0.7,
        system: `${agent.system_prompt}\n\n[MODO SIMULAÇÃO — esta é uma conversa de teste para validar o comportamento do agente. Responda como em produção.]`,
        messages: msgs,
      }),
    });
    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("Anthropic test error", aiResp.status, t);
      return new Response(JSON.stringify({ error: `Anthropic ${aiResp.status}` }), { status: aiResp.status === 429 ? 429 : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const data = await aiResp.json();
    const reply = data?.content?.[0]?.text || "";
    return new Response(JSON.stringify({ reply, agent_name: agent.name }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
