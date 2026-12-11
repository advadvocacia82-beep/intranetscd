/**
 * Análise das tarefas por IA para o Painel de Tarefas.
 * - colaborador comum: só a própria análise;
 * - administrador: de qualquer colaborador e da equipe.
 * Os dados são lidos aqui no servidor (nunca confiamos no que a tela manda) e a
 * análise fica guardada em `analises_ia`: uma por pessoa/equipe por dia.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";
import { diaFortaleza } from "../_shared/tarefas-painel-core.ts";
import { carregarColaboradores, carregarTarefas } from "../_shared/tarefas-dados.ts";
import { obterAnalise } from "../_shared/tarefas-ia.ts";
import { GatewayBlocked } from "../_shared/docai/ai.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  let ctx;
  try { ctx = await requireApprovedUser(req); }
  catch (r) { if (r instanceof Response) return r; throw r; }
  if (ctx.isServiceRole || !ctx.userId) return json({ error: "Use pela intranet." }, 403);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const escopo = body?.escopo === "equipe" ? "equipe" : "colaborador";

  try {
    const { data: admin } = await sb.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
    const isAdmin = !!admin;
    const forcar = !!body?.forcar && isAdmin; // refazer no mesmo dia: só administrador
    const hoje = diaFortaleza();
    const colabs = await carregarColaboradores(sb);

    if (escopo === "equipe") {
      if (!isAdmin) return json({ error: "A visão da equipe é só para administradores." }, 403);
      const tarefas = await carregarTarefas(sb);
      const r = await obterAnalise(sb, { escopo: "equipe", colaboradores: colabs }, tarefas, hoje, { forcar, userId: ctx.userId });
      return json({ ok: true, escopo, ...r });
    }

    const proprio = colabs.find((c) => c.intranet_user_id === ctx.userId) || null;
    const pedido = String(body?.colaborador_id || "") || proprio?.id || "";
    if (!pedido) return json({ error: "Seu usuário não está vinculado a um colaborador do ADVBox." }, 404);
    if (!isAdmin && pedido !== proprio?.id) return json({ error: "Você só pode ver a sua própria análise." }, 403);
    const alvo = colabs.find((c) => c.id === pedido);
    if (!alvo) return json({ error: "Colaborador não encontrado ou inativo." }, 404);

    const tarefas = await carregarTarefas(sb);
    const r = await obterAnalise(sb, { escopo: "colaborador", colaborador: alvo }, tarefas, hoje, { forcar, userId: ctx.userId });
    return json({ ok: true, escopo, colaborador: { id: alvo.id, nome: alvo.nome }, ...r });
  } catch (e) {
    if (e instanceof GatewayBlocked) return json({ error: "A IA está indisponível agora (chave ou créditos da OpenAI)." }, 503);
    console.error("[analisar-tarefas]", e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
