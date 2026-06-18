## Painel ADVBOX — melhorias

Implementação em 3 fases sequenciais. Tudo isolado do financeiro antigo. Rota `/financeiro/painel-advbox` mantida.

---

### Fase 1 — Cache local dos cadastros ADVBOX

**Novas tabelas** (todas com RLS `authenticated`, sem `user_id` — são cadastros compartilhados do escritório, já é o padrão usado em `advbox_categories_map`/`advbox_users_map`):

- `advbox_accounts_cache` — id, advbox_id (unique), nome, tipo (`conta`/`cartao`/`asaas`), is_asaas (bool), dados_json, last_sync_at, created_at, updated_at
- `advbox_cost_centers_cache` — id, advbox_id (unique), nome, dados_json, last_sync_at, …
- `advbox_categories_cache` — id, advbox_id (unique), nome, tipo (`receita`/`despesa`/`ambos`), dados_json, last_sync_at, …
- `advbox_people_cache` — id, advbox_id (unique), nome, cpf_cnpj, email, telefone, dados_json, last_sync_at, …

Índices `trigram` em `nome` para busca rápida. Trigger `update_updated_at_column`. GRANT para `authenticated` e `service_role`.

**Edge function nova `advbox-sync-cadastros`** — recebe `{ kind: 'accounts'|'cost_centers'|'categories'|'people'|'all' }`, chama ADVBOX via `ADVBOX_API_TOKEN`, faz UPSERT por `advbox_id`, retorna contadores e `last_sync_at`.

**Hooks (`src/hooks/useAdvboxCache.ts`)**:
- `useAdvboxAccountsCache(search?)`, `useAdvboxCostCentersCache(search?)`, `useAdvboxCategoriesCache(tipo?, search?)`, `useAdvboxPeopleCache(search?)` — leem direto das tabelas locais (instantâneo, com `ilike`).
- `useAdvboxSyncCadastros()` — chama edge function, invalida queries.

---

### Fase 2 — Modal "Novo lançamento" reformulado

Reescrita de `NovoLancamentoAdvboxDialog.tsx`:

- Campos **Conta/cartão, Centro de custo, Categoria, Pessoa**: trocam Select por `Combobox` (cmdk) com busca em tempo real sobre o cache local; categoria refiltra ao mudar tipo (receita/despesa).
- Pessoa: ao selecionar preenche nome/CPF/CNPJ/email/telefone (do `dados_json`) em estado interno para uso pelo Asaas.
- Parcelamento: preview da lista de parcelas (nº, vencimento, valor).
- **Nova seção "Gerar cobrança"** — só aparece quando `tipo=receita` AND `conta.is_asaas=true` AND `!apenas_registro_interno`:
  - Radio: `Não gerar` | `Boleto` | `Cartão de crédito` | `Pix`
  - Se Parcelado + Boleto: checkbox "Gerar carnê".
- Botão Salvar:
  1. Validar
  2. POST `advbox-proxy` (`transactions`) → captura `advbox_transaction_id`
  3. INSERT em `fin_lancamentos` (origem `advbox`) com idempotência (`ON CONFLICT advbox_transaction_id`)
  4. Se cobrança escolhida → chama `asaas-create-charge` (estender para `billingType: BOLETO|CREDIT_CARD|PIX` e parcelas); salva `asaas_charge_id` no lançamento e em `fin_lancamentos` extras por parcela
  5. Invalidar React Query, toast, fechar modal.

**Edge function `asaas-create-charge`** — ajustar para aceitar `billingType` (`BOLETO`/`PIX`/`CREDIT_CARD`) e devolver `pixQrCode`/`pixCopiaECola` quando PIX (chamando `/payments/{id}/pixQrCode`).

---

### Fase 3 — Abas no Painel + aba Transações + Sincronização

Reestruturar `PainelAdvbox.tsx` com `<Tabs>`:

1. **Dashboard** — cards, gráfico, filtros e tabela atuais (sem mudança).
2. **Novo lançamento** — botão que abre o modal (atalho).
3. **Transações** — nova `TransacoesTab.tsx`:
   - Lê `fin_lancamentos` (origem local + advbox + asaas) com filtros: origem, status, período, busca por pessoa/descrição.
   - Colunas: vencimento, pagamento, competência, pessoa, descrição, categoria, centro custo, conta, origem (badge), valor, status, boleto (link), ações.
   - Botão "Sincronizar ADVBOX" → chama nova edge function `advbox-sync-transactions` que importa transações e faz UPSERT em `fin_lancamentos` por `advbox_transaction_id`.
4. **Sincronização** — `SincronizacaoTab.tsx` com 5 cards (Contas, Categorias, Centros de Custo, Pessoas, Transações). Cada card mostra `last_sync_at` (max da tabela) + contagem + botão "Sincronizar agora". Botão geral "Sincronizar cadastros" dispara as 4 primeiras em paralelo.

---

### Detalhes técnicos

- **RLS**: cadastros cache = SELECT/INSERT/UPDATE para `authenticated` (dados não sensíveis do escritório, mesmo padrão dos `*_map`). `fin_lancamentos` já tem RLS via `has_financial_access`.
- **Idempotência**: índice único parcial em `fin_lancamentos.advbox_transaction_id WHERE advbox_transaction_id IS NOT NULL` (já criado anteriormente). Reaproveitar.
- **React Query**: keys `['advbox-cache', kind, search]`, `staleTime` 5min, invalidação após sync.
- **Tema**: tokens semânticos (`bg-card`, `text-muted-foreground`, `text-destructive`, `bg-primary`), sem hex hard-coded, sem `text-white` fixo.
- **Backend-only**: tokens ADVBOX e Asaas continuam exclusivos das edge functions; nada exposto ao front.
- **Não tocar**: financeiro legado, rotas existentes, `client.ts`, `types.ts`, `config.toml`.

### Arquivos

Novos:
- `supabase/migrations/<timestamp>_advbox_cache.sql`
- `supabase/functions/advbox-sync-cadastros/index.ts`
- `supabase/functions/advbox-sync-transactions/index.ts`
- `src/hooks/useAdvboxCache.ts`
- `src/components/financeiro/painel/ComboboxCache.tsx` (combobox reutilizável)
- `src/components/financeiro/painel/TransacoesTab.tsx`
- `src/components/financeiro/painel/SincronizacaoTab.tsx`

Editados:
- `src/components/financeiro/painel/NovoLancamentoAdvboxDialog.tsx` (reescrita)
- `src/pages/financeiro/PainelAdvbox.tsx` (tabs)
- `supabase/functions/asaas-create-charge/index.ts` (suporte PIX/CREDIT_CARD + tipo billingType)
