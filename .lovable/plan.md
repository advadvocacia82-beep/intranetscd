## Módulo Asaas — Gestão Financeira Completa

Vou replicar o módulo Asaas do projeto de referência ("Remix of Intranet Egg Nunes (83)"), adaptado à arquitetura desta intranet (sidebar com `system_modules`, RLS, padrão fintech rounded-2xl).

---

### 1. Backend — Supabase

**Secret necessário:**
- `ASAAS_API_KEY` — você disse que já tem; vou solicitar via `add_secret` no início da execução.

**Edge Functions (3):**

1. **`asaas-integration`** — proxy autenticado para a API REST `https://api.asaas.com/v3` com as ações:
   - `get_balance` → saldo disponível (`/finance/balance`)
   - `get_statistics` → contagem de pendentes / recebidos / vencidos
   - `list_customers`, `get_customer`, `create_customer`, `update_customer`
   - `list_payments`, `get_payment`, `create_payment`, `delete_payment`
   - `get_payment_boleto` (linha digitável), `get_payment_pix` (QR Code)
   - `create_payment_link` → link de pagamento por cartão (`/paymentLinks`)
   - `get_installment`, `get_installment_payments`, `get_installment_book` (carnê)
   - `list_webhooks`, `create_webhook`
   - `import_advbox_customer` → busca cliente do ADVBox por CPF/CNPJ e cria no Asaas
   - Suporte a `installmentCount`/`installmentValue` (parcelamento), `discount`, `fine` (multa), `interest` (juros).

2. **`asaas-webhook`** — recebe eventos do Asaas (PAYMENT_CREATED, PAYMENT_RECEIVED, PAYMENT_OVERDUE, PAYMENT_DELETED, INVOICE_*, TRANSFER_*) e grava em tabelas locais para histórico/cache. Sem `verify_jwt` (webhook público).

3. **`asaas-boleto-reminders`** — cron diário que lê boletos pendentes/vencidos e dispara mensagem via Z-API ao cliente. Agendado via `pg_cron` (9h).

**Tabelas novas (migration):**
- `asaas_customers_cache` (id, asaas_id, name, cpf_cnpj, email, phone, advbox_client_id, created_at)
- `asaas_payments_cache` (id, asaas_id, customer_id, value, net_value, billing_type, status, due_date, payment_date, invoice_url, bank_slip_url, installment_id, created_at, updated_at)
- `asaas_invoices` (notas fiscais recebidas via webhook)
- `asaas_webhook_events` (audit log de eventos recebidos)
- `asaas_api_key_alerts` (alertas de chave inválida/expirada)

Todas com RLS: leitura para usuários com `has_financial_access`, escrita apenas pelo service role (edge functions).

---

### 2. Frontend

**Nova rota top-level no sidebar:** `/asaas` — ícone `Wallet`, `moduleKey: "asaas"` (registrável no painel admin de módulos).

**Página `src/pages/Asaas.tsx`** — 5 cards de KPI no topo (Saldo, Pendentes, Recebidas, Vencidas, Alertas API) + 5 abas:

```
┌────────────────────────────────────────────────────────────┐
│ Asaas — Gestão de cobranças                  [Atualizar] [+ Nova] │
├────────────────────────────────────────────────────────────┤
│ [Saldo R$ X] [Pend Y] [Receb Z] [Vencidas W] [Alertas N] │
├────────────────────────────────────────────────────────────┤
│ [Cobranças] [Clientes] [Notas] [Transferências] [Config] │
└────────────────────────────────────────────────────────────┘
```

**Componentes (`src/components/asaas/`):**
- `AsaasDashboard.tsx` — listagem de cobranças com filtros (status, cliente, período), ações por linha: ver boleto, copiar PIX, copiar linha digitável, excluir.
- `AsaasClientes.tsx` — lista de clientes Asaas + busca + botão **"Importar do ADVBox"** (chama `useColaboradoresAdvbox`/clientes ADVBox e cria via `import_advbox_customer`).
- `AsaasNovaCobranca.tsx` — modal com:
  - Seletor de cliente (Asaas ou importar do ADVBox por CPF)
  - Tipo: Boleto / PIX / Cartão / Link de Pagamento
  - Valor + vencimento + descrição
  - Toggle **Parcelado** (quantidade + valor da parcela)
  - Seções colapsáveis: **Multa** (% após vencimento), **Juros** (% ao mês), **Desconto** (valor + dias antes do vencimento)
- `AsaasInvoices.tsx` — notas fiscais (do cache via webhook).
- `AsaasTransfers.tsx` — extrato de transferências.
- `AsaasWebhookConfig.tsx` — exibe a URL do webhook para colar no painel Asaas + botão de teste.
- `AsaasApiKeyAlerts.tsx` — painel de alertas de chave API.

**Hook `src/hooks/useAsaas.ts`** — wrappers React Query para cada `action` (com gating via `enabled` quando faltar `ASAAS_API_KEY`).

---

### 3. URL do Webhook (resposta direta à sua pergunta)

Após o deploy, a URL para colar no painel do Asaas (Configurações → Integrações → Webhooks) será:

```
https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/asaas-webhook
```

Eventos a marcar no Asaas: `PAYMENT_CREATED`, `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, `PAYMENT_REFUNDED`, `INVOICE_CREATED`, `INVOICE_UPDATED`, `TRANSFER_CREATED`, `TRANSFER_DONE`. A tela de Configurações dentro do módulo vai mostrar essa URL com botão "Copiar" para facilitar.

---

### 4. Detalhes técnicos

- API base: `https://api.asaas.com/v3` (produção). Header de auth: `access_token: <ASAAS_API_KEY>`.
- Para sandbox, basta o usuário trocar a chave por uma de sandbox; sem mudança de código (Asaas usa a mesma URL).
- Parcelamento: enviar `installmentCount` + `installmentValue` em vez de `value`.
- Link de pagamento por cartão: endpoint `/paymentLinks` com `chargeType: "DETACHED"` e `billingType: "CREDIT_CARD"`.
- Multa/juros: payload aninhado `{fine: {value, type: "PERCENTAGE"}, interest: {value, type: "PERCENTAGE"}}`.
- Importação ADVBox → Asaas: lê CPF/CNPJ do `advbox_customers_cache` e mapeia campos (`name`, `cpfCnpj`, `email`, `mobilePhone`, endereço).
- Memória atualizada: vou registrar `mem://features/financeiro/asaas-integration` descrevendo o módulo.

---

### Arquivos a criar/editar

**Criar:**
- `supabase/functions/asaas-integration/index.ts`
- `supabase/functions/asaas-webhook/index.ts`
- `supabase/functions/asaas-boleto-reminders/index.ts`
- `supabase/migrations/<timestamp>_asaas_module.sql`
- `src/pages/Asaas.tsx`
- `src/hooks/useAsaas.ts`
- `src/components/asaas/AsaasDashboard.tsx`
- `src/components/asaas/AsaasClientes.tsx`
- `src/components/asaas/AsaasNovaCobranca.tsx`
- `src/components/asaas/AsaasInvoices.tsx`
- `src/components/asaas/AsaasTransfers.tsx`
- `src/components/asaas/AsaasWebhookConfig.tsx`
- `src/components/asaas/AsaasApiKeyAlerts.tsx`

**Editar:**
- `src/App.tsx` — registrar rota `/asaas`
- `src/components/layout/AppSidebar.tsx` — item top-level "Asaas" (ícone `Wallet`)
- `mem://index.md` + nova memória do módulo

---

### Fluxo de execução após aprovação

1. Solicitar `ASAAS_API_KEY` via `add_secret` (aguardar você colar).
2. Criar migration das tabelas + RLS.
3. Criar as 3 edge functions (deploy automático).
4. Criar hook + páginas + componentes.
5. Registrar rota e item no sidebar.
6. Configurar `pg_cron` para `asaas-boleto-reminders` (diário 9h).
7. Entregar a URL do webhook para você colar no painel Asaas.