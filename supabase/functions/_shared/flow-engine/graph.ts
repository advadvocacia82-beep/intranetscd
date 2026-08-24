// Leitura do grafo publicado (flow_steps + flow_step_outcomes) e resolução de variáveis.

export interface StepOutcome {
  outcome_key: string;
  rotulo: string;
  sinonimos: string[] | null;
  proximo_step_key: string | null;
  ordem: number;
}

export interface Step {
  id: string;
  step_key: string;
  tipo: string;
  config: Record<string, any>;
  ordem: number;
  outcomes: StepOutcome[];
}

export interface VersionGraph {
  version_id: string;
  step_inicial: string | null;
  steps: Map<string, Step>;
}

const cache = new Map<string, VersionGraph>();

export async function carregarGrafo(supabase: any, versionId: string): Promise<VersionGraph | null> {
  const emCache = cache.get(versionId);
  if (emCache) return emCache;

  const [{ data: steps, error: e1 }, { data: versao }] = await Promise.all([
    supabase.from('flow_steps').select('*').eq('version_id', versionId).order('ordem'),
    supabase.from('flow_versions').select('graph').eq('id', versionId).maybeSingle(),
  ]);
  if (e1) {
    console.error('[flow-engine] carregarGrafo steps', e1.message);
    return null;
  }
  if (!steps?.length) return null;

  const { data: outcomes } = await supabase
    .from('flow_step_outcomes')
    .select('*')
    .in('step_id', steps.map((s: any) => s.id))
    .order('ordem');

  const map = new Map<string, Step>();
  for (const s of steps) {
    map.set(s.step_key, {
      id: s.id,
      step_key: s.step_key,
      tipo: s.tipo,
      config: s.config ?? {},
      ordem: s.ordem ?? 0,
      outcomes: (outcomes ?? []).filter((o: any) => o.step_id === s.id),
    });
  }

  const grafo: VersionGraph = {
    version_id: versionId,
    step_inicial: versao?.graph?.step_inicial ?? steps[0]?.step_key ?? null,
    steps: map,
  };
  cache.set(versionId, grafo);
  return grafo;
}

/** Contexto de variáveis — só campos CONFIRMADOS na Etapa 1. */
export function montarContexto(lawsuitRaw: any, run: any): Record<string, string> {
  const l = lawsuitRaw ?? {};
  return {
    'cliente.nome': l.customers?.[0]?.name ?? run?.cliente_nome ?? '',
    'processo.numero': l.process_number ?? run?.processo_numero ?? '',
    'processo.area': l.group ?? '',
    'processo.tipo': l.type ?? '',
    'processo.fase': l.stage ?? '',
    'processo.protocolo': l.protocol_number ?? '',
    'responsavel.nome': l.responsible ?? '',
  };
}

export function resolverVariaveis(texto: string | null | undefined, ctx: Record<string, string>): string {
  if (!texto) return '';
  return texto.replace(/\{\{\s*([a-z_.]+)\s*\}\}/gi, (_m, chave) => ctx[String(chave).trim()] ?? '');
}

export function normalizar(s: string | null | undefined): string {
  return (s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function proximoStepKey(step: Step): string | null {
  return step.config?.proximo_step_key ?? null;
}

export function somarDiasUteis(dias: number, base = new Date()): string {
  const d = new Date(base.getTime());
  let restantes = Math.max(0, dias);
  while (restantes > 0) {
    d.setDate(d.getDate() + 1);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) restantes--;
  }
  return d.toISOString().slice(0, 10);
}
