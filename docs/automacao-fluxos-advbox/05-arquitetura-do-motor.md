# 05 — Arquitetura do motor de fluxos

## Visão geral

```text
   pg_cron (a cada 5 min)                 [padrão já usado no projeto:
        │                                  net.http_post → functions/v1/...]
        ▼
┌──────────────────────────┐
│  flow-engine-tick        │  ← ÚNICA função que faz o ciclo
│  (edge function)         │
└───┬──────────────┬───────┘
    │              │
    │ 1. LEASE     │  flow_sync_state: lock_until = now()+4min, lock_owner = <uuid>
    │              │  se já há lease válida → sai imediatamente (sem chamar a API)
    │              │
    ├─ 2. DESCOBRIR ────────▶ GET /lawsuits (páginas novas, cursor created_at)
    │                          │
    │                          ▼  processo casa com flow_triggers.valor_id ?
    │                          └─▶ INSERT flow_runs (unique parcial evita duplicar)
    │                              + flow_run_events('run_iniciada')
    │
    ├─ 3. OBSERVAR ─────────▶ GET /posts  (varredura completa ≈ 3 páginas)
    │                          │  monta Map<advbox_post_id, users[]>
    │                          ▼
    │                          para cada flow_run_tasks com concluido_em IS NULL:
    │                            • users[].completed preenchido → concluída
    │                            • post ausente 2 ciclos → flow_exceptions(alta)
    │
    ├─ 4. DECIDIR ──────────▶ resolve o desfecho (outcome) da etapa concluída:
    │                          outcome único → automático
    │                          regra determinística → automático
    │                          ambíguo → aguarda escolha humana (tela) / IA (Etapa 4)
    │
    ├─ 5. AGIR ─────────────▶ próxima etapa:
    │                          INSERT flow_run_tasks (pendente_envio, idem_key UNIQUE)
    │                          ── só então ──▶ POST /posts  (Etapa 2)
    │                          grava advbox_post_id + resposta_advbox
    │
    ├─ 6. VIGIAR ───────────▶ prazo_final vencido → flow_exceptions
    │                          (nenhuma chamada de API)
    │
    └─ 7. LIBERAR LEASE ────▶ atualiza cursores, contadores e last_run_at
```

Tudo é **idempotente e reentrante**: se o tick morrer no meio, o próximo recomeça do cursor e a
`idempotency_key` impede tarefa duplicada. Falha nunca é silenciosa — sempre vira
`flow_run_events` + `flow_exceptions`.

## Componentes previstos (Etapas 2+ — nada disso foi criado agora)

| Componente | Responsabilidade |
|---|---|
| `flow-engine-tick` | o ciclo acima; a única com lease |
| `flow-advbox-writer` (módulo interno, não function separada) | monta payload, faz `POST /posts`, trata erro/retry |
| `flow-outcome-classify` (Etapa 4) | classifica texto de conclusão nos `flow_step_outcomes`, **se e somente se** L2 for confirmado |
| Front `/automacao/fluxos` | editor de fluxo, gatilhos, painel de execuções, fila de exceções |

## Orçamento de chamadas — o ponto crítico

Rate limit **CONFIRMADO: 30 req/min** (`x-ratelimit-limit: 30`).

Custo de **um tick completo**:

| Passo | Chamadas | Observação |
|---|---|---|
| Descobrir processos novos | 1–2 | 1 página de `/lawsuits` ordenada/varrida pelo cursor; 2 em pico |
| Observar tarefas | 3 | `/posts` completo (≈ 433 itens ÷ 200) — **custo fixo, independe do nº de runs** |
| Criar tarefas | 1 por tarefa nova | tipicamente 0–5 por tick |
| Vigiar prazos | 0 | só banco |
| **Total típico** | **≈ 5–10** | |
| **Total em pico** | **≈ 15** | |

Com **tick a cada 5 minutos**: pico de ~15 chamadas dentro de uma janela de 60 s de um único
minuto a cada 5 → uso máximo de **50% do limite**, e 0% nos outros 4 minutos.
Isso deixa folga confortável para os syncs existentes (`advbox-lawsuits-1min-sync` e
`advbox-clients-1min-sync` rodam a cada minuto e consomem parte do mesmo limite).

**Salvaguardas obrigatórias:**
- `flow_sync_state.chamadas_janela` + `janela_inicio`: o tick para de criar tarefas quando passar de
  **20 chamadas** na janela, e retoma no tick seguinte (as tarefas ficam `pendente_envio`, sem perda).
- Reaproveitar `advboxFetch` de `_shared/advbox.ts` (backoff em 429) — não reescrever.
- Nunca chamar `/posts` mais de uma vez por tick, mesmo com muitas runs ativas.
- Lease de 4 min sobre tick de 5 min: impossível ter dois ticks em paralelo.

## Frequência recomendada: **5 minutos**

Motivos: o prazo mais curto de um fluxo jurídico é medido em dias, então latência de 5 min é
irrelevante para o negócio; o custo por tick é fixo em ~3 chamadas por causa da varredura de
`/posts`; e 1 min competiria diretamente com os dois syncs de 1 min já existentes.

**Agendamento: `pg_cron` + `pg_net`** — ao contrário do que o prompt supôs, o projeto **já usa**
`pg_cron` extensivamente (~25 jobs, padrão `net.http_post` para `functions/v1/<fn>`). Não é preciso
recorrer a Scheduled Functions da UI nem a um orquestrador externo. O `advbox-orchestrator-tick`
existente **não deve** ser alterado (regra desta etapa); o motor terá seu próprio job.

## Escala: 500 execuções ativas

- **Observação:** custo **constante** (3 chamadas), porque a varredura de `/posts` é única e o diff é
  feito no Postgres. É a decisão de arquitetura que faz o módulo escalar.
- **Criação:** limitada por tick (teto de 20 chamadas na janela), com fila natural em
  `pendente_envio`. Uma explosão de tarefas se dilui em alguns ticks em vez de estourar o limite.
- **Banco:** índices em `flow_runs(status)`, `flow_runs(advbox_lawsuit_id)`,
  `flow_run_tasks(advbox_post_id)`, `flow_run_tasks(flow_run_id)`,
  `flow_run_tasks(prazo_final) WHERE concluido_em IS NULL` e
  `flow_run_events(flow_run_id, criado_em DESC)`.
- **Gargalo real esperado:** não é o rate limit nem o banco — é o **teto de itens que `/posts`
  devolve**. Com 433 itens hoje e `totalCount` inflado (§0 do mapa), se a carteira de tarefas crescer
  muito e a API impuser um teto silencioso, tarefas antigas podem sair da listagem. Mitigação já
  prevista: exceção `tarefa_desapareceu` (L4) em vez de conclusão presumida.

## Como o motor se protege

| Situação | Comportamento |
|---|---|
| Dois ticks simultâneos | lease em `flow_sync_state.lock_until` → o segundo sai sem tocar a API |
| POST duplicado | `flow_run_tasks.idempotency_key` UNIQUE, gravada antes do POST |
| Mesma tarefa em duas etapas | índice único parcial em `advbox_post_id` |
| Duas runs no mesmo processo | índice único parcial em `advbox_lawsuit_id` com status não final |
| Tick morre no meio | cursores + status por linha; próximo tick retoma |
| API cai / 429 | backoff do helper; erro em `flow_exceptions`; nada é marcado como feito |
| Desfecho ambíguo | run fica `aguardando`, exceção `media`, decisão humana na tela |
| Prazo final estourado | exceção `alta`; **nunca** silencioso |
| Fluxo editado no meio da run | run continua na `flow_version_id` original |

## Riscos abertos (precisam de decisão humana antes da Etapa 2)

1. **🔴 L1 — prazo único.** Confirmar que vai o **prazo interno** para o ADVBOX e que o prazo fatal
   fica só na Intranet.
2. **🔴 L2 — texto de conclusão.** Medir, na Etapa 2, se o comentário de conclusão aparece em `notes`.
   Se não aparecer, a classificação por IA (Etapa 4) sai do escopo e o desfecho passa a ser informado
   na Intranet. **Este é o maior risco do projeto.**
3. **Contrato de `POST /posts`** não testado (etapa somente-leitura): nomes exatos dos campos,
   se `task` aceita id ou texto, e como `urgent`/`important` se comportam.
4. **Teto silencioso de `/posts`** e `totalCount` inflado — monitorar.
5. **Bug pré-existente** em `advbox-tasks-sync` (`done` sempre `false`, L11): corrigir muda números do
   Dashboard, então precisa ser aprovado separadamente.
