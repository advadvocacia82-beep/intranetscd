const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const key = Deno.env.get("OPENAI_API_KEY")!;
  const out: any = {};

  async function test(name: string, body: any) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) { out[name] = { status: r.status, err: (await r.text()).slice(0, 300) }; return; }
      if (body.stream) {
        const txt = await r.text();
        let content = "";
        for (const line of txt.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const j = line.slice(6).trim();
          if (j === "[DONE]") continue;
          try { content += JSON.parse(j).choices?.[0]?.delta?.content ?? ""; } catch {}
        }
        out[name] = { status: 200, streamedContent: content.slice(0, 200), len: content.length };
      } else {
        const j = await r.json();
        out[name] = { status: 200, content: j.choices?.[0]?.message?.content?.slice(0, 200), finish: j.choices?.[0]?.finish_reason, usage: j.usage };
      }
    } catch (e) { out[name] = { error: String(e) }; }
  }

  const msgs = [{ role: "system", content: "Você é um advogado especialista. Responda tecnicamente." }, { role: "user", content: "Explique em 2 frases o que é prescrição intercorrente." }];

  // A) 5.6 with realistic budget, NO reasoning_effort
  await test("A_sol_4096_noEffort", { model: "gpt-5.6-sol", max_completion_tokens: 4096, stream: false, messages: msgs });
  // B) 5.6 with reasoning_effort none
  await test("B_sol_4096_effortNone", { model: "gpt-5.6-sol", max_completion_tokens: 4096, reasoning_effort: "none", stream: false, messages: msgs });
  // C) small budget = reasoning eats it
  await test("C_sol_smallBudget", { model: "gpt-5.6-sol", max_completion_tokens: 200, stream: false, messages: msgs });
  // D) temperature rejected?
  await test("D_sol_withTemperature", { model: "gpt-5.6-sol", max_completion_tokens: 500, temperature: 0.7, stream: false, messages: msgs });
  // E) max_tokens (wrong field) rejected?
  await test("E_sol_maxTokensField", { model: "gpt-5.6-sol", max_tokens: 500, stream: false, messages: msgs });
  // F) streaming with effort none
  await test("F_sol_stream_effortNone", { model: "gpt-5.6-sol", max_completion_tokens: 1000, reasoning_effort: "none", stream: true, stream_options: { include_usage: true }, messages: msgs });
  // G) streaming without effort
  await test("G_sol_stream_noEffort", { model: "gpt-5.6-sol", max_completion_tokens: 1000, stream: true, stream_options: { include_usage: true }, messages: msgs });

  return new Response(JSON.stringify(out, null, 2), { headers: { ...cors, "Content-Type": "application/json" } });
});
