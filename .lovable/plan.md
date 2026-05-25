
# Plano — Reduzir chamadas ao Asaas e eliminar erros 429

Cobre todos os 10 itens do briefing. Já existe base: tabela `asaas_charges` (cache de cobranças), edge function `asaas-installment-booklet` com cache de PDF em Storage (TTL 24h, fallback stale em 429) e `asaas-sync-charges`. Vou estender o que já existe em vez de duplicar.

## 1. Cache de cobrança no banco (itens 1, 8)

Acrescentar em `asaas_charges`:
- `last_sync_at timestamptz`
- `last_synced_status text`
- `pdf_storage_path text` (caminho no bucket `asaas-booklets` quando já gerado)
- `payment_date date` (data efetiva de pagamento)

Atualizar `asaas-create-charge` e `asaas-sync-charges` para preencher esses campos. Hook `useAsaasCharge` lê só do banco; nunca chama Asaas direto.

Regra de "fresco":
- `last_sync_at < 15 min` → usa banco, não consulta Asaas
- Status final (`RECEIVED`, `CONFIRMED`, `REFUNDED`, `CANCELED`) → nunca re-sincroniza

## 2. Reúso do PDF do carnê/boleto (itens 2, 7)

Já feito para carnê (bucket `asaas-booklets`, chave = installmentId). Estender para boleto avulso:
- Nova função `asaas-bank-slip-pdf` com mesma estratégia (cache em Storage, TTL 24h, fallback stale em 429), chave = `paymentId`.
- `AsaasChargeActions` "Imprimir" chama essa função em vez de abrir `bankSlipUrl` direto.

## 3. Sincronização controlada (itens 3, 7)

Refatorar `asaas-sync-charges`:
- Parâmetros: `period_start`, `period_end` (default = mês atual), `only_open=true`.
- Antes de chamar Asaas: `SELECT asaas_id FROM asaas_charges WHERE status IN ('PENDING','OVERDUE','AWAITING_PAYMENT') AND due_date BETWEEN ...`.
- Para cada uma, GET `/payments/{id}` com fila/backoff.
- Não percorre cobranças já pagas/canceladas.
- Frontend: remover qualquer `useEffect` que sincronize ao abrir tela. Sync só por clique em "Atualizar status Asaas".

## 4. Fila + 5. Backoff (itens 4, 5, 9)

Helper `supabase/functions/_shared/asaas-client.ts`:
- Função `asaasFetch(path, init)` com:
  - Mutex global por execução (concorrência = 1).
  - `await sleep(1500)` entre chamadas.
  - Em `429`: backoff 5s → 15s → 30s, máx 3 tentativas; depois lança `AsaasRateLimitError`.
  - Em erro: retorna detalhe estruturado.
- Todas as edges Asaas (`asaas-create-charge`, `asaas-sync-charges`, `asaas-installment-booklet`, `asaas-bank-slip-pdf`) passam por esse helper.
- Frontend: `getEdgeFunctionErrorMessage` reconhece `AsaasRateLimitError` e mostra: *"Limite temporário da API Asaas atingido. Estamos exibindo os últimos dados salvos. Tente atualizar novamente em alguns minutos."*

## 6. Webhook Asaas (item 6)

Já existe secret `ASAAS_WEBHOOK_TOKEN`. Criar/garantir função `asaas-webhook` (`verify_jwt = false` em `supabase/config.toml`):
- Valida header `asaas-access-token` contra `ASAAS_WEBHOOK_TOKEN`.
- Eventos tratados: `PAYMENT_CREATED`, `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, `PAYMENT_REFUNDED`.
- Faz `upsert` em `asaas_charges` (status, payment_date, invoice_url, etc.) + atualiza `fin_lancamentos.status` correspondente quando aplicável.
- URL pra colar no painel Asaas: `https://<project>.functions.supabase.co/asaas-webhook?token=...` — exibo no fim com `<presentation-link>`.

## 7. UI: tela /financeiro/lancamentos (itens 7, 9)

- `AsaasChargeActions`:
  - "Imprimir boleto" → `asaas-bank-slip-pdf` (cache).
  - "Imprimir carnê" → `asaas-installment-booklet` (já cacheado).
  - "Atualizar status" → invoca `asaas-sync-charges` só do registro clicado (single id) ou do período visível.
- Remover qualquer refetch automático que chame Asaas; React Query só lê do banco.
- Toast `429` traduzido (item 9).

## Estrutura técnica

```text
supabase/
  functions/
    _shared/
      asaas-client.ts        (fila + backoff + erro tipado)
    asaas-create-charge/     (usa asaas-client, grava cache)
    asaas-sync-charges/      (only_open, periodo, idempotente)
    asaas-installment-booklet/  (já feito)
    asaas-bank-slip-pdf/     (NOVO — mesmo padrão de cache)
    asaas-webhook/           (NOVO — atualização passiva)
src/
  hooks/useAsaasCharge.ts    (só lê do banco)
  components/financeiro/
    AsaasChargeActions.tsx   (botões usam PDFs cacheados)
  lib/asaas-pdf.ts           (já feito; adiciona helper para bank slip)
```

## Migrations necessárias

1. `ALTER TABLE asaas_charges ADD COLUMN last_sync_at, last_synced_status, pdf_storage_path, payment_date`.
2. Bucket `asaas-booklets` (já existe) — apenas garantir.

## Itens fora deste plano

- Sem alterações de RLS além do necessário em `asaas_charges`.
- Não toco em `fin_lancamentos` além de atualizar `status` no webhook.
- Não implemento rate limiting de entrada nas edges (política do projeto).

## Entregáveis

- 2 novas edge functions (`asaas-bank-slip-pdf`, `asaas-webhook`) + 1 shared (`asaas-client`).
- Refatoração das 2 edges existentes para usar o shared.
- 1 migration de schema.
- UI ajustada para não disparar sincronização automática.
- URL do webhook + instruções de configuração no painel Asaas no fim da implementação.
