# Sincronização Intranet → ADVBox (Controle Interno)

## Objetivo

Toda receita ou despesa lançada no Intranet deve ser **replicada automaticamente no ADVBox para controle interno**, mantendo a geração de boletos/carnês/PIX **exclusivamente no Intranet via Asaas** (Asaas foi desconectado do ADVBox).

## Diagnóstico técnico (já validado)

Testei a API do ADVBox diretamente:

- ✅ `POST /api/v1/transactions` **funciona** (não está restrito a leitura)
- ⚠️ Exige campos como **IDs numéricos**, não nomes:
  - `users_id` (responsável)
  - `categories_id` (categoria)
  - `cost_centers_id` (centro de custo)
  - `debit_account` (conta bancária)
- ❌ Endpoints públicos para listar categorias/centros/usuários **não existem** na API v1 (`/categories`, `/cost-centers`, `/users` retornam 401)
- ❌ Enviar por **nome** não funciona — ADVBox ignora e exige os `*_id`

**Implicação:** precisamos manter no Intranet uma tabela de mapeamento `nome → id_advbox` para cada um desses 4 catálogos. Esses IDs serão coletados pelo próprio admin via tela de configuração (digitando o ID que aparece na URL do ADVBox ao editar o item) ou descobertos por engenharia reversa nos próximos lotes de sync já existentes.

## Escopo

### 1. Tabelas de mapeamento (catálogos ADVBox)

Criar 4 tabelas para guardar a correspondência nome → ID interno do ADVBox:

- `advbox_categories_map` (nome, advbox_id, tipo: receita/despesa)
- `advbox_cost_centers_map` (nome, advbox_id)
- `advbox_users_map` (nome, advbox_id, user_id local opcional)
- `advbox_bank_accounts_map` (nome, advbox_id, fin_conta_id local)

Inicialmente, popular com os nomes únicos já presentes em `advbox_lawsuits`/`advbox_transactions` raw (que vêm da sync atual). O `advbox_id` fica `NULL` até o admin preencher.

### 2. Tela de configuração de mapeamento

Em **Financeiro → Sync ADVBox** (página já existente `SyncAdvbox.tsx`), adicionar uma aba "Mapeamento ADVBox" listando os 4 catálogos. Cada linha mostra o nome e um campo input para o admin colar o ID numérico do ADVBox.

Como descobrir o ID: o admin abre o item no ADVBox web e copia o número da URL (ex: `/categories/edit/123`).

### 3. Edge Function `push-advbox-transaction`

Nova função que recebe um `lancamento_id` (ou objeto completo) e faz `POST` para `https://app.advbox.com.br/api/v1/transactions` com:

```json
{
  "name": "<cliente_nome>",
  "amount": <valor>,
  "date_due": "<data_vencimento>",
  "date_payment": "<data_pagamento ou null>",
  "entry_type": "income|expense",
  "description": "<descricao>",
  "users_id": <lookup>,
  "categories_id": <lookup>,
  "cost_centers_id": <lookup>,
  "debit_account": <lookup>,
  "lawsuit_id": <opcional>
}
```

Tratamento:
- Se algum mapeamento estiver faltando → marca o lançamento como `pendente_sync_advbox = true` com `sync_error = "categoria/centro/usuario X não mapeado"` e não bloqueia o usuário
- Em sucesso, salva o ID retornado em `fin_lancamentos.advbox_transaction_id` e marca `origem = "intranet+advbox"`
- Em parcelamento (carnê N parcelas), faz N POSTs (1 por parcela) — replica fielmente
- Inclui User-Agent (sem ele ADVBox bloqueia com 403 Cloudflare)

### 4. Integração no fluxo de criação

No `NovoLancamentoDialog.tsx`, após inserir os registros em `fin_lancamentos`, chamar a nova função de forma assíncrona (não bloqueia o toast de sucesso). Vale para:
- Receitas (com ou sem Asaas)
- Despesas
- Cada parcela individual de carnê

A geração do boleto/carnê/PIX continua **só no Asaas pelo Intranet** — o POST para ADVBox NÃO inclui dados de boleto, é puro registro contábil.

### 5. Job de retry

Cron diário que busca `fin_lancamentos` com `pendente_sync_advbox = true` e tenta reenviar (útil quando admin completa o mapeamento depois).

### 6. Indicador visual

Na lista de lançamentos, adicionar badge:
- 🟢 "Sincronizado ADVBox" (tem `advbox_transaction_id`)
- 🟡 "Pendente sync" (`pendente_sync_advbox = true`)
- ⚪ "Apenas Intranet" (sem flag)

## Detalhes técnicos

**Arquivos novos:**
- `supabase/functions/push-advbox-transaction/index.ts`
- `src/components/financeiro/AdvboxMappingPanel.tsx` (UI dos 4 catálogos)
- `src/hooks/useAdvboxMappings.ts`

**Arquivos editados:**
- `src/components/financeiro/NovoLancamentoDialog.tsx` (chamar push após insert)
- `src/pages/financeiro/SyncAdvbox.tsx` (nova aba de mapeamento)
- `src/pages/financeiro/Lancamentos.tsx` (badges de status)

**Migrações SQL:**
- 4 tabelas de mapeamento + RLS (admin/financeiro_manager only)
- Coluna `pendente_sync_advbox boolean default false` em `fin_lancamentos`
- Coluna `sync_error text` em `fin_lancamentos`
- Cron pg_cron para retry diário (08:00 SP)

**Headers obrigatórios no POST ADVBox** (descobertos no teste):
```
Authorization: Bearer ADVBOX_API_TOKEN
User-Agent: Mozilla/5.0
Accept: application/json
Content-Type: application/json
```

## Limitação importante a comunicar

A **primeira vez** que você lançar uma categoria/centro/conta/responsável novo, ele aparecerá como "pendente". Você abre **Sync ADVBox → Mapeamento**, cola o ID numérico do item correspondente no ADVBox, e o retry automático sincroniza. A partir daí, novos lançamentos com o mesmo nome vão direto.

Se quiser evitar essa fricção inicial, posso pré-popular os mapeamentos lendo os nomes únicos já existentes em `advbox_transactions` (você só preenche os IDs uma vez para cada item).

## Próximo passo

Aprovando este plano, eu:
1. Crio as migrações e edge function
2. Construo a UI de mapeamento
3. Plugo no fluxo do NovoLancamentoDialog
4. Faço um lançamento de teste com Leonardo Ribeiro Araújo para validar a sync
