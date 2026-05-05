
## O que muda

Você descobriu o endpoint `GET /api/v1/settings` que retorna **TODOS os IDs** que faltavam. Confirmei que funciona:

- **91 categorias** (com `id`, `category`, `type` CRÉDITO/DÉBITO)
- **5 contas bancárias** (incluindo ASAAS = `120239`)
- **10 centros de custo**
- **11 usuários**

Com isso, o sistema deixa de exigir mapeamento manual: a Intranet baixa essa tabela do ADVBox, casa por nome, e preenche todos os 78 IDs sozinha.

## Etapas

### 1. Nova edge function `advbox-sync-settings`
- Faz `GET /api/v1/settings`
- Para cada item dos 4 grupos:
  - **Categorias** → `advbox_categories_map` (match por nome normalizado)
  - **Centros de custo** → `advbox_cost_centers_map`
  - **Contas bancárias** → `advbox_bank_accounts_map` + atualiza `fin_contas.advbox_account_id`
  - **Usuários** → `advbox_users_map` (match por nome OU email com `profiles`)
- Se o nome existe na Intranet → preenche o `advbox_id`
- Se não existe → cria a linha já com nome+ID do ADVBox
- Retorna resumo: `{categorias: {atualizadas, criadas}, ...}`

### 2. Validação extra (campo novo)
Adicionar em `advbox_categories_map` a coluna `advbox_type` (CRÉDITO/DÉBITO) para que o `push-advbox-transaction` valide automaticamente se a categoria escolhida bate com `entry_type` (regra do ADVBox que retorna 422).

### 3. Botão "Sincronizar do ADVBox" no painel de Mapeamento
- Topo do `AdvboxMappingPanel.tsx` ganha botão azul **"Atualizar IDs do ADVBox"**
- Roda automaticamente uma vez por dia via cron (pg_cron)
- Toast mostra: "47 categorias atualizadas, 5 contas, 10 centros, 11 usuários"

### 4. Push tolerante (já preparado)
Mantém a melhoria já feita: `push-advbox-transaction` envia mesmo sem categoria/centro/usuário (omite campos), só bloqueia se faltar conta bancária. Combinado com a auto-sync, na prática **nada bloqueia mais**.

### 5. Validação de tipo no dialog
Em `EditarLancamentoDialog` e `NovoLancamentoDialog`:
- Filtrar categorias mostradas conforme tipo Receita (CRÉDITO) ou Despesa (DÉBITO)
- Evita erro 422 do ADVBox por categoria incompatível

### 6. Cron diário
`pg_cron` chama `advbox-sync-settings` todo dia 6h da manhã para pegar categorias/usuários novos criados no ADVBox.

## Arquivos

- **Criar:** `supabase/functions/advbox-sync-settings/index.ts`
- **Migration:** add `advbox_type` em `advbox_categories_map` + cron job
- **Editar:** `src/components/financeiro/AdvboxMappingPanel.tsx` (botão sync + indicador "última sync")
- **Editar:** `src/components/financeiro/NovoLancamentoDialog.tsx` (filtra cat por tipo)
- **Editar:** `src/components/financeiro/EditarLancamentoDialog.tsx` (idem)
- **Editar:** `supabase/functions/push-advbox-transaction/index.ts` (revalidar `entry_type` ↔ `category.type`)

## Resposta à sua pergunta sobre IDs

Sim, esses são exatamente os IDs necessários:

| Campo no payload | De onde vem | Como ficará |
|---|---|---|
| `users_id` | `/settings` → `users[].id` | Auto |
| `debit_account` | `/settings` → `financial.banks[].id` | Auto (ASAAS = 120239) |
| `categories_id` | `/settings` → `financial.categories[].id` | Auto |
| `cost_centers_id` | `/settings` → `financial.cost_centers[].id` | Auto |
| `lawsuits_id` | já temos no `processo_id` | Auto (quando numérico) |
| `customers_id` | opcional, podemos ignorar por ora | — |

## Resultado esperado
Depois de rodar `advbox-sync-settings` uma vez, **o caso "Leonardo" sobe sozinho** sem você preencher nenhum ID. Cliques de "Reenviar" passam a funcionar para todos os pendentes históricos também.

Aprove para eu implementar.
