// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DATAJUD_API_KEY = Deno.env.get("DATAJUD_API_KEY") ?? "";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function normalizeTipoComunicacao(raw?: string | null): "CI" | "IN" | "NT" {
  if (!raw) return "NT";
  const s = String(raw).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (s === "CI" || s.startsWith("CITA")) return "CI";
  if (s === "IN" || s.startsWith("INTIMA")) return "IN";
  if (s === "NT" || s.startsWith("NOTIFICA") || s.startsWith("COMUNICA")) return "NT";
  return "NT";
}

function getEndpointForProcess(numProcesso: string): { sigla: string; url: string } | null {
  const match = numProcesso.match(/\d{7}-\d{2}\.\d{4}\.(\d)\.(\d{2})\.\d{4}/);
  if (!match) return null;
  const j = match[1];
  const t = match[2];
  if (j === "8") {
    const m: Record<string, string> = {
      "01": "tjac", "02": "tjal", "03": "tjap", "04": "tjam", "05": "tjba",
      "06": "tjce", "07": "tjdf", "08": "tjes", "09": "tjgo", "10": "tjma",
      "11": "tjmt", "12": "tjms", "13": "tjmg", "14": "tjpa", "15": "tjpb",
      "16": "tjpr", "17": "tjpe", "18": "tjpi", "19": "tjrj", "20": "tjrn",
      "21": "tjrs", "22": "tjro", "23": "tjrr", "24": "tjsc", "25": "tjsp",
      "26": "tjse", "27": "tjto",
    };
    const a = m[t]; if (!a) return null;
    return { sigla: a.toUpperCase(), url: `https://api-publica.datajud.cnj.jus.br/api_publica_${a}/_search` };
  }
  if (j === "4") {
    const m: Record<string, string> = { "01": "trf1", "02": "trf2", "03": "trf3", "04": "trf4", "05": "trf5", "06": "trf6" };
    const a = m[t]; if (!a) return null;
    return { sigla: a.toUpperCase(), url: `https://api-publica.datajud.cnj.jus.br/api_publica_${a}/_search` };
  }
  if (j === "5") {
    const i = parseInt(t, 10);
    if (i < 1 || i > 24) return null;
    const a = `trt${i}`;
    return { sigla: a.toUpperCase(), url: `https://api-publica.datajud.cnj.jus.br/api_publica_${a}/_search` };
  }
  return null;
}

async function searchDataJud(url: string, query: any): Promise<any> {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `APIKey ${DATAJUD_API_KEY}`, "User-Agent": BROWSER_UA },
      body: JSON.stringify(query),
    });
    if (!r.ok) return { ok: false, error: (await r.text()).substring(0, 200) };
    return { ok: true, data: await r.json() };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}

async function fetchJsonWithRetry(url: string, init: RequestInit, attempts = 5): Promise<any> {
  let lastStatus: number | null = null;
  let lastText = "";

  const baseHeaders = {
    "User-Agent": BROWSER_UA,
    "Accept": "application/json",
  };
  const mergedInit: RequestInit = {
    ...init,
    headers: { ...baseHeaders, ...(init.headers as Record<string, string> | undefined) },
  };

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, mergedInit);
      if (response.ok) {
        return { ok: true, data: await response.json() };
      }

      lastStatus = response.status;
      lastText = (await response.text()).substring(0, 200);
      // ComunicaPJe WAF sometimes returns 403 intermitentemente — trate como transitório
      const shouldRetry = [403, 429, 500, 502, 503, 504].includes(response.status) && attempt < attempts;
      if (!shouldRetry) {
        return { ok: false, status: response.status, error: lastText };
      }
    } catch (err: any) {
      lastText = err?.message ?? "Falha de rede";
      if (attempt === attempts) {
        return { ok: false, status: lastStatus, error: lastText };
      }
    }

    // backoff exponencial com jitter: 1s, 2s, 4s, 8s...
    const delay = Math.min(8000, 1000 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 400);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  return { ok: false, status: lastStatus, error: lastText || "Falha ao consultar serviço externo" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Aceita chamadas autenticadas via Supabase Gateway (apikey/JWT) — verificação feita pelo gateway
  const apikey = req.headers.get("apikey") || req.headers.get("Authorization");
  if (!apikey) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const t0 = Date.now();
  const tribunaisResumo: Array<{ sigla: string; status: string; novas?: number; processos?: number; erro?: string }> = [];
  let triggerType = "cron";
  try {
    try {
      const body = await req.clone().json().catch(() => ({}));
      if (body && body.trigger) triggerType = String(body.trigger);
    } catch { /* ignore */ }
    console.log("=== SYNC DJE iniciado ===", new Date().toISOString(), "trigger:", triggerType);

    // === 1. DataJud (orientado a processos do escritório) ===
    const { data: processos } = await supabase
      .from("advbox_tarefas_cache")
      .select("process_number, customers_display")
      .not("process_number", "is", null)
      .neq("process_number", "");

    const numerosUnicos = [...new Set((processos || []).map((p: any) => p.process_number))];
    const clientesPorProcesso = new Map<string, string>();
    for (const p of processos || []) {
      if (p.customers_display && !clientesPorProcesso.has(p.process_number)) {
        clientesPorProcesso.set(p.process_number, p.customers_display);
      }
    }

    const porEndpoint = new Map<string, { endpoint: { sigla: string; url: string }; numeros: string[] }>();
    for (const num of numerosUnicos) {
      const ep = getEndpointForProcess(num);
      if (!ep) continue;
      if (!porEndpoint.has(ep.url)) porEndpoint.set(ep.url, { endpoint: ep, numeros: [] });
      porEndpoint.get(ep.url)!.numeros.push(num.replace(/[.-]/g, ""));
    }

    const limiteData = new Date();
    limiteData.setDate(limiteData.getDate() - 2); // últimas 48h

    const dataJudInserts: any[] = [];
    let dataJudErrors = 0;
    const tribStat = new Map<string, { processos: number; novas: number; erro?: string }>();

    for (const [url, { endpoint, numeros }] of porEndpoint) {
      const sigla = endpoint.sigla;
      if (!tribStat.has(sigla)) tribStat.set(sigla, { processos: numeros.length, novas: 0 });
      let tribErro: string | undefined;
      for (let i = 0; i < numeros.length; i += 20) {
        const batch = numeros.slice(i, i + 20);
        const result = await searchDataJud(url, {
          size: 100,
          query: { terms: { numeroProcesso: batch } },
          _source: ["numeroProcesso", "classe", "orgaoJulgador", "movimentos"],
        });
        if (!result.ok) { dataJudErrors++; tribErro = result.error; continue; }
        const hits = result.data?.hits?.hits || [];
        for (const hit of hits) {
          const proc = hit._source;
          const numFormatado = numerosUnicos.find((n) => n.replace(/[.-]/g, "") === proc.numeroProcesso) || proc.numeroProcesso;
          const cliente = clientesPorProcesso.get(numFormatado) || "";
          for (const mov of (proc.movimentos || [])) {
            const dh = mov.dataHora ? new Date(mov.dataHora) : null;
            if (!dh || dh < limiteData) continue;
            const nome = mov.nome || "";
            if (!/intima|cita|notifica|publica|expedi|despacho|decisão|sentença|julgamento|acórdão|audiência|petiç/i.test(nome)) continue;
            const compl = (mov.complementosTabelados || [])
              .map((c: any) => {
                const l = (c.descricao || "").replace(/_/g, " ").trim();
                const v = (c.nome || "").trim();
                return l && v ? `${l}: ${v}` : (l || v || "");
              }).filter(Boolean).join("; ");
            let tipo = "NT";
            if (/intima/i.test(nome)) tipo = "IN";
            else if (/cita/i.test(nome)) tipo = "CI";
            dataJudInserts.push({
              numero_processo: numFormatado,
              tribunal: proc.orgaoJulgador?.nome ? `${endpoint.sigla} - ${proc.orgaoJulgador.nome}` : endpoint.sigla,
              siglatribunal: endpoint.sigla,
              tipo_comunicacao: normalizeTipoComunicacao(tipo),
              data_disponibilizacao: mov.dataHora.substring(0, 10),
              data_publicacao: mov.dataHora.substring(0, 10),
              conteudo: `${nome}${compl ? ` | ${compl}` : ""}${proc.classe?.nome ? ` | ${proc.classe.nome}` : ""}`,
              destinatario: cliente,
              meio: "DataJud",
              nome_advogado: "Sueli Pereira Dias",
              numero_comunicacao: "",
              hash: `dj-${proc.numeroProcesso}-${mov.dataHora}-${nome.substring(0, 40)}`,
              raw_data: { processo: { numeroProcesso: numFormatado, classe: proc.classe, orgaoJulgador: proc.orgaoJulgador }, movimento: mov, cliente },
            });
            tribStat.get(sigla)!.novas += 1;
          }
        }
      }
      if (tribErro) tribStat.get(sigla)!.erro = tribErro;
    }

    for (const [sigla, st] of tribStat) {
      tribunaisResumo.push({
        sigla,
        status: st.erro ? (st.novas > 0 ? "partial" : "error") : "success",
        processos: st.processos,
        novas: st.novas,
        erro: st.erro,
      });
    }

    let dataJudNovas = 0;
    if (dataJudInserts.length > 0) {
      for (let i = 0; i < dataJudInserts.length; i += 50) {
        const batch = dataJudInserts.slice(i, i + 50);
        const { error } = await supabase.from("publicacoes_dje").upsert(batch, { onConflict: "hash", ignoreDuplicates: true });
        if (!error) dataJudNovas += batch.length;
      }
    }
    console.log(`DataJud: ${dataJudInserts.length} movs, ${dataJudErrors} erros, ${porEndpoint.size} tribunais`);

    // === 2. ComunicaPJe (por advogado monitorado) ===
    const { data: advs } = await supabase.from("dje_advogados_monitorados").select("nome").eq("ativo", true);
    const ADVOGADOS = (advs && advs.length > 0)
      ? advs.map((a: any) => ({ nome: a.nome, display: a.nome }))
      : [{ nome: "Sueli Pereira Dias", display: "Sueli Pereira Dias" }];

    const hoje = new Date();
    const dInicio = new Date(hoje); dInicio.setDate(dInicio.getDate() - 7);
    const dataInicio = dInicio.toISOString().split("T")[0];
    const dataFim = hoje.toISOString().split("T")[0];

    const cpjeInserts: any[] = [];
    let cpjeErrors = 0;

    for (const adv of ADVOGADOS) {
      let pagina = 1; let totalPages = 1;
      while (pagina <= totalPages && pagina <= 20) {
        const params = new URLSearchParams({
          nomeAdvogado: adv.nome, dataDisponibilizacaoInicio: dataInicio,
          dataDisponibilizacaoFim: dataFim, itensPorPagina: "100", pagina: String(pagina),
        });
        try {
          const result = await fetchJsonWithRetry(`https://comunicaapi.pje.jus.br/api/v1/comunicacao?${params}`, {
            headers: { "User-Agent": BROWSER_UA },
          }, 5);
          if (!result.ok) {
            // CloudFront geo-block (403 vindo do WAF da AWS) — não é falha do sistema, é bloqueio geográfico
            const isGeoBlock = result.status === 403 && /CloudFront|block access from your country/i.test(String(result.error || ""));
            if (isGeoBlock) {
              tribunaisResumo.push({
                sigla: `ComunicaPJe:${adv.display}`,
                status: "warning",
                erro: "Geo-bloqueio CloudFront (API só aceita IPs do Brasil). Use a busca manual da tela para forçar via seu navegador.",
                processos: 0,
                novas: 0,
              });
            } else {
              cpjeErrors++;
              tribunaisResumo.push({
                sigla: `ComunicaPJe:${adv.display}`,
                status: "error",
                erro: `HTTP ${result.status ?? "ERR"} - ${(result.error || "Falha externa").substring(0, 120)}`,
                processos: 0,
                novas: 0,
              });
            }
            break;
          }

          const payload = result.data || {};
          const items = payload.items || [];
          totalPages = Math.ceil((payload.count || 0) / 100);
          for (const item of items) {
            const numProc = item.numeroprocessocommascara || "";
            const dDisp = (item.data_disponibilizacao || "").substring(0, 10);
            const txtH = (item.texto || "").substring(0, 30).replace(/[^a-zA-Z0-9]/g, "");
            cpjeInserts.push({
              numero_processo: numProc,
              tribunal: item.nomeOrgao ? `${item.siglaTribunal} - ${item.nomeOrgao}` : (item.siglaTribunal || ""),
              siglatribunal: item.siglaTribunal || "",
              tipo_comunicacao: normalizeTipoComunicacao(item.tipoComunicacao),
              data_disponibilizacao: dDisp || null,
              data_publicacao: dDisp || null,
              conteudo: item.texto || "",
              destinatario: item.nomeDestinatario || "",
              meio: "ComunicaPJe",
              nome_advogado: adv.display,
              numero_comunicacao: item.numeroComunicacao || "",
              hash: `cpje-${numProc.replace(/[.-]/g, "")}-${dDisp}-${txtH}`,
              raw_data: item,
            });
          }
        } catch { cpjeErrors++; break; }
        pagina++;
      }
    }

    let cpjeNovas = 0;
    if (cpjeInserts.length > 0) {
      for (let i = 0; i < cpjeInserts.length; i += 50) {
        const batch = cpjeInserts.slice(i, i + 50);
        const { error } = await supabase.from("publicacoes_dje").upsert(batch, { onConflict: "hash", ignoreDuplicates: true });
        if (!error) cpjeNovas += batch.length;
      }
    }
    console.log(`ComunicaPJe: ${cpjeInserts.length} pubs, ${cpjeErrors} erros`);

    tribunaisResumo.push({
      sigla: "ComunicaPJe",
      status: cpjeErrors > 0 ? (cpjeInserts.length > 0 ? "partial" : "error") : "success",
      processos: cpjeInserts.length,
      novas: cpjeNovas,
      erro: cpjeErrors > 0 ? `${cpjeErrors} falha(s) na API ComunicaPJe` : undefined,
    });

    // === 3. Enriquecimento ===
    const { data: pubsSemCliente } = await supabase
      .from("publicacoes_dje").select("id, numero_processo")
      .or("destinatario.is.null,destinatario.eq.").limit(2000);
    let enriched = 0;
    if (pubsSemCliente && pubsSemCliente.length > 0) {
      const procs = [...new Set(pubsSemCliente.map((p: any) => p.numero_processo))];
      const { data: cache } = await supabase
        .from("advbox_tarefas_cache").select("process_number, customers_display").in("process_number", procs);
      const map = new Map<string, string>();
      for (const c of cache || []) if (c.customers_display) map.set(c.process_number, c.customers_display);
      for (const pub of pubsSemCliente) {
        const cli = map.get(pub.numero_processo);
        if (cli) {
          const { error } = await supabase.from("publicacoes_dje").update({ destinatario: cli }).eq("id", pub.id);
          if (!error) enriched++;
        }
      }
    }

    const totalInserts = dataJudInserts.length + cpjeInserts.length;
    const totalNovas = dataJudNovas + cpjeNovas;
    const totalErros = dataJudErrors + cpjeErrors;
    const overallStatus = totalErros === 0 ? "success" : (totalNovas > 0 || totalInserts > 0 ? "partial" : "error");

    const summary = {
      success: true,
      datajud: { inserts: dataJudInserts.length, novas: dataJudNovas, tribunais: porEndpoint.size, erros: dataJudErrors },
      comunicapje: { inserts: cpjeInserts.length, novas: cpjeNovas, erros: cpjeErrors },
      enriched,
      timestamp: new Date().toISOString(),
    };
    console.log("=== SYNC DJE finalizado ===", JSON.stringify(summary));

    await supabase.from("dje_sync_historico").insert({
      origem: "datajud+comunicapje",
      trigger_type: triggerType,
      status: overallStatus,
      tribunais_resumo: tribunaisResumo,
      total_inserts: totalInserts,
      total_novas: totalNovas,
      total_erros: totalErros,
      duracao_ms: Date.now() - t0,
      detalhes: summary,
    });

    return new Response(JSON.stringify(summary), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("Erro fatal sync:", e);
    try {
      await supabase.from("dje_sync_historico").insert({
        origem: "datajud+comunicapje",
        trigger_type: triggerType,
        status: "error",
        tribunais_resumo: tribunaisResumo,
        total_inserts: 0,
        total_novas: 0,
        total_erros: 1,
        duracao_ms: Date.now() - t0,
        erro_mensagem: String(e?.message || e),
      });
    } catch { /* ignore */ }
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
