// Pesquisa de Satisfação pública (sem login). GET devolve só o link do Google; POST valida e grava com service role.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const COMO = ["Indicação de cliente", "Indicação de amigo ou familiar", "Instagram", "Facebook", "Google", "WhatsApp", "Evento ou palestra", "Outro"];
const MOTIVOS = ["Confiança", "Especialização na área", "Indicação", "Atendimento humanizado", "Resultados de outros clientes", "Localização", "Honorários", "Outro"];
const AREAS = ["Direitos do Autista / Saúde", "Previdenciário (INSS)", "Trabalhista", "Bancário / Consumidor", "Família", "Cível", "Outra"];
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "") || null;
const nota = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10 ? (v as number) : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await sb.from("avaliacao_config").select("nome_empresa, google_review_url").eq("id", true).maybeSingle();
  const config = { nome_empresa: cfg?.nome_empresa ?? "SCD Advocacia", google_review_url: cfg?.google_review_url ?? null };
  try {
    const body = await req.json().catch(() => ({}));
    if (body?.acao !== "enviar") return json({ config });
    const r = body.resposta ?? {};
    const como = COMO.includes(r.como_conheceu) ? r.como_conheceu : null;
    const area = AREAS.includes(r.area_juridica) ? r.area_juridica : null;
    const motivos = Array.isArray(r.motivos) ? [...new Set(r.motivos.filter((m: unknown) => MOTIVOS.includes(m as string)))] as string[] : [];
    const notas = { nota_atendimento: nota(r.nota_atendimento), nota_comunicacao: nota(r.nota_comunicacao), nota_geral: nota(r.nota_geral), nota_indicaria: nota(r.nota_indicaria) };
    if (!como || !area || !motivos.length || Object.values(notas).some((n) => n === null)) return json({ error: "Responda todas as perguntas obrigatórias." }, 400);
    const { error } = await sb.from("satisfacao_respostas").insert({
      nome_cliente: txt(r.nome_cliente, 120), como_conheceu: como, quem_indicou: como.startsWith("Indicação") ? txt(r.quem_indicou, 120) : null,
      motivos, area_juridica: area, ...notas, sugestoes: txt(r.sugestoes, 2000),
    });
    if (error) { console.error("[satisfacao] insert:", error.message); return json({ error: "Não foi possível salvar agora. Tente novamente." }, 500); }
    return json({ ok: true, config });
  } catch (e) { console.error("[satisfacao]", (e as Error).message); return json({ error: "Erro inesperado." }, 500); }
});
