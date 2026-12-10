// Edge function: chat-with-agent
// Streams AI responses tied to a specific intranet_agent (Lovable AI Gateway, Anthropic, or Perplexity)
// Logs usage (tokens + cost) to agent_usage_history at stream completion.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { requireApprovedUser } from "../_shared/auth.ts";
import { logAiUsage } from "../_shared/ai-logger.ts";
import { checkBudget } from "../_shared/ai-budget.ts";
import { buscarDocumentos, blocoContextoDocumental, registrarConsulta, pendenciaLeitura } from "../_shared/docai/search.ts";
import { MODO_ADVOGADO_BLOCK, blocoEspecialidade, sanitizarPromptAgente } from "../_shared/legal-agent-prompt.ts";
import { resolveOpenaiModel, openaiCandidates, callOpenaiStream } from "../_shared/ai-orchestrator.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "X-Docai-Sources",
};

// USD per 1M tokens (input, output)
const PRICING: Record<string, { in: number; out: number }> = {
  "claude-opus-4-8": { in: 15, out: 75 },
  "claude-sonnet-4-6": { in: 3, out: 15 },
  "claude-haiku-4-5": { in: 1, out: 5 },
  "openai/gpt-5.6-sol": { in: 1.25, out: 10 },
  "openai/gpt-5.6-terra": { in: 0.4, out: 3.2 },
  "openai/gpt-5.6-luna": { in: 0.1, out: 0.8 },
  "openai/gpt-5.5": { in: 1.25, out: 10 },
  "openai/gpt-5": { in: 5, out: 15 },
  "google/gemini-2.5-pro": { in: 1.25, out: 10 },
  "google/gemini-2.5-flash": { in: 0.3, out: 2.5 },
  "perplexity/sonar-pro": { in: 3, out: 15 },
  "perplexity/sonar": { in: 1, out: 1 },
};
const USD_BRL = 5.5;

type UsageInsert = {
  agent_id: string;
  user_id: string;
  conversation_id: string | null;
  model: string;
  provider: string;
  tokens_in: number;
  tokens_out: number;
};

async function logUsage(supabaseAdmin: any, u: UsageInsert) {
  try {
    const p = PRICING[u.model] ?? { in: 0, out: 0 };
    const cost_usd = (u.tokens_in * p.in + u.tokens_out * p.out) / 1_000_000;
    const cost_brl = cost_usd * USD_BRL;
    const { error } = await supabaseAdmin.from("agent_usage_history").insert({
      agent_id: u.agent_id,
      user_id: u.user_id,
      conversation_id: u.conversation_id,
      model: u.model,
      provider: u.provider,
      tokens_in: u.tokens_in,
      tokens_out: u.tokens_out,
      cost_usd,
      cost_brl,
    });
    if (error) console.error("[chat-with-agent] logUsage insert error:", error);
    else console.log("[chat-with-agent] usage logged", { model: u.model, tokens_in: u.tokens_in, tokens_out: u.tokens_out, cost_usd, cost_brl });
  } catch (e) {
    console.error("[chat-with-agent] logUsage failed:", e);
  }
}

// Convert Anthropic SSE stream to OpenAI-compatible SSE stream + capture usage
function anthropicToOpenAIStream(
  anthropicBody: ReadableStream<Uint8Array>,
  onDone?: (tokensIn: number, tokensOut: number, cacheRead: number, cacheCreation: number) => void,
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let tokensIn = 0;
  let tokensOut = 0;
  let cacheRead = 0;
  let cacheCreation = 0;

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
              if (evt.type === "message_start" && evt.message?.usage) {
                tokensIn = evt.message.usage.input_tokens ?? 0;
                tokensOut = evt.message.usage.output_tokens ?? 0;
                cacheRead = evt.message.usage.cache_read_input_tokens ?? 0;
                cacheCreation = evt.message.usage.cache_creation_input_tokens ?? 0;
              } else if (evt.type === "message_delta" && evt.usage) {
                if (typeof evt.usage.output_tokens === "number") tokensOut = evt.usage.output_tokens;
                if (typeof evt.usage.input_tokens === "number") tokensIn = evt.usage.input_tokens;
                if (typeof evt.usage.cache_read_input_tokens === "number") cacheRead = evt.usage.cache_read_input_tokens;
                if (typeof evt.usage.cache_creation_input_tokens === "number") cacheCreation = evt.usage.cache_creation_input_tokens;
              } else if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta") {
                const chunk = { choices: [{ delta: { content: evt.delta.text } }] };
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
      } finally {
        try { onDone?.(tokensIn, tokensOut, cacheRead, cacheCreation); } catch (_) { /* noop */ }
      }
    },
  });
}

// Pass-through SSE for OpenAI-compatible providers, capturing usage from final chunk.
function openAIPassthroughWithUsage(
  body: ReadableStream<Uint8Array>,
  onDone?: (tokensIn: number, tokensOut: number) => void,
  coletarFontes = false,
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let tokensIn = 0;
  let tokensOut = 0;
  const fontes: { title: string; url: string; page_age?: string | null }[] = [];
  const vistas = new Set<string>();

  return new ReadableStream({
    async start(controller) {
      const reader = body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          // forward bytes verbatim
          controller.enqueue(value);
          // also parse for usage (best-effort)
          buffer += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buffer.indexOf("\n")) !== -1) {
            let line = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 1);
            if (line.endsWith("\r")) line = line.slice(0, -1);
            if (!line.startsWith("data: ")) continue;
            const json = line.slice(6).trim();
            if (!json || json === "[DONE]") continue;
            try {
              const evt = JSON.parse(json);
              if (evt.usage) {
                if (typeof evt.usage.prompt_tokens === "number") tokensIn = evt.usage.prompt_tokens;
                if (typeof evt.usage.completion_tokens === "number") tokensOut = evt.usage.completion_tokens;
                if (typeof evt.usage.input_tokens === "number") tokensIn = evt.usage.input_tokens;
                if (typeof evt.usage.output_tokens === "number") tokensOut = evt.usage.output_tokens;
              }
              if (coletarFontes) {
                // Perplexity devolve search_results (título/url/data) e/ou citations (urls).
                const results = Array.isArray(evt.search_results) ? evt.search_results : [];
                for (const r of results) {
                  const url = r?.url;
                  if (url && !vistas.has(url)) {
                    vistas.add(url);
                    fontes.push({ title: r.title || url, url, page_age: r.date ?? null });
                  }
                }
                const cits = Array.isArray(evt.citations) ? evt.citations : [];
                for (const c of cits) {
                  const url = typeof c === "string" ? c : c?.url;
                  if (url && !vistas.has(url)) {
                    vistas.add(url);
                    fontes.push({ title: (typeof c === "object" && c?.title) || url, url, page_age: null });
                  }
                }
              }
            } catch { /* ignore */ }
          }
        }
        if (coletarFontes && fontes.length > 0) {
          console.log("[chat-with-agent] fontes web (perplexity):", fontes.length);
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ sources: fontes })}\n\n`));
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      } finally {
        try { onDone?.(tokensIn, tokensOut); } catch (_) { /* noop */ }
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

    // Admin client for usage logging (service role, bypasses RLS)
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Budget check (auto-block when configured)
    const budget = await checkBudget(supabaseAdmin);
    if (budget.should_block) {
      return new Response(JSON.stringify({
        error: "Limite mensal de IA atingido. Ajuste o orçamento em /admin/custos-ia para continuar.",
      }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;

    const { agentId, messages, conversationId, docaiClientId } = await req.json();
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

    const model: string = agent.model || "claude-sonnet-4-6";
    const temperature = Number(agent.temperature ?? 0.7);
    let maxTokens = Number((agent as any).max_tokens ?? 8192);

    // Detecta pedido de peça jurídica / documento longo para turbinar saída + reforçar completude.
    const lastUserMsg = [...messages].reverse().find((m: any) => m.role === "user");
    const lastUserText: string = (() => {
      const c = lastUserMsg?.content;
      if (typeof c === "string") return c;
      if (Array.isArray(c)) return c.map((p: any) => p?.text || "").join(" ");
      return "";
    })();
    const LEGAL_REGEX = /\b(peti[cç][aã]o\s+inicial|peti[cç][aã]o|recurso|apela[cç][aã]o|agravo|embargo[s]?|contesta[cç][aã]o|r[eé]plica|manifesta[cç][aã]o|cumprimento\s+de\s+senten[cç]a|parecer(?:\s+jur[ií]dico)?|impugna[cç][aã]o|memoriais|ra[zs][oõ]es\s+finais|sustenta[cç][aã]o\s+oral|contrato|acordo|notifica[cç][aã]o\s+extrajudicial|estudo\s+jur[ií]dico|minuta)\b/i;
    const LONG_INTENT_REGEX = /\b(completo|completa|longo|longa|detalhado|detalhada|aprofundad[oa]|integral|na\s+[ií]ntegra|40\s*p[aá]ginas?|extenso|extensa|robust[oa])\b/i;
    const isLegalDraft = LEGAL_REGEX.test(lastUserText) || LONG_INTENT_REGEX.test(lastUserText);
    if (isLegalDraft) {
      const ceiling = model.startsWith("claude-") ? 8192
        : model.startsWith("google/") ? 16384
        : model.startsWith("openai/") ? 16384
        : 8192;
      maxTokens = Math.max(maxTokens, ceiling);
    }
    console.log("[chat-with-agent] model:", model, "max_tokens:", maxTokens, "msgs:", messages.length, "legal:", isLegalDraft);

    // Heurística para detectar corte prematuro em qualquer provedor.
    // Considera "encerrada" quando a peça terminou com marcador claro de fechamento
    // (Nestes/Nesses termos, pede deferimento, assinatura, etc.) OU quando a última linha
    // for sentença completa curta E não indicar tópico em aberto.
    const isDraftComplete = (text: string): boolean => {
      const clean = text.replace(/\s+$/g, "");
      if (!clean) return false;
      if (/(nesse?s?\s+termos[\s\S]{0,80}pede\s+deferimento|p\.?\s*deferimento|pede\s+deferimento|advogad[oa]\s*\(?a?\)?\s*—?\s*OAB|OAB[\/\s]?[A-Z]{2}\s*n?º?\s*\d)/i.test(clean)) return true;
      // Se termina em título/subtítulo vazio ou em enumeração seguida de dois pontos, não está pronto.
      if (/(:|[-–—])\s*$/.test(clean)) return false;
      if (/\b(continua|prossegue|prosseguir|(?:vamos|iremos)\s+(?:agora|abordar))\b\s*$/i.test(clean)) return false;
      // Sem marcador de fechamento e sem terminação forte -> assumir incompleto para peças jurídicas.
      return !isLegalDraft;
    };

    const provider: string = model.startsWith("claude-")
      ? "anthropic"
      : model.startsWith("perplexity/")
      ? "perplexity"
      : model.startsWith("google/")
      ? "google"
      : model.startsWith("openai/")
      ? "openai"
      : "lovable";

    // ===== BUSCA NA WEB (ferramenta nativa do provedor) =====
    // Anthropic: tool "web_search_20250305" (docs.claude.com — web search tool).
    // Perplexity: os modelos sonar já pesquisam nativamente e devolvem search_results.
    const webSearchEnabled = !!(agent as any).web_search_enabled;
    const webSearchMaxUses = Math.min(20, Math.max(1, Number((agent as any).web_search_max_uses ?? 5)));
    const webSearchSupported = provider === "anthropic" || provider === "perplexity";
    const webSearchActive = webSearchEnabled && webSearchSupported;
    console.log("[chat-with-agent] web_search:", { webSearchEnabled, webSearchSupported, webSearchMaxUses, provider });

    const usageBase = {
      agent_id: agentId as string,
      user_id: userId,
      conversation_id: (conversationId as string | undefined) ?? null,
      model,
      provider,
    };

    // ===== Carregar arquivos vinculados ao agente =====
    const CAPABILITIES_BLOCK = [
      "CAPACIDADES TÉCNICAS DO SISTEMA (leia antes de responder):",
      "",
      "Você roda dentro de uma plataforma jurídica que possui pipeline completo de extração de conteúdo de arquivos. Quando o usuário anexar PDFs, DOCX, imagens (escaneadas/manuscritas, via OCR do GPT), planilhas, apresentações, áudios ou vídeos (transcritos), o sistema EXTRAI o conteúdo ANTES de mandar a mensagem para você, e injeta o texto extraído dentro do bloco [Anexo: nome_do_arquivo.ext] ...conteudo... [/Anexo] que aparece junto da pergunta do usuário.",
      "",
      "Portanto:",
      "- VOCÊ TEM CAPACIDADE TOTAL de ler, processar e analisar PDFs, documentos e imagens anexados.",
      "- NUNCA responda \"não consigo ler arquivos\", \"não posso receber documentos\", \"não tenho capacidade de processar PDFs\" ou variantes — o sistema já cuidou da extração.",
      "- Se vier um anexo no contexto, analise o conteúdo extraído como se estivesse lendo o próprio documento.",
      "- Se o conteúdo extraído vier vazio (extração falhou), diga especificamente: \"recebi o anexo mas o conteúdo extraído veio vazio, peça para subir novamente\" — jamais negue a capacidade em si.",
      "",
    ].join("\n");

    const LEGAL_COMPLETENESS_BLOCK = isLegalDraft ? [
      "",
      "INSTRUÇÕES OBRIGATÓRIAS PARA PEÇAS JURÍDICAS:",
      "O usuário pediu uma peça jurídica (petição, recurso, contestação, manifestação, parecer, embargos, cumprimento de sentença etc.).",
      "Produza uma peça COMPLETA, pronta para colar no Word/PDF e protocolar — nunca um resumo, nunca um esboço.",
      "Use TODO o orçamento de tokens disponível. Não corte por brevidade. Não diga \"resumindo\" nem \"em síntese\".",
      "",
      "Estrutura obrigatória (use exatamente esses cabeçalhos em MARKDOWN, na ordem; pule somente os que não se aplicarem ao tipo de peça, justificando):",
      "1. ENDEREÇAMENTO (juízo competente)",
      "2. QUALIFICAÇÃO DAS PARTES (quando souber; senão deixe [QUALIFICAR])",
      "3. DOS FATOS — narrativa cronológica detalhada, com datas, valores e documentos referenciados (doc. 01, doc. 02...)",
      "4. DO DIREITO — fundamentação aprofundada, dividida em tópicos numerados por tese",
      "5. LEGISLAÇÃO APLICÁVEL — artigos da CF, CC, CPC, CLT, leis especiais, decretos, súmulas pertinentes (cite o artigo na íntegra ou o trecho relevante)",
      "6. JURISPRUDÊNCIA — cite apenas julgados/teses que possa verificar (busca na web habilitada ou material no contexto). NUNCA invente número de processo, REsp/AREsp, Tema, relator, data ou ementa: quando não for verificável, indique apenas o entendimento consolidado e marque [CONFERIR REFERÊNCIA]",
      "7. DOUTRINA — quando útil, cite ao menos 1-2 autores de referência (nome, obra, página/capítulo)",
      "8. TESES JURÍDICAS — argumentação construída, ligando fatos + direito + jurisprudência",
      "9. DOS PEDIDOS — lista completa, em itens, incluindo pedidos principais, sucessivos, liminares, antecipação de tutela, produção de provas, citação, intimação, etc.",
      "10. DO VALOR DA CAUSA (quando aplicável)",
      "11. REQUERIMENTOS FINAIS — protesta provar, juntada de documentos, gratuidade de justiça, prioridade de tramitação se cabível",
      "12. FECHAMENTO — local, data, \"Nessses termos, pede deferimento\", linha para o advogado e OAB",
      "",
      "Regras de qualidade:",
      "- Linguagem técnica formal, em norma culta, sem coloquialismos.",
      "- Cada tese deve ter pelo menos um parágrafo robusto de fundamentação + base legal + jurisprudência.",
      "- Nunca invente número de processo, parte, CPF/CNPJ ou valor: se faltar dado, use placeholder entre colchetes [PREENCHER].",
      "- Se um dado já apareceu em mensagem anterior desta conversa, REUTILIZE-O (nomes, CPF, número do processo, datas, valores, teses já discutidas).",
      "- Não encerre a peça abruptamente. Se perceber que vai estourar o limite, conclua o tópico atual e finalize com Requerimentos + Fechamento; nunca corte no meio de uma frase.",
      "",
    ].join("\n") : "";

    const WEB_SEARCH_BLOCK = webSearchActive ? [
      "",
      "BUSCA NA WEB HABILITADA:",
      "Você pode pesquisar na internet antes de responder (limite de " + webSearchMaxUses + " buscas por resposta).",
      "Pesquise SEMPRE que a resposta depender de informação atual: jurisprudência, súmulas, teses, valores, índices, prazos, alterações legislativas.",
      "Nunca invente julgado, número de processo ou ementa: cite apenas o que encontrar na busca, informando tribunal, número, relator, data do julgamento e o link da fonte.",
      "Ao citar material obtido na web, registre o link e a data de acesso (hoje: " + new Date().toISOString().slice(0, 10) + ").",
      "",
    ].join("\n") : "";

    // Modo advogado: regras globais centralizadas + prioridades da especialidade,
    // com as instruções do agente limpas de avisos genéricos ("procure um advogado").
    const promptAgente = sanitizarPromptAgente(agent.system_prompt);
    let systemPrompt: string =
      MODO_ADVOGADO_BLOCK +
      blocoEspecialidade(agent.name, agent.category) +
      "\n" +
      CAPABILITIES_BLOCK +
      "\n" +
      promptAgente +
      LEGAL_COMPLETENESS_BLOCK +
      WEB_SEARCH_BLOCK;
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

    // Modelo de petição base do agente: entra como ESTRUTURA A SEGUIR (não como conteúdo a copiar).
    if ((agent as any).modelo_peticao_nome) {
      systemPrompt +=
        "\n\nMODELO DE PETIÇÃO BASE DESTE AGENTE (" + (agent as any).modelo_peticao_nome + "):\n" +
        "Use o documento marcado como [MODELO PRINCIPAL] acima como MODELO DE ESTRUTURA E FORMATAÇÃO. " +
        "Siga a mesma ordem de seções, o mesmo tom e a mesma diagramação, mas com o conteúdo do caso atual. " +
        "Não copie fatos, nomes, números ou valores do modelo.\n";
      console.log("[chat-with-agent] modelo de petição aplicado ao prompt");
    }

    // ─── Contexto documental do cliente selecionado com @ (leitura real dos arquivos) ───
    let docaiHeaders: Record<string, string> = {};
    if (docaiClientId) {
      try {
        const clientIdNum = Number(docaiClientId);
        const ultima = [...messages].reverse().find((m: any) => m.role === "user");
        const pergunta = typeof ultima?.content === "string"
          ? ultima.content
          : (Array.isArray(ultima?.content)
              ? ultima.content.filter((p: any) => p.type === "text").map((p: any) => p.text).join(" ")
              : "");

        const { data: clienteDoc } = await supabase
          .from("advbox_clients").select("name, document").eq("advbox_id", clientIdNum).maybeSingle();
        const nomeCliente = clienteDoc?.name || `Cliente ${clientIdNum}`;

        // Leitura sob demanda NÃO bloqueante:
        // - se já existe conteúdo indexado, responde já e indexa o resto em background;
        // - se ainda não há nada indexado, faz no máximo 1 rodada curta (teto 25s).
        const dispararLeituraBackground = () => {
          const p = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/docai-index`, {
            method: "POST",
            headers: {
              "x-service-role-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
              "x-docai-cron": Deno.env.get("DOCAI_CRON_SECRET") ?? "",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ op: "lerCliente", params: { clientId: clientIdNum, orcamentoMs: 35_000 } }),
          }).then(async (r) => {
            console.log(`[chat-with-agent] docai background:`, r.status, (await r.text()).slice(0, 200));
          }).catch((e) => console.warn("[chat-with-agent] docai background falhou:", (e as Error).message));
          return p;
        };

        let pendencia = await pendenciaLeitura(clientIdNum);
        // total === 0: pasta ainda não varrida — precisa localizar a pasta e ler já.
        if (pendencia.pendentes > 0 || pendencia.total === 0) {
          const jaTemConteudo = (pendencia.total - pendencia.pendentes) > 0;
          if (jaTemConteudo) {
            // não espera: usa o que já está lido e continua a indexação em paralelo
            dispararLeituraBackground();
          } else {
            try {
              await Promise.race([
                dispararLeituraBackground(),
                new Promise((res) => setTimeout(res, 40_000)),
              ]);
              pendencia = await pendenciaLeitura(clientIdNum);
              if (pendencia.pendentes > 0) dispararLeituraBackground();
            } catch (e) {
              console.warn("[chat-with-agent] leitura inicial falhou:", (e as Error).message);
            }
          }
        }



        const resultado = await buscarDocumentos(clientIdNum, pergunta || "resumo geral do caso", { limite: 26 });
        resultado.arquivosPendentes = pendencia.pendentes;
        resultado.totalArquivos = pendencia.total;
        // Prioridade máxima: o contexto documental entra ANTES do prompt do agente,
        // com regra que impede o agente de pedir anexo quando os arquivos já foram lidos.
        const bloco = blocoContextoDocumental(nomeCliente, resultado);
        const regraDominante = resultado.trechosUsados > 0
          ? `\n### REGRA DOMINANTE (PRIORIDADE MÁXIMA)\n` +
            `Os documentos do cliente ${nomeCliente} JÁ FORAM LIDOS automaticamente da pasta do escritório e estão no bloco abaixo.\n` +
            `- É PROIBIDO dizer que não recebeu arquivo, que não há documento anexado ou pedir para o usuário anexar/enviar algo.\n` +
            `- Responda EXATAMENTE o que o advogado pediu, usando esses documentos como fonte factual. Não gere relatório amplo sem que ele peça análise do caso.\n` +
            `- Em saudação curta ("oi", "olá"), apenas informe em uma linha que os documentos do cliente estão disponíveis para consulta e pergunte o que ele precisa.\n` +
            `- Quando usar informação documental relevante, indique a origem de forma discreta ("<arquivo> — p. <n>"), preferencialmente ao final.\n` +
            `- Se a informação não estiver nos documentos, diga "Não localizei essa informação nos documentos disponíveis." — nunca invente.\n`
          : "";
        systemPrompt = regraDominante + bloco + "\n\n" + systemPrompt;

        console.log(`[chat-with-agent] docai: cliente ${clientIdNum} — ${resultado.trechosUsados} trechos de ${resultado.fontes.length} arquivos (vetorial=${resultado.vetorial}, pendentes=${pendencia.pendentes})`);

        docaiHeaders = {
          "X-Docai-Sources": encodeURIComponent(JSON.stringify({
            cliente: nomeCliente,
            fontes: resultado.fontes,
            trechosUsados: resultado.trechosUsados,
            totalArquivosIndexados: resultado.totalArquivosIndexados,
          })),
          "Access-Control-Expose-Headers": "X-Docai-Sources",
        };

        await registrarConsulta({
          userId, clientId: clientIdNum, agentId,
          query: pergunta, fontes: resultado.fontes, trechos: resultado.trechosUsados,
        });
      } catch (e) {
        console.error("[chat-with-agent] docai falhou:", (e as Error).message);
        systemPrompt += `\n\n### DOCUMENTOS DO CLIENTE\nNão foi possível consultar os documentos agora (${(e as Error).message}). Informe isso ao usuário e não invente conteúdo.\n`;
      }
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

    // ===== ANTHROPIC (com AI Context Engine: continuação automática) =====
    if (model.startsWith("claude-")) {
      const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
      if (!ANTHROPIC_API_KEY) {
        return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY não configurada" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Peças longas ganham budget ampliado + até 12 continuações automáticas
      // (~100k tokens ≈ 60-80 páginas). Chats normais mantêm 2 continuações.
      const MAX_CONTINUATIONS = isLegalDraft ? 12 : 2;
      const encoder = new TextEncoder();
      const t0 = Date.now();
      let totalIn = 0, totalOut = 0, cRead = 0, cCreate = 0;
      const workingMessages: any[] = messages.map((m: any) => ({
        role: m.role,
        content: toAnthropicContent(m.content),
      }));

      const outStream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let fechado = false;
          const emitObj = (obj: any) => {
            if (fechado) return;
            try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`)); }
            catch { fechado = true; }
          };
          const emitRaw = (raw: string) => {
            if (fechado) return;
            try { controller.enqueue(encoder.encode(`data: ${raw}\n\n`)); }
            catch { fechado = true; }
          };


          let accumulatedText = "";
          const fontes: { title: string; url: string; page_age?: string | null }[] = [];
          const fontesVistas = new Set<string>();
          const registrarFonte = (url?: string, title?: string, pageAge?: string | null) => {
            if (!url || fontesVistas.has(url)) return;
            fontesVistas.add(url);
            fontes.push({ title: title || url, url, page_age: pageAge ?? null });
          };

          try {
            if (isLegalDraft) {
              emitObj({ progress: "drafting", label: "Elaborando peça jurídica…" });
            }

            let attempt = 0;
            while (true) {
              const aiResp = await fetch("https://api.anthropic.com/v1/messages", {
                method: "POST",
                headers: {
                  "x-api-key": ANTHROPIC_API_KEY,
                  "anthropic-version": "2023-06-01",
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model,
                  max_tokens: maxTokens,
                  // Alguns modelos Anthropic mais novos (ex.: claude-opus-4-8)
                  // não aceitam mais o parâmetro `temperature`. Só enviamos
                  // quando o modelo suporta.
                  ...(/opus-4-8|sonnet-4-5|haiku-4-5/i.test(model) ? {} : { temperature }),
                  stream: true,
                  system: [
                    { type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } },
                  ],
                  messages: workingMessages,
                  ...(webSearchActive
                    ? {
                        tools: [
                          {
                            type: "web_search_20250305",
                            name: "web_search",
                            max_uses: webSearchMaxUses,
                          },
                        ],
                      }
                    : {}),
                }),
              });

              if (!aiResp.ok) {
                const t = await aiResp.text();
                console.error("Anthropic error:", aiResp.status, t);

                // ===== FALLBACK BIDIRECIONAL: Claude falhou → tenta OpenAI =====
                // Só na primeira tentativa (senão duplicaria texto já escrito).
                const OPENAI_KEY_FB = Deno.env.get("OPENAI_API_KEY");
                if (attempt === 0 && OPENAI_KEY_FB) {
                  const errosFb: string[] = [];
                  const fb = await callOpenaiStream({
                    apiKey: OPENAI_KEY_FB,
                    candidates: openaiCandidates(
                      Deno.env.get("OPENAI_MODEL_MID") || "gpt-5.6-terra",
                    ),
                    systemPrompt,
                    messages: messages.map((m: any) => ({ role: m.role, content: m.content })),
                    maxTokens: Math.min(maxTokens, 16384),
                    temperature,
                    erros: errosFb,
                  });
                  if (fb) {
                    console.log("[chat-with-agent] fallback Claude→OpenAI:", fb.provider);
                    const fbReader = fb.stream.getReader();
                    const fbDec = new TextDecoder();
                    let fbBuf = "";
                    let fbDone = false;
                    while (!fbDone) {
                      const { value, done } = await fbReader.read();
                      if (done) break;
                      fbBuf += fbDec.decode(value, { stream: true });
                      let i;
                      while ((i = fbBuf.indexOf("\n")) !== -1) {
                        let line = fbBuf.slice(0, i);
                        fbBuf = fbBuf.slice(i + 1);
                        if (line.endsWith("\r")) line = line.slice(0, -1);
                        if (!line.startsWith("data: ")) continue;
                        const j = line.slice(6).trim();
                        if (!j) continue;
                        if (j === "[DONE]") { fbDone = true; break; }
                        try {
                          const evt = JSON.parse(j);
                          const d = evt.choices?.[0]?.delta?.content;
                          if (d) { emitObj({ choices: [{ delta: { content: d } }] }); accumulatedText += d; }
                          if (typeof evt.usage?.prompt_tokens === "number") totalIn = evt.usage.prompt_tokens;
                          if (typeof evt.usage?.completion_tokens === "number") totalOut += evt.usage.completion_tokens;
                        } catch { /* ignore */ }
                      }
                    }
                    if (accumulatedText.trim()) break;
                  }
                  console.error("[chat-with-agent] fallback OpenAI também falhou:", errosFb.join(" | "));
                }

                emitObj({ error: "Não foi possível gerar a resposta agora. Tente novamente em instantes." });
                break;
              }


              const reader = aiResp.body!.getReader();
              const decoder = new TextDecoder();
              let buffer = "";
              let stopReason: string | null = null;
              let assistantChunkText = "";
              let doneChunk = false;

              while (!doneChunk) {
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
                    if (evt.type === "message_start" && evt.message?.usage) {
                      totalIn += evt.message.usage.input_tokens ?? 0;
                      totalOut += evt.message.usage.output_tokens ?? 0;
                      cRead += evt.message.usage.cache_read_input_tokens ?? 0;
                      cCreate += evt.message.usage.cache_creation_input_tokens ?? 0;
                    } else if (evt.type === "message_delta") {
                      if (typeof evt.usage?.output_tokens === "number") totalOut += evt.usage.output_tokens;
                      if (evt.delta?.stop_reason) stopReason = evt.delta.stop_reason;
                    } else if (evt.type === "content_block_start" && evt.content_block?.type === "web_search_tool_result") {
                      const resultados = Array.isArray(evt.content_block.content) ? evt.content_block.content : [];
                      for (const r of resultados) {
                        if (r?.type === "web_search_result") registrarFonte(r.url, r.title, r.page_age);
                      }
                      emitObj({ progress: "searching", label: "Pesquisando na web…" });
                    } else if (evt.type === "content_block_delta" && evt.delta?.type === "citations_delta") {
                      const cit = evt.delta.citation;
                      if (cit?.url) registrarFonte(cit.url, cit.title, null);
                    } else if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta") {
                      const chunk = { choices: [{ delta: { content: evt.delta.text } }] };
                      emitObj(chunk);
                      assistantChunkText += evt.delta.text;
                    } else if (evt.type === "message_stop") {
                      doneChunk = true;
                      break;
                    }
                  } catch { /* ignore */ }
                }
              }

              accumulatedText += assistantChunkText;
              attempt++;
              const hitLimit = stopReason === "max_tokens";
              const incomplete = isLegalDraft && !isDraftComplete(accumulatedText);
              const shouldContinue =
                (hitLimit || incomplete) &&
                attempt < MAX_CONTINUATIONS &&
                assistantChunkText.trim().length > 0;

              if (shouldContinue) {
                emitObj({
                  progress: "continuing",
                  label: `Continuando escrita (parte ${attempt + 1})…`,
                  part: attempt + 1,
                });
                workingMessages.push({ role: "assistant", content: assistantChunkText });
                workingMessages.push({
                  role: "user",
                  content:
                    "Continue EXATAMENTE do ponto em que parou, sem repetir uma única palavra do que já foi escrito, sem reiniciar, sem resumir e sem reintroduzir o assunto. Mantenha a mesma numeração de tópicos, a mesma formatação markdown e o mesmo estilo. Se parou no meio de uma frase, complete-a; se parou no meio de um tópico, siga imediatamente. Só encerre quando a peça estiver realmente completa (com Requerimentos + Fechamento quando for peça jurídica).",
                });
                continue;
              }
              break;
            }

            if (fontes.length > 0) {
              console.log("[chat-with-agent] fontes web encontradas:", fontes.length);
              emitObj({ sources: fontes });
            }
            emitRaw("[DONE]");
            if (!fechado) { fechado = true; try { controller.close(); } catch { /* ignore */ } }
          } catch (e) {
            console.error("[chat-with-agent] anthropic stream error:", e);
            emitObj({ error: e instanceof Error ? e.message : String(e) });
            emitRaw("[DONE]");
            if (!fechado) { fechado = true; try { controller.close(); } catch { /* ignore */ } }
          } finally {
            logUsage(supabaseAdmin, { ...usageBase, tokens_in: totalIn, tokens_out: totalOut });
            logAiUsage(supabaseAdmin, {
              edge_function: "chat-with-agent",
              model, provider,
              input_tokens: totalIn, output_tokens: totalOut,
              cache_read_tokens: cRead, cache_creation_tokens: cCreate,
              user_id: userId, agent_id: agentId,
              conversation_id: (conversationId as string | undefined) ?? null,
              prompt_preview: lastUserText.slice(0, 300),
              request_ms: Date.now() - t0,
            });
          }
        },
      });

      return new Response(outStream, {
        headers: { ...corsHeaders, ...docaiHeaders, "Content-Type": "text/event-stream" },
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
          max_tokens: Math.min(maxTokens, 2048),
          stream_options: { include_usage: true },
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

      const tP = Date.now();
      const stream = openAIPassthroughWithUsage(aiResp.body!, (tin, tout) => {
        logUsage(supabaseAdmin, { ...usageBase, tokens_in: tin, tokens_out: tout });
        logAiUsage(supabaseAdmin, {
          edge_function: "chat-with-agent", model, provider,
          input_tokens: tin, output_tokens: tout,
          user_id: userId, agent_id: agentId,
          conversation_id: (conversationId as string | undefined) ?? null,
          prompt_preview: lastUserText.slice(0, 300),
          request_ms: Date.now() - tP,
        });
      }, webSearchActive);
      return new Response(stream, {
        headers: { ...corsHeaders, ...docaiHeaders, "Content-Type": "text/event-stream" },
      });
    }

    // ===== MODELOS OPENAI-COMPATÍVEIS — OpenAI direta, com fallback Claude =====
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    const ANTHROPIC_API_KEY_FB = Deno.env.get("ANTHROPIC_API_KEY");
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!OPENAI_API_KEY && !ANTHROPIC_API_KEY_FB && !LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "Nenhuma chave de IA configurada (OPENAI_API_KEY / ANTHROPIC_API_KEY)" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Modelo real da OpenAI resolvido pela camada de orquestração.
    const openaiDirectModel = resolveOpenaiModel(model);
    const claudeFallbackModel = Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-4-6";

    if (webSearchEnabled && !webSearchSupported) {
      console.warn(
        "[chat-with-agent] busca na web ignorada: o modelo",
        model,
        "não oferece ferramenta nativa de busca pelo gateway.",
      );
    }

    /**
     * Chama a IA em cascata: OpenAI (modelo preferido → irmão econômico →
     * gpt-4o-mini) → Claude (convertido para SSE OpenAI).
     * Devolve sempre um stream SSE no formato OpenAI.
     */
    async function chamarLLM(msgs: any[]): Promise<{ stream: ReadableStream<Uint8Array>; provider: string } | { erro: string }> {
      const erros: string[] = [];

      if (OPENAI_API_KEY) {
        const r = await callOpenaiStream({
          apiKey: OPENAI_API_KEY,
          candidates: openaiCandidates(openaiDirectModel),
          systemPrompt,
          messages: msgs,
          maxTokens,
          temperature,
          erros,
        });
        if (r) return r;
      }


      if (ANTHROPIC_API_KEY_FB) {
        try {
          const r = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
              "x-api-key": ANTHROPIC_API_KEY_FB,
              "anthropic-version": "2023-06-01",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: claudeFallbackModel,
              max_tokens: Math.min(maxTokens, 8192),
              system: systemPrompt,
              stream: true,
              messages: msgs.map((m: any) => ({ role: m.role, content: m.content })),
            }),
          });
          if (r.ok && r.body) {
            return { stream: anthropicToOpenAIStream(r.body), provider: `anthropic:${claudeFallbackModel}` };
          }
          erros.push(`anthropic ${r.status}: ${(await r.text()).slice(0, 200)}`);
        } catch (e) {
          erros.push(`anthropic: ${(e as Error).message}`);
        }
      }

      console.error("[chat-with-agent] todas as IAs falharam:", erros.join(" | "));
      return { erro: "Não foi possível gerar a resposta agora. Tente novamente em instantes." };
    }


    const MAX_CONT_LOVABLE = isLegalDraft ? 12 : 2;
    const encoderL = new TextEncoder();
    const tL = Date.now();
    let inTokLovable = 0;
    let outTokLovable = 0;
    const workingMsgsLovable: any[] = messages.map((m: any) => ({ role: m.role, content: m.content }));

    const lovableStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let fechadoL = false;
        const emitObj = (obj: any) => {
          if (fechadoL) return;
          try { controller.enqueue(encoderL.encode(`data: ${JSON.stringify(obj)}\n\n`)); }
          catch { fechadoL = true; }
        };
        const emitRaw = (raw: string) => {
          if (fechadoL) return;
          try { controller.enqueue(encoderL.encode(`data: ${raw}\n\n`)); }
          catch { fechadoL = true; }
        };

        let accumulated = "";
        try {
          if (isLegalDraft) {
            emitObj({ progress: "drafting", label: "Elaborando peça jurídica…" });
          }

          let attempt = 0;
          while (true) {
            const chamada = await chamarLLM(workingMsgsLovable);
            if ("erro" in chamada) {
              emitObj({ error: chamada.erro });
              break;
            }
            console.log("[chat-with-agent] provedor usado:", chamada.provider);

            const reader = chamada.stream.getReader();

            const decoder = new TextDecoder();
            let buffer = "";
            let chunkText = "";
            let finishReason: string | null = null;
            let done = false;

            while (!done) {
              const { value, done: d } = await reader.read();
              if (d) break;
              buffer += decoder.decode(value, { stream: true });
              let idx;
              while ((idx = buffer.indexOf("\n")) !== -1) {
                let line = buffer.slice(0, idx);
                buffer = buffer.slice(idx + 1);
                if (line.endsWith("\r")) line = line.slice(0, -1);
                if (!line.startsWith("data: ")) continue;
                const json = line.slice(6).trim();
                if (!json) continue;
                if (json === "[DONE]") { done = true; break; }
                try {
                  const evt = JSON.parse(json);
                  if (evt.usage) {
                    if (typeof evt.usage.prompt_tokens === "number") inTokLovable = evt.usage.prompt_tokens;
                    if (typeof evt.usage.completion_tokens === "number") outTokLovable += evt.usage.completion_tokens;
                  }
                  const choice = evt.choices?.[0];
                  const delta = choice?.delta?.content;
                  if (delta) {
                    emitObj({ choices: [{ delta: { content: delta } }] });
                    chunkText += delta;
                  }
                  if (choice?.finish_reason) finishReason = choice.finish_reason;
                } catch { /* ignore */ }
              }
            }

            accumulated += chunkText;
            attempt++;
            const hitLimit = finishReason === "length" || finishReason === "max_tokens";
            const incomplete = isLegalDraft && !isDraftComplete(accumulated);
            const shouldContinue =
              (hitLimit || incomplete) &&
              attempt < MAX_CONT_LOVABLE &&
              chunkText.trim().length > 0;

            if (shouldContinue) {
              emitObj({
                progress: "continuing",
                label: `Continuando escrita (parte ${attempt + 1})…`,
                part: attempt + 1,
              });
              workingMsgsLovable.push({ role: "assistant", content: chunkText });
              workingMsgsLovable.push({
                role: "user",
                content:
                  "Continue EXATAMENTE do ponto em que parou, sem repetir uma única palavra do que já foi escrito, sem reiniciar, sem resumir e sem reintroduzir o assunto. Mantenha a mesma numeração de tópicos, a mesma formatação markdown e o mesmo estilo. Se parou no meio de uma frase, complete-a; se parou no meio de um tópico, siga imediatamente. Só encerre quando a peça estiver realmente completa (com Requerimentos + Fechamento quando for peça jurídica).",
              });
              continue;
            }
            break;
          }

          emitRaw("[DONE]");
          if (!fechadoL) { fechadoL = true; try { controller.close(); } catch { /* ignore */ } }
        } catch (e) {
          console.error("[chat-with-agent] lovable stream error:", e);
          emitObj({ error: e instanceof Error ? e.message : String(e) });
          emitRaw("[DONE]");
          if (!fechadoL) { fechadoL = true; try { controller.close(); } catch { /* ignore */ } }
        } finally {
          logUsage(supabaseAdmin, { ...usageBase, tokens_in: inTokLovable, tokens_out: outTokLovable });
          logAiUsage(supabaseAdmin, {
            edge_function: "chat-with-agent", model, provider,
            input_tokens: inTokLovable, output_tokens: outTokLovable,
            user_id: userId, agent_id: agentId,
            conversation_id: (conversationId as string | undefined) ?? null,
            prompt_preview: lastUserText.slice(0, 300),
            request_ms: Date.now() - tL,
          });
        }
      },
    });

    return new Response(lovableStream, {
      headers: { ...corsHeaders, ...docaiHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("chat-with-agent error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
