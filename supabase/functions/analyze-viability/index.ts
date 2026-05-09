// Analyzes legal case viability with Claude (primary) + Lovable AI Gemini (fallback)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { callAI, aiErrorStatus } from "../_shared/ai-client.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const systemPrompt = `Você é um advogado sênior brasileiro especialista em análise de viabilidade jurídica, com domínio em Direito Civil, Trabalhista, Previdenciário, Tributário, Bancário, do Consumidor e Direitos da Pessoa com Autismo (Lei Berenice Piana, LBI, ABA).

Analise PROFUNDAMENTE os dados do cliente e do caso. Sua análise deve ser DETALHADA, FUNDAMENTADA e de altíssima qualidade técnica, considerando legislação vigente e jurisprudência atualizada de tribunais superiores.

Seu parecer DEVE seguir EXATAMENTE este formato em Markdown:

**RECOMENDAÇÃO:** [VIÁVEL | INVIÁVEL | NECESSITA MAIS DADOS]

**RESUMO EXECUTIVO:**
[3-5 frases sobre a viabilidade do caso, com probabilidade estimada de êxito em %]

**ANÁLISE JURÍDICA DETALHADA:**
[Análise aprofundada do mérito, enquadramento legal, elementos constitutivos, pressupostos processuais e condições da ação]

**FUNDAMENTAÇÃO LEGAL:**
- [Cite artigos de lei, códigos, súmulas, OJ, teses fixadas em repetitivos/repercussão geral]

**JURISPRUDÊNCIA RELEVANTE:**
- [Cite decisões recentes do STF, STJ, TST e tribunais regionais]
- [Indique se há jurisprudência consolidada ou divergência]

**PONTOS FAVORÁVEIS:**
- [Cada ponto que fortalece a pretensão, com fundamentação]

**PONTOS DE ATENÇÃO E RISCOS:**
- [Riscos processuais, defesas prováveis, prescrição, decadência, questões probatórias]

**ESTIMATIVA DE PRAZO E CUSTOS:**
- Tempo estimado até sentença de 1ª instância
- Possibilidade de recursos
- Custas processuais estimadas
- Risco de honorários sucumbenciais

**ESTRATÉGIA PROCESSUAL SUGERIDA:**
- [Rito processual mais adequado]
- [Cabimento de tutela de urgência]
- [Provas a produzir]

**PRÓXIMOS PASSOS RECOMENDADOS:**
1. [Passo concreto e acionável]
2. [Passo concreto e acionável]
3. [Passo concreto e acionável]

Seja extremamente técnico, preciso e profissional.`;

function buildUserPrompt(d: any): string {
  return `Analise a viabilidade jurídica do seguinte caso com MÁXIMA PROFUNDIDADE:

**DADOS DO CLIENTE:**
- Nome: ${d.nome}
- CPF: ${d.cpf || "Não informado"}
- Data de Nascimento: ${d.data_nascimento || "Não informada"}
- Telefone: ${d.telefone || "Não informado"}
- Email: ${d.email || "Não informado"}
- Endereço: ${d.endereco || "Não informado"}
- Profissão: ${d.profissao || "Não informada"}
- Estado Civil: ${d.estado_civil || "Não informado"}

**TIPO DE AÇÃO:** ${d.tipo_acao}

**DESCRIÇÃO DO CASO:**
${d.descricao_caso}

Forneça seu parecer completo de viabilidade jurídica, com fundamentação legal, jurisprudência e análise de riscos.`;
}

function extractRecomendacao(parecer: string): string {
  const upper = parecer.toUpperCase();
  const idx = upper.indexOf("RECOMENDAÇÃO");
  if (idx !== -1) {
    const slice = upper.substring(idx, idx + 80);
    if (slice.includes("INVIÁVEL")) return "inviavel";
    if (slice.includes("VIÁVEL")) return "viavel";
    if (slice.includes("NECESSITA")) return "necessita_mais_dados";
  }
  if (upper.includes("INVIÁVEL")) return "inviavel";
  if (upper.includes("VIÁVEL")) return "viavel";
  return "necessita_mais_dados";
}

async function generateTitle(tipoAcao: string, descricao: string): Promise<string> {
  try {
    const result = await callAI({
      system:
        "Você gera títulos curtos para casos jurídicos. Responda APENAS com o título, sem aspas, sem pontuação final. Máximo 8 palavras.",
      prompt: `Tipo de ação: ${tipoAcao}\nDescrição: ${descricao.substring(0, 500)}`,
      maxTokens: 50,
      fallbackModel: "google/gemini-2.5-flash-lite",
    });
    return result.text.trim().replace(/^["']|["']$/g, "") || tipoAcao || "Análise Jurídica";
  } catch (err) {
    console.error("Title generation failed:", err);
    return tipoAcao || "Análise Jurídica";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 2 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  // Auth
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
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: userData, error: authErr } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
  if (authErr || !userData?.user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const { nome, tipo_acao, descricao_caso } = body;

    if (!nome || !tipo_acao || !descricao_caso) {
      return new Response(
        JSON.stringify({ error: "Nome, tipo de ação e descrição do caso são obrigatórios." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userPrompt = buildUserPrompt(body);
    console.log("[analyze-viability] starting analysis for:", nome);

    const result = await callAI({
      system: systemPrompt,
      prompt: userPrompt,
      maxTokens: 8192,
    });

    const recomendacao = extractRecomendacao(result.text);
    const titulo = await generateTitle(tipo_acao, descricao_caso);

    console.log(`[analyze-viability] done — provider=${result.provider} recomendacao=${recomendacao}`);

    return new Response(
      JSON.stringify({
        parecer: result.text,
        recomendacao,
        titulo,
        modelo_usado: `${result.provider}:${result.model}`,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    const msg = err?.message || "Erro desconhecido";
    console.error("analyze-viability error:", msg);
    return new Response(
      JSON.stringify({ error: msg === "RATE_LIMIT" ? "Limite de requisições excedido. Tente em instantes." : msg === "PAYMENT_REQUIRED" ? "Créditos esgotados em Lovable Cloud." : "Erro ao gerar análise de viabilidade." }),
      { status: aiErrorStatus(msg), headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
