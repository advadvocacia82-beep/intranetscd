/**
 * Identidade documental: cabeçalho, rodapé, timbre, logo, margens e fonte.
 *
 * Regra de prioridade (pedido da Sueli): configuração própria do modelo →
 * se o modelo estiver marcado como "usar padrão do escritório", vale a
 * configuração global. O timbre NUNCA é gravado dentro do corpo do texto:
 * fica em estrutura separada (cabeçalho/rodapé), então trocar o padrão global
 * atualiza todos os modelos de uma vez.
 */

export interface MargensCm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const MARGENS_PADRAO: MargensCm = { top: 2.5, right: 2, bottom: 2.5, left: 3 };

export interface ConfigDocumento {
  cabecalho_html: string;
  rodape_html: string;
  timbre_url: string | null;
  logo_url: string | null;
  margens: MargensCm;
  fonte_padrao: string;
  tamanho_fonte: string;
  numerar_paginas: boolean;
  /** Catálogo de formatação de variáveis (Fase 2). Desligado = Fase 1. */
  formatacao_v2: boolean;
  /** Padrão do escritório (Fase 3): vale como CSS/default, nunca reescreve modelo. */
  alinhamento_padrao: "left" | "center" | "right" | "justify";
  entrelinha_padrao: number;
  espaco_antes_pt: number;
  espaco_depois_pt: number;
  recuo_primeira_linha_cm: number;
}

export const CONFIG_PADRAO: ConfigDocumento = {
  cabecalho_html: "",
  rodape_html: "",
  timbre_url: null,
  logo_url: null,
  margens: MARGENS_PADRAO,
  fonte_padrao: "Times New Roman, serif",
  tamanho_fonte: "12pt",
  numerar_paginas: false,
  formatacao_v2: false,
  alinhamento_padrao: "justify",
  entrelinha_padrao: 1.5,
  espaco_antes_pt: 0,
  espaco_depois_pt: 6,
  recuo_primeira_linha_cm: 0,
};

/** Padrão do escritório em forma consumível pela tipografia (estiloDocumento). */
export function padraoDoConfig(config: ConfigDocumento | null | undefined) {
  const c = config ?? CONFIG_PADRAO;
  return {
    alinhamento: c.alinhamento_padrao ?? CONFIG_PADRAO.alinhamento_padrao,
    entrelinha: Number(c.entrelinha_padrao ?? CONFIG_PADRAO.entrelinha_padrao),
    espacoAntesPt: Number(c.espaco_antes_pt ?? CONFIG_PADRAO.espaco_antes_pt),
    espacoDepoisPt: Number(c.espaco_depois_pt ?? CONFIG_PADRAO.espaco_depois_pt),
    recuoPrimeiraLinhaCm: Number(c.recuo_primeira_linha_cm ?? CONFIG_PADRAO.recuo_primeira_linha_cm),
    cor: "#111827",
  };
}

export function lerMargens(valor: unknown, padrao: MargensCm = MARGENS_PADRAO): MargensCm {
  if (!valor || typeof valor !== "object") return padrao;
  const m = valor as Record<string, unknown>;
  const num = (v: unknown, p: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 8 ? v : p;
  return {
    top: num(m.top, padrao.top),
    right: num(m.right, padrao.right),
    bottom: num(m.bottom, padrao.bottom),
    left: num(m.left, padrao.left),
  };
}

/** Campos do modelo que podem sobrescrever o padrão global. */
export interface ConfigModelo {
  usar_config_global: boolean;
  cabecalho_html: string | null;
  rodape_html: string | null;
  fonte_padrao: string | null;
  tamanho_fonte: string | null;
  numerar_paginas: boolean;
  margens: unknown;
}

export function resolverConfig(
  global: ConfigDocumento | null | undefined,
  modelo: ConfigModelo
): ConfigDocumento {
  const base = global ?? CONFIG_PADRAO;
  if (modelo.usar_config_global) {
    return { ...base, margens: lerMargens(base.margens, MARGENS_PADRAO) };
  }
  return {
    cabecalho_html: modelo.cabecalho_html ?? base.cabecalho_html ?? "",
    rodape_html: modelo.rodape_html ?? base.rodape_html ?? "",
    timbre_url: base.timbre_url,
    logo_url: base.logo_url,
    margens: lerMargens(modelo.margens, lerMargens(base.margens, MARGENS_PADRAO)),
    fonte_padrao: modelo.fonte_padrao || base.fonte_padrao,
    tamanho_fonte: modelo.tamanho_fonte || base.tamanho_fonte,
    numerar_paginas: modelo.numerar_paginas,
    formatacao_v2: base.formatacao_v2,
    alinhamento_padrao: base.alinhamento_padrao ?? CONFIG_PADRAO.alinhamento_padrao,
    entrelinha_padrao: base.entrelinha_padrao ?? CONFIG_PADRAO.entrelinha_padrao,
    espaco_antes_pt: base.espaco_antes_pt ?? CONFIG_PADRAO.espaco_antes_pt,
    espaco_depois_pt: base.espaco_depois_pt ?? CONFIG_PADRAO.espaco_depois_pt,
    recuo_primeira_linha_cm:
      base.recuo_primeira_linha_cm ?? CONFIG_PADRAO.recuo_primeira_linha_cm,
  };
}
