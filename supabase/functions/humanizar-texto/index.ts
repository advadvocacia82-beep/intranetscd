// Edge function: humanizar-texto
// Recebe texto + opções, chama Claude e devolve texto reescrito, sanitizado.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_CHARS = 30000;
const CHUNK_CHARS = 6000;

const TIPO_INSTR: Record<string, string> = {
  juridico:
    "Utilize linguagem jurídica profissional e tecnicamente adequada. Preserve integralmente nomes das partes, datas, valores, número do processo, pedidos, artigos de lei, jurisprudências, fatos, fundamentos jurídicos, OAB e assinatura. Não crie fatos, leis, julgados, documentos, provas ou pedidos inexistentes.",
  profissional: "Adote linguagem profissional corporativa, clara e objetiva.",
  academico:
    "Adote registro acadêmico formal, com coesão argumentativa e vocabulário técnico apropriado.",
  comercial:
    "Adote tom comercial persuasivo, focado em benefícios e clareza de proposta.",
  atendimento:
    "Adote tom de atendimento ao cliente: cordial, empático, resolutivo e claro.",
  redes_sociais:
    "Adote tom leve e envolvente adequado a redes sociais, mantendo naturalidade.",
  comum: "Utilize linguagem cotidiana clara e natural.",
  personalizado: "",
};

const TOM_INSTR: Record<string, string> = {
  natural: "tom natural e humano",
  profissional: "tom profissional",
  formal: "tom formal",
  acolhedor: "tom acolhedor e empático",
  persuasivo: "tom persuasivo",
  objetivo: "tom direto e objetivo",
  tecnico: "tom técnico",
  simples: "linguagem simples e acessível",
};

const NIVEL_INSTR: Record<string, string> = {
  leve: "Corrija gramática e melhore fluidez, alterando o mínimo possível da estrutura original.",
  moderado: "Reorganize frases quando necessário para reduzir a aparência artificial, sem mudar o conteúdo.",
  profundo:
    "Reescreva profundamente de forma mais natural, reorganizando frases e parágrafos, preservando integralmente o conteúdo, fatos e informações.",
  juridico_profissional:
    "Mantenha linguagem técnica, formal e adequada para peças jurídicas (petições, manifestações, recursos, contratos). Preserve numeração, itens, artigos, jurisprudência, pedidos e assinatura.",
};

const TAMANHO_INSTR: Record<string, string> = {
  manter: "Mantenha aproximadamente o mesmo tamanho do texto original.",
  resumir: "Resuma o texto, mantendo todas as informações essenciais.",
  expandir:
    "Expanda o texto com desenvolvimento adicional, sem inventar informações novas.",
};

const HARD_RULES = `REGRAS OBRIGATÓRIAS DE SAÍDA:
- Entregue APENAS o texto final, pronto para copiar.
- NUNCA use Markdown (sem **, *, _, ~, backticks, blocos de código \`\`\`).
- NUNCA use títulos com # (#, ##, ###, ####).
- NUNCA use listas artificiais com "- " ou "* " no início de linhas.
- NUNCA escreva comentários antes ou depois do texto ("Segue abaixo:", "Espero que ajude", "Como IA...", "Texto humanizado:", "Aqui está...").
- NUNCA use tags HTML.
- NUNCA diga que o texto foi humanizado ou reescrito.
- PRESERVE integralmente nomes de partes, CPF/CNPJ, números de processo (CNJ), valores, datas, artigos de lei, jurisprudência, pedidos, assinatura e OAB.
- PRESERVE numeração jurídica existente (1., 2., 3., I -, II -, a), b), etc.).
- NÃO invente fatos, leis, julgados, documentos ou provas.
- NÃO resuma nem remova conteúdo relevante (salvo se o modo pedir resumo).`;

function buildSystemPrompt(opts: {
  tipo?: string;
  tom?: string;
  nivel?: string;
  tamanho?: string;
}) {
  const base =
    "Você é um humanizador de textos profissional. Reescreva o texto apresentado de maneira natural, fluida, humana e adequada ao contexto, preservando integralmente o significado e todas as informações relevantes.";
  const parts = [base, HARD_RULES];
  const tipo = opts.tipo && TIPO_INSTR[opts.tipo];
  if (tipo) parts.push(tipo);
  const tom = opts.tom && TOM_INSTR[opts.tom];
  if (tom) parts.push(`Use ${tom}.`);
  const nivel = opts.nivel && NIVEL_INSTR[opts.nivel];
  if (nivel) parts.push(nivel);
  const tamanho = opts.tamanho && TAMANHO_INSTR[opts.tamanho];
  if (tamanho) parts.push(tamanho);
  return parts.join("\n\n");
}

// Sanitização servidor — mesma regra do cliente, garante nada passe.
function sanitize(text: string): string {
  let t = text;
  // remove blocos de código
  t = t.replace(/```[\s\S]*?```/g, (m) => m.replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, ""));
  // remove backticks
  t = t.replace(/`+/g, "");
  // remove headings markdown
  t = t.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  // remove negrito/italico **, *, __, _ (preserva números tipo 1. no início)
  t = t.replace(/\*\*([^*]+)\*\*/g, "$1");
  t = t.replace(/\*([^*\n]+)\*/g, "$1");
  t = t.replace(/__([^_]+)__/g, "$1");
  // strike
  t = t.replace(/~~([^~]+)~~/g, "$1");
  // bullets no início da linha "- " / "* " / "• "
  t = t.replace(/^\s*[-*•]\s+/gm, "");
  // separadores ---
  t = t.replace(/^\s*[-–—]{3,}\s*$/gm, "");
  // tags html
  t = t.replace(/<\/?[a-zA-Z][^>]*>/g, "");
  // frases-lixo comuns
  const badPhrases = [
    /^(aqui (est[aá]|vai) (o|a) (texto|vers[aã]o)[^\n]*:?\s*)/i,
    /^(segue (abaixo|o texto)[^\n]*:?\s*)/i,
    /^(texto humanizado\s*:?\s*)/i,
    /^(vers[aã]o humanizada\s*:?\s*)/i,
    /^(claro[!,.]\s*)/i,
  ];
  for (const rx of badPhrases) t = t.replace(rx, "");
  // limpa espaços múltiplos e linhas vazias excessivas
  t = t.replace(/[ \t]+\n/g, "\n");
  t = t.replace(/\n{3,}/g, "\n\n");
  return t.trim();
}

function hasDirtyMarkers(text: string): boolean {
  return (
    /\*\*/.test(text) ||
    /^#{1,6}\s/m.test(text) ||
    /```/.test(text) ||
    /<\/?[a-zA-Z][^>]*>/.test(text) ||
    /(texto humanizado|segue abaixo|espero que (ajude|isso ajude)|como (uma )?ia)/i.test(text)
  );
}

async function callClaude(system: string, user: string, apiKey: string, model: string): Promise<string> {
  let lastErr: Error | null = null;
  // até 3 tentativas com backoff curto — cobre 429 / 529 (overloaded) / 5xx
  for (let attempt = 0; attempt < 3; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 100_000);
    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 8000,
          system,
          messages: [{ role: "user", content: user }],
        }),
        signal: ac.signal,
      });
      if (resp.ok) {
        const data = await resp.json();
        const text = (data?.content?.[0]?.text ?? "").trim();
        if (!text) throw new Error("EMPTY");
        return text;
      }
      const errText = await resp.text();
      console.error("[humanizar-texto] Claude error", resp.status, errText.slice(0, 300));
      const retryable = resp.status === 429 || resp.status === 529 || resp.status >= 500;
      lastErr = new Error(
        resp.status === 429
          ? "RATE_LIMIT"
          : retryable
          ? "OVERLOADED"
          : `Claude ${resp.status}: ${errText.slice(0, 200)}`,
      );
      if (!retryable) throw lastErr;
    } catch (e) {
      lastErr = e as Error;
      if (lastErr.message?.startsWith("Claude 4")) throw lastErr;
    } finally {
      clearTimeout(timer);
    }
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  throw lastErr ?? new Error("Falha ao chamar o modelo");
}


// Divide texto em blocos por parágrafo, respeitando CHUNK_CHARS
function splitIntoChunks(text: string, maxSize = CHUNK_CHARS): string[] {
  if (text.length <= maxSize) return [text];
  const paragraphs = text.split(/\n{2,}/);
  const chunks: string[] = [];
  let cur = "";
  for (const p of paragraphs) {
    if ((cur + "\n\n" + p).length > maxSize && cur) {
      chunks.push(cur);
      cur = p;
    } else {
      cur = cur ? cur + "\n\n" + p : p;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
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
      { global: { headers: { Authorization: authHeader } } },
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const texto: string = (body.texto ?? "").toString();
    if (!texto.trim()) {
      return new Response(JSON.stringify({ error: "Texto vazio" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (texto.length > MAX_CHARS) {
      return new Response(
        JSON.stringify({ error: `Texto muito longo. Máximo ${MAX_CHARS} caracteres.` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const tipo = (body.tipo as string) || "juridico";
    const tom = (body.tom as string) || "natural";
    const nivel = (body.nivel as string) || "juridico_profissional";
    const tamanho = (body.tamanho as string) || "manter";
    const modo = (body.modo as string) || "humanizar"; // "humanizar" | "reduzir_ia"
    const instrucoesExtra = (body.instrucoes_personalizadas ?? "").toString().slice(0, 2000);

    let system = buildSystemPrompt({ tipo, tom, nivel, tamanho });
    if (modo === "reduzir_ia") {
      system +=
        "\n\nMODO ADICIONAL: o texto abaixo foi identificado como tendo aparência de gerado por IA. Reduza padrões artificiais: varie o comprimento das frases, evite conectivos previsíveis ('além disso', 'ademais', 'em suma', 'por fim'), evite paralelismos excessivos e estruturas simétricas, elimine expressões genéricas. Preserve 100% do conteúdo factual, jurídico, numérico e das partes.";
    }
    if (body.variacao) {
      system +=
        "\n\nNOVA VERSÃO: produza uma redação SENSIVELMENTE DIFERENTE de qualquer versão anterior — outras escolhas lexicais, outra ordem de frases e outra articulação dos parágrafos. O conteúdo factual, jurídico, numérico e as partes devem permanecer idênticos.";
    }
    if (instrucoesExtra) system += `\n\nInstruções adicionais do usuário: ${instrucoesExtra}`;

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY não configurada" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const model = Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-4-6";

    // O cliente já envia o texto em blocos pequenos (parte/total). Mesmo assim,
    // dividimos aqui por segurança — mas SEM retentativas em cascata, para não
    // estourar o tempo limite da função (era a causa de "connection closed").
    const parte = Number(body.parte) || 0;
    const total = Number(body.total) || 0;
    const userId = (claimsData.claims as Record<string, unknown>).sub ?? "unknown";
    const t0 = Date.now();
    console.log(
      `[humanizar-texto] start user=${userId} model=${model} chars=${texto.length} tipo=${tipo} nivel=${nivel} tamanho=${tamanho} modo=${modo} variacao=${!!body.variacao}`,
    );

    const chunks = splitIntoChunks(texto);
    const outParts: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const rotulo = total > 1 ? `Parte ${parte || i + 1} de ${total || chunks.length}. ` : "";
      const userMsg = rotulo
        ? `${rotulo}Reescreva apenas esta parte mantendo continuidade natural, sem repetir cabeçalhos, introduções ou conclusões:\n\n${chunk}`
        : chunk;

      const raw = await callClaude(system, userMsg, ANTHROPIC_API_KEY, model);
      const cleaned = sanitize(raw);
      if (!cleaned) throw new Error("Resposta vazia do modelo");
      outParts.push(cleaned);
    }

    const resultado = outParts.join("\n\n");
    console.log(
      `[humanizar-texto] ok user=${userId} blocos=${chunks.length} out=${resultado.length} ms=${Date.now() - t0}`,
    );
    return new Response(
      JSON.stringify({ resultado, modelo: model, blocos: chunks.length, sujo: hasDirtyMarkers(resultado) }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    const msg = (e as Error).message || "Erro desconhecido";
    console.error("[humanizar-texto] fatal", msg);
    const status = msg === "RATE_LIMIT" ? 429 : msg === "OVERLOADED" ? 503 : 500;
    const friendly =
      msg === "RATE_LIMIT"
        ? "Limite de requisições da IA atingido. Aguarde alguns segundos e tente novamente."
        : msg === "OVERLOADED"
        ? "A IA está sobrecarregada neste momento. Tente novamente em instantes."
        : msg.includes("aborted") || msg.includes("Timeout")
        ? "O bloco demorou demais para ser processado. Tente com um texto menor."
        : msg;
    return new Response(JSON.stringify({ error: friendly }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
