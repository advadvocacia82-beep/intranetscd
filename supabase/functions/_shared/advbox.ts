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
    // Sem resposta em 30 s, desiste desta tentativa (antes uma chamada presa travava a sync até o tempo limite).
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30_000);
    let resp: Response;
    try {
      resp = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        signal: ctrl.signal,
      });
    } catch (e) {
      clearTimeout(timer);
      if (attempt < retries) { await sleep(2000 * (attempt + 1)); continue; }
      throw new Error(`ADVBox sem resposta em ${url}: ${(e as Error).message}`);
    }
    clearTimeout(timer);
    if (resp.status === 429) {
      const ra = Number(resp.headers.get('retry-after'));
      const wait = ra > 0 ? Math.min(ra * 1000, 60000) : Math.min(2000 * Math.pow(2, attempt), 30000);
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

// Pagina um endpoint do ADVBox em lotes paralelos (respeitando o limite de requisições).
// - O passo segue o tamanho REAL da página devolvida (se o ADVBox limitar a menos que o pedido,
//   antes pulávamos trechos inteiros da lista).
// - Itens repetidos (mesmo id) são descartados: a lista "anda" quando algo é concluído no meio da coleta.
// - Se ainda faltar item, faz UMA segunda passada para recuperar o que escorregou entre páginas.
// `complete` só é true quando todos os itens anunciados pelo ADVBox foram recebidos sem falha de página.
export async function paginateAll<T = any>(
  endpoint: string,
  token: string,
  opts: { pageSize?: number; maxOffset?: number; extraParams?: Record<string, string> } = {}
): Promise<{ items: T[]; total: number; reachedMaxOffset: boolean; complete: boolean; failedPages: number; duplicates: number }> {
  const pageSize = opts.pageSize ?? PAGE_SIZE;
  const extra = opts.extraParams ? '&' + new URLSearchParams(opts.extraParams).toString() : '';
  const url = (offset: number, limit: number) => `${endpoint}?limit=${limit}&offset=${offset}${extra}`;

  const first = await advboxFetch(url(0, pageSize), token);
  const firstData: any[] = Array.isArray(first?.data) ? first.data : [];
  const total = Number(first?.totalCount ?? first?.total ?? firstData.length) || 0;
  // O ADVBox pode devolver menos itens por página do que o pedido: anda no passo real.
  const step = firstData.length > 0 && firstData.length < pageSize && total > firstData.length ? firstData.length : pageSize;

  const maxOffset = opts.maxOffset ?? Infinity;
  const effectiveTotal = Math.min(total, maxOffset);
  const reachedMaxOffset = total > maxOffset;

  const porId = new Map<string, T>();
  const semId: T[] = [];
  let duplicates = 0;
  const guardar = (lista: any[]) => {
    for (const it of lista) {
      const id = it?.id ?? it?.uuid;
      if (id === undefined || id === null) { semId.push(it); continue; }
      const k = String(id);
      if (porId.has(k)) duplicates++;
      porId.set(k, it); // a versão mais recente prevalece
    }
  };
  guardar(firstData);

  const recebidos = () => porId.size + semId.length;
  let failedPages = 0;

  const passada = async (inicio: number) => {
    let falhas = 0;
    const offsets: number[] = [];
    for (let off = inicio; off < effectiveTotal; off += step) offsets.push(off);
    for (let i = 0; i < offsets.length; i += BATCH_SIZE) {
      const lote = offsets.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(lote.map((off) => advboxFetch(url(off, step), token)));
      for (let k = 0; k < results.length; k++) {
        const r = results[k];
        if (r.status === 'fulfilled' && Array.isArray(r.value?.data)) { guardar(r.value.data); continue; }
        // Página recusada (ex.: limite de requisições): tenta de novo com espera, sem perder dados.
        let ok = false;
        for (let tent = 1; tent <= 3 && !ok; tent++) {
          await sleep(1500 * tent);
          try {
            const v = await advboxFetch(url(lote[k], step), token);
            if (Array.isArray(v?.data)) { guardar(v.data); ok = true; }
          } catch (_) { /* nova tentativa */ }
        }
        if (!ok) falhas++;
      }
      if (i + BATCH_SIZE < offsets.length) await sleep(BATCH_SLEEP_MS);
    }
    return falhas;
  };

  failedPages = await passada(step);
  // Segunda passada só quando faltou item e os itens têm id (para não duplicar).
  if (recebidos() < effectiveTotal && semId.length === 0) {
    console.log(`[paginateAll] ${endpoint}: ${recebidos()}/${effectiveTotal} na 1ª passada — refazendo para recuperar o que escorregou`);
    await sleep(BATCH_SLEEP_MS);
    const antes = failedPages;
    const falhas2 = await passada(0);
    // Uma página que falhou na 1ª mas veio na 2ª não conta como falha.
    failedPages = recebidos() >= effectiveTotal ? 0 : Math.max(antes, falhas2);
  }

  const items = [...porId.values(), ...semId];
  const complete = failedPages === 0 && items.length >= effectiveTotal;
  if (!complete) {
    console.warn(`[paginateAll] ${endpoint}: coleta incompleta ${items.length}/${effectiveTotal} (falhas=${failedPages}, passo=${step})`);
  }
  return { items, total, reachedMaxOffset, complete, failedPages, duplicates };
}

// Cria registro de auditoria de sync
export async function startSyncRun(supabase: any, functionName: string): Promise<string> {
  // Execuções que morreram no tempo limite ficavam "running" para sempre: encerra as antigas.
  await supabase
    .from('advbox_sync_runs')
    .update({ status: 'error', finished_at: new Date().toISOString(), error_message: 'Interrompida (tempo limite da função)' })
    .eq('function_name', functionName)
    .eq('status', 'running')
    .lt('started_at', new Date(Date.now() - 15 * 60_000).toISOString());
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

/** Há uma execução desta sync rodando agora (iniciada há menos de `minutos`)? Evita duas ao mesmo tempo. */
export async function syncEmAndamento(supabase: any, functionName: string, minutos = 15): Promise<boolean> {
  const { data } = await supabase
    .from('advbox_sync_runs')
    .select('id')
    .eq('function_name', functionName)
    .eq('status', 'running')
    .gte('started_at', new Date(Date.now() - minutos * 60_000).toISOString())
    .limit(1);
  return !!(data && data.length);
}

/**
 * Data/hora do ADVBox → timestamptz correto em Fortaleza.
 * "2026-12-11" (só data) vira meio-dia de Fortaleza (antes virava meia-noite UTC = dia anterior às 21h);
 * "2026-12-11 10:30:00" sem fuso é hora de Fortaleza (-03:00), não UTC.
 */
export function dataAdvbox(v: unknown): string | null {
  const s = String(v ?? '').trim();
  if (!s || s.startsWith('0000')) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T12:00:00-03:00`;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)(\.\d+)?$/);
  if (m) return `${m[1]}T${m[2]}${m[3] ?? ''}-03:00`;
  return s; // já tem fuso (Z ou ±hh:mm)
}
