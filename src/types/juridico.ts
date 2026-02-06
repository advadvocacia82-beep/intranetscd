// Types for the Juridico module - manual typing until auto-generated types update

export type TipoProcesso = 'civel' | 'trabalhista' | 'previdenciario' | 'criminal' | 'administrativo' | 'tributario' | 'familia' | 'consumidor' | 'outro';
export type FaseProcessual = 'inicial' | 'citacao' | 'instrucao' | 'julgamento' | 'recurso' | 'execucao' | 'encerrado';
export type StatusProcesso = 'em_andamento' | 'suspenso' | 'encerrado' | 'arquivado';
export type ResultadoProcesso = 'favoravel' | 'desfavoravel' | 'acordo' | 'parcialmente_favoravel';
export type StatusTarefa = 'pendente' | 'em_andamento' | 'concluida' | 'cancelada';
export type PrioridadeTarefa = 'baixa' | 'normal' | 'alta' | 'urgente';

export interface Processo {
  id: string;
  numero_processo: string;
  tipo: TipoProcesso;
  titulo: string;
  descricao: string | null;
  cliente_nome: string | null;
  advogado_responsavel_id: string;
  fase: FaseProcessual;
  status: StatusProcesso;
  resultado: ResultadoProcesso | null;
  tribunal: string | null;
  vara: string | null;
  comarca: string | null;
  valor_causa: number | null;
  data_distribuicao: string | null;
  data_encerramento: string | null;
  sgp_id: string | null;
  sgp_sincronizado: boolean;
  sgp_ultima_sincronizacao: string | null;
  observacoes: string | null;
  created_at: string;
  updated_at: string;
}

export interface TarefaProcessual {
  id: string;
  processo_id: string | null;
  titulo: string;
  descricao: string | null;
  responsavel_id: string;
  status: StatusTarefa;
  prioridade: PrioridadeTarefa;
  prazo: string | null;
  data_conclusao: string | null;
  tipo_tarefa: string | null;
  created_at: string;
  updated_at: string;
  // Joined
  processo?: { titulo: string; numero_processo: string } | null;
}

export interface PrazoProcessual {
  id: string;
  processo_id: string | null;
  titulo: string;
  descricao: string | null;
  data_prazo: string;
  tipo_prazo: string;
  status: string;
  responsavel_id: string;
  notificado_7dias: boolean;
  notificado_3dias: boolean;
  notificado_vencido: boolean;
  created_at: string;
  updated_at: string;
  // Joined
  processo?: { titulo: string; numero_processo: string } | null;
}

export interface TaskTemplate {
  id: string;
  tipo_processo: TipoProcesso;
  titulo_tarefa: string;
  descricao_tarefa: string | null;
  tipo_tarefa: string | null;
  ordem: number;
  prazo_dias: number;
  created_at: string;
}

export interface SgpConfig {
  id: string;
  sgp_nome: string;
  api_url: string | null;
  api_token: string | null;
  ativo: boolean;
  ultima_sincronizacao: string | null;
  status_sincronizacao: string;
  erro_mensagem: string | null;
  intervalo_sincronizacao: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

// Labels
export const TIPO_PROCESSO_LABELS: Record<TipoProcesso, string> = {
  civel: 'Cível', trabalhista: 'Trabalhista', previdenciario: 'Previdenciário',
  criminal: 'Criminal', administrativo: 'Administrativo', tributario: 'Tributário',
  familia: 'Família', consumidor: 'Consumidor', outro: 'Outro',
};

export const FASE_LABELS: Record<FaseProcessual, string> = {
  inicial: 'Inicial', citacao: 'Citação', instrucao: 'Instrução',
  julgamento: 'Julgamento', recurso: 'Recurso', execucao: 'Execução', encerrado: 'Encerrado',
};

export const STATUS_PROCESSO_LABELS: Record<StatusProcesso, string> = {
  em_andamento: 'Em Andamento', suspenso: 'Suspenso', encerrado: 'Encerrado', arquivado: 'Arquivado',
};

export const RESULTADO_LABELS: Record<ResultadoProcesso, string> = {
  favoravel: 'Favorável', desfavoravel: 'Desfavorável', acordo: 'Acordo', parcialmente_favoravel: 'Parcialmente Favorável',
};

export const STATUS_TAREFA_LABELS: Record<StatusTarefa, string> = {
  pendente: 'Pendente', em_andamento: 'Em Andamento', concluida: 'Concluída', cancelada: 'Cancelada',
};

export const PRIORIDADE_LABELS: Record<PrioridadeTarefa, string> = {
  baixa: 'Baixa', normal: 'Normal', alta: 'Alta', urgente: 'Urgente',
};
