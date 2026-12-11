// Resolve o campo texto "responsible" das tarefas em IDs reais do ADVBox.
// Trata múltiplos responsáveis na mesma tarefa e nomes com grafia diferente.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { norm, nameScore } from "../_shared/vinculo.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const ctx = await requireApprovedUser(req);
    if (!ctx.isServiceRole && !ctx.isAdmin) return json({ error: "Apenas administradores" }, 403);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const { data: colabs } = await supabase
      .from("colaboradores_advbox")
      .select("advbox_user_id, nome")
      .not("advbox_user_id", "is", null);
    const lista = (colabs || []) as { advbox_user_id: number; nome: string | null }[];
    const porNomeExato = new Map<string, number>();
    for (const c of lista) if (c.nome) porNomeExato.set(norm(c.nome), c.advbox_user_id);

    const resolver = (parte: string): number | null => {
      const n = norm(parte);
      if (!n) return null;
      const exato = porNomeExato.get(n);
      if (exato) return exato;
      let best: { id: number; score: number } | null = null;
      for (const c of lista) {
        const s = nameScore(parte, c.nome);
        if (s >= 0.6 && (!best || s > best.score)) best = { id: c.advbox_user_id, score: s };
      }
      return best?.id ?? null;
    };

    // carrega o cache em páginas
    let from = 0;
    const PAGE = 1000;
    let atualizadas = 0, semResolucao = 0, total = 0;
    const naoResolvidos = new Set<string>();

    for (;;) {
      const { data: rows, error } = await supabase
        .from("advbox_tarefas_cache")
        .select("id, responsible, responsible_user_ids")
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      if (!rows || rows.length === 0) break;
      total += rows.length;

      for (const r of rows as { id: string; responsible: string | null; responsible_user_ids: number[] | null }[]) {
        // O ID numérico vindo do ADVBox é a fonte da verdade: palpite pelo nome só preenche quem veio sem ID.
        if ((r.responsible_user_ids || []).length > 0) continue;
        const partes = (r.responsible || "").split(/[,;/]+/).map((p) => p.trim()).filter(Boolean);
        const ids: number[] = [];
        for (const p of partes) {
          const id = resolver(p);
          if (id && !ids.includes(id)) ids.push(id);
          else if (!id) { semResolucao++; naoResolvidos.add(p.toUpperCase()); }
        }
        if (ids.length > 0) {
          await supabase.from("advbox_tarefas_cache").update({ responsible_user_ids: ids }).eq("id", r.id);
          atualizadas++;
        }
      }

      if (rows.length < PAGE) break;
      from += PAGE;
    }

    return json({
      ok: true,
      total_tarefas: total,
      atualizadas,
      responsaveis_nao_resolvidos: semResolucao,
      nomes_nao_resolvidos: [...naoResolvidos].slice(0, 30),
    });
  } catch (e) {
    console.error("[tarefas-responsaveis-vincular]", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
