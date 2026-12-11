// Sincroniza os usuários do ADVBOX -> public.rh_colaboradores (chave: advbox_user_id)
// Nunca duplica: upsert por advbox_user_id. Registra auditoria em rh_sync_runs.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, requireApprovedUser } from "../_shared/auth.ts";

const SETTINGS_URL = "https://app.advbox.com.br/api/v1/settings";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function pick(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const k of keys) {
    const v = obj?.[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return null;
}

// Normaliza datas do ADVBOX (dd/mm/aaaa ou aaaa-mm-dd) para ISO
function toISODate(v: string | null): string | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const ctx = await requireApprovedUser(req);
    if (!ctx.isServiceRole && !ctx.isAdmin) {
      return json({ error: "Apenas administradores podem sincronizar" }, 403);
    }
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: run } = await supabase
    .from("rh_sync_runs")
    .insert({ fonte: "advbox", status: "running" })
    .select("id")
    .single();
  const runId = run?.id as string | undefined;

  let importados = 0, atualizados = 0, erros = 0;
  const errorDetails: string[] = [];

  try {
    const token = Deno.env.get("ADVBOX_API_TOKEN");
    if (!token) throw new Error("ADVBOX_API_TOKEN não configurado");

    const resp = await fetch(SETTINGS_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 LovableIntranet",
      },
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`ADVBOX /settings ${resp.status}: ${text.slice(0, 200)}`);
    }
    const data = await resp.json();
    const users: Record<string, unknown>[] = Array.isArray(data?.users) ? data.users : [];
    console.log(`[rh-sync-advbox] usuários recebidos: ${users.length}`);

    for (const u of users) {
      const advboxId = Number(u.id ?? u.user_id);
      const nome = pick(u, ["name", "user_name", "nome"]);
      if (!advboxId || !nome) {
        erros++;
        errorDetails.push(`Registro sem id/nome: ${JSON.stringify(u).slice(0, 120)}`);
        continue;
      }

      const email = pick(u, ["email", "email_corporativo"]);
      const telefone = pick(u, ["cellphone", "phone", "telefone", "whatsapp"]);
      const cargo = pick(u, ["position", "role", "cargo", "office"]);
      const setor = pick(u, ["group", "sector", "department", "setor"]);
      const gestorAdvboxId = Number(u.manager_id ?? u.responsible_id ?? 0) || null;
      const nascimento = toISODate(pick(u, ["birth_date", "birthday", "date_birth", "data_nascimento", "birthdate"]));

      try {
        const { data: existing } = await supabase
          .from("rh_colaboradores")
          .select("id, cargo, setor")
          .eq("advbox_user_id", advboxId)
          .maybeSingle();

        if (existing) {
          const patch: Record<string, unknown> = {
            nome,
            origem: "advbox",
            ...(email ? { email_corporativo: email } : {}),
            ...(telefone ? { telefone } : {}),
            ...(cargo ? { cargo } : {}),
            ...(setor ? { setor } : {}),
            ...(nascimento ? { data_nascimento: nascimento } : {}),
          };
          const { error } = await supabase
            .from("rh_colaboradores")
            .update(patch)
            .eq("id", existing.id);
          if (error) throw error;
          atualizados++;
        } else {
          const { error } = await supabase.from("rh_colaboradores").insert({
            advbox_user_id: advboxId,
            nome,
            cargo: cargo ?? "Não informado",
            setor,
            email_corporativo: email,
            telefone,
            data_nascimento: nascimento,
            status: "ativo",
            origem: "advbox",
          });
          if (error) throw error;
          importados++;
        }

        // Tabela complementar (dados que não existem no ADVBOX)
        const { data: colab } = await supabase
          .from("rh_colaboradores")
          .select("id")
          .eq("advbox_user_id", advboxId)
          .maybeSingle();

        await supabase
          .from("rh_colaboradores_detalhes")
          .upsert(
            {
              advbox_user_id: advboxId,
              colaborador_id: colab?.id ?? null,
              ...(cargo ? { cargo } : {}),
              ...(setor ? { setor } : {}),
              ...(telefone ? { telefone } : {}),
              ...(nascimento ? { data_nascimento: nascimento } : {}),
            },
            { onConflict: "advbox_user_id" },
          );

        // Gestor do ADVBOX quando existir (manual continua podendo sobrescrever depois)
        if (gestorAdvboxId) {
          const { data: gestor } = await supabase
            .from("rh_colaboradores")
            .select("id")
            .eq("advbox_user_id", gestorAdvboxId)
            .maybeSingle();
          if (gestor?.id && colab?.id && gestor.id !== colab.id) {
            await supabase
              .from("rh_colaboradores")
              .update({ gerente_id: gestor.id })
              .eq("id", colab.id)
              .is("gerente_id", null);
          }
        }
      } catch (e) {
        erros++;
        errorDetails.push(`${nome} (${advboxId}): ${(e as Error).message}`);
        console.error("[rh-sync-advbox] erro no usuário", advboxId, e);
      }
    }

    // Enriquecimento: completa datas de nascimento a partir dos aniversários do ADVBOX
    let nascimentosPreenchidos = 0;
    try {
      const { data: colabs } = await supabase
        .from("rh_colaboradores")
        .select("id, nome, data_nascimento, telefone")
        .is("data_nascimento", null);
      const pendentes = colabs ?? [];
      if (pendentes.length) {
        // Paginado (o banco devolve no máximo 1000 linhas por consulta).
        const bdays: any[] = [];
        for (let de = 0; ; de += 1000) {
          const { data: pag } = await supabase
            .from("advbox_birthdays")
            .select("customer_name, birth_date, phone")
            .not("birth_date", "is", null)
            .order("customer_name", { ascending: true })
            .range(de, de + 999);
          bdays.push(...(pag ?? []));
          if (!pag || pag.length < 1000) break;
        }
        // Só nomes que aparecem UMA vez: com homônimos não dá para saber qual é o colaborador.
        const mapa = new Map<string, { birth_date: string; phone: string | null } | null>();
        for (const b of bdays) {
          const key = String(b.customer_name ?? "").trim().toUpperCase().replace(/\s+/g, " ");
          if (!key) continue;
          mapa.set(key, mapa.has(key) ? null : { birth_date: b.birth_date as string, phone: (b.phone as string) ?? null });
        }
        for (const c of pendentes) {
          const hit = mapa.get(String(c.nome ?? "").trim().toUpperCase().replace(/\s+/g, " "));
          if (!hit) continue;
          const { error } = await supabase
            .from("rh_colaboradores")
            .update({ data_nascimento: hit.birth_date, ...(c.telefone ? {} : { telefone: hit.phone }) })
            .eq("id", c.id);
          if (!error) {
            nascimentosPreenchidos++;
            await supabase
              .from("rh_colaboradores_detalhes")
              .update({ data_nascimento: hit.birth_date })
              .eq("colaborador_id", c.id);
          }
        }
      }
    } catch (e) {
      console.error("[rh-sync-advbox] enriquecimento de aniversários falhou", e);
    }

    const resultado = {
      ok: true,
      nascimentos_preenchidos: nascimentosPreenchidos,
      total_advbox: users.length,
      importados,
      atualizados,
      erros,
      detalhes_erros: errorDetails.slice(0, 20),
    };

    if (runId) {
      await supabase.from("rh_sync_runs").update({
        status: erros > 0 ? "partial" : "success",
        importados,
        atualizados,
        erros,
        total_advbox: users.length,
        mensagem: `${importados} importados, ${atualizados} atualizados, ${erros} com erro`,
        detalhes: { erros: errorDetails.slice(0, 50) },
        finished_at: new Date().toISOString(),
      }).eq("id", runId);
    }

    return json(resultado);
  } catch (e) {
    const msg = (e as Error).message;
    console.error("[rh-sync-advbox] falha", msg);
    if (runId) {
      await supabase.from("rh_sync_runs").update({
        status: "error",
        importados,
        atualizados,
        erros,
        mensagem: msg,
        finished_at: new Date().toISOString(),
      }).eq("id", runId);
    }
    return json({ ok: false, error: msg }, 500);
  }
});
