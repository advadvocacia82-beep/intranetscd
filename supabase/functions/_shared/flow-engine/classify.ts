/**
 * Classificação de desfecho por IA — camada de infraestrutura (Deno).
 *
 * A lógica pura (prompt, validação, limiar, sanitização) vive em `classify-core.ts`,
 * que é coberto por testes automatizados. Aqui ficam: cache, chamada ao provedor,
 * timeout, retry único, auditoria e contador de custo.
 *
 * Provedor: gateway de IA da Lovable (mesmo já usado pelo restante da Intranet),
 * com `response_format: json_schema` estrito. Modelo configurável por
 * `FLOW_CLASSIFY_MODEL` (env) ou `flow_engine_config.modelo_ia`.
 */

import {
  chaveCache,
  hashTexto,
  montarSystemPrompt,
  montarUserPrompt,
  NAO_CLASSIFICADO,
  normalizarTexto,
  resumoAuditoria,
  schemaClassificacao,
  validarSaidaIA,
  type ContextoClassificacao,
  type OutcomePermitido,
  type SaidaClassificacao,
} from './classify-core.ts';

export const MODELO_PADRAO = 'google/gemini-2.5-flash';

/** Preço por 1M tokens (USD) — usado apenas para estimar custo na auditoria. */
const PRECO: Record<string, { entrada: number; saida: number }> = {
  'google/gemini-2.5-flash': { entrada: 0.3, saida: 2.5 },
  'google/gemini-2.5-flash-lite': { entrada: 0.1, saida: 0.4 },
};

export interface ClassificarArgs {
  supabase: any;
  runId?: string | null;
  runTaskId?: string | null;
  stepId?: string | null;
  stepKey: string;
  texto: string;
  outcomes: OutcomePermitido[];
  contexto?: ContextoClassificacao;
  modelo?: string | null;
  timeoutMs?: number;
}

export type StatusClassificacao = 'ok' | 'indisponivel';

export interface ResultadoClassificacao {
  status: StatusClassificacao;
  saida: SaidaClassificacao | null;
  cacheHit: boolean;
  modelo: string;
  latenciaMs: number;
  erro?: string;
}

function estimarTokens(texto: string): number {
  return Math.ceil(texto.length / 4);
}

function estimarCusto(modelo: string, tin: number, tout: number): number {
  const p = PRECO[modelo] ?? PRECO[MODELO_PADRAO];
  return (tin / 1_000_000) * p.entrada + (tout / 1_000_000) * p.saida;
}

async function chamarGateway(
  modelo: string,
  system: string,
  user: string,
  outcomeKeys: string[],
  timeoutMs: number,
): Promise<{ texto: string | null; tokensEntrada: number; tokensSaida: number }> {
  const key = Deno.env.get('LOVABLE_API_KEY');
  if (!key) throw new Error('LOVABLE_API_KEY não configurada');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelo,
        temperature: 0,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'classificacao_de_desfecho',
            strict: true,
            schema: schemaClassificacao(outcomeKeys),
          },
        },
      }),
    });

    if (!resp.ok) {
      const corpo = await resp.text();
      throw new Error(`GATEWAY_${resp.status}: ${corpo.slice(0, 200)}`);
    }
    const data = await resp.json();
    return {
      texto: data?.choices?.[0]?.message?.content ?? null,
      tokensEntrada: Number(data?.usage?.prompt_tokens ?? 0),
      tokensSaida: Number(data?.usage?.completion_tokens ?? 0),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Classifica o texto de conclusão em um dos resultados permitidos.
 * Nunca lança: falha de provedor devolve `status: 'indisponivel'` para o motor abrir
 * a exceção `IA_INDISPONIVEL` sem prender a run.
 */
export async function classificarDesfecho(args: ClassificarArgs): Promise<ResultadoClassificacao> {
  const { supabase, stepKey, texto, outcomes } = args;
  const chaves = outcomes.map((o) => o.outcome_key);
  const modelo = args.modelo || Deno.env.get('FLOW_CLASSIFY_MODEL') || MODELO_PADRAO;
  const timeoutMs = args.timeoutMs ?? 20000;
  const t0 = Date.now();
  const cache = chaveCache(stepKey, chaves, texto);
  const textoHash = hashTexto(normalizarTexto(texto));

  const auditar = async (patch: Record<string, unknown>) => {
    await supabase.from('flow_classifications').insert({
      run_id: args.runId ?? null,
      run_task_id: args.runTaskId ?? null,
      step_id: args.stepId ?? null,
      step_key: stepKey,
      texto_hash: textoHash,
      entrada_resumo: resumoAuditoria(texto),
      outcomes_permitidos: chaves,
      modelo,
      provedor: 'lovable-gateway',
      origem: 'ia',
      ...patch,
    });
  };

  // ── Cache: mesma etapa + mesmo texto → não reclassifica
  const { data: emCache } = await supabase
    .from('flow_ia_cache')
    .select('*')
    .eq('chave', cache)
    .maybeSingle();

  if (emCache) {
    await supabase
      .from('flow_ia_cache')
      .update({ hits: (emCache.hits ?? 0) + 1, updated_at: new Date().toISOString() })
      .eq('id', emCache.id);
    await supabase.rpc('flow_ia_registrar_uso', {
      p_chamadas: 0,
      p_cache_hits: 1,
      p_tokens_entrada: 0,
      p_tokens_saida: 0,
      p_custo: 0,
    });
    const saida: SaidaClassificacao = {
      outcome_key: chaves.includes(emCache.outcome_key) || emCache.outcome_key === NAO_CLASSIFICADO
        ? emCache.outcome_key
        : NAO_CLASSIFICADO,
      confianca: Number(emCache.confianca ?? 0),
      justificativa: emCache.justificativa ?? '',
    };
    await auditar({
      outcome_key: saida.outcome_key,
      confianca: saida.confianca,
      justificativa: saida.justificativa,
      cache_hit: true,
      tentativas: 0,
      latencia_ms: Date.now() - t0,
      custo_estimado: 0,
      modelo: emCache.modelo ?? modelo,
    });
    return { status: 'ok', saida, cacheHit: true, modelo: emCache.modelo ?? modelo, latenciaMs: Date.now() - t0 };
  }

  const system = montarSystemPrompt(outcomes);
  const user = montarUserPrompt(texto, args.contexto ?? {});

  let ultimoErro = '';
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    try {
      const r = await chamarGateway(modelo, system, user, chaves, timeoutMs);
      const saida = validarSaidaIA(r.texto, chaves);

      const tin = r.tokensEntrada || estimarTokens(system + user);
      const tout = r.tokensSaida || 40;
      const custo = estimarCusto(modelo, tin, tout);
      await supabase.rpc('flow_ia_registrar_uso', {
        p_chamadas: 1,
        p_cache_hits: 0,
        p_tokens_entrada: tin,
        p_tokens_saida: tout,
        p_custo: custo,
      });

      if (!saida) {
        ultimoErro = 'resposta fora do schema';
        if (tentativa === 1) continue;
        const fallback: SaidaClassificacao = {
          outcome_key: NAO_CLASSIFICADO,
          confianca: 0,
          justificativa: 'O modelo não devolveu uma resposta no formato exigido.',
        };
        await auditar({
          outcome_key: fallback.outcome_key,
          confianca: 0,
          justificativa: fallback.justificativa,
          tentativas: tentativa,
          latencia_ms: Date.now() - t0,
          tokens_entrada: tin,
          tokens_saida: tout,
          custo_estimado: custo,
          erro: ultimoErro,
        });
        return { status: 'ok', saida: fallback, cacheHit: false, modelo, latenciaMs: Date.now() - t0 };
      }

      await supabase.from('flow_ia_cache').upsert(
        {
          chave: cache,
          step_key: stepKey,
          texto_hash: textoHash,
          outcomes_hash: hashTexto([...chaves].sort().join('|')),
          outcome_key: saida.outcome_key,
          confianca: saida.confianca,
          justificativa: saida.justificativa,
          modelo,
          hits: 0,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'chave' },
      );

      await auditar({
        outcome_key: saida.outcome_key,
        confianca: saida.confianca,
        justificativa: saida.justificativa,
        tentativas: tentativa,
        latencia_ms: Date.now() - t0,
        tokens_entrada: tin,
        tokens_saida: tout,
        custo_estimado: custo,
      });

      return { status: 'ok', saida, cacheHit: false, modelo, latenciaMs: Date.now() - t0 };
    } catch (e) {
      ultimoErro = e instanceof Error ? e.message : String(e);
      const abortado = /abort/i.test(ultimoErro);
      console.error('[flow-classify] tentativa', tentativa, ultimoErro);
      // timeout/erro de rede: uma nova tentativa; 4xx permanente não repete
      if (tentativa === 1 && (abortado || !/GATEWAY_4/.test(ultimoErro))) continue;
      break;
    }
  }

  await auditar({
    outcome_key: null,
    confianca: null,
    tentativas: 2,
    latencia_ms: Date.now() - t0,
    erro: ultimoErro.slice(0, 500),
  });
  return { status: 'indisponivel', saida: null, cacheHit: false, modelo, latenciaMs: Date.now() - t0, erro: ultimoErro };
}
