## Causa raiz

O usuário clica em **"Gerar no Asaas"** e recebe `Failed to send a request to the Edge Function`. Os logs do `asaas-create-charge` mostram o erro real:

```
TypeError: supabase.auth.getClaims is not a function
  at file:///.../asaas-create-charge/index.ts:75:61
```

O método `auth.getClaims()` foi adicionado no `@supabase/supabase-js@2.46+`. O arquivo `asaas-create-charge/index.ts` importa explicitamente a versão antiga `@2.45.0` e tenta usar `getClaims()` → crash 500 → o cliente nem decodifica o erro e mostra "Failed to send".

Nada chega no Asaas, nada é gravado em `asaas_charges`, nenhum boleto/PIX é gerado.

Adicionalmente, essa validação manual de JWT é **redundante** — o helper `requireApprovedUser(req)` já é chamado no topo do handler (linhas 47–52) e já retorna o `userId`. O bloco 53–71 é código morto que causou o bug.

## Correções

### 1. `supabase/functions/asaas-create-charge/index.ts`
- **Atualizar import** do supabase-js de `@2.45.0` → `@2` (mesma versão do helper, que tem `getClaims`).
- **Remover bloco redundante** de validação manual de JWT (linhas ~53–71).
- **Capturar `userId`** do retorno de `requireApprovedUser(req)` em vez do `getClaims` manual.
- Resultado: o handler fica enxuto e funciona sem 500.

### 2. `supabase/functions/asaas-webhook/index.ts` (pequeno hardening)
- Persistir também `pix_qr_code`, `pix_qr_image` e `bank_slip_barcode` no upsert quando o Asaas enviar (alguns eventos `PAYMENT_CREATED` trazem esses campos). Hoje o webhook só grava `invoice_url`/`bank_slip_url`, então mesmo com webhook funcionando o front ficava sem PIX para mostrar.
- Sem mudança de auth (já fail-closed).

### 3. Redeploy obrigatório
- `asaas-create-charge` (corrige o crash)
- `asaas-webhook` (persiste mais campos)

### 4. Smoke test após redeploy
- Chamar `asaas-create-charge` autenticado pelo browser session do usuário com payload mínimo (`customer_name`, `value`, `due_date`) e verificar:
  - HTTP 200 com `charge.asaas_id`
  - Linha criada em `asaas_charges` com `invoice_url` e/ou `bank_slip_url`/`pix_qr_image`
  - Logs sem `TypeError`

## Arquivos afetados

- `supabase/functions/asaas-create-charge/index.ts` (fix do bug)
- `supabase/functions/asaas-webhook/index.ts` (persistir PIX/barcode)

## O que NÃO vou mexer

- **Frontend** (`AsaasChargeActions`, `useAsaasCharge`, `Lancamentos.tsx`): está correto — o problema era 100% no backend.
- **Schema do banco**: colunas já existem.
- **`config.toml`**: `verify_jwt = true` em `asaas-create-charge` está correto.
- **Webhook URL no Asaas** (configuração externa): se o Rafael ainda não plugou a URL `…/functions/v1/asaas-webhook` com o header `asaas-access-token`, vou avisar — mas isso é configuração no painel Asaas, não código.

## Resultado esperado

Após o deploy, clicar em "Gerar boleto/PIX" → Asaas devolve cobrança → linha em `asaas_charges` populada → o dropdown da coluna **Cobrança** mostra "Imprimir boleto/carnê", "Abrir fatura online" e "Copiar código PIX" funcionando.
