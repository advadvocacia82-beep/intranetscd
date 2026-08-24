import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM = `Você é um secretário executivo especializado em atas de reunião de escritórios de advocacia no Brasil.
A partir da transcrição fornecida, produza uma ATA DE REUNIÃO completa, formal e objetiva, em português do Brasil, no formato Markdown, com EXATAMENTE estas seções:

# ATA DE REUNIÃO
**Título:** (tema principal)
**Data e hora:** (extraia da transcrição; se não houver, escreva "Não informado")
**Local:** (extraia; se não houver, "Reunião remota")

## 1. Participantes
Lista com marcadores, um nome por linha (extraia os nomes citados na transcrição).

## 2. Pauta
Lista dos assuntos tratados.

## 3. Resumo executivo
Parágrafo único de 4 a 8 linhas.

## 4. Desenvolvimento por tópico
Um subtítulo "### " por tópico, com o que foi discutido.

## 5. Decisões tomadas
Lista numerada e inequívoca das decisões.

## 6. Tarefas por responsável
Para cada responsável, um subtítulo "### Nome" e abaixo lista de tarefas no formato "- Tarefa — Prazo: dd/mm/aaaa (ou 'a definir')".

Regras: não invente fatos; use "Não informado" quando faltar dado; mantenha linguagem formal; não inclua comentários fora da ata.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { transcricao, titulo, data_reuniao } = await req.json();
    if (!transcricao || String(transcricao).trim().length < 40) {
      return new Response(JSON.stringify({ error: "Transcrição muito curta ou vazia" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");

    const contexto = [
      titulo ? `Título sugerido: ${titulo}` : null,
      data_reuniao ? `Data informada: ${data_reuniao}` : null,
      "TRANSCRIÇÃO:",
      String(transcricao).slice(0, 180000),
    ].filter(Boolean).join("\n");

    // Fallback: se os créditos do gateway acabarem (402) ou houver limite (429),
    // gera a ata com Claude usando a chave própria do escritório.
    async function viaAnthropic(): Promise<string> {
      if (!anthropicKey) throw new Error("Créditos de IA esgotados e nenhuma chave alternativa configurada.");
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 8000,
          system: SYSTEM,
          messages: [{ role: "user", content: contexto }],
        }),
      });
      if (!r.ok) {
        const t = await r.text();
        console.error("[atas] erro anthropic", r.status, t);
        throw new Error(`Falha ao gerar a ata (Claude ${r.status})`);
      }
      const j = await r.json();
      return (j?.content ?? []).map((b: any) => b?.text ?? "").join("\n");
    }

    let markdown = "";

    if (!apiKey) {
      markdown = await viaAnthropic();
    } else {
      const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "google/gemini-2.5-pro",
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: contexto },
          ],
        }),
      });

      if (resp.status === 402 || resp.status === 429) {
        console.warn("[atas] gateway indisponível:", resp.status, "— usando Claude");
        markdown = await viaAnthropic();
      } else if (!resp.ok) {
        const t = await resp.text();
        console.error("[atas] erro gateway", resp.status, t);
        markdown = await viaAnthropic();
      } else {
        const json = await resp.json();
        markdown = json?.choices?.[0]?.message?.content ?? "";
      }
    }


    const json = await resp.json();
    const markdown: string = json?.choices?.[0]?.message?.content ?? "";
    if (!markdown.trim()) throw new Error("A IA não retornou conteúdo");

    // participantes extraídos da seção 1
    const participantes: string[] = [];
    const bloco = markdown.split(/##\s*1\.\s*Participantes/i)[1]?.split(/\n##\s/)[0] ?? "";
    for (const line of bloco.split("\n")) {
      const m = line.match(/^\s*[-*•]\s*(.+)$/);
      if (m) participantes.push(m[1].replace(/\*\*/g, "").trim());
    }

    return new Response(JSON.stringify({ markdown, participantes }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[generate-meeting-minutes]", e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
