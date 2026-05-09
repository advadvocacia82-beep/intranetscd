// Edge function: check-mensalidade-atrasada
// Detecta clientes que pagavam mensalidade regularmente (>= 3 pagamentos nos
// últimos 6 meses) e estão sem pagar há mais de 30 dias. Insere alertas em
// fin_alerts (severidade=warning).
//
// Pensada para rodar via cron diário (configurar no Supabase Scheduled
// Functions ou via orchestrator-tick). verify_jwt=false (cron interno).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const start = Date.now();
  const novosAlertas: any[] = [];

  try {
    // Janela: últimos 6 meses
    const seisMesesAtras = new Date();
    seisMesesAtras.setMonth(seisMesesAtras.getMonth() - 6);
    const limiteAlerta = new Date();
    limiteAlerta.setDate(limiteAlerta.getDate() - 30); // 30 dias sem pagar = alerta

    // Buscar todos os pagamentos de mensalidade nos últimos 6 meses
    const { data: mens, error: mensErr } = await supabase
      .from("fin_lancamentos")
      .select("cliente_nome, cliente_advbox_id, data_pagamento, valor")
      .eq("tipo", "receita")
      .eq("subtipo_receita", "honorarios_mensalidade")
      .neq("status", "cancelado")
      .gte("data_pagamento", seisMesesAtras.toISOString().slice(0, 10))
      .not("cliente_nome", "is", null);

    if (mensErr) throw mensErr;

    // Agrupar por cliente e descobrir último pagamento + qtd
    const mapaCliente = new Map<string, { ultimo: string; qtd: number; advbox_id?: number; nome: string }>();
    for (const m of mens || []) {
      const key = (m.cliente_nome || "").toUpperCase().trim();
      if (!key) continue;
      const cur = mapaCliente.get(key);
      const dpag = m.data_pagamento || "";
      if (!cur) {
        mapaCliente.set(key, {
          ultimo: dpag,
          qtd: 1,
          advbox_id: m.cliente_advbox_id || undefined,
          nome: m.cliente_nome || key,
        });
      } else {
        cur.qtd++;
        if (dpag > cur.ultimo) cur.ultimo = dpag;
        if (m.cliente_advbox_id) cur.advbox_id = m.cliente_advbox_id;
      }
    }

    // Identificar atrasados: >= 3 pagamentos no histórico E último pagamento > 30 dias
    const atrasados: { nome: string; ultimo: string; qtd: number; advbox_id?: number; dias: number }[] = [];
    const hojeStr = new Date().toISOString().slice(0, 10);
    for (const [key, dados] of mapaCliente) {
      if (dados.qtd < 3) continue; // só clientes regulares
      if (dados.ultimo >= limiteAlerta.toISOString().slice(0, 10)) continue;
      const dias = Math.floor((new Date(hojeStr).getTime() - new Date(dados.ultimo).getTime()) / (1000 * 60 * 60 * 24));
      atrasados.push({ ...dados, dias });
    }

    // Inserir alertas (com upsert por cliente + tipo='mensalidade_atrasada' não-resolvido)
    for (const a of atrasados) {
      // Verifica se já existe alerta aberto para este cliente
      const { data: jaExiste } = await supabase
        .from("fin_alerts")
        .select("id")
        .eq("tipo", "mensalidade_atrasada")
        .eq("resolvido", false)
        .eq("cliente_advbox_id", a.advbox_id || -1)
        .maybeSingle();

      if (jaExiste) {
        // Atualiza mensagem com dias atualizados
        await supabase
          .from("fin_alerts")
          .update({
            mensagem: `Cliente ${a.nome} sem pagar mensalidade há ${a.dias} dias (último: ${a.ultimo}, ${a.qtd} pagamentos no histórico)`,
            updated_at: new Date().toISOString(),
          })
          .eq("id", jaExiste.id);
      } else {
        const { data: novo } = await supabase
          .from("fin_alerts")
          .insert({
            tipo: "mensalidade_atrasada",
            titulo: `Mensalidade atrasada: ${a.nome}`,
            mensagem: `Cliente ${a.nome} sem pagar mensalidade há ${a.dias} dias (último: ${a.ultimo}, ${a.qtd} pagamentos no histórico)`,
            severidade: a.dias > 60 ? "danger" : "warning",
            cliente_advbox_id: a.advbox_id || null,
            metadata: {
              ultimo_pagamento: a.ultimo,
              qtd_historico: a.qtd,
              dias_atraso: a.dias,
            },
          })
          .select("id")
          .single();
        if (novo) novosAlertas.push(novo);
      }
    }

    const durationMs = Date.now() - start;
    console.log(`[check-mensalidade-atrasada] ${atrasados.length} clientes atrasados, ${novosAlertas.length} novos alertas (${durationMs}ms)`);

    return new Response(
      JSON.stringify({
        ok: true,
        verificados: mapaCliente.size,
        atrasados: atrasados.length,
        novos_alertas: novosAlertas.length,
        clientes_atrasados: atrasados.map((a) => ({ nome: a.nome, dias: a.dias, ultimo: a.ultimo })),
        durationMs,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error("[check-mensalidade-atrasada] erro fatal", e);
    return new Response(
      JSON.stringify({ error: (e as Error).message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
