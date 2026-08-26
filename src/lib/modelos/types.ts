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

/** Registro genérico de cadastro (cliente, processo, etc.) vindo do Supabase/ADVBOX. */
export type RegistroContexto = Record<string, unknown>;

export interface ContextoPreenchimento {
  cliente?: RegistroContexto;
  representante?: RegistroContexto;
  processo?: RegistroContexto;
  escritorio?: RegistroContexto;
  usuario?: RegistroContexto;
  manuais: Record<string, string>;
}

export type MotivoPendencia = "sem_dado" | "manual" | "desconhecida";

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
