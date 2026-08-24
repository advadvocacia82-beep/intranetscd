// Cliente ADVBOX do MOTOR DE FLUXOS.
// Responsabilidades: fila com throttle (rate limit 30 req/min confirmado na Etapa 1),
// retry com backoff exponencial + jitter, timeout por requisição, tratamento específico de
// 429/5xx (transitório) vs 400/401/404 (permanente) e log estruturado de cada chamada.
//
// NÃO substitui `_shared/advbox.ts` (usado pelos syncs existentes) — é aditivo.

import { ADVBOX_BASE, sleep } from './advbox.ts';

export class AdvboxPermanentError extends Error {
  constructor(message: string, readonly status: number, readonly body?: string) {
    super(message);
    this.name = 'AdvboxPermanentError';
  }
}

export class AdvboxTransientError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'AdvboxTransientError';
  }
}

export class AdvboxBudgetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdvboxBudgetError';
  }
}

export interface AdvboxClientOptions {
  token: string;
  supabase: any;
  tickId: string;
  /** Intervalo mínimo entre requisições (padrão 2000ms). */
  delayMs?: number;
  /** Teto de chamadas nesta execução (orçamento de rate limit). */
  budget?: number;
  /** Timeout por requisição (ms). */
  timeoutMs?: number;
  /** Tentativas para erro transitório. */
  retries?: number;
  /** Chamadas já consumidas na janela corrente (contador persistido). */
  chamadasIniciais?: number;
}

interface CallLog {
  endpoint: string;
  metodo: string;
  status: number | null;
  duracao_ms: number;
  tentativa: number;
  ok: boolean;
  erro: string | null;
  tick_id: string;
}

const PERMANENT = new Set([400, 401, 403, 404, 405, 422]);

export class AdvboxFlowClient {
  private lastCallAt = 0;
  private queue: Promise<unknown> = Promise.resolve();
  private logs: CallLog[] = [];
  chamadas = 0;

  constructor(private o: AdvboxClientOptions) {
    this.chamadas = o.chamadasIniciais ?? 0;
  }

  get budgetRestante(): number {
    return (this.o.budget ?? 20) - this.chamadas;
  }

  get(endpoint: string): Promise<any> {
    return this.enqueue(endpoint, 'GET');
  }

  post(endpoint: string, body: unknown): Promise<any> {
    return this.enqueue(endpoint, 'POST', body);
  }

  /** Serializa todas as chamadas em uma fila única com throttle. */
  private enqueue(endpoint: string, metodo: string, body?: unknown): Promise<any> {
    const run = this.queue.then(() => this.execute(endpoint, metodo, body));
    // mantém a fila viva mesmo em erro
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async execute(endpoint: string, metodo: string, body?: unknown): Promise<any> {
    if (this.budgetRestante <= 0) {
      throw new AdvboxBudgetError(
        `Orçamento de chamadas esgotado (${this.chamadas}/${this.o.budget ?? 20}) — ${metodo} ${endpoint}`,
      );
    }

    const url = endpoint.startsWith('http')
      ? endpoint
      : `${ADVBOX_BASE}/${endpoint.replace(/^\//, '')}`;
    const delay = this.o.delayMs ?? 2000;
    const retries = this.o.retries ?? 3;
    const timeoutMs = this.o.timeoutMs ?? 30000;

    let ultimoErro: Error | null = null;

    for (let tentativa = 1; tentativa <= retries; tentativa++) {
      // throttle
      const desde = Date.now() - this.lastCallAt;
      if (this.lastCallAt && desde < delay) await sleep(delay - desde);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const t0 = Date.now();
      this.chamadas++;
      this.lastCallAt = Date.now();

      try {
        const resp = await fetch(url, {
          method: metodo,
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${this.o.token}`,
            'Content-Type': 'application/json',
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        clearTimeout(timer);
        const duracao = Date.now() - t0;

        if (resp.ok) {
          const json = await resp.json().catch(() => ({}));
          this.log({
            endpoint,
            metodo,
            status: resp.status,
            duracao_ms: duracao,
            tentativa,
            ok: true,
            erro: null,
            tick_id: this.o.tickId,
          });
          return json;
        }

        const texto = await resp.text().catch(() => '');
        this.log({
          endpoint,
          metodo,
          status: resp.status,
          duracao_ms: duracao,
          tentativa,
          ok: false,
          erro: texto.slice(0, 300),
          tick_id: this.o.tickId,
        });

        if (PERMANENT.has(resp.status)) {
          throw new AdvboxPermanentError(
            `ADVBOX ${resp.status} em ${metodo} ${endpoint}: ${texto.slice(0, 200)}`,
            resp.status,
            texto.slice(0, 500),
          );
        }

        // 429 / 5xx → transitório
        ultimoErro = new AdvboxTransientError(
          `ADVBOX ${resp.status} em ${metodo} ${endpoint}`,
          resp.status,
        );
        if (tentativa < retries) {
          const espera = this.backoff(tentativa, resp.headers.get('retry-after'));
          console.log(
            JSON.stringify({
              fonte: 'advbox-flow-client',
              evento: 'retry',
              endpoint,
              status: resp.status,
              tentativa,
              espera_ms: espera,
            }),
          );
          await sleep(espera);
          continue;
        }
      } catch (e) {
        clearTimeout(timer);
        if (e instanceof AdvboxPermanentError) throw e;
        const duracao = Date.now() - t0;
        const msg = e instanceof Error ? e.message : String(e);
        this.log({
          endpoint,
          metodo,
          status: null,
          duracao_ms: duracao,
          tentativa,
          ok: false,
          erro: msg.slice(0, 300),
          tick_id: this.o.tickId,
        });
        ultimoErro = new AdvboxTransientError(`Falha de rede em ${metodo} ${endpoint}: ${msg}`, 0);
        if (tentativa < retries) {
          await sleep(this.backoff(tentativa, null));
          continue;
        }
      }
    }

    throw ultimoErro ?? new AdvboxTransientError(`Falha em ${metodo} ${endpoint}`, 0);
  }

  private backoff(tentativa: number, retryAfter: string | null): number {
    if (retryAfter) {
      const s = Number(retryAfter);
      if (Number.isFinite(s) && s > 0) return Math.min(s * 1000, 30000);
    }
    const base = Math.min(2000 * Math.pow(2, tentativa - 1), 20000);
    return base + Math.floor(Math.random() * 1000);
  }

  private log(entry: CallLog) {
    this.logs.push(entry);
    console.log(JSON.stringify({ fonte: 'advbox-flow-client', ...entry }));
  }

  /** Grava o log estruturado das chamadas no banco (contador de rate limit). */
  async flushLogs(): Promise<void> {
    if (!this.logs.length) return;
    const rows = this.logs.splice(0, this.logs.length);
    const { error } = await this.o.supabase.from('flow_api_calls').insert(rows);
    if (error) console.error('[advbox-flow-client] flushLogs', error.message);
  }
}
