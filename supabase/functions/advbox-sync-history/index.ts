import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

import { paginateUntilEmpty, startSyncRun, finishSyncRun, syncEmAndamento } from "../_shared/advbox.ts";
import { categoriaDe, conclusaoAdvbox } from "../_shared/tarefas-painel-core.ts";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { avisarNovasAposColeta } from "../_shared/tarefas-novas.ts";

const ADVBOX_BASE = "https://app.advbox.com.br/api/v1";

async function advboxGet(endpoint: string, token: string, params?: Record<string, string>) {
  const url = new URL(`${ADVBOX_BASE}/${endpoint}`);
  if (params) Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ADVBOX ${endpoint}: ${res.status} ${text.slice(0, 200)}`);
  }
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verify user
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const token = authHeader.replace("Bearer ", "");
    // Chamada agendada (orquestrador) usa a chave de serviço; usuários usam a sessão.
    const isService = token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
      || (!!Deno.env.get("LOVABLE_CRON_SECRET") && authenticateCronRequest(req) === null);
    const { data: claimsData, error: claimsError } = isService ? { data: { claims: { role: "service_role" } }, error: null } : await supabaseUser.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const advboxToken = Deno.env.get("ADVBOX_API_TOKEN");
    if (!advboxToken) {
      return new Response(JSON.stringify({ error: "ADVBOX_API_TOKEN not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fonte única: listagem de tarefas do ADVBox (/posts). A antiga varredura de
    // history/{processo} estourava o limite da API (milhares de erros) e não trazia nada.
    // Uma coleta de cada vez (clique no botão + agendamento juntos dividiam o limite do ADVBox).
    if (await syncEmAndamento(supabaseAdmin, "advbox-tarefas-cache-sync", 10)) {
      return new Response(JSON.stringify({ success: true, skipped: "Sincronização já em andamento" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const runId = await startSyncRun(supabaseAdmin, "advbox-tarefas-cache-sync");
    const startedAt = Date.now();
    let posts: any[] = [];
    let totalAnunciado = 0;
    let coletaCompleta = false;
    let falhasPagina = 0;
    try {
      // Anda até a lista acabar: o total anunciado pelo ADVBox é inflado e não serve para saber se veio tudo.
      // A API aceita até 1000 por página: a lista inteira vem em poucas chamadas.
      const r = await paginateUntilEmpty("posts", advboxToken, { pageSize: 1000 });
      posts = r.items; totalAnunciado = r.declaredTotal; coletaCompleta = r.complete; falhasPagina = r.failedPages;
    } catch (e) {
      await finishSyncRun(supabaseAdmin, runId, "error", 0, (e as Error).message);
      throw e;
    }
    console.log(`[sync-history] ${posts.length} itens recebidos de /posts (anunciado ${totalAnunciado}, completa=${coletaCompleta})`);
    let synced = 0;
    let errors = 0;
    let primeiroErro = "";
    const agora = new Date().toISOString();
    const porCategoria: Record<string, number> = { tarefa: 0, comentario: 0, alerta: 0 };
    let concluidasAdvbox = 0;
    const mapear = (p: any) => {
      const users = Array.isArray(p.users) ? p.users : [];
      const responsaveis = users.map((u: any) => ({
        user_id: Number(u?.user_id) || 0, name: u?.name ?? null, completed: u?.completed || null,
        urgent: u?.urgent ? 1 : 0, important: u?.important ? 1 : 0,
      })).filter((u: any) => u.user_id > 0);
      // Concluída = todos os responsáveis concluíram; a data é a que o ADVBox informa.
      const concluida = users.length > 0 && users.every((u: any) => !!u?.completed);
      const concluidaEm = concluida ? conclusaoAdvbox(responsaveis) : null;
      const lw = p.lawsuit || {};
      const categoria = categoriaDe({ task: p.task });
      return {
        advbox_task_id: String(p.id),
        lawsuit_id: p.lawsuits_id ?? lw.id ?? 0,
        process_number: lw.process_number || "",
        task: p.task || "",
        comments: p.notes || "",
        local: p.local || "",
        start: p.date || "",
        date_deadline: p.date_deadline || "",
        created_at_advbox: p.created_at || "",
        // `author` NÃO entra aqui: a listagem não traz quem criou; ele é preenchido depois pelo histórico do processo.
        responsible: users.map((u: any) => u?.name).filter(Boolean).join(", "),
        responsible_user_ids: responsaveis.map((u: any) => u.user_id),
        customers_display: (lw.customers || []).map((c: any) => c?.name).filter(Boolean).join(", "),
        status: concluida ? "completed" : "pending",
        synced_at: agora,
        // colunas novas (migration 20261212090000)
        categoria,
        responsaveis,
        concluida_em: concluidaEm,
        conclusao_origem: concluida ? "advbox" : null,
      };
    };
    const rows = posts.map(mapear);

    // Concluídas dos últimos 35 dias, pedidas ao ADVBox pelo filtro de data de conclusão: é daqui que vem
    // a data REAL de cada conclusão (a listagem geral pode não trazer as já concluídas).
    let concluidasPeriodo = 0;
    let concluidasOk = false;
    try {
      const hojeF = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
      const ini = new Date(Date.now() - 35 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
      const rc = await paginateUntilEmpty("posts", advboxToken, { pageSize: 1000, params: { completed_start: ini, completed_end: hojeF } });
      concluidasOk = rc.complete;
      const jaTem = new Set(rows.map((r) => r.advbox_task_id));
      for (const p of rc.items) {
        const r = mapear(p);
        // Só entra o que o ADVBox confirma como concluído (se o filtro for ignorado, nada pendente é duplicado).
        if (r.status !== "completed" || jaTem.has(r.advbox_task_id)) continue;
        jaTem.add(r.advbox_task_id);
        rows.push(r);
        concluidasPeriodo++;
      }
    } catch (e) {
      console.warn("[sync-history] concluídas do período não coletadas:", (e as Error).message);
    }
    for (const r of rows) { porCategoria[r.categoria]++; if (r.status === "completed") concluidasAdvbox++; }
    // Enquanto a migration nova não estiver aplicada, grava só as colunas antigas (a coleta não pode parar por isso).
    let legado = false;
    const semNovas = (r: any) => {
      const { categoria: _c, responsaveis: _r, concluida_em: _d, conclusao_origem: _o, ...resto } = r;
      return resto;
    };
    for (let j = 0; j < rows.length; j += 200) {
      const chunk = rows.slice(j, j + 200);
      let { error } = await supabaseAdmin
        .from("advbox_tarefas_cache")
        .upsert(legado ? chunk.map(semNovas) : chunk, { onConflict: "lawsuit_id,advbox_task_id" });
      if (error && !legado && /categoria|responsaveis|concluida_em|conclusao_origem|schema cache|PGRST204|42703/i.test(`${(error as any).code} ${error.message}`)) {
        legado = true;
        console.warn("[sync-history] colunas novas ausentes — gravando no formato antigo:", error.message);
        ({ error } = await supabaseAdmin
          .from("advbox_tarefas_cache")
          .upsert(chunk.map(semNovas), { onConflict: "lawsuit_id,advbox_task_id" }));
      }
      if (error) { errors++; primeiroErro ||= error.message; console.error("[sync-history] upsert:", error.message); }
      else synced += chunk.length;
    }
    // Não espera outro tick nem a busca demorada de autores para avisar novas tarefas.
    if (!legado && synced > 0) {
      try {
        await avisarNovasAposColeta(supabaseAdmin, Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      } catch (e) {
        console.warn("[sync-history] aviso imediato não concluído:", (e as Error).message);
        // O agendamento existente permanece como recuperação, sem repetir tarefas já avisadas.
      }
    }
    const allLawsuits = new Set(rows.map((r) => r.lawsuit_id));

    // Quando a coleta veio COMPLETA, tarefa pendente que sumiu da listagem foi concluída ou excluída
    // no ADVBox: fecha com a data de agora e marca a origem "ausente". Coleta parcial nunca fecha nada.
    let completedMarked = 0;
    const completa = coletaCompleta && posts.length > 0 && errors === 0;
    if (completa) {
      // Processo atual de cada tarefa viva (a mesma tarefa pode ter mudado de processo no ADVBox).
      const vivos = new Map(rows.map((r) => [r.advbox_task_id, Number(r.lawsuit_id)]));
      // Paginado: o banco devolve no máximo 1000 linhas por consulta.
      const abertos: any[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await supabaseAdmin
          .from("advbox_tarefas_cache").select("id, advbox_task_id, lawsuit_id").eq("status", "pending")
          .order("id", { ascending: true }).range(de, de + 999);
        if (error) { errors++; primeiroErro ||= error.message; console.error("[sync-history] ler pendentes:", error.message); break; }
        abertos.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const sumiram = abertos.filter((a: any) => !vivos.has(String(a.advbox_task_id))).map((a: any) => a.id);
      // Mesma tarefa gravada sob o processo antigo: é cópia velha, não conclusão — remove.
      const copiasVelhas = abertos
        .filter((a: any) => vivos.has(String(a.advbox_task_id)) && vivos.get(String(a.advbox_task_id)) !== Number(a.lawsuit_id))
        .map((a: any) => a.id);
      for (let j = 0; j < copiasVelhas.length; j += 200) {
        const { error } = await supabaseAdmin.from("advbox_tarefas_cache").delete().in("id", copiasVelhas.slice(j, j + 200));
        if (error) { errors++; primeiroErro ||= error.message; console.error("[sync-history] remover cópias:", error.message); }
      }
      // Trava de segurança: se "sumiu" mais da metade das pendentes, algo está errado com a listagem — não fecha nada.
      if (sumiram.length > 20 && sumiram.length > abertos.length / 2) {
        errors++; primeiroErro ||= `${sumiram.length} de ${abertos.length} pendentes sumiram da lista de uma vez: nada foi fechado por segurança`;
        console.error("[sync-history]", primeiroErro);
      } else {
        for (let j = 0; j < sumiram.length; j += 200) {
          const ids = sumiram.slice(j, j + 200);
          const patch: any = legado ? { status: "completed", synced_at: agora } : { status: "completed", synced_at: agora, conclusao_origem: "ausente" };
          const { error } = await supabaseAdmin.from("advbox_tarefas_cache").update(patch).in("id", ids);
          if (error) { errors++; primeiroErro ||= error.message; console.error("[sync-history] concluir:", error.message); }
          else completedMarked += ids.length;
        }
      }
    }
    // Quem criou cada tarefa: só o histórico por processo informa (GET /history/{processo}). Vai aos poucos
    // (até 15 processos por coleta, para não gastar o limite de 30 consultas/min), sempre os que nunca foram
    // consultados ou foram há mais tempo. Falha aqui não afeta a coleta.
    const autores = { processos: 0, preenchidos: 0, erro: "" };
    if (!legado) {
      try {
        const { data: faltam, error: eF } = await supabaseAdmin.from("advbox_tarefas_cache")
          .select("id, lawsuit_id, task, created_at_advbox, autor_buscado_em")
          .eq("status", "pending").eq("categoria", "tarefa").gt("lawsuit_id", 0).or("author.is.null,author.eq.")
          .order("autor_buscado_em", { ascending: true, nullsFirst: true }).limit(400);
        if (eF) throw new Error(eF.message);
        const porProcesso = new Map<number, any[]>();
        for (const t of (faltam || []) as any[]) {
          if (!porProcesso.has(t.lawsuit_id) && porProcesso.size >= 15) continue;
          porProcesso.set(t.lawsuit_id, [...(porProcesso.get(t.lawsuit_id) ?? []), t]);
        }
        const chave = (tarefa: unknown, criada: unknown) => `${String(tarefa ?? "").trim().toUpperCase()}|${String(criada ?? "").slice(0, 16)}`;
        for (const [processo, lista] of porProcesso) {
          if (Date.now() - startedAt > 100_000) break;
          autores.processos++;
          let hist: any[] = [];
          try { hist = (await advboxGet(`history/${processo}`, advboxToken, { status: "pending" }))?.data ?? []; }
          catch (e) { autores.erro ||= (e as Error).message.slice(0, 200); }
          const autorDe = new Map<string, string>();
          for (const h of Array.isArray(hist) ? hist : []) if (h?.author) autorDe.set(chave(h.task, h.created_at), String(h.author));
          for (const t of lista) {
            const autor = autorDe.get(chave(t.task, t.created_at_advbox)) || null;
            await supabaseAdmin.from("advbox_tarefas_cache")
              .update(autor ? { author: autor, autor_buscado_em: agora } : { autor_buscado_em: agora }).eq("id", t.id);
            if (autor) autores.preenchidos++;
          }
          await new Promise((r) => setTimeout(r, 600));
        }
      } catch (e) {
        autores.erro ||= (e as Error).message.slice(0, 200);
        console.warn("[sync-history] autores:", autores.erro);
      }
    }
    const tudoCerto = errors === 0 && completa;
    await finishSyncRun(
      supabaseAdmin, runId, tudoCerto ? "success" : "partial", synced,
      errors ? `${errors} erro(s): ${primeiroErro}`.slice(0, 500)
        : (!completa ? `Coleta interrompida: ${posts.length} itens recebidos antes de o ADVBox parar de responder` : undefined),
      {
        // `total` = o que a listagem realmente entrega; `total_anunciado` = número (inflado) que o ADVBox declara.
        total: posts.length, total_anunciado: totalAnunciado, received: posts.length, completed_marked: completedMarked,
        failed_pages: falhasPagina, por_categoria: porCategoria, concluidas_advbox: concluidasAdvbox, formato_antigo: legado,
        concluidas_35_dias: concluidasPeriodo, concluidas_35_dias_ok: concluidasOk, autores,
      },
    );

    console.log(`Sync complete: ${synced} tasks synced, ${errors} errors`);

    return new Response(
      JSON.stringify({ success: true, completa: tudoCerto, synced, errors, erro: primeiroErro || null, lawsuits: allLawsuits.size, tasks_found: posts.length, total_anunciado: totalAnunciado, por_categoria: porCategoria, tasks_completed: completedMarked }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("advbox-sync-history error:", error);
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
