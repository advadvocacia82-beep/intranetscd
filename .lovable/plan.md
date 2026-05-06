## Contexto

A integração Asaas **já está implementada** no projeto (não é uma feature nova):

- Edge function `asaas-create-charge` cria cliente, gera cobrança PIX/BOLETO/carnê e persiste em `asaas_charges` (com `invoice_url`, `bank_slip_url`, `pix_qr_code`, `pix_qr_image`).
- `NovoLancamentoDialog` já gera cobrança automaticamente quando o usuário marca "A receber" + conta Asaas + PIX/Boleto/Carnê, e vincula `asaas_charge_id` em `fin_lancamentos`.
- Webhook `asaas-webhook` atualiza status de pagamento.
- Edge function `asaas-list-charges` lista cobranças.

**O que falta** (e é o que o prompt do usuário pede): um botão visível na tabela de Lançamentos para **abrir/imprimir o boleto ou carnê** da cobrança vinculada, e um caminho para **gerar uma cobrança Asaas a partir de um lançamento já existente** (caso o usuário tenha esquecido de marcar na criação).

Não vou criar funções novas com `axios` nem usar `YOUR_API_KEY` no frontend — isso quebraria o padrão de segurança (chave no edge function via secret `ASAAS_API_KEY`, já configurado).

## Mudanças

### 1. Hook utilitário `useAsaasCharge` (novo, leve)
Arquivo: `src/hooks/useAsaasCharge.ts`

- `useAsaasCharge(asaasChargeId?: string)` — busca a linha de `asaas_charges` por `asaas_id` (retorna `invoice_url`, `bank_slip_url`, `pix_qr_image`, `status`).
- `useGerarCobrancaParaLancamento()` — mutation que recebe `lancamento_id` + `forma_pagamento`, chama `asaas-create-charge` com os dados do lançamento (valor, vencimento, descrição, cliente) e atualiza `fin_lancamentos.asaas_charge_id` + `origem='asaas'`.

### 2. Componente `AsaasChargeActions` (novo)
Arquivo: `src/components/financeiro/AsaasChargeActions.tsx`

Renderiza ações condicionais para uma linha de receita:

- Se `asaas_charge_id` existir: dropdown com **"Abrir boleto"** (`bank_slip_url`), **"Abrir fatura/PIX"** (`invoice_url`), **"Copiar código PIX"** (`pix_qr_code`). Cada ação só aparece se a URL/código existir. Abertura via `window.open(url, '_blank', 'noopener,noreferrer')`.
- Se NÃO existir cobrança vinculada e for `tipo='receita'`: botão **"Gerar boleto/PIX no Asaas"** que abre um popover pequeno (Forma: PIX | Boleto | Carnê) e chama `useGerarCobrancaParaLancamento`. Após sucesso, invalida `fin_lancamentos` e mostra os links.
- Para `tipo='despesa'`: nada (Asaas é fluxo de recebimento).

### 3. Integração em `Lancamentos.tsx`
- Adicionar nova coluna **"Cobrança"** (antes de "Ações") renderizando `<AsaasChargeActions row={r} />`.
- Sem mudanças em filtros, KPIs, ou outras colunas.
- Manter coluna de Sync ADVBox como está.

### 4. Sem mudanças de schema
Tudo o que precisamos já está em `asaas_charges` + `fin_lancamentos.asaas_charge_id`. Não há migration.

### 5. Sem mudanças em edge functions
`asaas-create-charge` já retorna o necessário. Apenas chamamos pelo cliente Supabase autenticado (já tem `requireApprovedUser`).

## Arquivos afetados

- **Novo:** `src/hooks/useAsaasCharge.ts`
- **Novo:** `src/components/financeiro/AsaasChargeActions.tsx`
- **Editado:** `src/pages/financeiro/Lancamentos.tsx` (1 coluna nova + import)

## UX final

Na tabela de `/financeiro/lancamentos`:

```text
... | Status | Sync | Cobrança                          | Ações
... | Pago   | OK   | [Abrir boleto] [PIX] [Copiar PIX] | edit/del
... | Pend   | —    | [+ Gerar boleto/PIX]              | edit/del
```

Receitas sem cobrança ganham o botão de geração; receitas com cobrança ganham o menu de impressão/abertura. Despesas não mostram nada na coluna.
