import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// In-memory cooldown (per conversationId)
const respondingConversations = new Map<string, number>();

function removeDuplicateParagraphs(text: string): string {
  const paragraphs = text.split(/\n+/);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of paragraphs) {
    const normalized = p.trim().toLowerCase();
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      unique.push(p.trim());
    }
  }
  return unique.join("\n\n");
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const body = await req.json();
    const { conversationId, messageContent, contactPhone, contactLid, userId, isAudioMessage, audioUrl, zapiMessageId } = body;

    if (!conversationId || !userId) {
      return new Response(JSON.stringify({ error: "conversationId and userId required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Cooldown check (5 seconds)
    const lastResponded = respondingConversations.get(conversationId);
    const now = Date.now();
    if (lastResponded && now - lastResponded < 5000) {
      console.log("Cooldown active for conversation:", conversationId);
      return new Response(JSON.stringify({ ok: true, skipped: "cooldown" }), { headers: corsHeaders });
    }
    respondingConversations.set(conversationId, now);
    setTimeout(() => respondingConversations.delete(conversationId), 10000);

    // Anti-repetition: check if already responded to this message
    if (zapiMessageId) {
      const { data: existingReply } = await supabase
        .from("whatsapp_messages")
        .select("id")
        .eq("conversation_id", conversationId)
        .eq("is_ai_response", true)
        .gte("created_at", new Date(now - 10000).toISOString())
        .maybeSingle();
      if (existingReply) {
        console.log("Already responded recently, skipping");
        return new Response(JSON.stringify({ ok: true, skipped: "already_responded" }), { headers: corsHeaders });
      }
    }

    // Get agent_id from conversation
    const { data: convInfo } = await supabase
      .from("whatsapp_conversations")
      .select("agent_id, ai_disabled")
      .eq("id", conversationId)
      .maybeSingle();
    const agentId = convInfo?.agent_id || null;

    // Check AI config — prefer agent-specific config, fallback to default
    let aiConfigQuery = supabase
      .from("ai_assistant_config")
      .select("*")
      .eq("user_id", userId);

    if (agentId) {
      aiConfigQuery = aiConfigQuery.eq("agent_id", agentId);
    } else {
      aiConfigQuery = aiConfigQuery.is("agent_id", null);
    }

    const { data: aiConfig } = await aiConfigQuery.maybeSingle();

    // If no agent-specific config, fall back to any active config for this user
    let finalAiConfig = aiConfig;
    if (!finalAiConfig) {
      const { data: fallbackConfig } = await supabase
        .from("ai_assistant_config")
        .select("*")
        .eq("user_id", userId)
        .eq("is_active", true)
        .maybeSingle();
      finalAiConfig = fallbackConfig;
    }

    if (!finalAiConfig?.is_active) {
      return new Response(JSON.stringify({ ok: true, skipped: "ai_inactive" }), { headers: corsHeaders });
    }

    // Check conversation ai_disabled (already fetched in convInfo)
    if (convInfo?.ai_disabled) {
      return new Response(JSON.stringify({ ok: true, skipped: "ai_disabled_for_conversation" }), { headers: corsHeaders });
    }

    // Check contact bot_disabled
    if (contactPhone) {
      const { data: contact } = await supabase
        .from("whatsapp_contacts")
        .select("bot_disabled")
        .eq("user_id", userId)
        .eq("phone", contactPhone)
        .maybeSingle();
      if (contact?.bot_disabled) {
        return new Response(JSON.stringify({ ok: true, skipped: "bot_disabled_for_contact" }), { headers: corsHeaders });
      }
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY not configured");
    }

    // Transcribe audio if needed
    let finalMessageContent = messageContent;
    if (isAudioMessage && audioUrl) {
      try {
        const audioRes = await fetch(audioUrl);
        const audioBuffer = await audioRes.arrayBuffer();
        const audioBase64 = btoa(String.fromCharCode(...new Uint8Array(audioBuffer)));

        const transcribeRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: "Transcreva este áudio em português:" },
                  { type: "input_audio", input_audio: { data: audioBase64, format: "ogg" } },
                ],
              },
            ],
            max_tokens: 500,
          }),
        });

        if (transcribeRes.ok) {
          const transcribeData = await transcribeRes.json();
          const transcribed = transcribeData.choices?.[0]?.message?.content;
          if (transcribed) finalMessageContent = `[Áudio transcrito]: ${transcribed}`;
        }
      } catch (e) {
        console.error("Audio transcription error:", e);
      }
    }

    const aiConfig = finalAiConfig!;

    // Fetch training documents (filtered by agentId if set)
    let docsQuery = supabase
      .from("ai_training_documents")
      .select("title, content")
      .eq("user_id", userId)
      .eq("status", "trained")
      .limit(10);
    if (agentId) docsQuery = docsQuery.eq("agent_id", agentId);
    else docsQuery = docsQuery.is("agent_id", null);
    const { data: trainingDocs } = await docsQuery;

    // Fetch intents (filtered by agentId if set)
    let intentsQuery = supabase
      .from("ai_intents")
      .select("intent_name, trigger_phrases, action_type, action_value")
      .eq("user_id", userId)
      .eq("is_active", true);
    if (agentId) intentsQuery = intentsQuery.eq("agent_id", agentId);
    else intentsQuery = intentsQuery.is("agent_id", null);
    const { data: intents } = await intentsQuery;

    // Fetch last 10 messages
    const { data: history } = await supabase
      .from("whatsapp_messages")
      .select("content, is_from_contact, is_ai_response, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(10);

    const historyReversed = (history || []).reverse();

    // Check if AI has already responded in this conversation
    const hasRespondedBefore = historyReversed.some((m: any) => m.is_ai_response);

    // Build system prompt
    const agentName = aiConfig.agent_name || "Assistente";
    const companyName = aiConfig.company_name || "";
    const companyDesc = aiConfig.company_description || "";
    const emojiInstruction = aiConfig.use_emojis ? "Use emojis de forma adequada." : "Não use emojis.";
    const styleInstruction = aiConfig.communication_style === "informal"
      ? "Use linguagem informal e amigável."
      : "Use linguagem formal e profissional.";

    let systemPrompt = `Você é ${agentName}, assistente virtual${companyName ? ` da ${companyName}` : ""}.
${companyDesc ? `Sobre a empresa: ${companyDesc}` : ""}
${aiConfig.behavior_prompt ? `\nInstruções específicas: ${aiConfig.behavior_prompt}` : ""}
${styleInstruction}
${emojiInstruction}
${aiConfig.sign_agent_name ? `Assine suas mensagens como "${agentName}".` : ""}
${hasRespondedBefore ? "\nIMPORTANTE: Esta conversa já está em andamento. NÃO faça saudações iniciais. Responda diretamente à mensagem." : ""}
${aiConfig.restrict_topics ? "Responda apenas sobre tópicos relacionados ao negócio." : ""}
Seja conciso e objetivo. Responda em português.`;

    if (trainingDocs && trainingDocs.length > 0) {
      systemPrompt += "\n\n## BASE DE CONHECIMENTO:\n";
      for (const doc of trainingDocs) {
        systemPrompt += `\n### ${doc.title}\n${doc.content}\n`;
      }
    }

    if (intents && intents.length > 0) {
      systemPrompt += "\n\n## INTENÇÕES CONFIGURADAS:\n";
      for (const intent of intents) {
        systemPrompt += `- ${intent.intent_name}: gatilhos=[${intent.trigger_phrases?.join(", ")}], ação=${intent.action_type}: ${intent.action_value}\n`;
      }
    }

    // Build messages
    const messages: any[] = [{ role: "system", content: systemPrompt }];
    for (const msg of historyReversed.slice(-8)) {
      messages.push({
        role: msg.is_from_contact ? "user" : "assistant",
        content: msg.content,
      });
    }
    messages.push({ role: "user", content: finalMessageContent });

    // Delay before responding
    if ((aiConfig.response_delay_seconds || 0) > 0) {
      await new Promise((r) => setTimeout(r, (aiConfig.response_delay_seconds || 2) * 1000));
    }

    // Call Lovable AI
    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages,
        max_tokens: 450,
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error("AI API error:", aiRes.status, errText);
      throw new Error(`AI API error: ${aiRes.status}`);
    }

    const aiData = await aiRes.json();
    let responseText = aiData.choices?.[0]?.message?.content || "";

    if (!responseText) {
      return new Response(JSON.stringify({ ok: true, skipped: "empty_ai_response" }), { headers: corsHeaders });
    }

    // Remove duplicate paragraphs
    responseText = removeDuplicateParagraphs(responseText);

    // Get conversation details for sending
    const { data: convDetails } = await supabase
      .from("whatsapp_conversations")
      .select("contact_phone, contact_lid")
      .eq("id", conversationId)
      .single();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

    // Split long messages
    const chunks: string[] = [];
    if (aiConfig.split_long_messages && responseText.length > 900) {
      const sentences = responseText.split(/(?<=[.!?])\s+/);
      let current = "";
      for (const sentence of sentences) {
        if ((current + sentence).length > 900 && current) {
          chunks.push(current.trim());
          current = sentence;
        } else {
          current += (current ? " " : "") + sentence;
        }
      }
      if (current) chunks.push(current.trim());
    } else {
      chunks.push(responseText);
    }

    // Send each chunk
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (i > 0) await new Promise((r) => setTimeout(r, 1000));

      // Save to DB first
      await supabase.from("whatsapp_messages").insert({
        conversation_id: conversationId,
        user_id: userId,
        message_type: "text",
        content: chunk,
        is_from_contact: false,
        is_ai_response: true,
        status: "sent",
        channel: "whatsapp",
      });

      // Send via Z-API
      await fetch(`${supabaseUrl}/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}`,
        },
        body: JSON.stringify({
          phone: convDetails?.contact_phone,
          lid: convDetails?.contact_lid,
          content: chunk,
          messageType: "text",
          conversationId,
          userId,
        }),
      });
    }

    // Update conversation last_message_at
    await supabase
      .from("whatsapp_conversations")
      .update({ last_message_at: new Date().toISOString() })
      .eq("id", conversationId);

    return new Response(JSON.stringify({ ok: true, chunks: chunks.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("AI respond error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
