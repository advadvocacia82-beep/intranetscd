import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Mapeamento CNJ: J.TR -> endpoint DataJud
const TRIBUNAL_ENDPOINTS: Record<string, Record<string, string>> = {
  "8": {
    "01": "api_publica_tjac", "02": "api_publica_tjal", "03": "api_publica_tjap",
    "04": "api_publica_tjam", "05": "api_publica_tjba", "06": "api_publica_tjce",
    "07": "api_publica_tjdft", "08": "api_publica_tjes", "09": "api_publica_tjgo",
    "10": "api_publica_tjma", "11": "api_publica_tjmt", "12": "api_publica_tjms",
    "13": "api_publica_tjmg", "14": "api_publica_tjpa", "15": "api_publica_tjpb",
    "16": "api_publica_tjpr", "17": "api_publica_tjpe", "18": "api_publica_tjpi",
    "19": "api_publica_tjrj", "20": "api_publica_tjrn", "21": "api_publica_tjrs",
    "22": "api_publica_tjro", "23": "api_publica_tjrr", "24": "api_publica_tjsc",
    "25": "api_publica_tjsp", "26": "api_publica_tjse", "27": "api_publica_tjto",
  },
  // Justiça Federal = J=4 e Trabalho = J=5 (Res. CNJ 65/2008); antes estavam trocados.
  "4": {
    "01": "api_publica_trf1", "02": "api_publica_trf2", "03": "api_publica_trf3",
    "04": "api_publica_trf4", "05": "api_publica_trf5", "06": "api_publica_trf6",
  },
  "5": Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [(i + 1).toString().padStart(2, "0"), `api_publica_trt${i + 1}`])
  ),
};

const SUPERIOR: Record<string, string> = {
  "1": "api_publica_stf", "3": "api_publica_stj",
};

function getEndpoint(numero: string): string | null {
  const match = numero.trim().match(/^\d{7}-\d{2}\.\d{4}\.(\d)\.(\d{2})\.\d{4}$/);
  if (!match) return null;
  const [, j, tr] = match;
  if (SUPERIOR[j]) return SUPERIOR[j];
  if (j === "5" && tr === "00") return "api_publica_tst";
  return TRIBUNAL_ENDPOINTS[j]?.[tr] || null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const DATAJUD_API_KEY = Deno.env.get("DATAJUD_API_KEY");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!DATAJUD_API_KEY) {
      return new Response(JSON.stringify({ error: "DATAJUD_API_KEY não configurada" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const body = await req.json();
    const { numero_processo, processo_id } = body;

    if (!numero_processo) {
      return new Response(JSON.stringify({ error: "numero_processo é obrigatório" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const endpoint = getEndpoint(numero_processo);
    if (!endpoint) {
      // Update status
      if (processo_id) {
        await supabase.from("processos").update({
          status_consulta: "erro",
          ultima_consulta_tribunal: new Date().toISOString(),
        } as any).eq("id", processo_id);
      }
      return new Response(JSON.stringify({ error: "Não foi possível identificar o tribunal pelo número CNJ", numero_processo }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Query DataJud - helper
    const datajudUrl = `https://api-publica.datajud.cnj.jus.br/${endpoint}/_search`;

    async function queryDataJud(queryBody: any, maxRetries = 2): Promise<any> {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        console.log(`Querying DataJud (attempt ${attempt + 1}): ${datajudUrl}`);
        const res = await fetch(datajudUrl, {
          method: "POST",
          headers: {
            "Authorization": `APIKey ${DATAJUD_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(queryBody),
        });

        const text = await res.text();
        if (!res.ok) {
          const retryable = [429, 500, 502, 503].includes(res.status);
          if (retryable && attempt < maxRetries) {
            const delay = (attempt + 1) * 2000;
            console.warn(`DataJud ${res.status}, retrying in ${delay}ms...`);
            await new Promise(r => setTimeout(r, delay));
            continue;
          }
          console.error(`DataJud error: ${res.status} - ${text.substring(0, 500)}`);
          throw { status: res.status, details: text.substring(0, 500) };
        }

        try {
          return JSON.parse(text);
        } catch {
          throw { status: 502, details: "Resposta inválida do DataJud" };
        }
      }
      throw { status: 500, details: "Falha após todas as tentativas" };
    }

    let hits: any[] = [];
    const stripped = numero_processo.replace(/[.\-]/g, "");

    // Strategy 1: term (exact keyword match)
    const queries = [
      {
        name: "term-stripped",
        body: { query: { term: { "numeroProcesso.keyword": stripped } }, size: 1 },
      },
      {
        name: "term-formatted",
        body: { query: { term: { "numeroProcesso.keyword": numero_processo } }, size: 1 },
      },
      {
        name: "match-bool",
        body: {
          query: {
            bool: {
              should: [
                { match: { numeroProcesso: numero_processo } },
                { match: { numeroProcesso: stripped } },
              ],
              minimum_should_match: 1,
            },
          },
          size: 1,
        },
      },
      {
        name: "wildcard",
        body: { query: { wildcard: { numeroProcesso: `*${stripped}*` } }, size: 1 },
      },
    ];

    try {
      for (const q of queries) {
        console.log(`DataJud query strategy: ${q.name}`);
        const result = await queryDataJud(q.body, 1);
        hits = result?.hits?.hits || [];
        console.log(`DataJud ${q.name}: ${hits.length} hits`);
        if (hits.length > 0) break;
      }
    } catch (err: any) {
      console.error("DataJud all queries failed:", err);
      if (processo_id) {
        await supabase.from("processos").update({
          status_consulta: "erro",
          ultima_consulta_tribunal: new Date().toISOString(),
        } as any).eq("id", processo_id);
      }
      return new Response(JSON.stringify({ error: "Falha ao consultar DataJud", ...err }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (hits.length === 0) {
      if (processo_id) {
        await supabase.from("processos").update({
          status_consulta: "sem_dados",
          ultima_consulta_tribunal: new Date().toISOString(),
        } as any).eq("id", processo_id);
      }
      const tribunalNome = endpoint.replace("api_publica_", "").toUpperCase();
      return new Response(JSON.stringify({ movimentacoes: [], tribunal: tribunalNome, message: "Nenhuma movimentação encontrada" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const processo = hits[0]._source;
    const movimentacoes = (processo.movimentos || []).map((m: any) => ({
      data_movimentacao: m.dataHora,
      descricao: m.nome || m.descricao || "Movimentação",
      tipo: m.nome || null,
      complemento: (m.complementosTabelados || []).map((c: any) => `${c.nome}: ${c.valor}`).join("; ") || 
                    (m.complementos || []).join("; ") || null,
    }));

    // Sort by date desc
    movimentacoes.sort((a: any, b: any) => {
      const da = new Date(a.data_movimentacao || 0).getTime();
      const db = new Date(b.data_movimentacao || 0).getTime();
      return db - da;
    });

    // Extract tribunal info
    const tribunalNome = processo.tribunal || endpoint.replace("api_publica_", "").toUpperCase();

    // Delete old andamentos for this processo and re-insert
    if (processo_id) {
      await supabase.from("processo_andamentos").delete().eq("processo_id", processo_id);
    } else {
      await supabase.from("processo_andamentos").delete().eq("numero_processo", numero_processo);
    }

    // Insert new movimentacoes
    if (movimentacoes.length > 0) {
      const rows = movimentacoes.map((m: any) => ({
        processo_id: processo_id || null,
        numero_processo,
        tribunal: tribunalNome,
        data_movimentacao: m.data_movimentacao,
        descricao: m.descricao,
        tipo: m.tipo,
        complemento: m.complemento,
        fonte: "datajud",
      }));

      const { error: insertError } = await supabase.from("processo_andamentos").insert(rows);
      if (insertError) console.error("Insert error:", insertError);
    }

    // Update processo status
    if (processo_id) {
      await supabase.from("processos").update({
        status_consulta: "atualizado",
        ultima_consulta_tribunal: new Date().toISOString(),
        tribunal: tribunalNome,
      } as any).eq("id", processo_id);
    }

    return new Response(JSON.stringify({
      tribunal: tribunalNome,
      classe: processo.classe?.nome,
      assuntos: (processo.assuntos || []).map((a: any) => a.nome),
      movimentacoes: movimentacoes.slice(0, 100),
      total: movimentacoes.length,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("consulta-tribunal error:", error);
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
