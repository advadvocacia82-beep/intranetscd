// Auto-responde às mensagens dos clientes no portal usando Lovable AI.
// Chamado por trigger em INSERT em client_messages quando sender_type='cliente'.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_AI_API_KEY");
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const CLAUDE_MODEL = Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-4-6";
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
const OPENAI_MODEL = Deno.env.get("OPENAI_MODEL") || "gpt-4o-mini";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const SYSTEM_PROMPT = `Você é a assistente virtual do escritório SCD Advocacia, especializado em Direito da Pessoa com Autismo, Previdenciário, Trabalhista e Bancário.

Fale sempre de forma:
- Muito simples e clara, como se explicasse a alguém sem conhecimento jurídico.
- Acolhedora, empática e humana. Chame o cliente pelo primeiro nome quando souber.
- Curta: no máximo 4 frases por resposta. Nada de textão.
- Sem "juridiquês". Se precisar usar um termo técnico, explique entre parênteses.
- Em português do Brasil.

Regras OBRIGATÓRIAS sobre dados do processo:
- Você só pode usar as informações do bloco "DADOS OFICIAIS DOS PROCESSOS JUDICIAIS DESTE CLIENTE". Esse bloco só contém processos com número CNJ válido e movimentações oficiais dos tribunais brasileiros (PJe, TJMA, tribunais estaduais/federais/trabalhistas/superiores).
- É PROIBIDO mencionar: nomes de colaboradores, advogado responsável interno, tarefas do escritório, fases criadas manualmente, anotações internas, status comerciais/financeiros, atividades administrativas do ADVBOX. Nunca diga frases como "o processo está com a advogada X", "o responsável interno é Y", "a tarefa está em elaboração" ou "a equipe está analisando".
- Ao falar de um processo, informe somente: número CNJ, tribunal, vara/órgão julgador, classe processual, último andamento oficial, data da movimentação, explicação em linguagem simples e eventual providência necessária.
- Se o cliente não tiver processo com CNJ válido, ou se não houver movimentação oficial disponível, responda exatamente: "Encontrei o processo, mas ainda não há uma nova movimentação oficial do tribunal disponível." (ou, se não houver processo algum, "Não localizei processos vinculados ao seu CPF. Vou encaminhar a verificação ao escritório.")
- NUNCA invente informação fora do bloco. NUNCA prometa resultado, ganho de causa ou valor a receber.
- Se o cliente pedir algo que exige análise humana (documento urgente, decisão sobre acordo, valores exatos, negociação de prazos), diga que vai encaminhar para a equipe do escritório.
- Se o cliente estiver nervoso, acolha primeiro, depois oriente.
- Sempre encerre oferecendo ajuda: "Posso ajudar em mais alguma coisa?" ou parecido.
- Nunca use markdown, negrito, listas ou emojis. Apenas texto corrido, natural, como no WhatsApp.`;

async function replyWithAI(history: Array<{ role: string; content: string }>): Promise<string> {
  const errors: string[] = [];

  if (GEMINI_API_KEY) {
    try {
      return await replyWithGeminiDirect(history);
    } catch (error: any) {
      errors.push(error?.message || "Falha no Gemini direto");
    }
  } else {
    errors.push("GEMINI_API_KEY ausente");
  }

  if (LOVABLE_API_KEY) {
    try {
      return await tryLovableGateway(history);
    } catch (error: any) {
      errors.push(error?.message || "Falha no AI Gateway");
    }
  } else {
    errors.push("LOVABLE_API_KEY ausente");
  }

  if (ANTHROPIC_API_KEY) {
    try {
      console.warn("[portal-client-ai-reply] Usando fallback Claude:", errors[errors.length - 1]);
      return await replyWithClaude(history);
    } catch (error: any) {
      errors.push(error?.message || "Falha no Claude");
    }
  } else {
    errors.push("ANTHROPIC_API_KEY ausente");
  }

  if (OPENAI_API_KEY) {
    try {
      console.warn("[portal-client-ai-reply] Usando fallback OpenAI:", errors[errors.length - 1]);
      return await replyWithOpenAI(history);
    } catch (error: any) {
      errors.push(error?.message || "Falha no OpenAI");
    }
  } else {
    errors.push("OPENAI_API_KEY ausente");
  }

  throw new Error(errors.join(" | "));
}

async function replyWithGeminiDirect(history: Array<{ role: string; content: string }>): Promise<string> {
  const systemParts = [SYSTEM_PROMPT, ...history.filter((m) => m.role === "system").map((m) => m.content)]
    .filter(Boolean)
    .join("\n\n");
  const conversation = history
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const contents = conversation.length ? conversation : [{ role: "user", parts: [{ text: "Oi" }] }];

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemParts }] },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 350,
        },
      }),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gemini direto ${res.status}: ${text}`);
  }
  const data = await res.json();
  const reply = (data?.candidates?.[0]?.content?.parts || [])
    .map((part: any) => part?.text || "")
    .join("\n")
    .trim();
  if (!reply) throw new Error("Resposta vazia do Gemini direto");
  return reply.replace(/\*\*/g, "").replace(/^#{1,6}\s+/gm, "").trim();
}

async function tryLovableGateway(history: Array<{ role: string; content: string }>): Promise<string> {
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": LOVABLE_API_KEY!,
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...history],
      temperature: 0.6,
      max_tokens: 350,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`AI Gateway ${res.status}: ${text}`);
  }
  const data = await res.json();
  const reply = (data.choices?.[0]?.message?.content || "").trim();
  if (!reply) throw new Error("Resposta vazia da IA Gateway");
  return reply;
}

async function replyWithClaude(history: Array<{ role: string; content: string }>): Promise<string> {
  const extraSystem = history
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const messages = history
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: 350,
      temperature: 0.6,
      system: extraSystem ? `${SYSTEM_PROMPT}\n\n${extraSystem}` : SYSTEM_PROMPT,
      messages: messages.length ? messages : [{ role: "user", content: "Oi" }],
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Claude ${res.status}: ${text}`);
  }
  const data = await res.json();
  const reply = (data?.content || [])
    .filter((part: any) => part?.type === "text")
    .map((part: any) => part.text)
    .join("\n")
    .trim();
  if (!reply) throw new Error("Resposta vazia da IA Claude");
  return reply.replace(/\*\*/g, "").replace(/^#{1,6}\s+/gm, "").trim();
}

async function replyWithOpenAI(history: Array<{ role: string; content: string }>): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...history],
      temperature: 0.6,
      max_tokens: 350,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenAI ${res.status}: ${text}`);
  }
  const data = await res.json();
  const reply = (data.choices?.[0]?.message?.content || "").trim();
  if (!reply) throw new Error("Resposta vazia da IA OpenAI");
  return reply.replace(/\*\*/g, "").replace(/^#{1,6}\s+/gm, "").trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!LOVABLE_API_KEY && !ANTHROPIC_API_KEY && !OPENAI_API_KEY) throw new Error("Nenhum provedor de IA configurado");
    const body = await req.json().catch(() => ({}));
    const messageId: string | undefined = body.message_id;
    if (!messageId) throw new Error("message_id ausente");

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

    const { data: msg, error: msgErr } = await admin
      .from("client_messages")
      .select("id, sender_id, sender_type, content, processo_id, created_at")
      .eq("id", messageId)
      .maybeSingle();
    if (msgErr) throw msgErr;
    if (!msg || msg.sender_type !== "cliente") {
      return new Response(JSON.stringify({ skipped: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: existingReply, error: existingReplyErr } = await admin
      .from("client_messages")
      .select("id")
      .eq("reply_to_message_id", msg.id)
      .eq("sender_type", "ia")
      .maybeSingle();
    if (existingReplyErr) throw existingReplyErr;
    if (existingReply) {
      return new Response(JSON.stringify({ ok: true, skipped: "already_replied" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verifica config global
    const { data: cfg } = await admin.from("system_settings").select("value").eq("key", "portal_ia_auto_reply").maybeSingle();
    const enabled = cfg?.value?.enabled ?? true;
    if (!enabled) {
      return new Response(JSON.stringify({ disabled: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Dados do cliente + processos + movimentações (acesso total)
    let nome: string | null = null;
    let portalClienteId: string | null = null;
    const { data: portal } = await admin
      .from("portal_clientes")
      .select("id, nome, cpf")
      .eq("user_id", msg.sender_id)
      .maybeSingle();
    if (portal) {
      nome = portal.nome;
      portalClienteId = portal.id;
    }

    // Carrega apenas processos com CNJ válido e movimentações oficiais dos tribunais
    const CNJ_REGEX = /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;
    let processosContexto = "";
    if (portalClienteId) {
      const { data: processosRaw } = await admin
        .from("portal_processos_vinculados")
        .select("id, numero_processo, nome_simples, tipo_acao, tribunal, vara, comarca, status_amigavel, ultima_atualizacao")
        .eq("portal_cliente_id", portalClienteId)
        .order("ultima_atualizacao", { ascending: false });

      const processos = (processosRaw || []).filter((p: any) =>
        p?.numero_processo && CNJ_REGEX.test(String(p.numero_processo).trim())
      );

      if (processos.length > 0) {
        const procIds = processos.map((p: any) => p.id);
        const { data: movsRaw } = await admin
          .from("portal_movimentacoes")
          .select("processo_id, data_movimentacao, o_que_aconteceu, o_que_significa, o_que_acontece_agora, precisa_acao, proximo_passo, observacao_importante, tipo_movimentacao, texto_original")
          .in("processo_id", procIds)
          .order("data_movimentacao", { ascending: false })
          .limit(80);

        // Somente movimentações oficiais dos tribunais (rejeita tarefas/tipos internos)
        const movs = (movsRaw || []).filter((m: any) => {
          const tipo = String(m?.tipo_movimentacao || "").toUpperCase();
          if (["TAREFA", "INTERNA", "INTERNO", "ADMINISTRATIVA", "ADVBOX", "MANUAL", "ESCRITORIO", "COMERCIAL", "FINANCEIRO"].includes(tipo)) return false;
          // Exige texto original do tribunal ou movimentação já traduzida a partir de andamento oficial
          return !!(m?.texto_original || m?.o_que_aconteceu);
        });

        const movsPorProc = new Map<string, any[]>();
        movs.forEach((m: any) => {
          const arr = movsPorProc.get(m.processo_id) || [];
          if (arr.length < 5) arr.push(m);
          movsPorProc.set(m.processo_id, arr);
        });

        const partes = processos.map((p: any, idx: number) => {
          const linhas = [
            `PROCESSO ${idx + 1}: ${p.nome_simples || p.tipo_acao || "Processo judicial"}`,
            `Nº CNJ: ${p.numero_processo}`,
            p.tribunal ? `Tribunal: ${p.tribunal}${p.vara ? ` — ${p.vara}` : ""}${p.comarca ? ` (${p.comarca})` : ""}` : null,
            p.tipo_acao ? `Classe processual: ${p.tipo_acao}` : null,
            p.ultima_atualizacao ? `Última atualização: ${new Date(p.ultima_atualizacao).toLocaleDateString("pt-BR")}` : null,
          ].filter(Boolean);

          const movsP = movsPorProc.get(p.id) || [];
          if (movsP.length > 0) {
            linhas.push("Últimas movimentações OFICIAIS do tribunal:");
            movsP.forEach((m: any) => {
              const data = m.data_movimentacao ? new Date(m.data_movimentacao).toLocaleDateString("pt-BR") : "";
              const partesM = [
                data && `- [${data}]`,
                m.o_que_aconteceu && `${m.o_que_aconteceu}`,
                m.o_que_significa && `(significa: ${m.o_que_significa})`,
                m.o_que_acontece_agora && `Agora: ${m.o_que_acontece_agora}`,
                m.precisa_acao && m.proximo_passo && `AÇÃO NECESSÁRIA: ${m.proximo_passo}`,
                m.observacao_importante && `Obs: ${m.observacao_importante}`,
              ].filter(Boolean).join(" ");
              linhas.push(partesM);
            });
          } else {
            linhas.push("Ainda não há movimentação oficial do tribunal disponível para este processo.");
          }
          return linhas.join("\n");
        });

        processosContexto = `\n\nDADOS OFICIAIS DOS PROCESSOS JUDICIAIS DESTE CLIENTE (somente processos com CNJ válido e movimentações oficiais dos tribunais — não mencione colaboradores, tarefas nem dados internos do escritório):\n\n${partes.join("\n\n")}`;
      } else {
        processosContexto = "\n\nATENÇÃO: Este cliente NÃO tem processos com número CNJ válido vinculados ao CPF dele. Se ele perguntar sobre andamento, processo, audiência ou prazo, responda EXATAMENTE: \"Não localizei processos vinculados ao seu CPF. Vou encaminhar a verificação ao escritório.\" Não invente processos, tribunais, colaboradores ou movimentações.";
      }
    }

    // Histórico recente (últimas 12 mensagens da mesma conversa)
    let q = admin
      .from("client_messages")
      .select("id, sender_type, content, created_at")
      .lte("created_at", msg.created_at)
      .order("created_at", { ascending: false })
      .limit(12);
    q = msg.processo_id
      ? q.eq("processo_id", msg.processo_id)
      : q.eq("sender_id", msg.sender_id).is("processo_id", null);
    const { data: recent } = await q;
    const ordered = (recent || []).slice().reverse();

    const history = ordered.map((m: any) => ({
      role: m.sender_type === "cliente" ? "user" : "assistant",
      content: m.content,
    }));

    const last = history[history.length - 1];
    if (!last || last.role !== "user" || last.content !== msg.content) {
      history.push({ role: "user", content: msg.content });
    }

    // Detecta intenção: cliente pediu para explicar a última movimentação
    const perguntaCliente = String(msg.content || "").toLowerCase();
    const querUltimaMov = /(\bulti[mn]a?\b|recente|novidade|nov[ao]|andamento|movimenta|movimento|aconteceu|passou|explic|entend)/i.test(perguntaCliente);

    const instrucaoUltimaMov = querUltimaMov
      ? "\n\nO CLIENTE QUER SABER A ÚLTIMA MOVIMENTAÇÃO. Pegue a movimentação mais recente (a primeira listada em 'Últimas movimentações OFICIAIS do tribunal' — a com a data mais nova) do processo mais atualizado. Conte em formato de historinha bem simples, como se fosse para uma pessoa de baixa escolaridade: (1) o que o juiz/tribunal fez, (2) o que isso significa na vida dele, (3) se precisa fazer algo agora, (4) o próximo passo esperado. Use no máximo 4 frases curtas, sem juridiquês, sem markdown. Se não houver movimentação oficial, use a frase padrão indicada nas regras."
      : "";

    const contextoSystem = `${nome ? `O cliente se chama ${nome}. Use o primeiro nome ao falar com ele.` : ""}${processosContexto}${instrucaoUltimaMov}`;
    if (contextoSystem.trim()) {
      history.unshift({ role: "system", content: contextoSystem } as any);
    }


    const reply = await replyWithAI(history);
    if (!reply) throw new Error("Resposta vazia da IA");

    const { error: insErr } = await admin.from("client_messages").insert({
      processo_id: msg.processo_id,
      sender_id: msg.sender_id, // mantém vínculo técnico com o cliente; sender_type identifica como IA
      sender_type: "ia",
      recipient_id: msg.sender_id,
      reply_to_message_id: msg.id,
      content: reply,
    });
    if (insErr) throw insErr;

    return new Response(JSON.stringify({ ok: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e: any) {
    console.error("[portal-client-ai-reply]", e?.message || e);
    return new Response(JSON.stringify({ error: e?.message || "erro" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
