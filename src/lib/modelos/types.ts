// Tipos do motor de variáveis dos Modelos de Documentos.

export type Formato =
  | "texto"
  | "bloco"
  | "numero"
  | "data"
  | "data_extenso"
  | "moeda"
  | "moeda_extenso"
  | "documento"
  | "telefone"
  | "email"
  | "url"
  | "processo";

export interface Variavel {
  id: string;
  grupo: string;
  chave: string;
  rotulo: string;
  rotulo_norm: string;
  formato: Formato;
  automatica: boolean;
  origem_tabela: string | null;
  origem_coluna: string | null;
  origem_expressao: string | null;
}

/** Registro genérico de cadastro (uma linha de uma tabela do Supabase). */
export type RegistroContexto = Record<string, unknown>;

/**
 * Contexto de preenchimento. `registros` é indexado pelo NOME REAL da tabela
 * (advbox_clients, advbox_lawsuits, doc_cliente_complemento, ...), porque o
 * resolver lê exatamente a coluna gravada em doc_variaveis. Nada é adivinhado.
 */
export interface ContextoPreenchimento {
  registros: Record<string, RegistroContexto | undefined>;
  /** Advogados do escritório, usados por escritorio.gestores/outorgados. */
  advogados?: RegistroContexto[];
  manuais: Record<string, string>;
}

export type MotivoPendencia = "sem_dado" | "sem_mapeamento" | "manual" | "desconhecida";

export interface Pendencia {
  rotulo: string;
  chave: string | null;
  grupo: string | null;
  formato: Formato;
  motivo: MotivoPendencia;
}

export interface ResultadoPreenchimento {
  html: string;
  pendentes: Pendencia[];
}

/** Origem efetiva de um valor resolvido — usada na tela de mapeamento. */
export type OrigemValor = "expressao" | "complemento" | "cadastro" | "manual" | "vazio";

export interface ValorResolvido {
  valor: string;
  origem: OrigemValor;
  /** true quando existe mapeamento (expressão ou tabela/coluna) para a variável. */
  mapeada: boolean;
}
