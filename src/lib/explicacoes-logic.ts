// Lógica pura reutilizada pela edge function `gerar-explicacoes`.
// Extraída para permitir testes automatizados sem depender do runtime Deno.

export const MAX_TENTATIVAS = 3;

export type Origem = "cache" | "ai" | "glossario";

export interface DecisaoProximoPasso {
  action: "usar_cache" | "chamar_ia" | "aplicar_glossario" | "reagendar" | "marcar_erro";
  proximaTentativa: number;
}

/**
 * Decide o próximo passo do processador em função do estado atual da movimentação.
 * - Se há cache disponível, sempre usa (barato e instantâneo).
 * - Caso contrário, chama IA; se falhou antes de atingir o teto, reagenda.
 * - Ao atingir MAX_TENTATIVAS, tenta glossário; se não casar, marca erro.
 */
export function decidirProximoPasso(params: {
  cacheHit: boolean;
  tentativasAtuais: number;
  ultimaFalhou: boolean;
  glossarioCasa: boolean;
}): DecisaoProximoPasso {
  const { cacheHit, tentativasAtuais, ultimaFalhou, glossarioCasa } = params;
  const proximaTentativa = tentativasAtuais + 1;

  if (cacheHit) return { action: "usar_cache", proximaTentativa: tentativasAtuais };
  if (!ultimaFalhou) return { action: "chamar_ia", proximaTentativa };
  if (proximaTentativa >= MAX_TENTATIVAS) {
    return {
      action: glossarioCasa ? "aplicar_glossario" : "marcar_erro",
      proximaTentativa,
    };
  }
  return { action: "reagendar", proximaTentativa };
}

export const GLOSSARIO: { pattern: RegExp; explicacao: string }[] = [
  { pattern: /conclus[oõ]/i, explicacao: "conclusos" },
  { pattern: /juntada.*peti[çc][aã]o|peti[çc][aã]o.*juntada/i, explicacao: "juntada" },
  { pattern: /intima[çc][aã]o/i, explicacao: "intimação" },
  { pattern: /despacho/i, explicacao: "despacho" },
  { pattern: /senten[çc]a/i, explicacao: "sentença" },
];

export function fallbackGlossario(texto: string): string | null {
  for (const g of GLOSSARIO) if (g.pattern.test(texto)) return g.explicacao;
  return null;
}
