import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const systemPrompts: Record<string, string> = {
  chat: `Você é um assistente jurídico virtual da ScD Advocacia, especializado em Direito dos Autistas e Direito da Pessoa com Deficiência. Seja cordial, profissional e objetivo. Ajude com triagem inicial, agendamento e informações preliminares. Responda sempre em português brasileiro. Se não souber a resposta, oriente o usuário a buscar atendimento direto com um advogado.`,

  summarize: `Você é um especialista em sumarização jurídica. Com base no texto fornecido (andamentos processuais, decisões, despachos ou documentos jurídicos), gere um resumo conciso e estruturado contendo:
1. **Resumo Executivo**: Síntese em 2-3 parágrafos do conteúdo principal
2. **Pontos-Chave**: Lista dos pontos mais relevantes identificados
3. **Decisões e Despachos**: Resumo das decisões judiciais encontradas (se houver)
4. **Prazos Importantes**: Prazos mencionados no texto (se houver)
5. **Próximos Passos**: Ações recomendadas com base no conteúdo

Use linguagem clara e objetiva. Formate em markdown com seções bem definidas. Use ⚠️ para alertas importantes e 📌 para prazos. Responda em português brasileiro.`,

  "analyze-contract": `Você é um especialista em análise contratual. Analise o contrato fornecido e identifique:
1. **Cláusulas abusivas** ou potencialmente prejudiciais
2. **Pontos críticos** que requerem atenção
3. **Riscos jurídicos** identificados
4. **Sugestões de melhoria** para cada ponto encontrado
5. **Resumo executivo** do contrato

Formate sua resposta em markdown com seções claras. Use ⚠️ para alertas, ✅ para pontos positivos e ❌ para problemas graves. Responda em português brasileiro.`,

  "research-jurisprudence": `Você é um pesquisador jurídico especializado em jurisprudência brasileira. Com base na consulta fornecida:
1. Apresente jurisprudências relevantes organizadas por relevância
2. Inclua tribunal, número do processo, data e ementa resumida
3. Destaque os argumentos-chave de cada decisão
4. Identifique tendências jurisprudenciais
5. Sugira estratégias processuais baseadas nos precedentes

Formate em markdown com seções claras. Responda em português brasileiro.`,

  "draft-opinion": `Você é um parecerista jurídico experiente. Com base nas informações fornecidas, elabore um parecer jurídico completo contendo:
1. **Ementa**
2. **Relatório** dos fatos
3. **Fundamentação jurídica** com base legal e doutrinária
4. **Análise** do caso concreto
5. **Conclusão** com recomendações

Use linguagem formal jurídica. Cite artigos de lei, súmulas e doutrinas relevantes. Formate em markdown. Responda em português brasileiro.`,

  "review-document": `Você é um revisor jurídico especializado. Analise a peça jurídica fornecida e:
1. **Erros gramaticais e ortográficos**: liste cada um com a correção sugerida
2. **Inconsistências lógicas**: aponte contradições ou argumentos fracos
3. **Clareza e coesão**: avalie a estrutura argumentativa
4. **Adequação técnica**: verifique termos jurídicos e citações
5. **Sugestões de melhoria**: proponha reformulações específicas

Use markdown com destaque colorido. Responda em português brasileiro.`,

  "generate-document": `Você é um especialista em redação de peças jurídicas. Com base nas informações fornecidas (tipo de peça, partes, fatos, fundamentos e pedidos), elabore a peça jurídica completa, seguindo:
1. A estrutura formal adequada ao tipo de peça
2. Linguagem jurídica técnica e precisa
3. Fundamentação legal com artigos de lei
4. Formatação profissional em markdown
5. Pedidos claros e objetivos

Inclua cabeçalho, qualificação das partes, fatos, fundamentos, pedidos e fechamento. Responda em português brasileiro.`,
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { type, messages, content } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const systemPrompt = systemPrompts[type] || systemPrompts.chat;

    // Build messages array
    const aiMessages = [
      { role: "system", content: systemPrompt },
    ];

    if (messages && Array.isArray(messages)) {
      aiMessages.push(...messages);
    } else if (content) {
      aiMessages.push({ role: "user", content });
    }

    const isStreaming = type === "chat";

    const response = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: aiMessages,
          stream: isStreaming,
        }),
      }
    );

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em alguns minutos." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Créditos insuficientes. Adicione créditos ao seu workspace." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      return new Response(
        JSON.stringify({ error: "Erro no gateway de IA" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (isStreaming) {
      return new Response(response.body, {
        headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
      });
    }

    const data = await response.json();
    const result = data.choices?.[0]?.message?.content || "";

    return new Response(
      JSON.stringify({ result }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("ai-legal error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
