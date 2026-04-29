
# Integração Financeira ADVBox — espelhar projeto de referência

## Diagnóstico atual

Hoje, neste projeto:
- Existe apenas o `advbox-proxy` (proxy genérico) e o hook `useAdvbox.ts` que busca transações **ao vivo** da API ADVBox a cada acesso. Nada é persistido.
- A página `Financeiro.tsx` mostra dados brutos da API (paginação travada em ~3000 registros), e os submenus (Contas a Pagar/Receber, Fluxo de Caixa, Custas, Faturamento etc.) **não consomem** os dados do ADVBox — funcionam de forma isolada com tabelas próprias.
- Não há classificação Receita/Despesa baseada em categoria, não há detecção de transferências internas, não há vínculo com contas bancárias e não há histórico de sincronização.
- O menu lateral **não tem grupo "ADVBox"**: as páginas `/advbox/*` existem como rotas soltas. O grupo onde tudo precisa ser consolidado é o **Financeiro**.

No projeto de referência (Remix of Remix of Intranet Egg Nunes), a integração é feita por:
- `sync-advbox-financial` (edge function) — busca todas as transações em lotes, classifica receita/despesa pela categoria, ignora transferências internas, gera ID composto único quando o ADVBox não retorna `id`, vincula a contas bancárias por `advbox_account_id`/nome normalizado, e persiste em duas tabelas: `fin_lancamentos` (oficial) + `advbox_financial_sync` (cache/backup).
- Componente `AdvboxFinancialSync.tsx` para disparar sync manual com escolha de período.
- Toda a tela Financeiro (`Financeiro.tsx`) lê de `fin_lancamentos`, com Dashboard Executivo, Lançamentos, Fluxo de Caixa, Recorrências, Análise por Cliente/Setor, Conciliação etc.

## Objetivo

1. Replicar a sincronização ADVBox→banco local neste projeto.
2. Fazer todas as telas financeiras passarem a consumir essa base unificada.
3. Consolidar tudo no submenu **Financeiro** do sidebar (sem criar grupo separado para ADVBox), conforme pedido.

## Plano de execução

### 1. Banco de dados (migration)

Criar/ajustar tabelas:
- `fin_lancamentos` — fonte única de receitas/despesas (id, tipo `receita|despesa`, valor, data_vencimento, data_pagamento, status `pago|pendente|atrasado|cancelado`, categoria, cliente_nome, processo_id, conta_origem_id, advbox_transaction_id UNIQUE, descricao, origem `manual|advbox|asaas`, created_by, timestamps).
- `fin_contas` — contas bancárias do escritório (id, nome, advbox_account_id, saldo_inicial, ativo).
- `fin_categorias` — categorias com tipo (`receita|despesa`).
- `advbox_financial_sync` — cache do payload bruto ADVBox (advbox_transaction_id UNIQUE, advbox_data jsonb, lancamento_id FK, last_updated, _ignored, _reason).
- `advbox_sync_status` — controle de execução do sync (status, last_offset, totais, periodo, last_run_at, error_message).
- Função RPC `fin_normalize_bank_name(p_name text)` para casamento de nomes.
- RLS: leitura para usuários com `has_financial_access`, escrita restrita a `manager`/`admin` + service_role para a edge function.

### 2. Edge function `sync-advbox-financial`

Portar o arquivo `supabase/functions/sync-advbox-financial/index.ts` do projeto de referência (~1020 linhas), adaptando para usar o `ADVBOX_API_TOKEN` já cadastrado nos secrets. Recursos:
- Busca paginada de `/transactions` em lotes de 500.
- Geração de ID composto quando ADVBox não envia `id` real.
- Detecção de transferências internas (não vira lançamento).
- Classificação receita/despesa por padrões de nome de categoria (honorários, custas, salários, etc.).
- Resolução de conta bancária por `advbox_account_id` ou nome normalizado.
- Idempotência: upsert por `advbox_transaction_id`, atualiza somente quando status/data/valor mudam.
- Continuação automática (resume) caso a função aproxime do timeout de 50s.
- Retorna `{ created, updated, skipped, hasMore, lastOffset }` para o front continuar.

### 3. Cron job de sincronização automática

Agendar `sync-advbox-financial` via `pg_cron` rodando 1× por hora (e diariamente full-resync dos últimos 60 dias durante a madrugada), seguindo o padrão de inserção SQL com `net.http_post` e `apikey` anon.

### 4. Hook `useFinanceiroLocal`

Novo hook React Query lendo `fin_lancamentos` (com filtros de período, tipo, status, cliente, conta) — substitui `useAdvboxAllTransactions` em todas as telas financeiras. Mantém `useAdvboxAllTransactions` apenas como fallback quando o sync ainda nunca rodou.

### 5. Componente `AdvboxFinancialSync`

Portar `src/components/financeiro/AdvboxFinancialSync.tsx` adaptado:
- Botão "Sincronizar agora" com escolha de período (1, 6, 12, 24, 60 meses).
- Mostra progresso (offset atual, criados/atualizados/ignorados).
- Mostra data da última sincronização e status.
- Botão "Reiniciar sincronização" (limpa `advbox_financial_sync`).

### 6. Reescrita da página `src/pages/financeiro/Financeiro.tsx`

Trocar a fonte de dados (de API ao vivo → `fin_lancamentos`), manter o visual atual de KPIs/gráficos/cobrança, mas:
- Receitas/Despesas agora vêm da classificação correta por categoria (não mais `entry_type`).
- Adicionar card "Transferências internas ignoradas".
- Adicionar bloco com status do último sync ADVBox + botão para abrir aba de sync.

### 7. Atualizar telas dependentes para ler do banco local

- `ContasPagar.tsx` → `fin_lancamentos` tipo `despesa` status ≠ `pago`.
- `ContasReceber.tsx` → `fin_lancamentos` tipo `receita` status ≠ `pago`.
- `FluxoCaixa.tsx` → série temporal de `fin_lancamentos` com `data_pagamento`.
- `RelatoriosFinanceiros.tsx` → idem.
- `CustasDespesas.tsx` → categorias custas/taxas vindas do sync.
- `LancamentoDespesas.tsx` → continua manual, mas grava em `fin_lancamentos` com `origem='manual'`.

### 8. Atualizar sidebar (consolidação no menu Financeiro)

Em `src/components/layout/AppSidebar.tsx`, **dentro do grupo "Financeiro" já existente**, adicionar (sem criar grupo ADVBox separado, conforme solicitado):

```text
Financeiro
 ├ Visão Geral (já existe)
 ├ Sincronizar ADVBox          ← NOVO  /financeiro/sync-advbox
 ├ Lançamentos ADVBox          ← NOVO  /financeiro/lancamentos
 ├ Clientes ADVBox             ← NOVO  /advbox/clientes
 ├ Transações ADVBox           ← NOVO  /advbox/transacoes
 ├ Contas a Pagar (já existe — agora alimentado pelo ADVBox)
 ├ Contas a Receber (idem)
 ├ Fluxo de Caixa (idem)
 ├ ... demais entradas atuais
```

As páginas `/advbox/clientes` e `/advbox/transacoes` continuam existindo, só passam a ser acessíveis pelo submenu Financeiro. Nenhum item é removido.

### 9. Roteamento

Adicionar em `src/App.tsx`:
- `/financeiro/sync-advbox` → componente `AdvboxFinancialSync` (envolvido em `FinancialProtectedRoute`).
- `/financeiro/lancamentos` → nova página de listagem/edição de `fin_lancamentos`.

### 10. Permissões

Tudo dentro de `FinancialProtectedRoute`. Apenas `financial_role IN ('manager','operator')` e `admin` podem disparar sync; `viewer` apenas lê.

## Detalhes técnicos

- Edge function deploy: automático (sem editar `supabase/config.toml`).
- Secrets necessários: `ADVBOX_API_TOKEN` (já existe), `SUPABASE_SERVICE_ROLE_KEY` (já existe).
- Timeouts: a edge function devolve `hasMore=true` e `lastOffset` quando ultrapassa 50s; o front (ou o cron) reinvoca para continuar do offset.
- Migração não destrutiva: `fin_lancamentos` será criada vazia. Lançamentos manuais existentes em `lancamentos_despesa`/`contas_pagar`/`contas_receber` continuam funcionando; em uma 2ª iteração podemos migrá-los para `fin_lancamentos` se desejado.
- Memória: respeita `Mês Atual` como filtro padrão e cores Verde/Amarelo de status já existentes na intranet.

## Resultado esperado

Após o sync inicial:
- Toda receita/despesa que existir no ADVBox aparece em **Financeiro › Visão Geral**, **Contas a Pagar/Receber**, **Fluxo de Caixa** e **Relatórios Financeiros**.
- Status (pago/pendente/atrasado), valor e data de pagamento sempre refletindo o ADVBox em até 1 hora.
- Submenu Financeiro centraliza tudo, sem criar um grupo ADVBox separado.
