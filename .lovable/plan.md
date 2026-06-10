
## Diagnóstico: por que voltou

Auditando o fluxo Asaas → `asaas_charges` → `fin_lancamentos` → UI ("Recebidos" etc.) encontrei **4 brechas** que reintroduzem o placeholder mesmo depois das correções anteriores:

1. **Webhook (`asaas-webhook/index.ts:133`)** — grava `customer_name: payment.customerName ?? null` cru. Quando o Asaas manda `"—"`, `"-"`, `""`, espaços ou eco do `cus_…`, o valor entra como nome "válido" e a UI exibe.
2. **Sync (`asaas-sync-charges/index.ts:145-188`)** — `resolveCustomerName` valida apenas `!data.name.startsWith("cus_")`. Aceita `"—"`, `"-"`, `"null"` e cacheia em `asaas_customers`, contaminando todas as próximas cobranças do mesmo cliente.
3. **Resolver (`asaas-resolve-customers/index.ts:73-84`)** — o filtro de quem "ainda precisa resolver" só considera `null`/`""`/`cus_%`. Linhas com `"—"`/`"-"` no cache nunca entram na fila de reconciliação.
4. **UI** — algumas telas (`Financeiro.tsx` aba Clientes linha 209, dialog `CobrancasAsaas.tsx:927`, `Lancamentos.tsx:372`) ainda exibem `cliente_nome || "—"` sem usar `resolveCustomerName`, e a aba "Recebidos" agrupa pelo cliente cru — por isso o usuário vê o fallback voltar.

Resultado: basta 1 webhook novo com `customerName="—"` para o ciclo recomeçar. A correção tem que ser **idempotente + fail-closed em todas as camadas**.

---

## Plano (idempotente, zero quebra)

### 1) Banco — função única de saneamento + trigger no webhook (migration)

```sql
-- Helper imutável: retorna NULL se o valor for placeholder
CREATE OR REPLACE FUNCTION public.fin_clean_customer_name(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p IS NULL THEN NULL
    WHEN btrim(p) = '' THEN NULL
    WHEN btrim(p) IN ('—','-','–','—','null','NULL','Cliente não identificado') THEN NULL
    WHEN btrim(p) ~* '^cus_[0-9a-z]+$' THEN NULL
    WHEN btrim(p) ~* '^customer_[0-9a-z]+$' THEN NULL
    ELSE btrim(p)
  END;
$$;

-- Trigger BEFORE INS/UPD em asaas_charges normaliza customer_name
CREATE OR REPLACE FUNCTION public.trg_asaas_charges_clean_name()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.customer_name := public.fin_clean_customer_name(NEW.customer_name);
  -- Se ficou NULL e temos cache em asaas_customers, hidrata na hora
  IF NEW.customer_name IS NULL AND NEW.asaas_customer_id IS NOT NULL THEN
    SELECT public.fin_clean_customer_name(name) INTO NEW.customer_name
    FROM public.asaas_customers WHERE asaas_id = NEW.asaas_customer_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS asaas_charges_clean_name ON public.asaas_charges;
CREATE TRIGGER asaas_charges_clean_name
BEFORE INSERT OR UPDATE OF customer_name, asaas_customer_id
ON public.asaas_charges
FOR EACH ROW EXECUTE FUNCTION public.trg_asaas_charges_clean_name();

-- Mesma proteção em asaas_customers (cache)
CREATE OR REPLACE FUNCTION public.trg_asaas_customers_clean_name()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.name := public.fin_clean_customer_name(NEW.name);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS asaas_customers_clean_name ON public.asaas_customers;
CREATE TRIGGER asaas_customers_clean_name
BEFORE INSERT OR UPDATE OF name ON public.asaas_customers
FOR EACH ROW EXECUTE FUNCTION public.trg_asaas_customers_clean_name();

-- Backfill: zera placeholders existentes
UPDATE public.asaas_customers
   SET name = NULL
 WHERE public.fin_clean_customer_name(name) IS NULL AND name IS NOT NULL;

UPDATE public.asaas_charges
   SET customer_name = NULL
 WHERE public.fin_clean_customer_name(customer_name) IS NULL AND customer_name IS NOT NULL;

UPDATE public.fin_lancamentos
   SET cliente_nome = NULL
 WHERE public.fin_clean_customer_name(cliente_nome) IS NULL AND cliente_nome IS NOT NULL;

-- Propaga nomes bons do cache para charges/lançamentos vazios
UPDATE public.asaas_charges ac
   SET customer_name = cu.name
  FROM public.asaas_customers cu
 WHERE ac.asaas_customer_id = cu.asaas_id
   AND ac.customer_name IS NULL
   AND cu.name IS NOT NULL;

UPDATE public.fin_lancamentos fl
   SET cliente_nome = ac.customer_name
  FROM public.asaas_charges ac
 WHERE fl.asaas_charge_id = ac.asaas_id
   AND fl.cliente_nome IS NULL
   AND ac.customer_name IS NOT NULL;
```

### 2) Edge functions — sanitização no ponto de escrita

- **`asaas-webhook/index.ts`**: substituir `customer_name: payment.customerName ?? null` por uma função `cleanName(raw)` local (mesma regra do SQL); aplicar também antes de upsert.
- **`asaas-sync-charges/index.ts` (`resolveCustomerName`)**: trocar o teste `!name.startsWith("cus_")` por `isValidName(name)` (rejeita `—`, `-`, `null`, `cus_*`, `customer_*`, vazio, espaços).
- **`asaas-resolve-customers/index.ts`**: ampliar o filtro de "unresolved" e o `.or(...)` para incluir `—`, `-`, `–`, `null`, `customer_%`. Quando o Asaas devolver placeholder, **não** cachear o nome (apenas registrar `last_resolution_error`).

Deploy das 3 functions.

### 3) UI — fonte única de verdade

- Em **todas** as telas que exibem cliente vindo de cobrança/lançamento, usar `resolveCustomerName({ saved, asaasCustomerId, advboxCustomerId, asaasCustomerNames, advboxCustomerNames })` de `src/lib/customer-name.ts`.
- Aba "Recebidos" / agrupamento por cliente em `Financeiro.tsx` (linhas 196-223): agrupar pelo nome resolvido e ignorar registros sem cliente resolvido em "Visão por Cliente" (ou agregá-los num bucket único "Sem cliente identificado" só para visibilidade — não como nome real).
- Dialog em `CobrancasAsaas.tsx:927`: usar `displayName` já calculado.
- `Lancamentos.tsx:372`: trocar `l.cliente_nome || "—"` por `l.cliente_nome_resolved`.
- `FluxoCaixa.tsx`/`FinanceiroLegado.tsx`: aplicar a mesma resolução.

### 4) Validação automática (queries de aceite)

```sql
SELECT 'asaas_charges_placeholder', COUNT(*) FROM asaas_charges
 WHERE public.fin_clean_customer_name(customer_name) IS NULL AND customer_name IS NOT NULL
UNION ALL SELECT 'asaas_customers_placeholder', COUNT(*) FROM asaas_customers
 WHERE public.fin_clean_customer_name(name) IS NULL AND name IS NOT NULL
UNION ALL SELECT 'fin_lancamentos_placeholder', COUNT(*) FROM fin_lancamentos
 WHERE public.fin_clean_customer_name(cliente_nome) IS NULL AND cliente_nome IS NOT NULL
UNION ALL SELECT 'charges_sem_nome_com_cache', COUNT(*) FROM asaas_charges ac
 JOIN asaas_customers cu ON cu.asaas_id = ac.asaas_customer_id
 WHERE ac.customer_name IS NULL AND cu.name IS NOT NULL;
```
Esperado: **todos 0** após migration. Depois disparo `asaas-resolve-customers` (limit 100) para qualquer `cus_id` que ainda não tenha nome no Asaas.

### 5) Arquivos tocados

- `supabase/migrations/<novo>.sql` (helper + 2 triggers + backfill).
- `supabase/functions/asaas-webhook/index.ts` (sanitiza customer_name).
- `supabase/functions/asaas-sync-charges/index.ts` (`isValidName`).
- `supabase/functions/asaas-resolve-customers/index.ts` (filtros ampliados + não cacheia placeholder).
- `src/lib/customer-name.ts` (acrescentar `–`, `null`, espaço puro à `isPlaceholderName` — já cobre a maioria).
- `src/pages/financeiro/Financeiro.tsx`, `CobrancasAsaas.tsx`, `Lancamentos.tsx`, `FluxoCaixa.tsx`, `FinanceiroLegado.tsx` (usar `resolveCustomerName` em todos os pontos de display/agrupamento).

### 6) Garantias

- **Idempotente**: triggers usam `CREATE OR REPLACE` + `DROP TRIGGER IF EXISTS`; backfill é só `UPDATE … WHERE placeholder`.
- **Zero quebra**: triggers são `BEFORE` e só normalizam o próprio campo; `fin_lancamentos` continua via função existente `sync_asaas_charge_to_fin_lancamento` (já preparada para `NULLIF '—'`).
- **À prova de regressão**: qualquer caminho futuro que tentar gravar `"—"` em `asaas_charges.customer_name` ou `asaas_customers.name` será silenciosamente convertido em `NULL`, e a UI cai no fallback resolvido — nunca mais aparece o placeholder cru.

---

Confirma que aplico exatamente isso (migration + 3 deploys + ajustes de UI) que rodo a validação e te reporto os counts.
