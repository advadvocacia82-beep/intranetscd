/**
 * Tipos do módulo "Automação de Fluxos ADVBOX".
 *
 * Etapa 1 mapeou a API e criou as tabelas `flow_*`. Este arquivo espelha:
 *  (a) os formatos REAIS da API ADVBox (somente leitura);
 *  (b) as linhas das tabelas `flow_*` exatamente como estão na migration;
 *  (c) o formato do grafo salvo em `flow_versions.graph`.
 *
 * Regras da Etapa 1 refletidas aqui (ver docs/automacao-fluxos-advbox/):
 * - A API tem UM único campo de prazo (`date_deadline`). Vai para o ADVBOX o prazo INTERNO;
 *   o prazo FINAL/FATAL existe apenas na Intranet. (03-limitacoes-e-decisoes.md — L1)
 * - Conclusão de tarefa vem de `posts[].users[].completed`; não existe campo `status`.
 * - `GET /users` NÃO existe: a fonte de usuários é `GET /settings` → `users[]`.
 * - Setor NÃO existe na API. Prioridade não é enum: são `urgent`/`important`.
 * - Os desfechos de uma etapa são fechados (`FlowOutcome`): a IA escolhe entre eles, nunca cria.
 */

// ─────────────────────────────────────────────────────────────
// (a) Espelho dos formatos REAIS da API ADVBox (somente leitura)
// ─────────────────────────────────────────────────────────────

/** Envelope de listagem: GET /<recurso>?limit=&offset= */
export interface AdvboxListEnvelope<T> {
  offset: number;
  limit: number;
  /** Observado inflado em relação aos itens entregues. Não usar como condição de parada. */
  totalCount: number;
  data: T[];
  query?: Record<string, unknown>;
}

/** settings.users[] — única fonte de usuários. Sem cargo, setor ou flag de ativo. */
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
  users?: AdvboxSettingsUser[];
  origins?: Array<{ id: number; origin: string }>;
  tasks?: AdvboxSettingsTask[];
  stages?: AdvboxSettingsStage[];
  lawsuit_types?: AdvboxSettingsLawsuitType[];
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

/** GET /lawsuits — não possui `updated_at`; sync incremental usa `created_at`. */
export interface AdvboxLawsuit {
  id: number;
  process_number?: string | null;
  protocol_number?: string | null;
  folder?: string | null;
  process_date?: string | null;
  created_at?: string | null;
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
  completed: string | null;
  urgent?: 0 | 1 | boolean;
  important?: 0 | 1 | boolean;
}

/** GET /posts — 11 campos. `status` NÃO existe e GET /posts/{id} NÃO existe. */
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
// (b) Enums do banco (migration flow_engine_foundation)
// ─────────────────────────────────────────────────────────────

/** public.flow_status */
export type FlowStatus = "rascunho" | "ativo" | "pausado" | "arquivado";

/** public.flow_step_type */
export type FlowStepTipo =
  | "gatilho"
  | "criar_tarefa"
  | "aguardar_conclusao"
  | "condicao"
  | "ramificacao"
  | "encerrar";

/** public.flow_trigger_kind */
export type FlowTriggerKind = "grupo_acao" | "tipo_processo" | "area" | "fase" | "manual";

/** public.flow_run_status */
export type FlowRunStatus = "ativo" | "concluido" | "pausado" | "em_excecao" | "cancelado";

/** public.flow_classification_source */
export type FlowClassificationSource = "ia" | "regra" | "manual";

/** public.flow_exception_status */
export type FlowExceptionStatus = "aberta" | "resolvida" | "ignorada";

// ─────────────────────────────────────────────────────────────
// (c) Formato do grafo salvo em flow_versions.graph
// ─────────────────────────────────────────────────────────────

/** Eventos de gatilho suportados nesta fase. */
export type FlowGatilhoEvento = "processo_criado" | "tarefa_concluida";

/** Traduzida no envio para os booleanos `urgent`/`important` da API. */
export type FlowPrioridade = "normal" | "importante" | "urgente";

/** Setor não existe na API → só há colaborador específico ou o responsável do processo. */
export type FlowResponsavelModo = "colaborador" | "responsavel_do_processo";

/** O que fazer quando o prazo de alerta de uma espera estoura. */
export type FlowAcaoPrazo = "abrir_excecao" | "notificar_responsavel" | "seguir";

export type FlowOperador =
  | "igual"
  | "diferente"
  | "contem"
  | "nao_contem"
  | "preenchido"
  | "vazio";

/**
 * Resultado esperado de uma etapa — a "gaiola" da IA (Etapa 4).
 * Persistido também em `flow_step_outcomes`.
 */
export interface FlowOutcome {
  outcome_key: string;
  rotulo: string;
  /** Palavras equivalentes ao rótulo. */
  sinonimos: string[];
  /** Frases de exemplo que representam este resultado — alimentam a IA na Etapa 4. */
  exemplos: string[];
  proximo_step_key: string | null;
  ordem: number;
}

/**
 * Configuração de um bloco. Campos são opcionais porque variam por tipo;
 * o painel de configuração só mostra os que pertencem ao tipo do bloco.
 */
export interface FlowNodeConfig {
  // ---- gatilho
  evento?: FlowGatilhoEvento;

  // ---- criar_tarefa
  /** Id do tipo de tarefa em settings.tasks[]. */
  advbox_task_type_id?: number | null;
  advbox_task_nome?: string | null;
  responsavel_modo?: FlowResponsavelModo;
  /** ID REAL do usuário ADVBox (settings.users[].id) — nunca o nome. */
  responsavel_advbox_user_id?: number | null;
  /** Apenas para exibição na tela. */
  responsavel_nome?: string | null;
  /** Prazo ENVIADO ao ADVBOX (decisão L1). */
  prazo_interno_dias?: number | null;
  /** Prazo fatal — permanece SÓ na Intranet (decisão L1). */
  prazo_final_dias?: number | null;
  /**
   * Papel do template (ex.: "REDATOR_PETICOES"). Existe só para a biblioteca de modelos:
   * na instalação o papel é trocado por um usuário REAL do ADVBOX. Nunca vai para a API.
   */
  papel_template?: string | null;
  /**
   * Limite de repetições desta etapa quando ela faz o fluxo voltar atrás.
   * Ao estourar, o motor abre a exceção LIMITE_DE_CICLOS_ATINGIDO em vez de rodar para sempre.
   */
  limite_ciclos?: number | null;

  prioridade?: FlowPrioridade;
  /** Aceita variáveis: {{cliente.nome}}, {{processo.numero}}, etc. */
  descricao?: string;

  // ---- aguardar_conclusao
  dias_alerta?: number | null;
  acao_se_estourar?: FlowAcaoPrazo;

  // ---- condicao
  campo?: string;
  operador?: FlowOperador;
  valor?: string;
  caminho_verdadeiro?: string | null;
  caminho_falso?: string | null;

  // ---- encerrar
  motivo?: string;

  // ---- classificação por IA (Etapa 4)
  /** Limiar de confiança só desta etapa; vazio usa o limiar global do motor. */
  limiar_confianca?: number | null;
  /** Resultado usado quando a IA não decide, em vez de abrir exceção. Vazio = abrir exceção. */
  caminho_padrao?: string | null;
}

export interface FlowNode {
  step_key: string;
  tipo: FlowStepTipo;
  titulo: string;
  ordem: number;
  /** Próxima etapa no caminho principal (quando o bloco não ramifica). */
  proximo_step_key: string | null;
  config: FlowNodeConfig;
  /** Presente em criar_tarefa, aguardar_conclusao e ramificacao. */
  outcomes: FlowOutcome[];
}

export type FlowEdgeTipo = "sequencia" | "resultado" | "verdadeiro" | "falso";

/** Aresta DERIVADA dos nós (proximo_step_key, outcomes, caminhos da condição). */
export interface FlowEdge {
  de: string;
  para: string;
  rotulo?: string;
  tipo: FlowEdgeTipo;
}

export interface FlowGraph {
  versao_formato: 1;
  step_inicial: string | null;
  nodes: FlowNode[];
  /** Espelho derivado de `nodes`, gravado para conveniência do motor (Etapa 3). */
  edges: FlowEdge[];
}

// ─────────────────────────────────────────────────────────────
// (d) Linhas das tabelas
// ─────────────────────────────────────────────────────────────

export interface FlowDefinitionRow {
  id: string;
  nome: string;
  area: string | null;
  descricao: string | null;
  status: FlowStatus;
  current_version_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  /** Modelo da biblioteca que originou este fluxo (evita instalar o mesmo modelo duas vezes). */
  template_id?: string | null;
  template_instalado_em?: string | null;
}

export interface FlowVersionRow {
  id: string;
  flow_id: string;
  numero_versao: number;
  graph: FlowGraph;
  publicado_em: string | null;
  publicado_por: string | null;
  notas: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlowTriggerRow {
  id: string;
  flow_id: string;
  kind: FlowTriggerKind;
  valor_texto: string | null;
  valor_id: number | null;
  prioridade: number;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export interface FlowStepRow {
  id: string;
  version_id: string;
  step_key: string;
  tipo: FlowStepTipo;
  config: FlowNodeConfig;
  ordem: number;
}

export interface FlowStepOutcomeRow {
  id: string;
  step_id: string;
  outcome_key: string;
  rotulo: string;
  sinonimos: string[];
  exemplos: string[];
  proximo_step_key: string | null;
  ordem: number;
}

/** Item da lista de fluxos (definição + agregados). */
export interface FluxoListItem extends FlowDefinitionRow {
  triggers: FlowTriggerRow[];
  numero_versao: number | null;
  execucoes_ativas: number;
}

/** Fluxo completo carregado no construtor. */
export interface FluxoCompleto {
  definicao: FlowDefinitionRow;
  /** Versão que está sendo editada (rascunho quando existe, senão a publicada). */
  versao: FlowVersionRow;
  /** Versão publicada em vigor, quando houver. */
  versaoPublicada: FlowVersionRow | null;
  triggers: FlowTriggerRow[];
}

// ─────────────────────────────────────────────────────────────
// Biblioteca de modelos padrão (src/data/flow-templates)
// ─────────────────────────────────────────────────────────────

/**
 * Modelo pronto de fluxo. As tarefas vêm com PAPÉIS (`config.papel_template`),
 * nunca com pessoas: na instalação cada papel é trocado por um colaborador real
 * do ADVBOX e o vínculo é confirmado pelo usuário.
 */
export interface FlowTemplate {
  id: string;
  nome: string;
  area: string;
  descricao: string;
  quando_usar: string;
  /** Vínculo apenas SUGERIDO — só vale depois de conferido com os dados do ADVBOX. */
  vinculo_sugerido: { grupo_acao?: string | null; tipo_processo?: string | null };
  /** Papéis usados pelo modelo, na ordem em que aparecem no fluxo. */
  papeis: string[];
  graph: FlowGraph;
}

/** Papel do modelo → colaborador real do ADVBOX escolhido na instalação. */
export type MapeamentoPapeis = Record<string, { id: number; nome: string } | null>;
