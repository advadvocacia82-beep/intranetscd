/**
 * Variáveis que podem ser usadas na descrição de uma tarefa.
 *
 * REGRA: só entram aqui variáveis cujos campos a Etapa 1 CONFIRMOU existir na API ADVBox
 * (ver docs/automacao-fluxos-advbox/02-mapa-api-advbox.md). Nada inventado.
 */

export interface VariavelDisponivel {
  chave: string;
  rotulo: string;
  /** Campo real da API que alimenta a variável. */
  origem: string;
  exemplo: string;
}

export const VARIAVEIS_DISPONIVEIS: VariavelDisponivel[] = [
  {
    chave: "cliente.nome",
    rotulo: "Nome do cliente",
    origem: "processo → customers[0].name",
    exemplo: "Maria Aparecida da Silva",
  },
  {
    chave: "processo.numero",
    rotulo: "Número do processo",
    origem: "processo → process_number",
    exemplo: "0801234-56.2026.8.10.0001",
  },
  {
    chave: "processo.area",
    rotulo: "Área (grupo de ação)",
    origem: "processo → group",
    exemplo: "PREVIDENCIÁRIO",
  },
  {
    chave: "responsavel.nome",
    rotulo: "Nome do responsável",
    origem: "processo → responsible",
    exemplo: "Denise Santos",
  },
  {
    chave: "processo.tipo",
    rotulo: "Tipo de processo",
    origem: "processo → type",
    exemplo: "BPC/LOAS",
  },
  {
    chave: "processo.fase",
    rotulo: "Fase atual",
    origem: "processo → stage",
    exemplo: "COM O JUIZ PARA ANÁLISE",
  },
  {
    chave: "processo.protocolo",
    rotulo: "Número de protocolo",
    origem: "processo → protocol_number",
    exemplo: "2026/000123",
  },
];

const REGEX_VARIAVEL = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;

/** Todas as variáveis citadas em um texto. */
export function extrairVariaveis(texto: string): string[] {
  if (!texto) return [];
  const achadas: string[] = [];
  for (const m of texto.matchAll(REGEX_VARIAVEL)) {
    achadas.push(m[1]);
  }
  return [...new Set(achadas)];
}

/** Variáveis citadas que não existem no catálogo confirmado. */
export function variaveisInvalidas(texto: string): string[] {
  const validas = new Set(VARIAVEIS_DISPONIVEIS.map((v) => v.chave));
  return extrairVariaveis(texto).filter((c) => !validas.has(c));
}

/** Troca as variáveis pelos exemplos, para pré-visualização na tela. */
export function previewComExemplos(texto: string): string {
  if (!texto) return "";
  const mapa = new Map(VARIAVEIS_DISPONIVEIS.map((v) => [v.chave, v.exemplo]));
  return texto.replace(REGEX_VARIAVEL, (inteiro, chave: string) => mapa.get(chave) ?? inteiro);
}

/** Insere uma variável em um texto na posição do cursor. */
export function inserirVariavel(texto: string, chave: string, posicao?: number): string {
  const marcador = `{{${chave}}}`;
  if (posicao == null || posicao < 0 || posicao > texto.length) return `${texto}${marcador}`;
  return `${texto.slice(0, posicao)}${marcador}${texto.slice(posicao)}`;
}
