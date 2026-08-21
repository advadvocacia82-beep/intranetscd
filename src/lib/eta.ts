/** Utilitários de estimativa de tempo (ETA) para barras de progresso. */

/** Formata segundos inteiros: 12s / 1min 20s */
export function formatarDuracao(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}min ${s % 60}s`;
}

/**
 * Texto do tempo restante a partir do tempo decorrido e da fração concluída (0-1).
 * Abaixo de 5% concluído a estimativa é considerada irreal e devolvemos "Processando…".
 */
export function textoTempoRestante(decorridoMs: number, fracao: number): string {
  if (!Number.isFinite(fracao) || fracao < 0.05 || decorridoMs <= 0) return 'Processando…';
  const decorrido = decorridoMs / 1000;
  const restante = decorrido / fracao - decorrido;
  if (!Number.isFinite(restante) || restante <= 0) return 'Quase pronto…';
  return `~${formatarDuracao(restante)} restantes`;
}

/** "Concluído em 12s" */
export function textoConcluidoEm(decorridoMs: number): string {
  return `Concluído em ${formatarDuracao(decorridoMs / 1000)}`;
}

/** Hook-free ticker helper: intervalo padrão de atualização da ETA. */
export const ETA_TICK_MS = 500;
