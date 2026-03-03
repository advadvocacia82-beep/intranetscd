import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

function isWithinWorkingHours(config: any): boolean {
  if (!config.working_hours_enabled) return true;
  const now = new Date();
  // Convert to BRT (UTC-3) 
  const brt = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  const dayOfWeek = brt.getUTCDay().toString();
  const workingDays = (config.working_days || "1,2,3,4,5").split(",");
  if (!workingDays.includes(dayOfWeek)) return false;

  const hours = brt.getUTCHours();
  const minutes = brt.getUTCMinutes();
  const currentTime = hours * 60 + minutes;

  const [startH, startM] = (config.working_hours_start || "08:00").split(":").map(Number);
  const [endH, endM] = (config.working_hours_end || "18:00").split(":").map(Number);
  const startTime = startH * 60 + startM;
  const endTime = endH * 60 + endM;

  return currentTime >= startTime && currentTime <= endTime;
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

    // Anti-repetition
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

    const { data: aiConfigData } = await aiConfigQuery.maybeSingle();

    let finalAiConfig = aiConfigData;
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

    const activeConfig = finalAiConfig!;

    // Check working hours
    if (!isWithinWorkingHours(activeConfig)) {
      const outMsg = activeConfig.out_of_hours_message;
      if (outMsg) {
        // Send out-of-hours message
        await supabase.from("whatsapp_messages").insert({
          conversation_id: conversationId,
          user_id: userId,
          message_type: "text",
          content: outMsg,
          is_from_contact: false,
          is_ai_response: true,
          status: "sent",
          channel: "whatsapp",
        });
        const { data: convDetails } = await supabase
          .from("whatsapp_conversations")
          .select("contact_phone, contact_lid")
          .eq("id", conversationId)
          .single();
        await fetch(`${Deno.env.get("SUPABASE_URL")!}/functions/v1/zapi-send-message`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}`,
          },
          body: JSON.stringify({
            phone: convDetails?.contact_phone,
            lid: convDetails?.contact_lid,
            content: outMsg,
            messageType: "text",
            conversationId,
            userId,
          }),
        });
      }
      return new Response(JSON.stringify({ ok: true, skipped: "out_of_hours" }), { headers: corsHeaders });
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

    // Fetch training documents
    let docsQuery = supabase
      .from("ai_training_documents")
      .select("title, content")
      .eq("user_id", userId)
      .eq("status", "trained")
      .limit(10);
    if (agentId) docsQuery = docsQuery.eq("agent_id", agentId);
    else docsQuery = docsQuery.is("agent_id", null);
    const { data: trainingDocs } = await docsQuery;

    // Fetch intents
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
    const hasRespondedBefore = historyReversed.some((m: any) => m.is_ai_response);

    // Check if should send initial message
    if (!hasRespondedBefore && activeConfig.initial_message) {
      // Send initial message first
      await supabase.from("whatsapp_messages").insert({
        conversation_id: conversationId,
        user_id: userId,
        message_type: "text",
        content: activeConfig.initial_message,
        is_from_contact: false,
        is_ai_response: true,
        status: "sent",
        channel: "whatsapp",
      });
      const { data: convDetails } = await supabase
        .from("whatsapp_conversations")
        .select("contact_phone, contact_lid")
        .eq("id", conversationId)
        .single();
      await fetch(`${Deno.env.get("SUPABASE_URL")!}/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}`,
        },
        body: JSON.stringify({
          phone: convDetails?.contact_phone,
          lid: convDetails?.contact_lid,
          content: activeConfig.initial_message,
          messageType: "text",
          conversationId,
          userId,
        }),
      });
    }

    // Build system prompt
    const agentName = activeConfig.agent_name || "Assistente";
    const companyName = activeConfig.company_name || "";
    const companyDesc = activeConfig.company_description || "";
    const emojiInstruction = activeConfig.use_emojis ? "Use emojis de forma adequada." : "Não use emojis.";
    const styleInstruction = activeConfig.communication_style === "informal"
      ? "Use linguagem informal e amigável."
      : "Use linguagem formal e profissional.";

    let systemPrompt = `Você é ${agentName}, assistente virtual${companyName ? ` da ${companyName}` : ""}.
${companyDesc ? `Sobre a empresa: ${companyDesc}` : ""}
${activeConfig.behavior_prompt ? `\nInstruções específicas: ${activeConfig.behavior_prompt}` : ""}
${styleInstruction}
${emojiInstruction}
${activeConfig.sign_agent_name ? `Assine suas mensagens como "${agentName}".` : ""}
${hasRespondedBefore ? "\nIMPORTANTE: Esta conversa já está em andamento. NÃO faça saudações iniciais. Responda diretamente à mensagem." : ""}
${activeConfig.restrict_topics ? "Responda apenas sobre tópicos relacionados ao negócio." : ""}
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
    if ((activeConfig.response_delay_seconds || 0) > 0) {
      await new Promise((r) => setTimeout(r, (activeConfig.response_delay_seconds || 2) * 1000));
    }

    // Use model/temperature/tokens from config
    const aiModel = activeConfig.ai_model || "google/gemini-2.5-flash";
    const aiTemperature = activeConfig.temperature != null ? Number(activeConfig.temperature) : 0.7;
    const aiMaxTokens = activeConfig.max_tokens || 450;

    // Call Lovable AI
    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: aiModel,
        messages,
        max_tokens: aiMaxTokens,
        temperature: aiTemperature,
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

    responseText = removeDuplicateParagraphs(responseText);

    // Assistant mode: save as draft, don't send
    const aiMode = activeConfig.mode || "automatic";
    if (aiMode === "assistant") {
      await supabase.from("whatsapp_messages").insert({
        conversation_id: conversationId,
        user_id: userId,
        message_type: "text",
        content: `[Sugestão IA] ${responseText}`,
        is_from_contact: false,
        is_ai_response: true,
        status: "draft",
        channel: "whatsapp",
      });
      await supabase
        .from("whatsapp_conversations")
        .update({ last_message_at: new Date().toISOString() })
        .eq("id", conversationId);
      return new Response(JSON.stringify({ ok: true, mode: "assistant", draft: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Automatic mode: send via Z-API
    const { data: convDetails } = await supabase
      .from("whatsapp_conversations")
      .select("contact_phone, contact_lid")
      .eq("id", conversationId)
      .single();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

    // Split long messages
    const chunks: string[] = [];
    if (activeConfig.split_long_messages && responseText.length > 900) {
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
