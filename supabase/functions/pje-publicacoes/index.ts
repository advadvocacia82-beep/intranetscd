// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DATAJUD_API_KEY = Deno.env.get("DATAJUD_API_KEY") ?? "";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

// Normaliza qualquer formato externo (CITAÇÃO, INTIMACAO, intimacao, etc) para CI/IN/NT
function normalizeTipoComunicacao(raw?: string | null): "CI" | "IN" | "NT" {
  if (!raw) return "NT";
  const s = String(raw).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (s === "CI" || s.startsWith("CITA")) return "CI";
  if (s === "IN" || s.startsWith("INTIMA")) return "IN";
  if (s === "NT" || s.startsWith("NOTIFICA") || s.startsWith("COMUNICA")) return "NT";
  return "NT";
}

// Roteamento por número CNJ → endpoint DataJud
function getEndpointForProcess(numProcesso: string): { sigla: string; url: string } | null {
  const match = numProcesso.match(/\d{7}-\d{2}\.\d{4}\.(\d)\.(\d{2})\.\d{4}/);
  if (!match) return null;
  const justica = match[1];
  const tribunal = match[2];

  if (justica === "8") {
    const tjMap: Record<string, string> = {
      "01": "tjac", "02": "tjal", "03": "tjap", "04": "tjam", "05": "tjba",
      "06": "tjce", "07": "tjdf", "08": "tjes", "09": "tjgo", "10": "tjma",
      "11": "tjmt", "12": "tjms", "13": "tjmg", "14": "tjpa", "15": "tjpb",
      "16": "tjpr", "17": "tjpe", "18": "tjpi", "19": "tjrj", "20": "tjrn",
      "21": "tjrs", "22": "tjro", "23": "tjrr", "24": "tjsc", "25": "tjsp",
      "26": "tjse", "27": "tjto",
    };
    const alias = tjMap[tribunal];
    if (!alias) return null;
    return { sigla: alias.toUpperCase(), url: `https://api-publica.datajud.cnj.jus.br/api_publica_${alias}/_search` };
  }
  if (justica === "4") {
    const trfMap: Record<string, string> = {
      "01": "trf1", "02": "trf2", "03": "trf3", "04": "trf4", "05": "trf5", "06": "trf6",
    };
    const alias = trfMap[tribunal];
    if (!alias) return null;
    return { sigla: alias.toUpperCase(), url: `https://api-publica.datajud.cnj.jus.br/api_publica_${alias}/_search` };
  }
  if (justica === "5") {
    const trtMap: Record<string, string> = {};
    for (let i = 1; i <= 24; i++) {
      const key = i.toString().padStart(2, "0");
      trtMap[key] = `trt${i}`;
    }
    const alias = trtMap[tribunal];
    if (!alias) return null;
    return { sigla: alias.toUpperCase(), url: `https://api-publica.datajud.cnj.jus.br/api_publica_${alias}/_search` };
  }
  return null;
}

async function searchDataJud(url: string, query: any): Promise<any> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `APIKey ${DATAJUD_API_KEY}`,
        "User-Agent": BROWSER_UA,
      },
      body: JSON.stringify(query),
    });
    if (!response.ok) {
      const text = await response.text();
      return { ok: false, status: response.status, error: text.substring(0, 200) };
    }
    return { ok: true, data: await response.json() };
  } catch (err: any) {
    return { ok: false, error: err.message };
  }
}

async function fetchJsonWithRetry(url: string, init: RequestInit, attempts = 3): Promise<any> {
  let lastStatus: number | null = null;
  let lastText = "";

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, init);
      if (response.ok) {
        return { ok: true, data: await response.json() };
      }

      lastStatus = response.status;
      lastText = (await response.text()).substring(0, 200);
      const shouldRetry = [429, 502, 503, 504].includes(response.status) && attempt < attempts;
      if (!shouldRetry) {
        return { ok: false, status: response.status, error: lastText };
      }
    } catch (err: any) {
      lastText = err?.message ?? "Falha de rede";
      if (attempt === attempts) {
        return { ok: false, status: lastStatus, error: lastText };
      }
    }

    await new Promise((resolve) => setTimeout(resolve, attempt * 800));
  }

  return { ok: false, status: lastStatus, error: lastText || "Falha ao consultar serviço externo" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Não autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action, filters } = body;

    // === CHECK CREDENTIALS ===
    if (action === "check-credentials") {
      const testUrl = "https://api-publica.datajud.cnj.jus.br/api_publica_tjmg/_search";
      const result = await searchDataJud(testUrl, { size: 1, query: { match_all: {} } });
      return new Response(JSON.stringify({ configured: !!DATAJUD_API_KEY, accessible: result.ok }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === SEARCH LOCAL ===
    if (action === "search-local") {
      const page = Number(body?.page ?? filters?.page ?? 1);
      const pageSize = Number(body?.pageSize ?? filters?.pageSize ?? 500);
      let query = supabase
        .from("publicacoes_dje")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1);

      if (filters?.numeroProcesso) query = query.ilike("numero_processo", `%${filters.numeroProcesso}%`);
      if (filters?.tribunal) query = query.or(`siglatribunal.eq.${filters.tribunal},tribunal.ilike.%${filters.tribunal}%`);
      if (filters?.dataInicio) query = query.gte("data_disponibilizacao", filters.dataInicio);
      if (filters?.dataFim) query = query.lte("data_disponibilizacao", filters.dataFim);
      if (filters?.tipoComunicacao) query = query.eq("tipo_comunicacao", filters.tipoComunicacao);
      if (filters?.nomeAdvogado) query = query.ilike("nome_advogado", `%${filters.nomeAdvogado}%`);

      const { data, error, count } = await query;
      if (error) throw error;

      const pubIds = (data || []).map((p: any) => p.id);
      let reads: any[] = [];
      if (pubIds.length > 0) {
        const { data: readsData } = await supabase
          .from("publicacoes_dje_reads")
          .select("publicacao_id")
          .eq("user_id", user.id)
          .in("publicacao_id", pubIds);
        reads = readsData || [];
      }
      const readIds = new Set(reads.map((r: any) => r.publicacao_id));
      const enriched = (data || []).map((p: any) => ({ ...p, isRead: readIds.has(p.id) }));

      return new Response(
        JSON.stringify({ data: enriched, totalCount: count || enriched.length, page, pageSize }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // === SEARCH API (DataJud) ===
    if (action === "search-api") {
      console.log("=== Busca DataJud (orientada a processos do escritório) ===");

      const { data: processos, error: procError } = await supabase
        .from("advbox_tarefas_cache")
        .select("process_number, customers_display")
        .not("process_number", "is", null)
        .neq("process_number", "");

      if (procError) throw procError;

      const numerosUnicos = [...new Set((processos || []).map((p: any) => p.process_number))];
      console.log(`Processos únicos: ${numerosUnicos.length}`);

      if (numerosUnicos.length === 0) {
        return new Response(
          JSON.stringify({
            data: [],
            total: 0,
            cached: 0,
            processos_total: 0,
            message: "Nenhum processo cadastrado. Sincronize com o ADVBox primeiro.",
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      // Mapa processo → cliente
      const clientesPorProcesso = new Map<string, string>();
      for (const p of processos || []) {
        if (p.customers_display && !clientesPorProcesso.has(p.process_number)) {
          clientesPorProcesso.set(p.process_number, p.customers_display);
        }
      }

      // Agrupar por endpoint/tribunal
      const porEndpoint = new Map<string, { endpoint: { sigla: string; url: string }; numeros: string[] }>();
      for (const num of numerosUnicos) {
        const ep = getEndpointForProcess(num);
        if (!ep) continue;
        if (filters?.tribunal && ep.sigla !== filters.tribunal) continue;
        if (!porEndpoint.has(ep.url)) porEndpoint.set(ep.url, { endpoint: ep, numeros: [] });
        porEndpoint.get(ep.url)!.numeros.push(num.replace(/[.-]/g, ""));
      }

      const limiteData = filters?.dataInicio
        ? new Date(filters.dataInicio)
        : (() => {
            const d = new Date();
            d.setDate(d.getDate() - 30);
            return d;
          })();

      const toInsert: any[] = [];
      const errors: string[] = [];
      const verificacao: Array<{ tribunal: string; processos: number; movimentos: number; status: string; erro?: string }> = [];
      let processosConsultados = 0;

      const advogadoNome = filters?.nomeAdvogado || "Sueli Pereira Dias";

      for (const [url, { endpoint, numeros }] of porEndpoint) {
        let trMov = 0;
        let trErr: string | undefined;
        for (let i = 0; i < numeros.length; i += 20) {
          const batch = numeros.slice(i, i + 20);
          const query = {
            size: 100,
            query: { terms: { numeroProcesso: batch } },
            _source: ["numeroProcesso", "classe", "orgaoJulgador", "dataAjuizamento", "movimentos", "assuntos", "tribunal"],
          };

          const result = await searchDataJud(url, query);
          if (!result.ok) {
            trErr = (result.error || "").substring(0, 100);
            errors.push(`${endpoint.sigla}: ${trErr}`);
            continue;
          }

          const hits = result.data?.hits?.hits || [];
          processosConsultados += hits.length;

          for (const hit of hits) {
            const proc = hit._source;
            const numFormatado =
              numerosUnicos.find((n) => n.replace(/[.-]/g, "") === proc.numeroProcesso) || proc.numeroProcesso;
            const movimentos = proc.movimentos || [];
            const clienteNome = clientesPorProcesso.get(numFormatado) || "";

            for (const mov of movimentos) {
              const dataHora = mov.dataHora ? new Date(mov.dataHora) : null;
              if (!dataHora || dataHora < limiteData) continue;
              if (filters?.dataFim && dataHora > new Date(filters.dataFim + "T23:59:59")) continue;

              const nomeMovimento = mov.nome || "";
              const isRelevante =
                /intima|cita|notifica|publica|expedi|despacho|decisão|sentença|julgamento|acórdão|audiência|petiç/i.test(
                  nomeMovimento,
                );
              if (!isRelevante) continue;

              if (filters?.tipoComunicacao) {
                if (filters.tipoComunicacao === "IN" && !/intima/i.test(nomeMovimento)) continue;
                if (filters.tipoComunicacao === "CI" && !/cita/i.test(nomeMovimento)) continue;
                if (filters.tipoComunicacao === "NT" && !/notifica/i.test(nomeMovimento)) continue;
              }

              const complementos = (mov.complementosTabelados || [])
                .map((c: any) => {
                  const label = (c.descricao || "").replace(/_/g, " ").trim();
                  const valor = (c.nome || "").trim();
                  if (label && valor) return `${label}: ${valor}`;
                  return label || valor || "";
                })
                .filter(Boolean)
                .join("; ");

              const hash = `dj-${proc.numeroProcesso}-${mov.dataHora}-${nomeMovimento.substring(0, 40)}`;
              let tipoCom = "NT";
              if (/intima/i.test(nomeMovimento)) tipoCom = "IN";
              else if (/cita/i.test(nomeMovimento)) tipoCom = "CI";

              toInsert.push({
                numero_processo: numFormatado,
                tribunal: proc.orgaoJulgador?.nome ? `${endpoint.sigla} - ${proc.orgaoJulgador.nome}` : endpoint.sigla,
                siglatribunal: endpoint.sigla,
                tipo_comunicacao: normalizeTipoComunicacao(tipoCom),
                data_disponibilizacao: mov.dataHora.substring(0, 10),
                data_publicacao: mov.dataHora.substring(0, 10),
                conteudo: `${nomeMovimento}${complementos ? ` | ${complementos}` : ""}${proc.classe?.nome ? ` | ${proc.classe.nome}` : ""}`,
                destinatario: clienteNome,
                meio: "DataJud",
                nome_advogado: advogadoNome,
                numero_comunicacao: "",
                hash,
                raw_data: {
                  processo: { numeroProcesso: numFormatado, classe: proc.classe, orgaoJulgador: proc.orgaoJulgador, assuntos: proc.assuntos },
                  movimento: mov,
                  cliente: clienteNome,
                },
              });
              trMov++;
            }
          }
        }
        verificacao.push({
          tribunal: endpoint.sigla,
          processos: numeros.length,
          movimentos: trMov,
          status: trErr ? "error" : "success",
          erro: trErr,
        });
        console.log(`${endpoint.sigla}: ${numeros.length} processos, ${trMov} movimentações`);
      }

      let novasPublicacoes = 0;
      if (toInsert.length > 0) {
        const existingHashes = new Set<string>();
        const hashes = toInsert.map((r: any) => r.hash);
        for (let i = 0; i < hashes.length; i += 100) {
          const batch = hashes.slice(i, i + 100);
          const { data: rows } = await supabase.from("publicacoes_dje").select("hash").in("hash", batch);
          for (const row of rows || []) existingHashes.add(row.hash);
        }
        novasPublicacoes = toInsert.filter((r: any) => !existingHashes.has(r.hash)).length;

        for (let i = 0; i < toInsert.length; i += 50) {
          const batch = toInsert.slice(i, i + 50);
          const { error: upsertError } = await supabase
            .from("publicacoes_dje")
            .upsert(batch, { onConflict: "hash", ignoreDuplicates: true });
          if (upsertError) console.error("Erro upsert:", upsertError.message);
        }
      }

      // Recupera as publicações DataJud persistidas (já existentes + recém inseridas)
      // dentro da janela consultada para o tribunal solicitado.
      const dataInicioISO = (limiteData instanceof Date && !isNaN(limiteData.getTime()))
        ? limiteData.toISOString().slice(0, 10)
        : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

      let queryPersist = supabase
        .from("publicacoes_dje")
        .select("*")
        .eq("meio", "DataJud")
        .gte("data_disponibilizacao", dataInicioISO)
        .order("data_disponibilizacao", { ascending: false })
        .limit(1000);
      if (filters?.tribunal) queryPersist = queryPersist.eq("siglatribunal", filters.tribunal);
      const { data: persistidas, error: selErr } = await queryPersist;
      if (selErr) console.error("Erro select DataJud persistidas:", selErr.message);

      return new Response(
        JSON.stringify({
          success: true,
          data: persistidas ?? [],
          totalCount: (persistidas ?? []).length,
          total: toInsert.length,
          cached: novasPublicacoes,
          novas: novasPublicacoes,
          processosTotal: numerosUnicos.length,
          processos_consultados: processosConsultados,
          processos_total: numerosUnicos.length,
          verificacao,
          errors: errors.length > 0 ? errors : undefined,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // === SEARCH COMUNICA PJE ===
    if (action === "search-comunicapje") {
      console.log("=== Busca Comunica PJe ===");

      const { data: advogados } = await supabase
        .from("dje_advogados_monitorados")
        .select("nome")
        .eq("ativo", true);

      const ADVOGADOS = (advogados && advogados.length > 0)
        ? advogados.map((a: any) => ({ nome: a.nome.toUpperCase(), display: a.nome }))
        : [{ nome: "SUELI PEREIRA DIAS", display: "Sueli Pereira Dias" }];

      const hoje = new Date();
      const dataInicioDefault = new Date(hoje);
      dataInicioDefault.setDate(dataInicioDefault.getDate() - 7);
      const dataInicioBusca = filters?.dataInicio || dataInicioDefault.toISOString().split("T")[0];
      const dataFimBusca = filters?.dataFim || hoje.toISOString().split("T")[0];

      const toInsert: any[] = [];
      const errors: string[] = [];
      let totalEncontrados = 0;

      for (const advogado of ADVOGADOS) {
        let pagina = 1;
        let totalPages = 1;

        while (pagina <= totalPages && pagina <= 20) {
          const params = new URLSearchParams({
            nomeAdvogado: advogado.nome,
            dataDisponibilizacaoInicio: dataInicioBusca,
            dataDisponibilizacaoFim: dataFimBusca,
            itensPorPagina: "100",
            pagina: String(pagina),
          });

          const url = `https://comunicaapi.pje.jus.br/api/v1/comunicacao?${params.toString()}`;
          console.log(`ComunicaPJe: ${advogado.display} pág ${pagina}`);

          try {
            const result = await fetchJsonWithRetry(url, { method: "GET", headers: { "User-Agent": BROWSER_UA } }, 3);
            if (!result.ok) {
              errors.push(`${advogado.display}: HTTP ${result.status ?? "ERR"} - ${(result.error || "Falha externa").substring(0, 100)}`);
              break;
            }

            const payload = result.data || {};
            const items = payload.items || [];
            const count = payload.count || 0;
            totalEncontrados += items.length;
            totalPages = Math.ceil(count / 100);

            for (const item of items) {
              const numProcesso = item.numeroprocessocommascara || "";
              const numProcessoLimpo = numProcesso.replace(/[.-]/g, "");
              const texto = item.texto || "";
              const dataDisp = (item.data_disponibilizacao || "").substring(0, 10);
              const hashTexto = texto.substring(0, 30).replace(/[^a-zA-Z0-9]/g, "");
              const hash = `cpje-${numProcessoLimpo}-${dataDisp}-${hashTexto}`;

              toInsert.push({
                numero_processo: numProcesso,
                tribunal: item.nomeOrgao ? `${item.siglaTribunal} - ${item.nomeOrgao}` : (item.siglaTribunal || ""),
                siglatribunal: item.siglaTribunal || "",
                tipo_comunicacao: normalizeTipoComunicacao(item.tipoComunicacao),
                data_disponibilizacao: dataDisp || null,
                data_publicacao: dataDisp || null,
                conteudo: texto,
                destinatario: item.nomeDestinatario || "",
                meio: "ComunicaPJe",
                nome_advogado: advogado.display,
                numero_comunicacao: item.numeroComunicacao || "",
                hash,
                raw_data: item,
              });
            }
          } catch (err: any) {
            errors.push(`${advogado.display}: ${err.message}`);
            break;
          }
          pagina++;
        }
      }

      let novas = 0;
      if (toInsert.length > 0) {
        const existingHashes = new Set<string>();
        const hashes = toInsert.map((r: any) => r.hash);
        for (let i = 0; i < hashes.length; i += 100) {
          const batch = hashes.slice(i, i + 100);
          const { data: rows } = await supabase.from("publicacoes_dje").select("hash").in("hash", batch);
          for (const row of rows || []) existingHashes.add(row.hash);
        }
        novas = toInsert.filter((r: any) => !existingHashes.has(r.hash)).length;

        for (let i = 0; i < toInsert.length; i += 50) {
          const batch = toInsert.slice(i, i + 50);
          const { error: upsertError } = await supabase
            .from("publicacoes_dje")
            .upsert(batch, { onConflict: "hash", ignoreDuplicates: true });
          if (upsertError) console.error("Erro upsert ComunicaPJe:", upsertError.message);
        }
      }

      // Recupera TODAS as publicações ComunicaPJe persistidas (mais recentes primeiro).
      // Não filtra por janela aqui para não esconder itens válidos com data nula
      // ou ligeiramente fora do intervalo solicitado.
      const { data: persistidas, error: selErr } = await supabase
        .from("publicacoes_dje")
        .select("*")
        .eq("meio", "ComunicaPJe")
        .order("data_disponibilizacao", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(1000);
      if (selErr) console.error("Erro select ComunicaPJe persistidas:", selErr.message);

      return new Response(
        JSON.stringify({
          success: true,
          data: persistidas ?? [],
          total: toInsert.length,
          totalCount: (persistidas ?? []).length,
          novas,
          totalEncontrados,
          encontradas: totalEncontrados,
          salvas: toInsert.length,
          errors: errors.length > 0 ? errors : undefined,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // === ENRICH EXISTING ===
    if (action === "enrich-existing") {
      const { data: pubsSemCliente } = await supabase
        .from("publicacoes_dje")
        .select("id, numero_processo")
        .or("destinatario.is.null,destinatario.eq.")
        .limit(2000);

      if (!pubsSemCliente || pubsSemCliente.length === 0) {
        return new Response(JSON.stringify({ success: true, updated: 0 }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const processNumbers = [...new Set(pubsSemCliente.map((p: any) => p.numero_processo))];
      const { data: advboxData } = await supabase
        .from("advbox_tarefas_cache")
        .select("process_number, customers_display")
        .in("process_number", processNumbers);

      const clienteMap = new Map<string, string>();
      for (const item of advboxData || []) {
        if (item.customers_display) clienteMap.set(item.process_number, item.customers_display);
      }

      let updated = 0;
      for (const pub of pubsSemCliente) {
        const cliente = clienteMap.get(pub.numero_processo);
        if (cliente) {
          const { error } = await supabase
            .from("publicacoes_dje")
            .update({ destinatario: cliente })
            .eq("id", pub.id);
          if (!error) updated++;
        }
      }

      return new Response(JSON.stringify({ success: true, updated, total: pubsSemCliente.length }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // === MARK READ / UNREAD ===
    if (action === "mark-read") {
      const { publicacaoId } = body;
      const { error } = await supabase
        .from("publicacoes_dje_reads")
        .upsert({ publicacao_id: publicacaoId, user_id: user.id }, { onConflict: "publicacao_id,user_id" });
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (action === "mark-unread") {
      const { publicacaoId } = body;
      const { error } = await supabase
        .from("publicacoes_dje_reads")
        .delete()
        .eq("publicacao_id", publicacaoId)
        .eq("user_id", user.id);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Ação inválida" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("Error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
