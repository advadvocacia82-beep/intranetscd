// Descoberta de processos novos e criação das instâncias (flow_runs).
//
// DECISÃO (Etapa 3): a descoberta lê o espelho local `advbox_lawsuits`, que os syncs existentes
// atualizam a cada minuto, em vez de chamar `/lawsuits` de novo. Motivos:
//  - `/lawsuits` não tem `updated_at` (Etapa 1) → não existe sync incremental do lado da API;
//  - o espelho já contém `raw` completo (group_id, type_lawsuit_id, stages_id);
//  - custo de API = 0 chamadas, sobrando orçamento inteiro para observar e criar tarefas.
// O cursor incremental fica em `flow_sync_state.last_seen_advbox_id`.

import { logEvent, raiseException } from './events.ts';
import type { EngineConfig } from './state.ts';

export interface DiscoverResult {
  novosProcessos: number;
  runsCriadas: number;
  semFluxo: number;
  cursor: number | null;
  primeiraCarga: boolean;
}

interface Trigger {
  id: string;
  flow_id: string;
  kind: string;
  valor_texto: string | null;
  valor_id: number | null;
  prioridade: number;
}

const norm = (s: any) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

function casa(t: Trigger, raw: any, row: any): boolean {
  const porId = (id: any) => t.valor_id != null && Number(id) === Number(t.valor_id);
  const porTexto = (txt: any) => !!t.valor_texto && norm(txt) === norm(t.valor_texto);

  switch (t.kind) {
    case 'grupo_acao':
    case 'area':
      return porId(raw?.group_id) || porTexto(raw?.group) || porTexto(row?.area);
    case 'tipo_processo':
      return porId(raw?.type_lawsuit_id) || porTexto(raw?.type);
    case 'fase':
      return porId(raw?.stages_id) || porTexto(raw?.stage) || porTexto(row?.phase);
    default:
      return false; // 'manual' nunca dispara automaticamente
  }
}

export async function descobrirProcessos(
  supabase: any,
  cfg: EngineConfig,
  cursorAtual: number | null,
): Promise<DiscoverResult> {
  // fluxos ativos com versão publicada
  const { data: fluxos } = await supabase
    .from('flow_definitions')
    .select('id, nome, current_version_id, status')
    .eq('status', 'ativo')
    .not('current_version_id', 'is', null);

  const fluxoPorId = new Map<string, any>((fluxos ?? []).map((f: any) => [f.id, f]));

  const { data: triggersRaw } = await supabase
    .from('flow_triggers')
    .select('id, flow_id, kind, valor_texto, valor_id, prioridade')
    .eq('ativo', true);

  const triggers = (triggersRaw ?? []).filter((t: Trigger) => fluxoPorId.has(t.flow_id)) as Trigger[];

  // Primeira carga: nunca instanciar retroativamente a carteira inteira.
  if (cursorAtual == null) {
    const { data: max } = await supabase
      .from('advbox_lawsuits')
      .select('advbox_id')
      .order('advbox_id', { ascending: false })
      .limit(1)
      .maybeSingle();
    const cursor = max?.advbox_id ?? 0;
    console.log(
      JSON.stringify({ fonte: 'flow-engine', evento: 'discover_primeira_carga', cursor }),
    );
    return { novosProcessos: 0, runsCriadas: 0, semFluxo: 0, cursor, primeiraCarga: true };
  }

  const { data: novos } = await supabase
    .from('advbox_lawsuits')
    .select('advbox_id, number, customer_id, customer_name, area, phase, raw')
    .gt('advbox_id', cursorAtual)
    .order('advbox_id', { ascending: true })
    .limit(cfg.max_novos_processos_por_tick);

  const lista = novos ?? [];
  let runsCriadas = 0;
  let semFluxo = 0;
  let cursor = cursorAtual;

  for (const row of lista) {
    cursor = Math.max(cursor, Number(row.advbox_id));
    const raw = row.raw ?? {};

    const candidatos = triggers.filter((t) => casa(t, raw, row));

    if (!candidatos.length) {
      semFluxo++;
      await supabase.from('flow_lawsuits_sem_fluxo').upsert(
        {
          advbox_lawsuit_id: row.advbox_id,
          processo_numero: row.number ?? raw.process_number ?? null,
          cliente_nome: row.customer_name ?? raw.customers?.[0]?.name ?? null,
          area: row.area ?? null,
          grupo_texto: raw.group ?? null,
          tipo_texto: raw.type ?? null,
          visto_em: new Date().toISOString(),
        },
        { onConflict: 'advbox_lawsuit_id' },
      );
      continue;
    }

    // desempate por prioridade (maior ganha)
    const maiorPrioridade = Math.max(...candidatos.map((c) => c.prioridade ?? 0));
    const vencedores = candidatos.filter((c) => (c.prioridade ?? 0) === maiorPrioridade);
    const fluxosDistintos = [...new Set(vencedores.map((v) => v.flow_id))];

    if (fluxosDistintos.length > 1) {
      await raiseException(supabase, {
        tipo: 'MULTIPLOS_FLUXOS',
        severidade: 'media',
        mensagem: `Processo ${row.number ?? row.advbox_id} casou com ${fluxosDistintos.length} fluxos na mesma prioridade`,
        payload: { advbox_lawsuit_id: row.advbox_id, fluxos: fluxosDistintos },
        pausarRun: false,
      });
      continue;
    }

    const flow = fluxoPorId.get(fluxosDistintos[0]);
    const { data: versao } = await supabase
      .from('flow_versions')
      .select('id, graph')
      .eq('id', flow.current_version_id)
      .maybeSingle();
    const stepInicial = versao?.graph?.step_inicial ?? null;

    const { data: run, error } = await supabase
      .from('flow_runs')
      .insert({
        flow_id: flow.id,
        version_id: flow.current_version_id,
        advbox_lawsuit_id: row.advbox_id,
        advbox_customer_id: row.customer_id ?? raw.customers?.[0]?.customer_id ?? null,
        processo_numero: row.number ?? raw.process_number ?? null,
        cliente_nome: row.customer_name ?? raw.customers?.[0]?.name ?? null,
        current_step_key: stepInicial,
        status: 'ativo',
      })
      .select('id')
      .maybeSingle();

    if (error) {
      // índice único parcial: já existe run ativa para o processo → não é erro
      if (String(error.code) === '23505' || /duplicate|unique/i.test(error.message)) continue;
      console.error('[flow-engine] criar run', error.message);
      continue;
    }

    runsCriadas++;
    await logEvent(supabase, run.id, 'run_criada', {
      flow_id: flow.id,
      fluxo: flow.nome,
      advbox_lawsuit_id: row.advbox_id,
      step_inicial: stepInicial,
    });
  }

  return { novosProcessos: lista.length, runsCriadas, semFluxo, cursor, primeiraCarga: false };
}
