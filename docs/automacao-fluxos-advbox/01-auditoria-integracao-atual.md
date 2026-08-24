# 01 — Auditoria da integração ADVBOX atual

> Etapa 1 do módulo "Automação de Fluxos ADVBOX". Documento de leitura; nada em produção foi alterado.

## Observação preliminar importante

1. O arquivo `docs/automacao-fluxos-advbox/00-CONTEXTO-COMPARTILHADO.md` **não existe no repositório**.
   As "10 regras invioláveis" citadas no prompt não estão disponíveis. Esta etapa foi executada
   respeitando as restrições explícitas do próprio prompt (apenas arquivos novos, migration aditiva,
   somente GET na API, token nunca exposto).
2. Os nomes de edge functions citados no prompt (`advbox-integration`, `sync-advbox-tasks`,
   `sync-advbox-lawsuits`, `sync-advbox-customers`, `sync-advbox-movements`, `sync-advbox-status`,
   `advbox-manual-registration`, `register-viability-client-advbox`, `advbox-cache-refresh`)
   **não existem**. Os nomes reais estão auditados abaixo.

---

## A.1 — Edge functions ADVBOX reais

Helper compartilhado: `supabase/functions/_shared/advbox.ts`
- `ADVBOX_BASE = https://app.advbox.com.br/api/v1`
- `paginateAll()` — pega a 1ª página (`limit=200&offset=0`), lê `totalCount`, calcula o nº de páginas
  e busca as restantes em lotes de `BATCH_SIZE=3` requisições paralelas com `sleep(1000)` entre lotes.
- `advboxFetch()` — em HTTP 429 faz backoff exponencial (`2s → 4s → 8s`, teto 30s, 3 retentativas);
  qualquer outro status não-2xx lança erro.
- `startSyncRun()` / `finishSyncRun()` — auditoria em `advbox_sync_runs`.
- `normalizeTaskDone()` — normaliza um campo `status` textual para booleano.

| Function | O que faz | Endpoints | Paginação | Rate limit / erro | Grava em | Disparo |
|---|---|---|---|---|---|---|
| `advbox-lawsuits-sync` | Varredura completa de processos | `GET /lawsuits` | `paginateAll` (200/pág.) | herda helper | `advbox_lawsuits` (upsert por `advbox_id`), `advbox_dashboard_cache` | pg_cron `advbox-lawsuits-1min-sync` (`*/1 * * * *`) + botão na UI |
| `advbox-tasks-sync` | Varredura completa de tarefas | `GET /posts` | `paginateAll` | herda helper | `advbox_tasks`, `advbox_dashboard_cache` | pg_cron/UI |
| `advbox-clients-sync` | Varredura de clientes + saneamento de CPF/CNPJ (`identification`) | `GET /customers` | `paginateAll` | herda helper | `advbox_clients` | pg_cron `advbox-clients-1min-sync` |
| `advbox-movements-sync` | Últimas movimentações, com "hard block" em offset 9900 | `GET /last_movements` | `paginateAll` com `maxOffset` | herda helper | `advbox_movements` | `advbox-orchestrator-tick` (~15 min) |
| `advbox-backfill-movements` | Backfill histórico de movimentações por janelas | `GET /last_movements` | janelas + offsets | herda helper | `advbox_movements`, cursor em `advbox_dashboard_cache.backfill_progress` | orquestrador a cada 6 h |
| `advbox-sync-settings` | Espelha listas de configuração | `GET /settings` | não pagina | herda helper | `advbox_categories_*`, `advbox_cost_centers_*`, `advbox_accounts_cache`, `advbox_users_map`, log em `advbox_settings_sync_log` | pg_cron `advbox-sync-settings-daily` (09:00 UTC) |
| `advbox-sync-cadastros` | Cache de pessoas/cadastros | `GET /customers` (+ settings) | paginado | herda helper | `advbox_people_cache` | UI |
| `advbox-sync-history` | Histórico de tarefas para as telas jurídicas | `GET /posts` | paginado | herda helper | `advbox_tarefas_cache` | UI / cron |
| `advbox-sync-transactions` / `sync-advbox-financial` | Financeiro: movimentos e classificação receita/despesa | `GET /transactions` | paginado (`while` com offset) | herda helper | `fin_lancamentos`, `advbox_financial_sync` | pg_cron `advbox-financial-1min-sync` e `advbox-financial-daily-deep-sync` |
| `advbox-proxy` | Proxy autenticado somente-leitura para o front | whitelist: `customers, lawsuits, history, movements, last_movements, publications, transactions, settings, posts, categories, cost-centers, banks` | repassa query | erro repassado | — | chamadas do front |
| `advbox-health-check` | Ping da API/token | `GET` leve | — | — | — | UI |
| `audit-advbox-ghosts` | Confere lançamentos locais contra `GET /transactions` | `GET /transactions`, `GET /transactions/{id}` | paginação própria | probe individual antes de marcar fantasma | leitura + marcação em `fin_lancamentos` | UI |
| `push-advbox-transaction` | **ÚNICA função que ESCREVE no ADVBOX** | `POST /transactions`, `PATCH /transactions/{id}` | — | idempotência via `advbox_push_log` | `advbox_push_log`, `fin_lancamentos` | botão na UI (Financeiro) |
| `rh-sync-advbox` | Colaboradores a partir de `/settings.users` | `GET /settings` | — | — | `colaboradores_advbox` | UI / cron |
| `painel-advbox-diagnostico` | Diagnóstico de contagens | GETs variados | — | — | — | UI |

## A.2 — Dicionário de dados `advbox_*` (resumido)

| Tabela | Chave | Colunas relevantes | Quem escreve | Quem lê |
|---|---|---|---|---|
| `advbox_lawsuits` | `advbox_id` (PK) | `number, name, status, status_id, phase, phase_id, area, customer_id, customer_name, responsible_id, responsible_name, value, court, distribuicao_at, encerrado_at, last_movement_at, raw` | `advbox-lawsuits-sync` | Dashboard, `dashboard_principal()`, telas jurídicas, `useAdvboxLocal` |
| `advbox_tasks` | `advbox_id` (PK) | `title, status, done, date_deadline, start_date, lawsuit_id, customer_id, responsible_id, responsible_name, priority, raw` | `advbox-tasks-sync` | Dashboard (carga de trabalho), Tarefas |
| `advbox_clients` | `advbox_id` (PK) | `name, document, cpf, cnpj, person_type, email, phone, raw` | `advbox-clients-sync` | CRM, Financeiro, boletos |
| `advbox_movements` | `id` uuid, `advbox_id` | `lawsuit_id, date, type, description, user_id, user_name, source, raw` | movements-sync / backfill | Andamentos, Portal |
| `advbox_tarefas_cache` | `id` uuid | `advbox_task_id, lawsuit_id, process_number, task, comments, local, start, date_deadline, author, responsible, customers_display, status` | `advbox-sync-history` | Tarefas (carregamento < 1 s) |
| `advbox_users_map` | `id` uuid | `nome, advbox_id` | `advbox-sync-settings` | push financeiro, RH |
| `advbox_categories_map/_cache`, `advbox_cost_centers_map/_cache`, `advbox_bank_accounts_map`, `advbox_accounts_cache` | — | mapeamento nome ↔ `advbox_id` | `advbox-sync-settings` / UI de mapeamento | `push-advbox-transaction` |
| `advbox_sync_runs` | `id` uuid | auditoria de cada execução (`function_name, status, records_synced, error_message, payload`) | helper `_shared/advbox.ts` | painel de integração |
| `advbox_push_log` | `id` uuid | `lancamento_id, action, http_status, advbox_transaction_id, request_payload, advbox_response` | `push-advbox-transaction` | auditoria / idempotência |
| `advbox_dashboard_cache` | `'singleton'` | contadores + `next_movements_offset` + `backfill_progress` | syncs | Dashboard |

### Achado relevante para o motor (bug pré-existente, **não corrigido nesta etapa**)

`advbox-tasks-sync` grava `status: t.status` e `done: normalizeTaskDone(t.status)`.
**O endpoint `GET /posts` não retorna nenhum campo `status`** (ver `02-mapa-api-advbox.md`).
Consequência: `advbox_tasks.status` é sempre `null` e `advbox_tasks.done` é sempre `false`.
A conclusão real está em `users[].completed` (timestamp). Isso explica o "0 concluídas" já observado
no Dashboard. O motor de fluxos **não** vai depender de `advbox_tasks.done`; usará
`users[].completed` diretamente. A correção do sync existente deve ser tratada como item separado.

## A.3 — Alguém já cria tarefa no ADVBOX automaticamente?

**Não.** Varredura em `supabase/functions/**` por chamadas de escrita à API ADVBox
(`app.advbox.com.br` com `method: POST/PUT/PATCH/DELETE`) retorna **um único ponto**:

- `push-advbox-transaction` → `POST /transactions` e `PATCH /transactions/{id}` (financeiro,
  disparado por botão, com idempotência em `advbox_push_log`).

**Nenhuma** função, trigger ou cron cria, atualiza ou conclui tarefas (`/posts`) no ADVBOX hoje.
Portanto o novo motor é o **primeiro e único** produtor de tarefas automáticas — não há risco de
conflito ou duplicidade com automação existente. O que existe são *notificações* sobre tarefas
(`send-weekly-task-report`, `useTarefaWhatsapp`), que apenas leem.

## A.4 — Padrão de permissão e RLS

Funções de permissão realmente existentes no banco:

- `public.has_role(_user_id uuid, _role app_role)` — `SECURITY DEFINER`, roles em `user_roles`.
- `public.is_approved(_user_id uuid)` — colaborador liberado por admin.
- `public.get_financial_role(_user_id uuid)` / `public.has_financial_access(_user_id uuid)` — financeiro.

**`is_admin_or_socio` e `get_admin_permission` NÃO existem** (citadas no prompt). Não foram criadas.

Padrão das tabelas mais recentes (`ob_*`, `intranet_agents`), reproduzido nas tabelas `flow_*`:

```sql
-- leitura ampla para autenticado
CREATE POLICY x_read ON public.x FOR SELECT TO authenticated USING (true /* ou is_approved() */);
-- escrita só admin
CREATE POLICY x_admin ON public.x FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));
```

Edge functions usam `_shared/auth.ts` → `requireApprovedUser(req)`, com bypass interno via header
`x-service-role-key` (usado pelos crons).

## A.5 — Agendamento existente

**O projeto USA `pg_cron` + `pg_net`** (ao contrário do que o prompt supõe): há ~25 jobs ativos em
`cron.job`, todos no padrão `SELECT net.http_post(url := '.../functions/v1/<function>', headers := ...)`.
Exemplos: `advbox-lawsuits-1min-sync` (`*/1 * * * *`), `advbox-sync-settings-daily` (`0 9 * * *`),
`fin-reconciliar-status-hourly` (`5 * * * *`), `whatsapp-queue-worker` (`* * * * *`).
Isso é decisivo para a recomendação de agendamento em `05-arquitetura-do-motor.md`.
