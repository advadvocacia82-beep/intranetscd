# 02 — Mapa real da API ADVBOX

> Base: `https://app.advbox.com.br/api/v1` — autenticação `Authorization: Bearer <ADVBOX_API_TOKEN>`
> (segredo do Supabase; **nunca** aparece em código, log, documento ou migration).
>
> Método: apenas requisições **GET**, com intervalo mínimo de 2 s, executadas por uma função de
> sondagem temporária que devolve **estrutura** (chaves/tipos) com dados de cliente mascarados.
> Sem documentação oficial disponível → cada campo está marcado `CONFIRMADO` (visto em resposta real)
> ou `INCERTO` (inferência).
>
> Sondagens realizadas em 24/08/2026.

## 0. Envelope de listagem e paginação

`GET /<recurso>?limit=&offset=` devolve:

| Campo | Status | Observação |
|---|---|---|
| `offset` | CONFIRMADO | eco do parâmetro |
| `limit` | CONFIRMADO | eco; quando omitido, a resposta traz `limit: 1000` |
| `totalCount` | CONFIRMADO | número total declarado — **não confiável** (ver abaixo) |
| `data[]` | CONFIRMADO | itens |
| `query` | CONFIRMADO | eco dos parâmetros recebidos (útil para provar filtro ignorado) |

Fatos observados:

- `limit=500` em `/posts` retornou **433 itens** com `totalCount: 491`. **INCERTO**: existe um teto
  efetivo de itens por página e/ou `totalCount` conta registros que a listagem não devolve.
- `posts?limit=1&offset=487` devolveu `data: []` com `totalCount: 491` → **`totalCount` é inflado**
  em relação ao que a lista realmente entrega. CONFIRMADO como inconsistência.
- `/lawsuits` `totalCount: 2155`; `/customers` `totalCount: 2911`; `/last_movements` `totalCount: 1069`.
- `/last_movements` tem "hard block" prático em offsets altos (já tratado no código atual com
  `maxOffset = 9900`). CONFIRMADO pelo comportamento em produção.
- Não há cursor, `next`, `page` nem ETag. CONFIRMADO (ausência nas respostas).

## 1. Rate limit

| Cabeçalho | Status | Valor observado |
|---|---|---|
| `x-ratelimit-limit` | CONFIRMADO | `30` |
| `x-ratelimit-remaining` | CONFIRMADO | decresce 1 por chamada (`29, 28, 27…`) |
| `retry-after` | **NÃO EXISTE NA API** (não presente nas respostas 200 observadas) | — |
| Janela do limite | INCERTO | assumimos **30 requisições / minuto** (compatível com o helper atual) |
| Código ao estourar | INCERTO | o código atual trata `429` com backoff exponencial; não foi provocado 429 nesta etapa (seria escrita de carga desnecessária) |

## 2. `GET /settings` — CONFIRMADO

Retorna 6 blocos. **É a chave para vincular fluxo → tipo de processo.**

| Bloco | Itens | Campos | Status |
|---|---|---|---|
| `users[]` | 13 | `id`, `name`, `email`, `cellphone` | CONFIRMADO |
| `origins[]` | 8 | `id`, `origin` | CONFIRMADO |
| `tasks[]` | 175 | `id`, `task`, `reward` | CONFIRMADO — **catálogo de tipos de tarefa** |
| `stages[]` | 77 | `id`, `stage`, `step` | CONFIRMADO — fases, agrupadas por etapa (`JUDICIAL`, `MARKETING`, …) |
| `lawsuit_types[]` | 277 | `id`, `type`, `group` | CONFIRMADO — **tipo de processo + grupo de ação** |
| `financial` | — | `banks[]`, `categories[]`, `cost_centers[]`, `departments[]` (vazio) | CONFIRMADO |

Ausências relevantes:

- **cargo/setor do usuário: NÃO EXISTE NA API** (`users[]` só traz id/nome/email/celular).
- **flag "usuário ativo": NÃO EXISTE NA API**.
- **prioridade como lista: NÃO EXISTE** em `/settings`; em `/posts` a prioridade aparece como os
  booleanos `urgent` e `important` por usuário (ver §5).
- **setor/departamento: `financial.departments` vem vazio**; não há setor em processo nem em tarefa.

Alternativa dentro da Intranet: cargo, setor e "ativo" já existem em `profiles` /
`colaboradores_advbox`; o motor resolve responsável por setor/cargo localmente e envia ao ADVBOX
apenas o `user_id` numérico.

## 3. `GET /users` — **NÃO EXISTE NA API**

Retorna HTTP 200 com **HTML da tela de login** (não é JSON) e sem cabeçalhos de rate limit.
Fonte oficial de usuários = `settings.users[]`. CONFIRMADO.

## 4. `GET /lawsuits` e `GET /lawsuits/{id}` — CONFIRMADO

`GET /lawsuits/{id}` devolve o objeto direto (sem envelope). Mesmos campos da listagem.

| Campo | Tipo | Significado | Status |
|---|---|---|---|
| `id` | number | id do processo | CONFIRMADO |
| `process_number` | string\|null | número CNJ | CONFIRMADO |
| `protocol_number` | string\|null | protocolo | CONFIRMADO |
| `folder` | string | pasta/rótulo interno | CONFIRMADO |
| `process_date` | `YYYY-MM-DD` | data do processo | CONFIRMADO |
| `created_at` | `YYYY-MM-DD HH:mm:ss` | **criação do registro** → cursor de descoberta | CONFIRMADO |
| `type_lawsuit_id` | number | **id do tipo de processo** (casa com `settings.lawsuit_types[].id`) | CONFIRMADO |
| `type` | string | nome do tipo (ex.: `EXECUÇÃO`) | CONFIRMADO |
| `group_id` | number | **id do grupo de ação** | CONFIRMADO |
| `group` | string | nome do grupo (ex.: `CÍVEL`) | CONFIRMADO |
| `stages_id` / `stage` | number / string | fase (ex.: `COM O JUIZ PARA ANÁLISE`) | CONFIRMADO |
| `steps_id` / `step` | number / string | etapa macro (ex.: `JUDICIAL`) | CONFIRMADO |
| `responsible_id` / `responsible` | number / string | responsável | CONFIRMADO |
| `status_closure` | datetime\|null | **encerramento** (preenchido = encerrado) | CONFIRMADO |
| `exit_production` / `exit_execution` | datetime\|null | saída de produção / execução | INCERTO (semântica) |
| `fees_expec` / `fees_money` | number\|null | honorários esperado / recebido | CONFIRMADO |
| `contingency` | string\|null | ex.: `PROVÁVEL/CHANCE ALTA` | CONFIRMADO |
| `notes` | string\|null | observações livres | CONFIRMADO |
| `customers[]` | array | `customer_id`, `name`, `identification`, `origin` | CONFIRMADO |

- **Campo "área": NÃO EXISTE com esse nome.** O que existe é `group` (grupo de ação). O sync atual
  grava `area = l.type`. Decisão: para o motor, "área" = `group`/`group_id`.
- **Não há `updated_at` em `/lawsuits`.** CONFIRMADO → não há como fazer sync incremental por
  atualização; só por `created_at` (descoberta de novos) ou varredura completa.
- **Filtros: não foram observados filtros funcionais.** Ver §6.

## 5. `GET /posts` (tarefas) — CONFIRMADO, **11 campos, nada além disso**

Confirmado por dupla via: sondagem na API e agregação de `jsonb_object_keys(raw)` sobre todas as
tarefas já espelhadas localmente (296 linhas, incluindo 46 concluídas) → sempre as mesmas 11 chaves.

| Campo | Tipo | Significado | Status |
|---|---|---|---|
| `id` | number | id da tarefa (`advbox_post_id`) | CONFIRMADO |
| `task` | string | **tipo de tarefa** (texto, casa com `settings.tasks[].task`) | CONFIRMADO |
| `local` | string\|null | **texto livre da tarefa** (na prática usado como descrição/instrução) | CONFIRMADO |
| `notes` | string\|null | **texto livre / observações** (ex.: registro automático do ADVBox) | CONFIRMADO |
| `date` | datetime\|null | data de início/agenda | CONFIRMADO |
| `date_deadline` | `YYYY-MM-DD`\|null | **único campo de prazo** | CONFIRMADO |
| `created_at` | datetime | criação da tarefa | CONFIRMADO |
| `reward` | number | pontuação/gamificação | CONFIRMADO |
| `lawsuits_id` | number\|null | id do processo vinculado | CONFIRMADO |
| `lawsuit` | object\|null | `{ id, process_number, protocol_number, customers[] }` | CONFIRMADO |
| `users[]` | array | por responsável: `user_id`, `name`, `completed`, `urgent`, `important` | CONFIRMADO |

`users[]` em detalhe:

| Campo | Tipo | Status | Observação |
|---|---|---|---|
| `user_id` | number | CONFIRMADO | responsável (casa com `settings.users[].id`) |
| `name` | string | CONFIRMADO | nome do responsável |
| `completed` | `null` \| `"YYYY-MM-DD HH:mm:ss"` | **CONFIRMADO** | **é a conclusão: nulo = aberta; timestamp = concluída, com data/hora e por qual usuário** |
| `urgent` | 0/1 | CONFIRMADO | prioridade "urgente" |
| `important` | 0/1 | CONFIRMADO | prioridade "importante" |

Ausências críticas em `/posts`:

- **`status` NÃO EXISTE.** (o sync atual lê `t.status` → sempre `null`; ver `01-…md`).
- **`GET /posts/{id}` NÃO EXISTE** → retorna HTML de login. Só é possível ler a **lista inteira**.
- **Campo dedicado a "texto escrito ao concluir": NÃO EXISTE.** Os únicos campos textuais são
  `local` e `notes`, e ambos existem desde a criação da tarefa. Nas amostras, `notes` chega a
  receber texto gerado pelo próprio ADVBox (ex.: `"<pessoa> excluiu a tarefa <link>"`), o que indica
  que `notes` **pode** ser atualizado pela plataforma. **INCERTO**: se o comentário de conclusão
  digitado pelo colaborador vai para `notes`. Esta é a maior incógnita do projeto — tratada em
  `03-limitacoes-e-decisoes.md` com plano de validação e plano B.
- **`GET /history` NÃO EXISTE** (HTML de login) — apesar de estar na whitelist do `advbox-proxy`.
- **`GET /publications` NÃO EXISTE** (HTML de login).
- `GET /last_movements` existe, mas só traz `lawsuit_id, process_number, protocol_number, date,
  title, customers` — **não referencia tarefa** e não carrega texto de conclusão. CONFIRMADO.

## 6. Filtros

| Tentativa | Resultado | Status |
|---|---|---|
| `posts?lawsuits_id=7351563` | eco em `query`, mas devolveu **os mesmos 433 itens** de sempre → **filtro ignorado** | CONFIRMADO |
| filtro por data de atualização em `/posts` ou `/lawsuits` | não existe campo `updated_at` para filtrar | CONFIRMADO |
| filtro por status/conclusão | não existe campo `status` | CONFIRMADO |
| `limit` / `offset` | funcionam (com as ressalvas do §0) | CONFIRMADO |

**Conclusão: a sincronização não pode ser incremental do lado da API. É varredura completa
(`/posts` ≈ 3 páginas de 200) com diff feito na Intranet.**

## 7. Webhooks

Nenhum endpoint, campo de configuração ou documentação de webhook foi encontrado
(`/settings` não traz nada relacionado). **NÃO CONFIRMADO / presumidamente NÃO EXISTE.**
→ **O motor será baseado em polling.** Se o ADVBox oferecer webhook por contrato/suporte, isso pode
ser revisto sem mudar o modelo de dados.

---

## As 5 perguntas obrigatórias

### 1) Como identificar de forma confiável o grupo de ação / tipo de processo de um processo novo?

**CONFIRMADO.** Em `/lawsuits`:
- **grupo de ação** → `group_id` (número) + `group` (texto), que casam com `settings.lawsuit_types[].group`.
- **tipo de processo** → `type_lawsuit_id` + `type`, que casam com `settings.lawsuit_types[].id/.type`.

Os gatilhos devem usar **o id numérico como chave primária de casamento** (`valor_id`) e guardar o
texto apenas para exibição, porque o texto é renomeável no ADVBox. Fase (`stages_id`) e etapa
(`steps_id`) ficam disponíveis como condição adicional.

### 2) `POST /posts` aceita quais campos? Existe prioridade? Existe setor? Existe mais de um prazo?

Esta etapa é **somente leitura**, então o contrato de escrita **não foi testado** — seria um POST.
O que se pode afirmar com base na leitura (**INCERTO até validação em ambiente controlado na Etapa 2**):

- Campos que existem no recurso e portanto são os candidatos do payload: `task` (tipo de tarefa —
  provavelmente por id de `settings.tasks[]`), `lawsuits_id`, `users` (lista de `user_id`),
  `date`, `date_deadline`, `local`, `notes`, `urgent`, `important`.
- **Prioridade: existe, mas não como enum** — são os booleanos `urgent` e `important` por usuário.
- **Setor: NÃO EXISTE NA API** (nem em processo, nem em tarefa, e `financial.departments` é vazio).
  Alternativa na Intranet: setor fica em `flow_steps.config` e em `profiles`/`colaboradores_advbox`;
  o motor traduz setor → `user_id` antes de enviar.
- **Prazo: existe UM único campo — `date_deadline`.** Não há prazo interno e prazo fatal separados.
  Decisão registrada e destacada em `03-limitacoes-e-decisoes.md`.

### 3) Como saber que uma tarefa foi concluída, quando e por quem?

**CONFIRMADO:** `posts[].users[].completed`.
- `null` → aberta para aquele responsável.
- `"YYYY-MM-DD HH:mm:ss"` → concluída; o **quando** é esse timestamp e o **por quem** é o
  `user_id`/`name` do mesmo item do array.
- Com múltiplos responsáveis, a regra de "tarefa concluída" precisa ser escolhida pelo motor
  (primeiro `completed` não nulo vs. todos concluídos) — decisão em `03-…md`.
- Verificado localmente: 46 de 296 tarefas espelhadas têm `completed` preenchido, com valores entre
  `2025-09-04 17:16:54` e `2026-04-24 17:34:28`.

### 4) Existe campo livre em `POST /posts` que possa carregar um identificador nosso?

**Sim, com ressalva.** Os campos textuais livres são `local` e `notes` (ambos CONFIRMADOS como
existentes no recurso; a aceitação no POST é INCERTA até a Etapa 2).
Proposta: marcador curto e discreto no fim de `notes`, formato `[SCD:<run_short>.<step_key>]`.
**Ressalva importante:** como o ADVBox aparentemente também escreve em `notes`, o marcador pode ser
sobrescrito. Por isso ele é apenas **reforço de auditoria**; a correlação canônica é sempre
`flow_run_tasks.advbox_post_id` ← id devolvido pelo POST, mais o fallback de casar
`lawsuits_id + task + date_deadline` quando o id não vier.

### 5) Existe risco de duplicidade se `POST /posts` for chamado duas vezes com o mesmo conteúdo?

**Sim, risco alto, e a API não oferece proteção própria** (nenhum cabeçalho ou parâmetro de
idempotência foi observado; o mesmo já se verificou no financeiro, onde a duplicidade foi resolvida
do nosso lado com `advbox_push_log`). Portanto:

- `flow_run_tasks.idempotency_key` é **UNIQUE** e determinística:
  `run_id + ':' + step_key + ':' + tentativa_logica`.
- O motor **insere a linha em `flow_run_tasks` ANTES** de chamar o ADVBox. Se o `INSERT` violar a
  unique, outra execução já cuidou da etapa → aborta sem POST.
- Índice único parcial em `advbox_post_id` impede vincular a mesma tarefa a duas etapas.
