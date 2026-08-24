# Etapa 3 — Motor automático de execução (relatório)

## 1. Arquivos criados e alterados

Criados:
- `supabase/functions/_shared/advbox-client.ts` — cliente com fila/throttle, retry com backoff exponencial + jitter, tratamento de 429/5xx, timeout, orçamento por janela e log estruturado por chamada.
- `supabase/functions/_shared/flow-engine/state.ts` — configuração global, lease atômico (anti-concorrência) e janela de chamadas.
- `supabase/functions/_shared/flow-engine/events.ts` — timeline (`flow_run_events`, append-only) e exceções.
- `supabase/functions/_shared/flow-engine/graph.ts` — grafo do fluxo, contexto do processo, resolução de variáveis, dias úteis.
- `supabase/functions/_shared/flow-engine/discover.ts` — descoberta incremental de processos (espelho local, custo zero de API).
- `supabase/functions/_shared/flow-engine/tasks.ts` — criação idempotente da tarefa (3 camadas).
- `supabase/functions/_shared/flow-engine/poll.ts` — detecção de conclusão / remoção de tarefa.
- `supabase/functions/_shared/flow-engine/advance.ts` — decisão determinística e avanço da run.
- `supabase/functions/flow-engine-tick/index.ts` — orquestrador (única function agendada).
- `src/components/automacao/MotorStatusCard.tsx` — painel do modo do motor e saúde do ciclo.
- Migration aditiva: `flow_engine_config`, colunas de status/simulação em `flow_run_tasks`, janela de chamadas em `flow_sync_state`, `flow_lawsuits_sem_fluxo`, `flow_api_calls`, view `v_flow_engine_health`.

Alterados:
- `src/pages/automacao/AutomacaoDashboard.tsx` — passou a exibir o `MotorStatusCard`.
- Nenhuma function/sync ADVBOX existente foi modificada.

## 2. Disparo e frequência

`pg_cron` job `flow-engine-tick-5min` — a cada 5 minutos chama `flow-engine-tick`.
Lease de execução impede dois ticks simultâneos e expira sozinho (`lease_seconds`).

## 3. Resultado dos testes (números reais)

1. **Idempotência** — 5 ticks seguidos: 3 runs criadas no 1º tick e **0 tarefas duplicadas** nos seguintes (9 tarefas totais = 3 etapas × 3 runs).
2. **Concorrência** — 2 ticks simultâneos: o segundo retornou `{"pulado":"outro tick em execução"}`; nenhuma duplicidade.
3. **Retry** — 429 persistente: 3 tentativas, 2.027 ms de espera acumulada, erro transitório final. 500 → 500 → 200: recuperado na 3ª tentativa (esperas de 2.047 ms e 4.310 ms). HTTP 400: 1 única chamada, exceção permanente sem retry.
4. **Volume** — 500 runs ativas: tick em 15,4 s / 16,6 s, 500 tarefas observadas, **0 chamadas à API** (espelho local).
5. **Reconciliação** — tarefa inexistente no ADVBOX gerou `TAREFA_REMOVIDA` (severidade alta) após 2 ciclos consecutivos de ausência; a tarefa real ao lado não foi afetada.
6. **Não regressão** — `advbox-tasks-sync`: `ok:true`, 434 sincronizadas. `advbox-lawsuits-sync`: `ok:true`, 2.155 sincronizadas.

Percurso ponta a ponta em simulação: 3 runs percorreram gatilho → petição → decisão → encerrar, com 12 `etapa_entrada`, 9 `tarefa_simulada`, 9 `caminho_decidido`, 3 `run_concluida`. Dados de teste removidos ao final (0 fluxos, 0 runs, 0 eventos).

## 4. Consumo de API por ciclo

- Modo `simulacao`: **0 chamadas** (descoberta e observação usam os espelhos locais).
- Modo `ativo`: até 3 GETs em `/posts` por ciclo + 1 POST por tarefa criada, limitado por `max_tarefas_criadas_por_tick`. Com ciclo de 5 minutos e teto padrão, o pior caso fica abaixo de 100 chamadas/hora contra o orçamento de 1.800/hora (30/min) — margem superior a 90%.

## 5. Tipos de exceção implementados

`MULTIPLOS_FLUXOS`, `TAREFA_CRIADA_SEM_VINCULO`, `TAREFA_REMOVIDA`, `AGUARDANDO_CLASSIFICACAO` (consumida na Etapa 4), `ERRO_ADVBOX_PERMANENTE`, `ERRO_ADVBOX_TRANSITORIO` (após esgotar retry), `RESPONSAVEL_INVALIDO`, `CAMINHO_INEXISTENTE`.

Processo sem fluxo **não** gera exceção: entra em `flow_lawsuits_sem_fluxo` e aparece como informação no dashboard.

## 6. Como virar de `simulacao` para `ativo`

Pelo painel: **Automação de Fluxos → card "Motor de automação" → botão "Ativo"** (só administradores).

Antes de virar, conferir:
1. Existe fluxo publicado com versão vigente e gatilho preenchido com valor real do ADVBOX.
2. Todos os passos de tarefa têm responsável com `users_id` real do ADVBOX.
3. O último ciclo em simulação rodou sem exceção inesperada e a timeline das runs está coerente.
4. Nenhuma exceção `AGUARDANDO_CLASSIFICACAO` acumulada sem tratamento (Etapa 4).
5. Chamadas na janela bem abaixo do orçamento.

Para voltar atrás, basta clicar em "Simulação" ou "Desligado" — nada em andamento é apagado.
