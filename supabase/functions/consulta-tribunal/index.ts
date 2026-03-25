import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
  "5": {
    "01": "api_publica_trf1", "02": "api_publica_trf2", "03": "api_publica_trf3",
    "04": "api_publica_trf4", "05": "api_publica_trf5", "06": "api_publica_trf6",
  },
  "4": Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [(i + 1).toString().padStart(2, "0"), `api_publica_trt${i + 1}`])
  ),
};

const SUPERIOR: Record<string, string> = {
  "1": "api_publica_stf", "2": "api_publica_stj", "3": "api_publica_tst",
};

function getEndpoint(numero: string): string | null {
  const match = numero.trim().match(/^\d{7}-\d{2}\.\d{4}\.(\d)\.(\d{2})\.\d{4}$/);
  if (!match) return null;
  const [, j, tr] = match;
  if (SUPERIOR[j]) return SUPERIOR[j];
  return TRIBUNAL_ENDPOINTS[j]?.[tr] || null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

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

    async function queryDataJud(queryBody: any): Promise<any> {
      console.log(`Querying DataJud: ${datajudUrl}`, JSON.stringify(queryBody));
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
        console.error(`DataJud error: ${res.status} - ${text.substring(0, 500)}`);
        throw { status: res.status, details: text.substring(0, 500) };
      }

      try {
        return JSON.parse(text);
      } catch {
        throw { status: 502, details: "Resposta inválida do DataJud" };
      }
    }

    let datajudData: any;
    let hits: any[] = [];

    // Attempt 1: query with formatted CNJ number (e.g. "1024125-41.2019.4.01.3700")
    try {
      datajudData = await queryDataJud({
        query: { match: { numeroProcesso: numero_processo } },
        size: 1,
      });
      hits = datajudData?.hits?.hits || [];
      console.log(`DataJud attempt 1 (formatted): ${hits.length} hits`);
    } catch (err: any) {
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

    // Attempt 2: fallback with stripped number (digits only)
    if (hits.length === 0) {
      const stripped = numero_processo.replace(/[.\-]/g, "");
      console.log(`DataJud attempt 2 (stripped): ${stripped}`);
      try {
        datajudData = await queryDataJud({
          query: { match: { numeroProcesso: stripped } },
          size: 1,
        });
        hits = datajudData?.hits?.hits || [];
        console.log(`DataJud attempt 2 result: ${hits.length} hits`);
      } catch (err: any) {
        console.error("Fallback query also failed:", err);
      }
    }

    // Attempt 3: match_phrase as last resort
    if (hits.length === 0) {
      console.log(`DataJud attempt 3 (match_phrase)`);
      try {
        datajudData = await queryDataJud({
          query: { match_phrase: { numeroProcesso: numero_processo } },
          size: 1,
        });
        hits = datajudData?.hits?.hits || [];
        console.log(`DataJud attempt 3 result: ${hits.length} hits`);
      } catch (err: any) {
        console.error("match_phrase query also failed:", err);
      }
    }
    if (hits.length === 0) {
      if (processo_id) {
        await supabase.from("processos").update({
          status_consulta: "sem_dados",
          ultima_consulta_tribunal: new Date().toISOString(),
        } as any).eq("id", processo_id);
      }
      return new Response(JSON.stringify({ movimentacoes: [], message: "Nenhuma movimentação encontrada" }), {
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
