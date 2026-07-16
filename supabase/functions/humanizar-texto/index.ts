// Edge function: humanizar-texto
// Recebe texto + opções, chama a API do Claude e devolve texto reescrito.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_CHARS = 30000;

const TIPO_INSTR: Record<string, string> = {
  juridico:
    "Utilize linguagem jurídica profissional e tecnicamente adequada. Preserve integralmente nomes das partes, datas, valores, número do processo, pedidos, artigos de lei, jurisprudências, fatos e fundamentos jurídicos. Não crie fatos, leis, julgados, documentos, provas ou pedidos inexistentes.",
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
  leve: "Faça ajustes leves, preservando ao máximo a estrutura original.",
  moderado: "Faça ajustes moderados na estrutura e vocabulário.",
  profundo:
    "Reescreva profundamente, reorganizando frases e parágrafos, sem alterar informações.",
};

const TAMANHO_INSTR: Record<string, string> = {
  manter: "Mantenha aproximadamente o mesmo tamanho do texto original.",
  resumir: "Resuma o texto, mantendo todas as informações essenciais.",
  expandir:
    "Expanda o texto com desenvolvimento adicional, sem inventar informações novas.",
};

function buildSystemPrompt(opts: {
  tipo?: string;
  tom?: string;
  nivel?: string;
  tamanho?: string;
}) {
  const base =
    "Reescreva o texto apresentado de maneira natural, clara, fluida e profissional. Preserve o significado original e todas as informações importantes. Reduza repetições, construções mecânicas, frases excessivamente previsíveis e expressões genéricas. Varie o tamanho das frases e melhore a ligação entre os parágrafos. Não invente informações, não altere fatos e não inclua comentários sobre o processo de reescrita. Retorne somente o texto final.";
  const parts = [base];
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
        JSON.stringify({
          error: `Texto muito longo. Máximo ${MAX_CHARS} caracteres.`,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const tipo = body.tipo as string | undefined;
    const tom = body.tom as string | undefined;
    const nivel = body.nivel as string | undefined;
    const tamanho = body.tamanho as string | undefined;
    const instrucoesExtra = (body.instrucoes_personalizadas ?? "").toString().slice(0, 2000);

    const system = buildSystemPrompt({ tipo, tom, nivel, tamanho }) +
      (instrucoesExtra ? `\n\nInstruções adicionais do usuário: ${instrucoesExtra}` : "");

    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY não configurada" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const model = Deno.env.get("CLAUDE_MODEL") || "claude-sonnet-4-6";

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 8000,
        system,
        messages: [{ role: "user", content: texto }],
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error("[humanizar-texto] Claude error", resp.status, errText);
      return new Response(
        JSON.stringify({ error: "Falha ao processar com Claude", detail: errText.slice(0, 500) }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const data = await resp.json();
    const resultado = data?.content?.[0]?.text?.trim() ?? "";
    if (!resultado) {
      return new Response(JSON.stringify({ error: "Resposta vazia do Claude" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ resultado, modelo: model }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("[humanizar-texto] fatal", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
