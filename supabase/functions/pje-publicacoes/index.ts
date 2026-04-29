// Edge function: pje-publicacoes
// Actions: search-local | search-api (DataJud) | search-comunicapje | enrich-existing | mark-read | mark-unread
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const DATAJUD_API_KEY = Deno.env.get("DATAJUD_API_KEY") ?? "";

const RELEVANT_REGEX =
  /intima[cç][aã]o|cita[cç][aã]o|notifica[cç][aã]o|despacho|senten[cç]a|julgamento|ac[oó]rd[aã]o|decis[aã]o|audi[eê]ncia|peri[cç]ia/i;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function mapTipoFromText(t: string | undefined | null): "CI" | "IN" | "NT" {
  const s = (t ?? "").toLowerCase();
  if (s.includes("cita")) return "CI";
  if (s.includes("notifi")) return "NT";
  return "IN";
}

// ----------- search-local -----------
async function searchLocal(admin: any, userId: string | null, body: any) {
  const filters = body.filters ?? {};
  const page = Math.max(1, body.page ?? 1);
  const pageSize = Math.min(1000, body.pageSize ?? 500);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let q = admin.from("publicacoes_dje").select("*", { count: "exact" });
  if (filters.meio) q = q.eq("meio", filters.meio);
  if (filters.tribunal) q = q.eq("tribunal", filters.tribunal);
  if (filters.tipoComunicacao) q = q.eq("tipo_comunicacao", filters.tipoComunicacao);
  if (filters.numeroProcesso) q = q.ilike("numero_processo", `%${filters.numeroProcesso}%`);
  if (filters.nomeAdvogado) q = q.ilike("nome_advogado", `%${filters.nomeAdvogado}%`);
  if (filters.dataInicio) q = q.gte("data_disponibilizacao", filters.dataInicio);
  if (filters.dataFim) q = q.lte("data_disponibilizacao", filters.dataFim);
  if (filters.texto) q = q.ilike("conteudo", `%${filters.texto}%`);
  q = q.order("data_disponibilizacao", { ascending: false, nullsFirst: false }).range(from, to);

  const { data, error, count } = await q;
  if (error) return json({ error: error.message }, 500);

  let reads = new Set<string>();
  if (userId && data?.length) {
    const ids = data.map((d: any) => d.id);
    const { data: rs } = await admin
      .from("publicacoes_dje_reads")
      .select("publicacao_id")
      .eq("user_id", userId)
      .in("publicacao_id", ids);
    reads = new Set((rs ?? []).map((r: any) => r.publicacao_id));
  }
  const enriched = (data ?? []).map((d: any) => ({ ...d, isRead: reads.has(d.id) }));

  return json({
    data: enriched,
    totalCount: count ?? 0,
    novas: 0,
    cached: enriched.length,
    errors: [],
    processosTotal: 0,
  });
}

// ----------- search-comunicapje -----------
async function searchComunicaPJe(admin: any, body: any) {
  const filters = body.filters ?? {};
  const nome = (filters.nomeAdvogado ?? "").trim();
  if (!nome) return json({ error: "nomeAdvogado obrigatório" }, 400);

  const errors: string[] = [];
  const collected: any[] = [];
  let pagina = 1;
  let totalPaginas = 1;
  const itensPorPagina = 100;

  try {
    while (pagina <= totalPaginas && pagina <= 50) {
      const url = new URL("https://comunicaapi.pje.jus.br/api/v1/comunicacao");
      url.searchParams.set("nomeAdvogado", nome);
      url.searchParams.set("itensPorPagina", String(itensPorPagina));
      url.searchParams.set("pagina", String(pagina));
      if (filters.dataInicio) url.searchParams.set("dataDisponibilizacaoInicio", filters.dataInicio);
      if (filters.dataFim) url.searchParams.set("dataDisponibilizacaoFim", filters.dataFim);

      console.log(`[ComunicaPJe] GET ${url.toString()}`);
      const res = await fetch(url.toString());
      if (!res.ok) {
        errors.push(`ComunicaPJe pag ${pagina} HTTP ${res.status}`);
        break;
      }
      const json2 = await res.json();
      const items = json2?.items ?? json2?.data ?? [];
      collected.push(...items);
      const meta = json2?.meta ?? {};
      totalPaginas = meta.totalPaginas ?? meta.pages ?? (items.length < itensPorPagina ? pagina : pagina + 1);
      if (items.length < itensPorPagina) break;
      pagina++;
    }
  } catch (e: any) {
    errors.push(`ComunicaPJe fetch: ${e?.message ?? e}`);
  }

  // Upsert
  let novas = 0;
  let cached = 0;
  for (const it of collected) {
    const numeroComunicacao = String(it.numero_comunicacao ?? it.id ?? it.numero ?? "");
    const numeroProcesso = String(it.numero_processo ?? it.numeroprocessocommascara ?? it.numeroProcesso ?? "");
    const hashKey = await sha256(`pje|${numeroComunicacao}|${numeroProcesso}|${it.data_disponibilizacao ?? ""}`);
    const tipoLetra = (it.tipoComunicacao ?? it.tipocomunicacao ?? "").toString().toUpperCase().slice(0, 2);
    const tipo = ["CI", "IN", "NT"].includes(tipoLetra) ? tipoLetra : mapTipoFromText(it.tipoComunicacao ?? "");

    const row = {
      numero_processo: numeroProcesso || null,
      tribunal: it.nomeOrgao ?? it.orgao ?? it.tribunal ?? null,
      siglatribunal: it.siglaTribunal ?? it.siglatribunal ?? null,
      tipo_comunicacao: tipo,
      data_disponibilizacao: it.data_disponibilizacao ?? null,
      data_publicacao: it.datadisponibilizacao ?? it.data_publicacao ?? null,
      conteudo: it.texto ?? it.conteudo ?? null,
      destinatario:
        Array.isArray(it.destinatarios) && it.destinatarios.length
          ? it.destinatarios.map((d: any) => d.nome).filter(Boolean).join("; ")
          : it.destinatario ?? null,
      meio: "ComunicaPJe",
      nome_advogado: nome,
      numero_comunicacao: numeroComunicacao || null,
      hash: hashKey,
      raw_data: it,
    };

    const { error, data: ins } = await admin
      .from("publicacoes_dje")
      .upsert(row, { onConflict: "hash", ignoreDuplicates: true })
      .select("id");
    if (error) {
      errors.push(`upsert: ${error.message}`);
      continue;
    }
    if (ins && ins.length) novas++;
    else cached++;
  }

  // Retorna do banco para resposta
  const { data: latest } = await admin
    .from("publicacoes_dje")
    .select("*")
    .eq("meio", "ComunicaPJe")
    .ilike("nome_advogado", nome)
    .order("data_disponibilizacao", { ascending: false, nullsFirst: false })
    .limit(500);

  return json({
    data: latest ?? [],
    totalCount: collected.length,
    novas,
    cached,
    errors,
    processosTotal: collected.length,
  });
}

// ----------- search-api (DataJud) -----------
async function searchDatajud(admin: any, body: any) {
  const filters = body.filters ?? {};
  const tribunalSigla = (filters.tribunal ?? "").toLowerCase();
  if (!tribunalSigla) {
    return json({ data: [], totalCount: 0, novas: 0, cached: 0, errors: ["tribunal obrigatório"], processosTotal: 0 });
  }
  if (!DATAJUD_API_KEY) {
    return json({ data: [], totalCount: 0, novas: 0, cached: 0, errors: ["DATAJUD_API_KEY não configurada"], processosTotal: 0 });
  }

  const errors: string[] = [];
  let processosTotal = 0;
  let novas = 0;
  let cached = 0;
  const collectedIds: string[] = [];

  // Monta query: por número de processo se vier, senão últimas atualizações.
  // DataJud rejeita match_all sem filtro adicional — usamos range em @timestamp dos últimos 30 dias.
  const numeroLimpo = (filters.numeroProcesso ?? "").replace(/\D/g, "");
  const queryBody: any = {
    size: 50,
    sort: [{ "@timestamp": { order: "desc" } }],
  };
  if (numeroLimpo) {
    queryBody.query = { match: { numeroProcesso: numeroLimpo } };
  } else {
    const dataInicio = filters.dataInicio || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    queryBody.query = {
      range: { "@timestamp": { gte: dataInicio } },
    };
  }

  let res: Response;
  try {
    const url = `https://api-publica.datajud.cnj.jus.br/api_publica_${tribunalSigla}/_search`;
    console.log(`[DataJud] POST ${url} body=${JSON.stringify(queryBody)}`);
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `APIKey ${DATAJUD_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(queryBody),
    });
  } catch (e: any) {
    console.error(`[DataJud] fetch error:`, e?.message ?? e);
    return json({ data: [], totalCount: 0, novas: 0, cached: 0, errors: [`DataJud fetch: ${e?.message ?? e}`], processosTotal: 0 });
  }

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    console.error(`[DataJud] ${tribunalSigla} HTTP ${res.status}: ${txt.slice(0, 300)}`);
    errors.push(`DataJud ${tribunalSigla.toUpperCase()} HTTP ${res.status}: ${txt.slice(0, 200)}`);
    return json({ data: [], totalCount: 0, novas: 0, cached: 0, errors, processosTotal: 0 });
  }

  try {
    const j = await res.json();
    const hits = j?.hits?.hits ?? [];
    processosTotal = hits.length;

    for (const h of hits) {
      const src = h._source ?? {};
      const numeroProcesso: string = src.numeroProcesso ?? src.numero_processo ?? "";
      const movimentos = Array.isArray(src.movimentos) ? src.movimentos : [];
      for (const mov of movimentos) {
        const nomeMov: string = mov.nome ?? "";
        if (!RELEVANT_REGEX.test(nomeMov)) continue;
        const codigo = mov.codigo ?? "";
        const dataHora = mov.dataHora ?? "";
        const hashKey = await sha256(`datajud|${numeroProcesso}|${codigo}|${dataHora}`);

        const row = {
          numero_processo: numeroProcesso || null,
          tribunal: src.tribunal ?? tribunalSigla.toUpperCase(),
          siglatribunal: tribunalSigla.toUpperCase(),
          tipo_comunicacao: mapTipoFromText(nomeMov),
          data_disponibilizacao: dataHora ? dataHora.slice(0, 10) : null,
          data_publicacao: dataHora ? dataHora.slice(0, 10) : null,
          conteudo: nomeMov,
          destinatario: null,
          meio: "DataJud",
          nome_advogado: filters.nomeAdvogado ?? null,
          numero_comunicacao: String(codigo ?? "") || null,
          hash: hashKey,
          raw_data: { processo: src, movimento: mov },
        };

        const { error, data: ins } = await admin
          .from("publicacoes_dje")
          .upsert(row, { onConflict: "hash", ignoreDuplicates: true })
          .select("id");
        if (error) {
          errors.push(`upsert: ${error.message}`);
          continue;
        }
        if (ins && ins.length) {
          novas++;
          collectedIds.push(ins[0].id);
        } else cached++;
      }
    }
  } catch (e: any) {
    errors.push(`DataJud fetch: ${e?.message ?? e}`);
  }

  const { data: latest } = await admin
    .from("publicacoes_dje")
    .select("*")
    .eq("meio", "DataJud")
    .eq("siglatribunal", tribunalSigla.toUpperCase())
    .order("data_disponibilizacao", { ascending: false, nullsFirst: false })
    .limit(500);

  return json({
    data: latest ?? [],
    totalCount: (latest ?? []).length,
    novas,
    cached,
    errors,
    processosTotal,
  });
}

// ----------- enrich-existing -----------
async function enrichExisting(admin: any) {
  const { data, error } = await admin
    .from("publicacoes_dje")
    .select("id, numero_processo, destinatario")
    .is("destinatario", null)
    .limit(500);
  if (error) return json({ error: error.message }, 500);
  let enriched = 0;
  for (const p of data ?? []) {
    if (!p.numero_processo) continue;
    const { data: cli } = await admin
      .from("clients")
      .select("name")
      .ilike("process_number", `%${p.numero_processo}%`)
      .limit(1)
      .maybeSingle();
    if (cli?.name) {
      await admin.from("publicacoes_dje").update({ destinatario: cli.name }).eq("id", p.id);
      enriched++;
    }
  }
  return json({ enriched, total: data?.length ?? 0 });
}

// ----------- mark-read / mark-unread -----------
async function markRead(admin: any, userId: string, publicacaoId: string) {
  if (!userId) return json({ error: "auth required" }, 401);
  const { error } = await admin
    .from("publicacoes_dje_reads")
    .upsert({ publicacao_id: publicacaoId, user_id: userId }, { onConflict: "publicacao_id,user_id" });
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
}
async function markUnread(admin: any, userId: string, publicacaoId: string) {
  if (!userId) return json({ error: "auth required" }, 401);
  const { error } = await admin
    .from("publicacoes_dje_reads")
    .delete()
    .eq("publicacao_id", publicacaoId)
    .eq("user_id", userId);
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  try {
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Identifica usuário (opcional)
    let userId: string | null = null;
    const auth = req.headers.get("Authorization");
    if (auth?.startsWith("Bearer ")) {
      const userClient = createClient(SUPABASE_URL, ANON_KEY, {
        global: { headers: { Authorization: auth } },
      });
      const { data } = await userClient.auth.getUser();
      userId = data?.user?.id ?? null;
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    switch (action) {
      case "search-local":
        return await searchLocal(admin, userId, body);
      case "search-api":
        return await searchDatajud(admin, body);
      case "search-comunicapje":
        return await searchComunicaPJe(admin, body);
      case "enrich-existing":
        return await enrichExisting(admin);
      case "mark-read":
        return await markRead(admin, userId!, body.publicacaoId);
      case "mark-unread":
        return await markUnread(admin, userId!, body.publicacaoId);
      default:
        return json({ error: `unknown action: ${action}` }, 400);
    }
  } catch (e: any) {
    console.error("[pje-publicacoes] error:", e);
    return json({ error: e?.message ?? String(e) }, 500);
  }
});
