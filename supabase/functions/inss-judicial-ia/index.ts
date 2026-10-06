// IA do INSS Judicial: lê dados, movimentações, prazos, documentos anexados
// e os documentos indexados do cliente (docai_chunks) antes de responder.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const PROMPTS: Record<string, string> = {
  analisar: `Você é advogado previdenciarista sênior. Use SOMENTE os dados fornecidos (cadastro, movimentações, prazos, decisões, cálculos, RPV e trechos de documentos). Não invente fatos. Quando algo não constar, diga "não consta nos dados".
Responda em markdown com exatamente estas seções numeradas:
1. Resumo atual do processo
2. Situação processual
3. Última movimentação relevante
4. Providência necessária
5. Prazo existente
6. Risco de perda de prazo (Baixo/Médio/Alto, com justificativa)
7. Próximo passo recomendado
8. Documentos faltantes
9. Possibilidade de petição
10. Orientação resumida para repassar ao cliente
Ao final, liste "Documentos consultados" com os nomes dos arquivos usados.`,
  explicar: `Transforme o último andamento judicial em uma mensagem curta e simples para WhatsApp ao cliente, sem juridiquês, cordial, no máximo 6 linhas, começando com "Olá, Sr(a). <primeiro nome>." Diga o que aconteceu, o que vem agora e se o cliente precisa fazer algo. Não invente fatos. Responda só com a mensagem.`,
  peticao: `Você é advogado previdenciarista. Com base APENAS nos dados e documentos fornecidos, redija a minuta da petição mais adequada para a fase atual (indique qual no título). Use linguagem jurídica formal, estrutura completa (endereçamento, qualificação resumida, fatos, fundamentos, pedidos). Marque com [COMPLETAR] o que faltar.`,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    try { await requireApprovedUser(req); } catch (r) { if (r instanceof Response) return r; throw r; }
    const { processo_id, modo = "analisar" } = await req.json();
    if (!processo_id || !PROMPTS[modo]) return json({ error: "Parâmetros inválidos" }, 400);

    const auth = req.headers.get("Authorization") ?? "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: p, error } = await sb.from("inss_judicial_processos").select("*").eq("id", processo_id).maybeSingle();
    if (error || !p) return json({ error: "Processo não encontrado ou sem permissão" }, 404);
    const [{ data: movs }, { data: prazos }, { data: docs }] = await Promise.all([
      sb.from("inss_judicial_movimentacoes").select("data,tipo,descricao,documento,responsavel").eq("processo_id", processo_id).order("data", { ascending: false }).limit(60),
      sb.from("inss_judicial_prazos").select("tipo,data_intimacao,data_final,dias,dias_uteis,providencia,status,responsavel").eq("processo_id", processo_id).order("data_final"),
      sb.from("inss_judicial_documentos").select("categoria,nome").eq("processo_id", processo_id),
    ]);

    // Documentos reais do cliente indexados (Drive)
    let trechos = "";
    const nomesArquivos = new Set<string>();
    if (p.cliente_advbox_id && modo !== "explicar") {
      const { data: chunks } = await admin
        .from("docai_chunks")
        .select("file_name,document_type,page_number,content")
        .eq("client_id", p.cliente_advbox_id)
        .order("file_name")
        .limit(120);
      let total = 0;
      for (const c of chunks ?? []) {
        if (total > 45000) break;
        const t = `\n[${c.file_name}${c.page_number ? ` p.${c.page_number}` : ""} — ${c.document_type ?? ""}]\n${String(c.content).slice(0, 1500)}`;
        total += t.length; trechos += t; nomesArquivos.add(c.file_name);
      }
    }

    const { pericias, audiencias, decisao, recursos, cumprimento, rpv, implantacao, ultima_analise_ia, ...dados } = p;
    const contexto = `DADOS DO PROCESSO:\n${JSON.stringify(dados, null, 1)}
PERÍCIAS: ${JSON.stringify(pericias)}
AUDIÊNCIAS: ${JSON.stringify(audiencias)}
DECISÃO/SENTENÇA: ${JSON.stringify(decisao)}
RECURSOS: ${JSON.stringify(recursos)}
CUMPRIMENTO DE SENTENÇA: ${JSON.stringify(cumprimento)}
RPV/PRECATÓRIO: ${JSON.stringify(rpv)}
IMPLANTAÇÃO: ${JSON.stringify(implantacao)}
MOVIMENTAÇÕES (mais recentes primeiro): ${JSON.stringify(movs ?? [])}
PRAZOS: ${JSON.stringify(prazos ?? [])}
DOCUMENTOS ANEXADOS AO PROCESSO: ${JSON.stringify(docs ?? [])}
DATA DE HOJE: ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" })}
TRECHOS DOS DOCUMENTOS DO CLIENTE (${nomesArquivos.size} arquivos):${trechos || "\nNão foram encontrados documentos indexados vinculados a este cliente."}`;

    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("LOVABLE_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modo === "explicar" ? "google/gemini-2.5-flash" : "google/gemini-2.5-pro",
        messages: [{ role: "system", content: PROMPTS[modo] }, { role: "user", content: contexto }],
      }),
    });
    if (r.status === 429) return json({ error: "Muitas solicitações. Tente em instantes." }, 429);
    if (r.status === 402) return json({ error: "Créditos de IA esgotados." }, 402);
    if (!r.ok) return json({ error: "Falha na IA" }, 500);
    const out = await r.json();
    const texto = out.choices?.[0]?.message?.content ?? "";
    if (modo === "analisar") await sb.from("inss_judicial_processos").update({ ultima_analise_ia: texto }).eq("id", processo_id);
    return json({ texto, documentos_consultados: [...nomesArquivos] });
  } catch (e) {
    console.error("inss-judicial-ia", e);
    return json({ error: "Erro inesperado" }, 500);
  }
});
