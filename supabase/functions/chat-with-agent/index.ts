// Edge function: chat-with-agent
// Streams AI responses tied to a specific intranet_agent (Lovable AI Gateway, Anthropic, or Perplexity)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Convert Anthropic SSE stream to OpenAI-compatible SSE stream
function anthropicToOpenAIStream(anthropicBody: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  return new ReadableStream({
    async start(controller) {
      const reader = anthropicBody.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf("\n")) !== -1) {
            let line = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 1);
            if (line.endsWith("\r")) line = line.slice(0, -1);
            if (!line.startsWith("data: ")) continue;
            const json = line.slice(6).trim();
            if (!json) continue;
            try {
              const evt = JSON.parse(json);
              if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta") {
                const chunk = {
                  choices: [{ delta: { content: evt.delta.text } }],
                };
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
              } else if (evt.type === "message_stop") {
                controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
              }
            } catch {
              // ignore parse errors
            }
          }
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }


  // Onda 2 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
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

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { agentId, messages } = await req.json();
    if (!agentId || !Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: "agentId and messages are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: agent, error: agentErr } = await supabase
      .from("intranet_agents")
      .select("*")
      .eq("id", agentId)
      .maybeSingle();

    if (agentErr || !agent) {
      return new Response(JSON.stringify({ error: "Agent not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!agent.is_active) {
      return new Response(JSON.stringify({ error: "Agent is inactive" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const model: string = agent.model || "claude-sonnet-4-20250514";
    const temperature = Number(agent.temperature ?? 0.7);
    console.log("[chat-with-agent] model:", model);

    // ===== Carregar arquivos vinculados ao agente =====
    let systemPrompt: string = agent.system_prompt || "";
    try {
      const { data: docs } = await supabase
        .from("ai_training_documents")
        .select("file_name,title,content,is_primary")
        .eq("agent_id", agentId)
        .eq("status", "ready")
        .order("is_primary", { ascending: false })
        .limit(20);

      if (docs && docs.length > 0) {
        const PER_DOC = 6000;
        const TOTAL = 40000;
        const blocks: string[] = [];
        let used = 0;
        for (const d of docs) {
          const content = (d.content || "").slice(0, PER_DOC);
          if (!content) continue;
          const tag = d.is_primary ? " [MODELO PRINCIPAL]" : "";
          const header = `=== ARQUIVO: ${d.file_name || d.title || "modelo"}${tag} ===\n`;
          const piece = header + content + "\n\n";
          if (used + piece.length > TOTAL) break;
          blocks.push(piece);
          used += piece.length;
        }
        if (blocks.length > 0) {
          const instr = [
            "",
            "INSTRUÇÕES OBRIGATÓRIAS — MODELOS DE REFERÊNCIA:",
            "Antes de gerar qualquer documento ou resposta, leia atentamente os arquivos abaixo, vinculados a este agente.",
            "Mantenha a mesma estrutura, linguagem, formatação, tópicos e padrão jurídico desses modelos.",
            "Use o(s) arquivo(s) marcado(s) como [MODELO PRINCIPAL] como base prioritária.",
            "Só gere o documento depois de absorver o estilo e a estrutura desses modelos.",
            "",
            blocks.join(""),
          ].join("\n");
          systemPrompt = (systemPrompt ? systemPrompt + "\n\n" : "") + instr;
          console.log(`[chat-with-agent] anexados ${blocks.length} arquivos (${used} chars) ao prompt`);
        }
      }
    } catch (e) {
      console.error("[chat-with-agent] erro ao carregar arquivos:", e);
    }

    // Helper: convert OpenAI-style content parts to Anthropic format
    const toAnthropicContent = (content: any) => {
      if (typeof content === "string") return content;
      if (!Array.isArray(content)) return String(content ?? "");
      return content.map((part: any) => {
        if (part.type === "text") return { type: "text", text: part.text };
        if (part.type === "image_url") {
          const url: string = part.image_url?.url ?? "";
          const m = /^data:(.+?);base64,(.*)$/.exec(url);
          if (m) {
            return {
              type: "image",
              source: { type: "base64", media_type: m[1], data: m[2] },
            };
          }
          return { type: "image", source: { type: "url", url } };
        }
        return { type: "text", text: String(part.text ?? "") };
      });
    };

    // For non-multimodal providers (Perplexity), flatten content parts to plain string
    const flattenToString = (content: any) => {
      if (typeof content === "string") return content;
      if (!Array.isArray(content)) return String(content ?? "");
      return content
        .map((p: any) =>
          p.type === "text"
            ? p.text
            : p.type === "image_url"
            ? "[imagem anexada]"
            : ""
        )
        .join("\n");
    };

    // ===== ANTHROPIC =====
    if (model.startsWith("claude-")) {
      const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
      if (!ANTHROPIC_API_KEY) {
        return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY não configurada" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const aiResp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          temperature,
          stream: true,
          system: systemPrompt,
          messages: messages.map((m: any) => ({
            role: m.role,
            content: toAnthropicContent(m.content),
          })),
        }),
      });

      if (!aiResp.ok) {
        const t = await aiResp.text();
        console.error("Anthropic error:", aiResp.status, t);
        return new Response(JSON.stringify({ error: `Erro Anthropic: ${aiResp.status}` }), {
          status: aiResp.status === 429 ? 429 : 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const stream = anthropicToOpenAIStream(aiResp.body!);
      return new Response(stream, {
        headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
      });
    }

    // ===== PERPLEXITY =====
    if (model.startsWith("perplexity/")) {
      const PERPLEXITY_API_KEY = Deno.env.get("PERPLEXITY_API_KEY");
      if (!PERPLEXITY_API_KEY) {
        return new Response(JSON.stringify({ error: "PERPLEXITY_API_KEY não configurada" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let pplxModel = model.replace(/^perplexity\//, "");
      // Normalize legacy model IDs (Perplexity descontinued llama-3.1-sonar-* in 2025)
      if (/^llama-3\.1-sonar-large/.test(pplxModel)) pplxModel = "sonar-pro";
      else if (/^llama-3\.1-sonar-small/.test(pplxModel)) pplxModel = "sonar";
      console.log("[chat-with-agent] perplexity model resolved:", pplxModel);

      const aiResp = await fetch("https://api.perplexity.ai/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${PERPLEXITY_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: pplxModel,
          temperature,
          stream: true,
          max_tokens: 2048,
          messages: [
            { role: "system", content: systemPrompt },
            ...messages.map((m: any) => ({
              role: m.role,
              content: flattenToString(m.content),
            })),
          ],
        }),
      });

      if (!aiResp.ok) {
        const t = await aiResp.text();
        console.error("Perplexity error:", aiResp.status, t);
        return new Response(JSON.stringify({ error: `Erro Perplexity (${aiResp.status}): ${t.slice(0, 200)}` }), {
          status: aiResp.status === 429 ? 429 : 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(aiResp.body, {
        headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
      });
    }

    // ===== LOVABLE AI GATEWAY (Google / OpenAI) =====
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY not configured" }), {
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
        model,
        temperature,
        stream: true,
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
      }),
    });

    if (!aiResp.ok) {
      if (aiResp.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições. Tente em alguns instantes." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResp.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos da IA esgotados. Adicione créditos no workspace." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await aiResp.text();
      console.error("AI gateway error:", aiResp.status, t);
      return new Response(JSON.stringify({ error: "Erro na IA" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(aiResp.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("chat-with-agent error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
