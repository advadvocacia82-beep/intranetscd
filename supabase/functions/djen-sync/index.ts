// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DJEN_URL = "https://comunicaapi.pje.jus.br/api/v1/comunicacao";

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

function stripHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, c) => String.fromCharCode(parseInt(c, 10)))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function digitsOnly(s: string | null | undefined): string {
  return (s || "").replace(/\D/g, "");
}

function maskCnj(numero: string): string {
  const n = digitsOnly(numero);
  if (n.length !== 20) return numero || "";
  return `${n.slice(0, 7)}-${n.slice(7, 9)}.${n.slice(9, 13)}.${n.slice(13, 14)}.${n.slice(14, 16)}.${n.slice(16, 20)}`;
}

function inferArea(row: {
  sigla_tribunal?: string;
  texto_limpo?: string;
  nome_classe?: string;
}): string | null {
  const sig = (row.sigla_tribunal || "").toUpperCase();
  const texto = `${row.texto_limpo || ""} ${row.nome_classe || ""}`.toLowerCase();
  if (/^trt/i.test(sig)) return "trabalhista";
  if (/execução penal|habeas corpus|ação penal|inquérito|delito|crime/.test(texto)) return "penal";
  if (/inss|bpc|loas|aposentadoria|previd|benefício por incapacidade/.test(texto)) return "previdenciario";
  if (/família|divórcio|alimentos|guarda|união estável/.test(texto)) return "familia";
  if (/consumidor|cdc|banc[áa]rio|financeira|cartão|empréstimo/.test(texto)) return "consumidor";
  if (/fazenda|município|estado|união|adm público|licitação|servidor público/.test(texto)) return "publico";
  if (/^tst|trabalh/.test(sig) || /clt|reclamação trabalhista|verbas rescis/.test(texto)) return "trabalhista";
  return "civel";
}

async function fetchPage(params: Record<string, string>): Promise<any[]> {
  const url = new URL(DJEN_URL);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`DJEN HTTP ${res.status}`);
  const json = await res.json().catch(() => ({}));
  return json?.items || [];
}

async function processarMonitoramento(sb: any, m: any, dataInicio: string, dataFim: string) {
  const encontradas: any[] = [];
  const base: Record<string, string> = {
    dataDisponibilizacaoInicio: dataInicio,
    dataDisponibilizacaoFim: dataFim,
    itensPorPagina: "100",
  };
  if (m.tipo === "oab") {
    if (!m.numero_oab || !m.uf_oab) return { total_encontradas: 0, total_novas: 0 };
    base.numeroOab = digitsOnly(m.numero_oab);
    base.ufOab = m.uf_oab.toUpperCase();
  } else if (m.tipo === "nome") {
    if (!m.nome_advogado) return { total_encontradas: 0, total_novas: 0 };
    base.nomeAdvogado = m.nome_advogado;
  } else if (m.tipo === "processo") {
    if (!m.numero_processo) return { total_encontradas: 0, total_novas: 0 };
    base.numeroProcesso = digitsOnly(m.numero_processo);
  }

  let pagina = 1;
  while (true) {
    const items = await fetchPage({ ...base, pagina: String(pagina) });
    encontradas.push(...items);
    if (items.length < 100) break;
    pagina += 1;
    if (pagina > 30) break;
    await new Promise((r) => setTimeout(r, 300));
  }

  // Buscar processos existentes por numero para vínculo
  const numerosProcesso = Array.from(
    new Set(encontradas.map((i) => digitsOnly(i.numero_processo || i.numeroprocesso || "")).filter(Boolean))
  );
  const processosMap: Record<string, { id: string; area?: string }> = {};
  if (numerosProcesso.length) {
    const { data: procs } = await sb
      .from("processos")
      .select("id, numero, area_direito")
      .in("numero", numerosProcesso);
    (procs || []).forEach((p: any) => {
      processosMap[digitsOnly(p.numero)] = { id: p.id, area: p.area_direito };
    });
  }

  const rows = encontradas.map((it: any) => {
    const numero = digitsOnly(it.numero_processo || it.numeroprocesso || "");
    const textoHtml = it.texto || it.textoHtml || "";
    const textoLimpo = stripHtml(String(textoHtml));
    const areaAuto = inferArea({
      sigla_tribunal: it.siglaTribunal || it.sigla_tribunal,
      texto_limpo: textoLimpo,
      nome_classe: it.nomeClasse || it.nome_classe,
    });
    const proc = processosMap[numero];
    return {
      id_djen: String(it.id ?? it.hash ?? `${numero}-${it.dataDisponibilizacao || ""}-${textoLimpo.slice(0, 40)}`),
      hash: it.hash ?? null,
      monitoramento_id: m.id,
      data_disponibilizacao: (it.dataDisponibilizacao || it.data_disponibilizacao || "").slice(0, 10) || ymd(new Date()),
      sigla_tribunal: it.siglaTribunal || it.sigla_tribunal || null,
      nome_orgao: it.nomeOrgao || it.nome_orgao || null,
      tipo_comunicacao: it.tipoComunicacao || it.tipo_comunicacao || null,
      tipo_documento: it.tipoDocumento || it.tipo_documento || null,
      nome_classe: it.nomeClasse || it.nome_classe || null,
      numero_processo: numero || null,
      numero_processo_mascara: numero ? maskCnj(numero) : null,
      texto_html: String(textoHtml || null),
      texto_limpo: textoLimpo,
      link: it.link || null,
      destinatarios: it.destinatarios || null,
      advogados: it.advogados || null,
      area_direito: proc?.area || areaAuto,
      status: "nova" as const,
      processo_id: proc?.id || null,
    };
  });

  let total_novas = 0;
  if (rows.length) {
    // upsert em lotes com ignoreDuplicates
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const { data, error } = await sb
        .from("djen_publicacoes")
        .upsert(chunk, { onConflict: "id_djen", ignoreDuplicates: true })
        .select("id");
      if (error) throw error;
      total_novas += (data || []).length;
    }
  }

  await sb.from("djen_monitoramentos").update({ ultima_sincronizacao: new Date().toISOString() }).eq("id", m.id);
  return { total_encontradas: encontradas.length, total_novas };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const t0 = Date.now();
  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  let body: any = {};
  try { body = await req.json(); } catch { /* empty body ok */ }

  const origem = body?.origem === "cron" ? "cron" : "manual";
  const hoje = new Date();
  const de = new Date(hoje); de.setDate(de.getDate() - 7);
  const dataInicio = body?.dataInicio || ymd(de);
  const dataFim = body?.dataFim || ymd(hoje);

  let query = sb.from("djen_monitoramentos").select("*").eq("ativo", true);
  if (body?.monitoramento_id) query = query.eq("id", body.monitoramento_id);
  const { data: monitoramentos, error: mErr } = await query;
  if (mErr) {
    return new Response(JSON.stringify({ ok: false, error: mErr.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let total_encontradas = 0;
  let total_novas = 0;
  const erros: any[] = [];

  for (const m of monitoramentos || []) {
    try {
      const r = await processarMonitoramento(sb, m, dataInicio, dataFim);
      total_encontradas += r.total_encontradas;
      total_novas += r.total_novas;
    } catch (e: any) {
      console.error("djen-sync monitoramento erro", m.id, e?.message || e);
      erros.push({ monitoramento_id: m.id, erro: String(e?.message || e) });
    }
  }

  const duracao_ms = Date.now() - t0;
  await sb.from("djen_sync_logs").insert({
    origem,
    monitoramentos_processados: (monitoramentos || []).length,
    total_encontradas,
    total_novas,
    duracao_ms,
    erros: erros.length ? erros : null,
  });

  // Notificação (best-effort) para admins quando houver novas
  if (total_novas > 0) {
    try {
      const { data: admins } = await sb.from("user_roles").select("user_id").eq("role", "admin");
      if (admins?.length) {
        const notifs = admins.map((a: any) => ({
          user_id: a.user_id,
          type: "djen_novas_publicacoes",
          title: `${total_novas} nova(s) publicação(ões) no DJEN`,
          body: `Período ${dataInicio} a ${dataFim}`,
          link: "/juridico/publicacoes",
        }));
        await sb.from("notifications").insert(notifs);
      }
    } catch (e) {
      console.warn("djen-sync notif erro", e);
    }
  }

  return new Response(
    JSON.stringify({ ok: true, total_encontradas, total_novas, duracao_ms, erros }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
  );
});
