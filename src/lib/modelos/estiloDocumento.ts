/**
 * FONTE ÚNICA DE VERDADE da tipografia do documento (menu Documentos > Modelos).
 *
 * Editor, prévia, impressão/PDF e .docx leem os números daqui. Nenhum valor de
 * tipografia pode ficar escrito em dois lugares — era isso que fazia tela e
 * arquivo divergirem em silêncio.
 *
 * Fase 3: o "padrão do escritório" (alinhamento, entrelinha, espaço antes/depois,
 * recuo de primeira linha, cor) entra aqui e é aplicado SEMPRE como CSS de
 * contêiner e default do exportador. Nunca como style injetado em parágrafo
 * existente — modelo antigo continua idêntico.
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

export type AlinhamentoPadrao = "left" | "center" | "right" | "justify";

/** Padrão do escritório — reflete as colunas de `doc_config_global`. */
export interface PadraoEscritorio {
  alinhamento: AlinhamentoPadrao;
  entrelinha: number;
  espacoAntesPt: number;
  espacoDepoisPt: number;
  recuoPrimeiraLinhaCm: number;
  cor: string;
}

export const PADRAO_ESCRITORIO: PadraoEscritorio = {
  alinhamento: "justify",
  entrelinha: 1.5,
  espacoAntesPt: 0,
  espacoDepoisPt: 6,
  recuoPrimeiraLinhaCm: 0,
  cor: "#111827",
};

export const CONVERSOES = {
  cmParaTwip: 566.93,
  ptParaHalfPoint: 2,
  entrelinhaParaLine: 240,
  ptParaTwip: 20,
  ptParaCm: 1 / 28.3465,
  pxParaPt: 0.75,
} as const;

/** Padrões do exportador .docx, derivados do MESMO estilo da tela. */
export function docxDefaults(
  estilo: EstiloDocumento = ESTILO_PADRAO,
  padrao: PadraoEscritorio = PADRAO_ESCRITORIO
) {
  return {
    /** `spacing.line` do Word (240 = simples). */
    line: Math.round(padrao.entrelinha * CONVERSOES.entrelinhaParaLine),
    /** `spacing.before` em twips. */
    before: Math.round(padrao.espacoAntesPt * CONVERSOES.ptParaTwip),
    /** `spacing.after` em twips. */
    after: Math.round(padrao.espacoDepoisPt * CONVERSOES.ptParaTwip),
    /** `indent.firstLine` em twips. */
    firstLine: Math.round(padrao.recuoPrimeiraLinhaCm * CONVERSOES.cmParaTwip),
    alinhamento: padrao.alinhamento,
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
  opcoes: {
    fonte?: string;
    tamanho?: string;
    estilo?: EstiloDocumento;
    padrao?: PadraoEscritorio;
  } = {}
): string {
  const base = opcoes.estilo ?? ESTILO_PADRAO;
  const padrao = opcoes.padrao ?? PADRAO_ESCRITORIO;
  const fonte = opcoes.fonte || base.fonte;
  const tamanho = opcoes.tamanho || `${base.tamanhoPt}pt`;
  const s = seletor;
  return `
  ${s} {
    font-family: ${fonte};
    font-size: ${tamanho};
    line-height: ${padrao.entrelinha};
    color: ${padrao.cor};
    text-align: ${padrao.alinhamento};
  }
  /* Padrão do escritório: herdado pelo contêiner, nunca escrito no parágrafo. */
  ${s} p {
    margin: ${padrao.espacoAntesPt}pt 0 ${padrao.espacoDepoisPt}pt;
    text-indent: ${padrao.recuoPrimeiraLinhaCm}cm;
  }
  ${s} h1 { font-size: 18pt; font-weight: 700; margin: 0.6rem 0 0.4rem; text-indent: 0; }
  ${s} h2 { font-size: 15pt; font-weight: 700; margin: 0.5rem 0 0.35rem; text-indent: 0; }
  ${s} h3 { font-size: 13pt; font-weight: 700; margin: 0.4rem 0 0.3rem; text-indent: 0; }
  ${s} ul { list-style: disc; padding-left: 1.5rem; }
  ${s} ol { list-style: decimal; padding-left: 1.5rem; }
  ${s} li p { text-indent: 0; margin: 0; }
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
  ${s} th { background: #f3f4f6; font-weight: 600; }
  ${s} table p { text-indent: 0; margin: 0; }`;
}
