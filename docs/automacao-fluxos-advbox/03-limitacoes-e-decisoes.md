# 03 — Limitações da API e decisões tomadas

Cada limitação abaixo é um fato observado (ver `02-mapa-api-advbox.md`), seguido da decisão de
arquitetura. Nada aqui foi implementado nesta etapa além do modelo de dados que suporta a decisão.

---

## L1 — 🔴 DECISÃO DESTACADA: existe apenas UM campo de prazo (`date_deadline`)

**Fato (CONFIRMADO):** `/posts` tem um único campo de prazo, `date_deadline` (`YYYY-MM-DD`).
Não existe prazo interno e prazo fatal separados. Não existe hora, apenas data.

**Decisão:** vai para o ADVBOX o **PRAZO INTERNO** (o mais curto).

**Justificativa:** o ADVBOX é a ferramenta de trabalho diário do colaborador. Se ele vir o prazo
fatal, vai trabalhar contra o prazo fatal e o escritório perde toda a margem de segurança. Enviando
o prazo interno, a tarefa "atrasa" no ADVBOX antes de haver risco processual real, o que é
exatamente o comportamento desejado.

**Consequência:** o **prazo final/fatal existe apenas na Intranet**
(`flow_run_tasks.prazo_final`) e é a base dos alertas de risco, do painel de execuções e das
exceções de severidade alta. Todo relatório de risco deve usar `prazo_final`; todo cálculo de
"atrasada no ADVBox" usa `prazo_interno`. Nenhuma tela deve apresentar o prazo do ADVBox como se
fosse prazo fatal.

**Precisa de aprovação humana antes da Etapa 2.**

---

## L2 — Não existe campo dedicado ao texto de conclusão da tarefa

**Fato:** `/posts` tem só 11 campos; os únicos textuais são `local` e `notes`, ambos presentes já na
criação. Não há `comments`, `conclusion`, `andamento` nem endpoint de histórico
(`GET /history` e `GET /posts/{id}` **não existem**). `INCERTO` se o comentário digitado na conclusão
vai para `notes` (há indício de que o ADVBox escreve em `notes`).

**Decisão (dupla trilha):**
1. **Validação obrigatória no início da Etapa 2:** criar uma tarefa de teste no ADVBOX, concluí-la
   escrevendo um texto reconhecível, e comparar o `notes` antes/depois via GET. O resultado define o
   caminho. Isso não pode ser inferido — tem de ser medido.
2. **Se `notes` não receber o texto (plano B):** o motor não depende de texto livre. Cada etapa
   `aguardar_conclusao` passa a exigir que o resultado seja informado na Intranet
   (tela "Minhas execuções" → escolher um dos `flow_step_outcomes`), e o texto de conclusão é
   registrado em `flow_run_tasks.texto_conclusao_bruto` com `outcome_origem = 'manual'`.
   O fluxo continua automático quando a etapa tem resultado único ou quando uma regra determinística
   resolve (ex.: prazo cumprido / não cumprido, fase do processo mudou).

**Impacto no projeto:** a classificação por IA da Etapa 4 **só é viável se a trilha 1 confirmar** que
o texto chega em `notes`. Risco alto, registrado em `05-…md`.

---

## L3 — Nenhum filtro funciona; `totalCount` é inflado; não há `updated_at`

**Fato:** `posts?lawsuits_id=…` é aceito e ignorado; não há campo de atualização em `/posts` nem em
`/lawsuits`; `posts?limit=500` devolveu 433 itens contra `totalCount: 491`, e `offset=487` veio vazio.

**Decisões:**
- Sincronização por **varredura completa** (`/posts` ≈ 3 páginas de 200; `/lawsuits` ≈ 11 páginas),
  com diff calculado na Intranet. Não confiar em `totalCount` como condição de parada: **parar na
  primeira página vazia ou parcial-vazia** (padrão já adotado em `audit-advbox-ghosts`).
- Descoberta de processos novos usa `created_at` de `/lawsuits` mais o cursor
  `flow_sync_state.last_seen_advbox_id` (ids do ADVBox são crescentes — **INCERTO** mas verificável;
  o cursor por `created_at` é o critério primário e o id é só desempate).
- Detecção de conclusão prioriza a lista completa de `/posts`, comparada contra
  `flow_run_tasks` com `concluido_em IS NULL` (índice dedicado).

---

## L4 — `GET /posts/{id}` não existe

**Fato:** retorna HTML da tela de login.

**Decisão:** o motor nunca consulta tarefa individual. Uma varredura de `/posts` alimenta **todas** as
execuções ativas de uma vez (custo fixo de ~3 chamadas, independente do número de runs). Isso é,
inclusive, o que torna a escala do módulo viável (ver orçamento em `05-…md`).

**Risco:** se uma tarefa concluída deixar de aparecer na listagem depois de algum tempo, o motor pode
perder a conclusão. Mitigação: se um `advbox_post_id` monitorado desaparecer da listagem por 2 ciclos
consecutivos, o motor registra o evento `tarefa_desapareceu` e abre `flow_exceptions`
(severidade `alta`) em vez de assumir conclusão.

---

## L5 — `GET /users` não existe; não há cargo, setor nem flag de ativo

**Fato:** `/users` devolve HTML; `settings.users[]` só tem `id`, `name`, `email`, `cellphone`;
`financial.departments` é vazio.

**Decisões:**
- Fonte de usuários = `settings.users[]` (já espelhada em `advbox_users_map` e `colaboradores_advbox`).
- Cargo/setor/ativo vivem na Intranet (`profiles`, `colaboradores_advbox`).
- `flow_steps.config` guarda a regra de responsável em três modos: `user_id` fixo,
  `papel/setor` (resolvido localmente para um `user_id`) ou `responsavel_do_processo`
  (`lawsuits.responsible_id`, CONFIRMADO).

---

## L6 — Prioridade não é enum; é `urgent`/`important` por usuário

**Decisão:** `flow_steps.config.prioridade` na Intranet aceita `normal | importante | urgente`
e é traduzida para os pares `urgent`/`important` no payload. A tradução exata precisa ser
confirmada no primeiro POST da Etapa 2 (INCERTO).

---

## L7 — Não há webhook

**Decisão:** motor **100% polling**, com agendamento por `pg_cron` + `pg_net` (padrão já usado no
projeto). Detalhes e cálculo de orçamento em `05-…md`.

---

## L8 — Sem idempotência na API

**Decisão:** idempotência inteiramente do nosso lado —
`flow_run_tasks.idempotency_key UNIQUE` (`run_id:step_key:tentativa`), gravada **antes** do POST;
índice único parcial em `advbox_post_id`; índice único parcial garantindo **uma única `flow_run`
ativa por `advbox_lawsuit_id`**; lock/lease em `flow_sync_state` para o tick.

---

## L9 — "Área" não existe com esse nome

**Decisão:** para o motor, "área" = `group`/`group_id` do processo. `flow_definitions.area` é campo
descritivo; o casamento real é sempre por `flow_triggers.valor_id`.

---

## L10 — Múltiplos responsáveis na mesma tarefa

**Fato:** `users[]` é array e cada item tem seu próprio `completed`.

**Decisão padrão:** a tarefa é considerada concluída no **primeiro** `completed` não nulo, e o
`concluido_por_advbox_user_id` é o dono desse item. Fluxos que exigem conclusão de todos os
responsáveis poderão marcar `flow_steps.config.exigir_todos = true` na Etapa 2.
Recomendação: criar sempre tarefas com **um único responsável**, evitando a ambiguidade.

---

## L11 — Bug pré-existente no sync de tarefas (não corrigido nesta etapa)

`advbox-tasks-sync` grava `done` a partir de um campo `status` que a API não retorna →
`advbox_tasks.done` é sempre `false`. **Fora do escopo desta etapa** (proibido alterar função
existente). O motor não usa `advbox_tasks.done`; lê `users[].completed`. Corrigir o sync é um item
separado que deve ser aprovado à parte, pois muda números do Dashboard.
