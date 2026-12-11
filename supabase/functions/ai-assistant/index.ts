import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Provider routing
function resolveProvider(model: string): { provider: "lovable" | "anthropic" | "openai" | "perplexity" | "manus"; envKey?: string } {
  if (model.startsWith("anthropic/")) return { provider: "anthropic", envKey: "ANTHROPIC_API_KEY" };
  if (model.startsWith("openai-direct/")) return { provider: "openai", envKey: "OPENAI_API_KEY" };
  if (model.startsWith("perplexity/")) return { provider: "perplexity", envKey: "PERPLEXITY_API_KEY" };
  if (model.startsWith("manus/")) return { provider: "manus", envKey: "MANUS_API_KEY" };
  return { provider: "lovable" }; // google/* and openai/* via Lovable AI Gateway
}

const SYSTEM_PROMPT = `Você é o Assistente de IA da intranet de um escritório de advocacia brasileiro especializado em:
- Direitos do Autista (PCD/TEA)
- Direito Previdenciário (INSS)
- Direito Trabalhista
- Direito Bancário

Responda em português brasileiro, com linguagem técnica mas acessível. Cite legislação aplicável (artigos, súmulas, jurisprudência) quando relevante. Use Markdown para estruturar a resposta (cabeçalhos, listas, negrito). Seja objetivo e prático.`;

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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: claims, error: claimsErr } = await (supabase.auth as any).getClaims(authHeader.replace("Bearer ", ""));
    if (claimsErr || !claims?.claims) {
      return new Response(JSON.stringify({ error: "Token inválido" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { messages, model = "google/gemini-2.5-flash", attachments = [] } = body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "messages obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { provider, envKey } = resolveProvider(model);

    // Check secret availability for non-Lovable providers
    if (provider !== "lovable") {
      const apiKey = envKey ? Deno.env.get(envKey) : undefined;
      if (!apiKey) {
        return new Response(
          JSON.stringify({ error: `Provider indisponível. Configure ${envKey} para usar este modelo.` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Append attachment text to last user message
    const finalMessages = [...messages];
    if (attachments.length > 0 && finalMessages.length > 0) {
      const last = finalMessages[finalMessages.length - 1];
      if (last.role === "user") {
        const attachText = attachments
          .map((a: any) => `\n\n[Anexo: ${a.name}]\n${a.content || "(conteúdo não extraído)"}`)
          .join("");
        finalMessages[finalMessages.length - 1] = {
          ...last,
          content: `${last.content}${attachText}`,
        };
      }
    }

    // Lovable AI Gateway path (Google Gemini + OpenAI GPT)
    if (provider === "lovable") {
      const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
      if (!LOVABLE_API_KEY) {
        return new Response(JSON.stringify({ error: "LOVABLE_API_KEY não configurado" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "system", content: SYSTEM_PROMPT }, ...finalMessages],
          stream: true,
        }),
      });

      if (resp.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em alguns minutos." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (resp.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos insuficientes na Lovable AI. Adicione créditos ao workspace." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!resp.ok || !resp.body) {
        const t = await resp.text().catch(() => "");
        console.error("Lovable AI error:", resp.status, t);
        return new Response(JSON.stringify({ error: "Erro no provedor de IA" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(resp.body, {
        headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
      });
    }

    // Anthropic (Claude) path - converts to OpenAI-style SSE
    if (provider === "anthropic") {
      const apiKey = Deno.env.get("ANTHROPIC_API_KEY")!;
      const claudeModel = model.replace("anthropic/", "");
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: claudeModel,
          max_tokens: 4096,
          system: SYSTEM_PROMPT,
          messages: finalMessages.map((m: any) => ({ role: m.role, content: m.content })),
          stream: true,
        }),
      });

      if (!resp.ok || !resp.body) {
        const t = await resp.text().catch(() => "");
        console.error("Anthropic error:", resp.status, t);
        return new Response(JSON.stringify({ error: "Erro no Claude" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Transform Anthropic SSE -> OpenAI-compatible SSE
      const stream = new ReadableStream({
        async start(controller) {
          const reader = resp.body!.getReader();
          const decoder = new TextDecoder();
          const encoder = new TextEncoder();
          let buf = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop() || "";
            for (const line of lines) {
              if (!line.startsWith("data: ")) continue;
              try {
                const evt = JSON.parse(line.slice(6));
                if (evt.type === "content_block_delta" && evt.delta?.text) {
                  const out = { choices: [{ delta: { content: evt.delta.text } }] };
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify(out)}\n\n`));
                }
              } catch { /* ignore */ }
            }
          }
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        },
      });

      return new Response(stream, {
        headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
      });
    }

    // OpenAI direct
    if (provider === "openai") {
      const apiKey = Deno.env.get("OPENAI_API_KEY")!;
      const openaiModel = model.replace("openai-direct/", "");
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: openaiModel,
          messages: [{ role: "system", content: SYSTEM_PROMPT }, ...finalMessages],
          stream: true,
        }),
      });
      if (!resp.ok || !resp.body) {
        return new Response(JSON.stringify({ error: "Erro na OpenAI direta" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(resp.body, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    }

    // Perplexity
    if (provider === "perplexity") {
      const apiKey = Deno.env.get("PERPLEXITY_API_KEY")!;
      const pplxModel = model.replace("perplexity/", "");
      const resp = await fetch("https://api.perplexity.ai/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: pplxModel,
          messages: [{ role: "system", content: SYSTEM_PROMPT }, ...finalMessages],
          stream: true,
        }),
      });
      if (!resp.ok || !resp.body) {
        return new Response(JSON.stringify({ error: "Erro na Perplexity" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(resp.body, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
    }

    return new Response(JSON.stringify({ error: "Provider não implementado" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("ai-assistant error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
