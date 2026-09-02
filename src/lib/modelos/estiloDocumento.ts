/**
 * FONTE ÚNICA DE VERDADE da tipografia do documento (menu Documentos > Modelos).
 *
 * Editor, prévia, impressão/PDF e .docx passam a ler os números daqui. Nenhum
 * valor de tipografia pode ficar escrito em dois lugares — era isso que fazia
 * tela e arquivo divergirem em silêncio.
 *
 * Fase 1: os valores são EXATAMENTE os que já vigoravam (12pt / 1,5 / #111827 /
 * 0.35rem depois do parágrafo / line 360 e after 120 no docx). Centralizar
 * agora, mudar valor depois — com comparação lado a lado.
 */

export interface EstiloDocumento {
  /** Família CSS completa, com fallback declarado. */
  fonte: string;
  tamanhoPt: number;
  entrelinha: number;
  cor: string;
  /** Espaço depois do parágrafo, em rem (equivalente ao CSS atual). */
  espacoDepoisRem: number;
}

export const ESTILO_PADRAO: EstiloDocumento = {
  fonte: '"Times New Roman", Times, serif',
  tamanhoPt: 12,
  entrelinha: 1.5,
  cor: "#111827",
  espacoDepoisRem: 0.35,
};

export const CONVERSOES = {
  cmParaTwip: 566.93,
  ptParaHalfPoint: 2,
  entrelinhaParaLine: 240,
  ptParaTwip: 20,
} as const;

/** Padrões do exportador .docx, derivados do MESMO estilo da tela. */
export function docxDefaults(estilo: EstiloDocumento = ESTILO_PADRAO) {
  return {
    /** `spacing.line` do Word (240 = simples). */
    line: Math.round(estilo.entrelinha * CONVERSOES.entrelinhaParaLine),
    /** `spacing.after` em twips — 0.35rem ≈ 5.6px ≈ 6pt. */
    after: Math.round(6 * CONVERSOES.ptParaTwip),
    /** Meio-ponto do Word. */
    size: Math.round(estilo.tamanhoPt * CONVERSOES.ptParaHalfPoint),
    fonte: estilo.fonte.split(",")[0].replace(/["']/g, "").trim() || "Times New Roman",
  };
}

/**
 * CSS de conteúdo do documento. O mesmo texto serve para `.doc-conteudo`
 * (prévia/impressão) e `.modelo-editor-prose` (editor), por isso o seletor é
 * parâmetro. Regras estruturais específicas de UI continuam no index.css.
 */
export function cssConteudo(
  seletor: string,
  opcoes: { fonte?: string; tamanho?: string; estilo?: EstiloDocumento } = {}
): string {
  const base = opcoes.estilo ?? ESTILO_PADRAO;
  const fonte = opcoes.fonte || base.fonte;
  const tamanho = opcoes.tamanho || `${base.tamanhoPt}pt`;
  const s = seletor;
  return `
  ${s} {
    font-family: ${fonte};
    font-size: ${tamanho};
    line-height: ${base.entrelinha};
    color: ${base.cor};
  }
  ${s} p { margin: 0 0 ${base.espacoDepoisRem}rem; }
  ${s} h1 { font-size: 18pt; font-weight: 700; margin: 0.6rem 0 0.4rem; }
  ${s} h2 { font-size: 15pt; font-weight: 700; margin: 0.5rem 0 0.35rem; }
  ${s} h3 { font-size: 13pt; font-weight: 700; margin: 0.4rem 0 0.3rem; }
  ${s} ul { list-style: disc; padding-left: 1.5rem; }
  ${s} ol { list-style: decimal; padding-left: 1.5rem; }
  ${s} a { color: #1d4ed8; text-decoration: underline; }
  ${s} img { max-width: 100%; height: auto; }
  ${s} table {
    border-collapse: collapse;
    width: 100%;
    margin: 0.5rem 0;
    table-layout: fixed;
  }
  ${s} th,
  ${s} td { border: 1px solid #9ca3af; padding: 4px 6px; vertical-align: top; }
  ${s} th { background: #f3f4f6; font-weight: 600; }`;
}
