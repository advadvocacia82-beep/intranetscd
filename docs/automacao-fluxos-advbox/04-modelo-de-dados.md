# 04 — Modelo de dados do motor de fluxos

Migration: `supabase/migrations/20260824215230_flow_engine_foundation.sql` — **puramente aditiva**.
Nenhuma tabela, coluna, view, função, trigger ou cron existente foi alterada ou removida.
Todas as tabelas têm `GRANT` explícito, RLS habilitada e políticas (leitura para colaborador
aprovado, escrita restrita a admin; `service_role` liberado para as edge functions do motor).

## Diagrama de relacionamentos

```text
                        ┌──────────────────────┐
                        │  flow_definitions    │  1 fluxo = 1 processo de trabalho
                        │  status: rascunho /  │
                        │  ativo / pausado /   │
                        │  arquivado           │
                        └──────┬───────┬───────┘
                               │       │
             ┌─────────────────┘       └─────────────────┐
             ▼                                           ▼
   ┌───────────────────┐                        ┌──────────────────┐
   │  flow_versions    │  grafo imutável        │  flow_triggers   │  quando aplicar
   │  (versao, grafo)  │  (JSONB versionado)    │  tipo: grupo /   │
   └────────┬──────────┘                        │  tipo_processo / │
            │                                   │  fase / manual   │
            ▼                                   └──────────────────┘
   ┌───────────────────┐        ┌───────────────────────┐
   │   flow_steps      │───────▶│ flow_step_outcomes    │ resultados previstos
   │ (nós normalizados)│  1:N   │ (rótulo → próximo nó) │ da etapa
   └───────────────────┘        └───────────────────────┘
            ▲
            │ (step_key)
            │
   ┌────────┴──────────┐         ┌──────────────────────┐
   │    flow_runs      │────────▶│   flow_run_tasks     │ 1 linha por tarefa criada
   │ 1 execução por    │  1:N    │ idempotency_key UNIQ │ no ADVBOX
   │ processo (ativa)  │         │ advbox_post_id       │
   └────────┬──────────┘         │ prazo_interno /      │
            │                    │ prazo_final          │
            │                    └──────────┬───────────┘
            │                               │
            ├──────────────▶ ┌──────────────▼───────────┐
            │                │   flow_run_events        │ linha do tempo imutável
            │                │  (append-only, trigger   │ (auditoria)
            │                │   bloqueia UPDATE/DELETE)│
            │                └──────────────────────────┘
            │
            └──────────────▶ ┌──────────────────────────┐
                             │    flow_exceptions       │ fila de erros / travas
                             │  severidade + resolucao  │
                             └──────────────────────────┘

   ┌──────────────────────────────────────────────────────┐
   │ flow_sync_state — estado do motor (singleton por      │
   │ escopo): cursores de polling, lease/lock do tick,     │
   │ contadores de chamadas para orçamento de rate limit   │
   └──────────────────────────────────────────────────────┘

   Ligações com o que já existe (por VALOR, sem FK — as tabelas advbox_* são
   espelhos recriáveis por sync e não devem sofrer cascade):
     flow_runs.advbox_lawsuit_id      → advbox_lawsuits.advbox_id
     flow_run_tasks.advbox_post_id    → advbox_tasks.advbox_id
     flow_triggers.valor_id           → settings.lawsuit_types[].id / group_id / stages_id
     flow_steps.config.responsavel    → advbox_users_map.advbox_id / profiles.id
```

## Tabelas

### `flow_definitions` — o fluxo
`id`, `nome`, `slug` (unique), `descricao`, `area` (descritivo; ver L9), `status`
(`rascunho|ativo|pausado|arquivado`), `versao_atual`, `criado_por`, timestamps.
Um fluxo só executa quando `status = 'ativo'` **e** tem uma `flow_version` publicada.

### `flow_versions` — o grafo, imutável
`flow_definition_id`, `versao` (unique por fluxo), `grafo` JSONB, `publicada_em`, `publicada_por`,
`notas`. O grafo publicado **nunca** é editado: editar cria uma nova versão. Execuções em andamento
continuam presas à versão com que começaram (`flow_runs.flow_version_id`), de modo que mudar o fluxo
nunca reescreve o passado nem confunde uma execução no meio do caminho.

### `flow_triggers` — quando o fluxo se aplica
`flow_definition_id`, `tipo` (`grupo_acao|tipo_processo|fase|manual`), `valor_id` (id numérico do
ADVBox — chave de casamento), `valor_texto` (só exibição), `condicoes` JSONB, `prioridade`, `ativo`.
Casar por id protege contra renomeação no ADVBox.

### `flow_steps` — nós normalizados
`flow_version_id`, `step_key` (unique por versão), `ordem`, `tipo`
(`criar_tarefa|aguardar_conclusao|decisao|espera|encerrar`), `titulo`,
`advbox_task_id` / `advbox_task_nome` (tipo de tarefa do catálogo `settings.tasks[]`),
`prazo_interno_dias`, `prazo_final_dias`, `config` JSONB (responsável, prioridade, setor, textos),
`proximo_step_key`. Duplicar o grafo em linhas normalizadas permite consultar, validar e indexar
sem varrer JSON.

### `flow_step_outcomes` — resultados previstos
`flow_step_id`, `chave`, `rotulo`, `descricao`, `proximo_step_key`, `encerra_fluxo`, `ordem`.
São **os únicos desfechos possíveis** de uma etapa — a IA da Etapa 4 escolhe entre eles, nunca
invents um novo caminho. Etapa sem outcome cadastrado segue `proximo_step_key`.

### `flow_runs` — uma execução
`flow_definition_id`, `flow_version_id`, `advbox_lawsuit_id`, `advbox_process_number`,
`step_atual`, `status` (`ativo|aguardando|pausado|concluido|cancelado|erro`),
`iniciado_em`, `concluido_em`, `iniciado_por`, `origem` (`automatico|manual`), `contexto` JSONB.
Índice único parcial garante **no máximo uma execução não finalizada por processo**.

### `flow_run_tasks` — a ponte com o ADVBOX
`flow_run_id`, `flow_step_id`, `step_key`, `idempotency_key` (**UNIQUE**), `advbox_post_id`
(único parcial), `advbox_task_nome`, `responsavel_advbox_user_id`, `responsavel_nome`,
`prazo_interno` (o que vai para o ADVBox), `prazo_final` (**só na Intranet** — L1),
`status` (`pendente_envio|criada|concluida|cancelada|erro`), `criada_em_advbox_em`,
`concluido_em`, `concluido_por_advbox_user_id`, `texto_conclusao_bruto`,
`outcome_chave`, `outcome_origem` (`manual|regra|ia`), `outcome_confianca`,
`tentativas`, `ultimo_erro`, `payload_enviado`, `resposta_advbox`.
A linha nasce `pendente_envio` **antes** do POST; a unique é a garantia anti-duplicidade (L8).

### `flow_run_events` — linha do tempo append-only
`flow_run_id`, `flow_run_task_id`, `tipo`, `descricao`, `dados` JSONB, `ator`
(`motor|usuario|advbox|ia`), `ator_user_id`, `criado_em`. Um trigger `BEFORE UPDATE OR DELETE`
lança exceção: a auditoria não pode ser reescrita, nem por admin.

### `flow_exceptions` — fila de erros
`flow_run_id`, `flow_run_task_id`, `tipo`, `severidade` (`baixa|media|alta|critica`), `mensagem`,
`dados`, `resolvido_em`, `resolvido_por`, `resolucao`. Toda falha de POST, prazo final estourado,
tarefa desaparecida (L4) ou ambiguidade de desfecho vira exceção visível, nunca um erro silencioso.

### `flow_sync_state` — estado do motor
`escopo` (unique), `last_run_at`, `last_seen_advbox_id`, `last_seen_created_at`, `cursor` JSONB,
`lock_until`, `lock_owner`, `chamadas_janela`, `janela_inicio`, `ultimo_erro`.
Guarda os cursores de polling (L3), o **lease do tick** (evita dois ticks simultâneos) e o
contador da janela de rate limit (30 req/min — §1 do mapa da API).

## Decisões de modelagem

- **Sem FK para `advbox_*`:** aquelas tabelas são espelhos recriáveis por sync; um `ON DELETE
  CASCADE` a partir delas poderia apagar execuções reais. A ligação é por valor + índice.
- **Sem FK para `auth.users`** (regra do projeto): colunas de autoria são `uuid` puro.
- **Prazo final só na Intranet** (L1) — é o coração da segurança do módulo.
- **Grafo imutável + steps normalizados:** flexibilidade de edição sem reescrever histórico.
- **Todos os `updated_at`** atualizados pela função já existente `public.update_updated_at_column()`.
