// TEMPORÁRIO — valida a ferramenta nativa de busca na web da Anthropic
// (tool "web_search_20250305") e a captura de fontes no stream.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return new Response(JSON.stringify({ error: "sem ANTHROPIC_API_KEY" }), { status: 500, headers: corsHeaders });

  const { pergunta = "Qual é o valor do salário mínimo vigente no Brasil hoje?", max_uses = 5 } =
    await req.json().catch(() => ({}));

  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1024,
      stream: true,
      messages: [{ role: "user", content: pergunta }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses }],
    }),
  });

  if (!resp.ok) {
    const t = await resp.text();
    return new Response(JSON.stringify({ status: resp.status, body: t.slice(0, 500) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const fontes: any[] = [];
  const vistas = new Set<string>();
  let texto = "";
  const reader = resp.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, i).replace(/\r$/, "");
      buf = buf.slice(i + 1);
      if (!line.startsWith("data: ")) continue;
      try {
        const evt = JSON.parse(line.slice(6));
        if (evt.type === "content_block_start" && evt.content_block?.type === "web_search_tool_result") {
          for (const r of evt.content_block.content ?? []) {
            if (r?.type === "web_search_result" && !vistas.has(r.url)) {
              vistas.add(r.url);
              fontes.push({ title: r.title, url: r.url, page_age: r.page_age ?? null });
            }
          }
        } else if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta") {
          texto += evt.delta.text;
        }
      } catch { /* ignore */ }
    }
  }

  return new Response(JSON.stringify({ fontes_total: fontes.length, fontes, resposta: texto.slice(0, 1200) }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
