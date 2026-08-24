/**
 * Tipos do módulo "Automação de Fluxos ADVBOX".
 *
 * Etapa 1 (fundação): apenas tipos. Nenhuma tela ou função consome isto ainda.
 *
 * Regras refletidas aqui e documentadas em docs/automacao-fluxos-advbox/:
 * - A API ADVBox tem UM único campo de prazo (`date_deadline`). O prazo enviado é o INTERNO;
 *   o prazo FINAL/FATAL existe apenas na Intranet (`prazo_final`). Ver 03-limitacoes-e-decisoes.md (L1).
 * - Conclusão de tarefa vem de `posts[].users[].completed` (timestamp), não de um campo `status`.
 * - Os desfechos de uma etapa são fechados (`FlowStepOutcome`): a IA escolhe entre eles, nunca cria.
 */

// ─────────────────────────────────────────────────────────────
// Espelho dos formatos REAIS da API ADVBox (somente leitura)
// ─────────────────────────────────────────────────────────────

/** Envelope de listagem: GET /<recurso>?limit=&offset= */
export interface AdvboxListEnvelope<T> {
  offset: number;
  limit: number;
  /** ATENÇÃO: observado inflado em relação aos itens realmente entregues. Não usar como condição de parada. */
  totalCount: number;
  data: T[];
  query?: Record<string, unknown>;
}

/** settings.users[] — única fonte de usuários (GET /users não existe). Sem cargo, setor ou flag de ativo. */
export interface AdvboxSettingsUser {
  id: number;
  name: string;
  email?: string | null;
  cellphone?: string | null;
}

/** settings.tasks[] — catálogo de tipos de tarefa. */
export interface AdvboxSettingsTask {
  id: number;
  task: string;
  reward?: number | null;
}

/** settings.stages[] — fase (`stage`) agrupada por etapa macro (`step`). */
export interface AdvboxSettingsStage {
  id: number;
  stage: string;
  step?: string | null;
}

/** settings.lawsuit_types[] — tipo de processo + grupo de ação ("área"). */
export interface AdvboxSettingsLawsuitType {
  id: number;
  type: string;
  group?: string | null;
}

export interface AdvboxSettings {
  users: AdvboxSettingsUser[];
  origins: Array<{ id: number; origin: string }>;
  tasks: AdvboxSettingsTask[];
  stages: AdvboxSettingsStage[];
  lawsuit_types: AdvboxSettingsLawsuitType[];
  financial?: {
    banks?: Array<{ id: number; bank?: string; name?: string }>;
    categories?: Array<{ id: number; category?: string; name?: string }>;
    cost_centers?: Array<{ id: number; cost_center?: string; name?: string }>;
    /** Observado sempre vazio — não há setor/departamento na API. */
    departments?: unknown[];
  };
}

export interface AdvboxLawsuitCustomer {
  customer_id?: number;
  name?: string;
  identification?: string | null;
  origin?: string | null;
}

/** GET /lawsuits — não possui `updated_at`, então sync incremental usa `created_at`. */
export interface AdvboxLawsuit {
  id: number;
  process_number?: string | null;
  protocol_number?: string | null;
  folder?: string | null;
  process_date?: string | null;
  created_at?: string | null;
  /** Casa com settings.lawsuit_types[].id */
  type_lawsuit_id?: number | null;
  type?: string | null;
  /** Grupo de ação — é o que o motor trata como "área" (não existe campo `area`). */
  group_id?: number | null;
  group?: string | null;
  stages_id?: number | null;
  stage?: string | null;
  steps_id?: number | null;
  step?: string | null;
  responsible_id?: number | null;
  responsible?: string | null;
  /** Preenchido = processo encerrado. */
  status_closure?: string | null;
  exit_production?: string | null;
  exit_execution?: string | null;
  fees_expec?: number | null;
  fees_money?: number | null;
  contingency?: string | null;
  notes?: string | null;
  customers?: AdvboxLawsuitCustomer[];
}

/** posts[].users[] — `completed` é a ÚNICA fonte de conclusão (data/hora + por quem). */
export interface AdvboxPostUser {
  user_id: number;
  name?: string | null;
  /** null = aberta para esse responsável; "YYYY-MM-DD HH:mm:ss" = concluída. */
  completed: string | null;
  urgent?: 0 | 1 | boolean;
  important?: 0 | 1 | boolean;
}

/**
 * GET /posts — tarefa. Exatamente 11 campos; `status` NÃO EXISTE e GET /posts/{id} NÃO EXISTE.
 * `local` e `notes` são os únicos campos de texto livre.
 */
export interface AdvboxPost {
  id: number;
  task?: string | null;
  local?: string | null;
  notes?: string | null;
  date?: string | null;
  /** Único campo de prazo da API. */
  date_deadline?: string | null;
  created_at?: string | null;
  reward?: number | null;
  lawsuits_id?: number | null;
  lawsuit?: {
    id?: number;
    process_number?: string | null;
    protocol_number?: string | null;
    customers?: AdvboxLawsuitCustomer[];
  } | null;
  users?: AdvboxPostUser[];
}

// ─────────────────────────────────────────────────────────────
// Definição de fluxo (grafo)
// ─────────────────────────────────────────────────────────────

export type FlowStatus = "rascunho" | "ativo" | "pausado" | "arquivado";

export type FlowStepTipo =
  | "criar_tarefa"
  | "aguardar_conclusao"
  | "decisao"
  | "espera"
  | "encerrar";

export type FlowTriggerTipo = "grupo_acao" | "tipo_processo" | "fase" | "manual";

export type FlowPrioridade = "normal" | "importante" | "urgente";

/** Como o motor resolve o responsável da tarefa. Setor/cargo não existem na API: resolvidos na Intranet. */
export type FlowResponsavelConfig =
  | { modo: "user_id"; advbox_user_id: number; nome?: string }
  | { modo: "papel"; papel: string; setor?: string }
  | { modo: "responsavel_do_processo" };

export interface FlowStepConfig {
  responsavel?: FlowResponsavelConfig;
  prioridade?: FlowPrioridade;
  /** Texto enviado no campo livre `local` do ADVBox. */
  instrucao?: string;
  /** Texto enviado no campo livre `notes` do ADVBox. */
  observacoes?: string;
  /** Se true, só considera a tarefa concluída quando TODOS os responsáveis concluírem. */
  exigir_todos?: boolean;
  /** Para etapas do tipo `espera`. */
  espera_dias?: number;
  [key: string]: unknown;
}

export interface FlowStepOutcome {
  id: string;
  flow_step_id: string;
  chave: string;
  rotulo: string;
  descricao?: string | null;
  proximo_step_key?: string | null;
  encerra_fluxo: boolean;
  ordem: number;
}

export interface FlowStep {
  id: string;
  flow_version_id: string;
  step_key: string;
  ordem: number;
  tipo: FlowStepTipo;
  titulo: string;
  /** Tipo de tarefa do catálogo settings.tasks[]. */
  advbox_task_id?: number | null;
  advbox_task_nome?: string | null;
  /** Prazo ENVIADO ao ADVBox. */
  prazo_interno_dias?: number | null;
  /** Prazo fatal — permanece SÓ na Intranet. */
  prazo_final_dias?: number | null;
  config: FlowStepConfig;
  proximo_step_key?: string | null;
  outcomes?: FlowStepOutcome[];
}

export interface FlowTrigger {
  id: string;
  flow_definition_id: string;
  tipo: FlowTriggerTipo;
  /** Id numérico do ADVBox — chave de casamento (resistente a renomeação). */
  valor_id?: number | null;
  /** Apenas exibição. */
  valor_texto?: string | null;
  condicoes: Record<string, unknown>;
  prioridade: number;
  ativo: boolean;
}

/** Grafo publicado — imutável. Editar gera nova versão. */
export interface FlowGrafo {
  steps: Array<
    Pick<
      FlowStep,
      | "step_key"
      | "ordem"
      | "tipo"
      | "titulo"
      | "advbox_task_id"
      | "advbox_task_nome"
      | "prazo_interno_dias"
      | "prazo_final_dias"
      | "proximo_step_key"
    > & {
      config: FlowStepConfig;
      outcomes?: Array<Pick<FlowStepOutcome, "chave" | "rotulo" | "proximo_step_key" | "encerra_fluxo" | "ordem">>;
    }
  >;
  step_inicial: string;
  meta?: Record<string, unknown>;
}

export interface FlowVersion {
  id: string;
  flow_definition_id: string;
  versao: number;
  grafo: FlowGrafo;
  publicada_em?: string | null;
  publicada_por?: string | null;
  notas?: string | null;
  created_at: string;
}

export interface FlowDefinition {
  id: string;
  nome: string;
  slug: string;
  descricao?: string | null;
  /** Descritivo. O casamento real é por flow_triggers.valor_id. */
  area?: string | null;
  status: FlowStatus;
  versao_atual: number;
  criado_por?: string | null;
  created_at: string;
  updated_at: string;
  triggers?: FlowTrigger[];
  versoes?: FlowVersion[];
}

// ─────────────────────────────────────────────────────────────
// Execução
// ─────────────────────────────────────────────────────────────

export type FlowRunStatus =
  | "ativo"
  | "aguardando"
  | "pausado"
  | "concluido"
  | "cancelado"
  | "erro";

export type FlowRunTaskStatus =
  | "pendente_envio"
  | "criada"
  | "concluida"
  | "cancelada"
  | "erro";

export type FlowOutcomeOrigem = "manual" | "regra" | "ia";

export interface FlowRun {
  id: string;
  flow_definition_id: string;
  flow_version_id: string;
  /** Liga por valor a advbox_lawsuits.advbox_id (sem FK: espelho recriável por sync). */
  advbox_lawsuit_id: number;
  advbox_process_number?: string | null;
  step_atual?: string | null;
  status: FlowRunStatus;
  iniciado_em: string;
  concluido_em?: string | null;
  iniciado_por?: string | null;
  origem: "automatico" | "manual";
  contexto: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface FlowRunTask {
  id: string;
  flow_run_id: string;
  flow_step_id?: string | null;
  step_key: string;
  /** UNIQUE — gravada ANTES do POST no ADVBox. Formato: `<run_id>:<step_key>:<tentativa>`. */
  idempotency_key: string;
  /** Id da tarefa no ADVBox (advbox_tasks.advbox_id). */
  advbox_post_id?: number | null;
  advbox_task_nome?: string | null;
  responsavel_advbox_user_id?: number | null;
  responsavel_nome?: string | null;
  /** Prazo que VAI para o ADVBox. */
  prazo_interno?: string | null;
  /** Prazo fatal — SÓ na Intranet. Base dos alertas de risco. */
  prazo_final?: string | null;
  status: FlowRunTaskStatus;
  criada_em_advbox_em?: string | null;
  concluido_em?: string | null;
  concluido_por_advbox_user_id?: number | null;
  /** Texto de conclusão, quando disponível (ver L2: pode não existir na API). */
  texto_conclusao_bruto?: string | null;
  outcome_chave?: string | null;
  outcome_origem?: FlowOutcomeOrigem | null;
  outcome_confianca?: number | null;
  tentativas: number;
  ultimo_erro?: string | null;
  payload_enviado?: Record<string, unknown> | null;
  resposta_advbox?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export type FlowEventoAtor = "motor" | "usuario" | "advbox" | "ia";

/** Linha do tempo append-only: UPDATE/DELETE são bloqueados por trigger no banco. */
export interface FlowRunEvent {
  id: string;
  flow_run_id: string;
  flow_run_task_id?: string | null;
  tipo: string;
  descricao?: string | null;
  dados: Record<string, unknown>;
  ator: FlowEventoAtor;
  ator_user_id?: string | null;
  criado_em: string;
}

export type FlowExcecaoSeveridade = "baixa" | "media" | "alta" | "critica";

export interface FlowException {
  id: string;
  flow_run_id?: string | null;
  flow_run_task_id?: string | null;
  tipo: string;
  severidade: FlowExcecaoSeveridade;
  mensagem: string;
  dados: Record<string, unknown>;
  resolvido_em?: string | null;
  resolvido_por?: string | null;
  resolucao?: string | null;
  created_at: string;
}

/** Estado do motor: cursores de polling, lease do tick e contador da janela de rate limit (30 req/min). */
export interface FlowSyncState {
  id: string;
  escopo: string;
  last_run_at?: string | null;
  last_seen_advbox_id?: number | null;
  last_seen_created_at?: string | null;
  cursor: Record<string, unknown>;
  lock_until?: string | null;
  lock_owner?: string | null;
  chamadas_janela: number;
  janela_inicio?: string | null;
  ultimo_erro?: string | null;
  updated_at: string;
}
