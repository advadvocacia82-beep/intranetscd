// flow-engine-tick — orquestrador do motor de fluxos ADVBOX.
//
// Um tick faz: lease → descobrir processos novos → observar tarefas em aberto →
// decidir e avançar (criando a próxima tarefa) → liberar lease e registrar saúde.
//
// A separação de responsabilidades está em `_shared/flow-engine/`:
//   discover.ts (descoberta), tasks.ts (criação idempotente), poll.ts (observação),
//   advance.ts (decisão + avanço), state.ts (config/lease/orçamento), events.ts (timeline/exceções).
//
// MODO SEGURO: `flow_engine_config.modo` — desligado | simulacao | ativo.
// Entregue em `simulacao`: toda a lógica roda e os eventos são gravados, mas NENHUM POST é
// enviado ao ADVBOX (as tarefas ficam com status `simulada` e o payload que seria enviado).

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders } from '../_shared/advbox.ts';
import { AdvboxFlowClient } from '../_shared/advbox-client.ts';
import { descobrirProcessos } from '../_shared/flow-engine/discover.ts';
import { observarTarefas } from '../_shared/flow-engine/poll.ts';
import { avancarRuns } from '../_shared/flow-engine/advance.ts';
import {
  acquireLease,
  getEngineConfig,
  releaseLease,
  resolverJanela,
} from '../_shared/flow-engine/state.ts';
import { pausarMotor, verificarLimitePorHora } from '../_shared/flow-engine/guard.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const tickId = `tick_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const t0 = Date.now();

  try {
    const cfg = await getEngineConfig(supabase);

    if (cfg.modo === 'desligado') {
      return json({ ok: true, tick_id: tickId, modo: cfg.modo, pulado: 'motor desligado' });
    }
    if (cfg.pausado_em) {
      return json({ ok: true, tick_id: tickId, modo: cfg.modo, pulado: `motor pausado: ${cfg.pausa_motivo ?? ''}` });
    }

    // Proteção: volume anormal de tarefas na última hora → o motor pausa a si mesmo e avisa a administração.
    const limiteHora = await verificarLimitePorHora(supabase, Number(cfg.max_tarefas_por_hora ?? 50));
    if (limiteHora.excedeu) {
      const motivo = `Limite de segurança atingido: ${limiteHora.criadasUltimaHora} tarefas na última hora (máximo ${limiteHora.limite}).`;
      await pausarMotor(supabase, motivo, limiteHora as unknown as Record<string, unknown>);
      console.log(JSON.stringify({ fonte: 'flow-engine', evento: 'pausa_automatica', tick_id: tickId, ...limiteHora }));
      return json({ ok: true, tick_id: tickId, pausado: motivo, ...limiteHora });
    }


    // Lease: impede dois ticks simultâneos
    const state = await acquireLease(supabase, tickId, cfg.lease_seconds);
    if (!state) {
      console.log(JSON.stringify({ fonte: 'flow-engine', evento: 'lease_ocupado', tick_id: tickId }));
      return json({ ok: true, tick_id: tickId, pulado: 'outro tick em execução' });
    }

    const janela = resolverJanela(state);
    const token = Deno.env.get('ADVBOX_API_TOKEN');

    const client =
      cfg.modo === 'ativo' && token
        ? new AdvboxFlowClient({
            token,
            supabase,
            tickId,
            delayMs: cfg.delay_between_requests_ms,
            budget: cfg.orcamento_chamadas_por_janela,
            chamadasIniciais: janela.chamadas,
          })
        : null;

    if (cfg.modo === 'ativo' && !token) {
      await releaseLease(supabase, tickId, {
        status: 'error',
        mensagem: 'ADVBOX_API_TOKEN não configurado',
        duracao_ms: Date.now() - t0,
        itens_processados: 0,
        chamadas_janela: janela.chamadas,
        janela_inicio: janela.janelaInicio,
      });
      return json({ ok: false, error: 'ADVBOX_API_TOKEN não configurado' }, 500);
    }

    // 1. descobrir processos novos (espelho local, 0 chamadas de API)
    const descoberta = await descobrirProcessos(supabase, cfg, state.last_seen_advbox_id ?? null);

    // 2. observar tarefas em aberto (varredura única de /posts quando ativo)
    const observacao = await observarTarefas(supabase, client);

    // 3. decidir e avançar (cria a próxima tarefa)
    const avanco = await avancarRuns(
      supabase,
      { supabase, client, cfg },
      cfg.max_tarefas_criadas_por_tick,
      {
        limiteClassificacoes: cfg.max_classificacoes_por_tick,
        limiarGlobal: Number(cfg.limiar_confianca ?? 0.75),
        modelo: cfg.modelo_ia,
        timeoutMs: cfg.ia_timeout_ms,
      },
    );

    await client?.flushLogs();

    const chamadas = client?.chamadas ?? janela.chamadas;
    const resumo = {
      tick_id: tickId,
      modo: cfg.modo,
      duracao_ms: Date.now() - t0,
      chamadas_advbox: chamadas,
      descoberta,
      observacao,
      avanco,
    };

    await releaseLease(supabase, tickId, {
      status: avanco.excecoes > 0 ? 'partial' : 'success',
      mensagem: JSON.stringify(resumo).slice(0, 900),
      duracao_ms: Date.now() - t0,
      itens_processados:
        descoberta.runsCriadas + observacao.concluidas + avanco.tarefasCriadas + avanco.tarefasSimuladas,
      chamadas_janela: chamadas,
      janela_inicio: janela.janelaInicio,
      last_seen_advbox_id: descoberta.cursor,
    });

    console.log(JSON.stringify({ fonte: 'flow-engine', evento: 'tick_concluido', ...resumo }));
    return json({ ok: true, ...resumo });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(JSON.stringify({ fonte: 'flow-engine', evento: 'tick_erro', tick_id: tickId, erro: msg }));
    await releaseLease(supabase, tickId, {
      status: 'error',
      mensagem: msg,
      duracao_ms: Date.now() - t0,
      itens_processados: 0,
      chamadas_janela: 0,
      janela_inicio: new Date().toISOString(),
    });
    return json({ ok: false, tick_id: tickId, error: msg }, 500);
  }
});
