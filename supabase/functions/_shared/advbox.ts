// Utilitários compartilhados ADVBox (sync edge functions)
// Rate limit: BATCH_SIZE=3 paralelos + sleep(1000) entre batches

export const ADVBOX_BASE = 'https://app.advbox.com.br/api/v1';
export const BATCH_SIZE = 3;
export const BATCH_SLEEP_MS = 1000;
export const PAGE_SIZE = 200;

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function advboxFetch(endpoint: string, token: string, retries = 3): Promise<any> {
  const url = endpoint.startsWith('http') ? endpoint : `${ADVBOX_BASE}/${endpoint.replace(/^\//, '')}`;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (resp.status === 429) {
      const wait = Math.min(2000 * Math.pow(2, attempt), 30000);
      console.log(`[advboxFetch] 429 ${url} — aguardando ${wait}ms (tentativa ${attempt + 1})`);
      await sleep(wait);
      continue;
    }
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`ADVBox ${resp.status} em ${url}: ${text.slice(0, 200)}`);
    }
    return resp.json();
  }
  throw new Error(`ADVBox: muitas tentativas em ${url}`);
}

// Pagina endpoint em batches paralelos respeitando rate limit
export async function paginateAll<T = any>(
  endpoint: string,
  token: string,
  opts: { pageSize?: number; maxOffset?: number; extraParams?: Record<string, string> } = {}
): Promise<{ items: T[]; total: number; reachedMaxOffset: boolean }> {
  const pageSize = opts.pageSize ?? PAGE_SIZE;
  const extra = opts.extraParams ? '&' + new URLSearchParams(opts.extraParams).toString() : '';

  // Primeira página
  const first = await advboxFetch(`${endpoint}?limit=${pageSize}&offset=0${extra}`, token);
  const total = first?.totalCount ?? first?.total ?? (first?.data?.length ?? 0);
  const items: T[] = [...(first?.data ?? [])];

  const maxOffset = opts.maxOffset ?? Infinity;
  const effectiveTotal = Math.min(total, maxOffset);
  const totalPages = Math.ceil(effectiveTotal / pageSize);

  let reachedMaxOffset = false;

  for (let i = 1; i < totalPages; i += BATCH_SIZE) {
    const batch: Promise<any>[] = [];
    for (let j = 0; j < BATCH_SIZE && i + j < totalPages; j++) {
      const offset = (i + j) * pageSize;
      if (offset >= maxOffset) {
        reachedMaxOffset = true;
        break;
      }
      batch.push(advboxFetch(`${endpoint}?limit=${pageSize}&offset=${offset}${extra}`, token));
    }
    const offsets = batch.map((_, j) => (i + j) * pageSize);
    const results = await Promise.allSettled(batch);
    for (let k = 0; k < results.length; k++) {
      const r = results[k];
      if (r.status === 'fulfilled' && Array.isArray(r.value?.data)) { items.push(...r.value.data); continue; }
      // Página recusada (ex.: limite de requisições): tenta de novo com espera, sem perder dados.
      for (let tent = 1; tent <= 3; tent++) {
        await sleep(1500 * tent);
        try {
          const v = await advboxFetch(`${endpoint}?limit=${pageSize}&offset=${offsets[k]}${extra}`, token);
          if (Array.isArray(v?.data)) { items.push(...v.data); break; }
        } catch (_) { /* nova tentativa */ }
      }
    }
    if (i + BATCH_SIZE < totalPages) await sleep(BATCH_SLEEP_MS);
  }

  return { items, total, reachedMaxOffset };
}

// Cria registro de auditoria de sync
export async function startSyncRun(supabase: any, functionName: string): Promise<string> {
  const { data, error } = await supabase
    .from('advbox_sync_runs')
    .insert({ function_name: functionName, status: 'running' })
    .select('id')
    .single();
  if (error) {
    console.error('[startSyncRun]', error);
    return '';
  }
  return data.id;
}

export async function finishSyncRun(
  supabase: any,
  runId: string,
  status: 'success' | 'partial' | 'error',
  recordsSynced: number,
  errorMessage?: string,
  payload?: any
) {
  if (!runId) return;
  await supabase
    .from('advbox_sync_runs')
    .update({
      finished_at: new Date().toISOString(),
      status,
      records_synced: recordsSynced,
      error_message: errorMessage ?? null,
      payload: payload ?? null,
    })
    .eq('id', runId);
}

// Normaliza status de tarefa para boolean done — robusto a acentos e variações
export function normalizeTaskDone(rawStatus: any): boolean {
  if (rawStatus === true) return true;
  if (typeof rawStatus !== 'string') return false;
  const s = rawStatus
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return ['done', 'concluida', 'concluido', 'completed', 'finalizada', 'finalizado'].includes(s);
}
