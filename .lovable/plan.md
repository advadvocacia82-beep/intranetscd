## Contexto

Dois bugs reais a resolver no fluxo Intranet → ADVBox / Asaas:

**Bug 1 — Valor sai diferente do digitado (push pra ADVBox):**
No `NovoLancamentoDialog.tsx` o valor salvo em `fin_lancamentos.valor` é o `valorComJuros.total` (multa+juros já embutidos), e não o valor base que o usuário digitou. Quando o `push-advbox-transaction` envia, manda o valor inflado. O ADVBox passa a ter um valor diferente do que aparece pro usuário no momento do lançamento.

**Bug 2 — Falta multa/juros configuráveis no boleto Asaas:**
Hoje o popover "Gerar boleto/PIX" (`AsaasChargeActions.tsx`) só envia valor base. A edge function `asaas-create-charge` já aceita `interest_percent` e `fine_percent` mas a UI nunca preenche.

---

## O que vai mudar

### 1. Corrigir valor enviado pra ADVBox (`NovoLancamentoDialog.tsx`)

- O campo `valor` salvo em `fin_lancamentos.valor` passa a ser sempre o **valor base digitado** (sem multa/juros).
- Os campos `valor_juros` / `valor_multa` (se existirem na tabela; senão criar) guardam os adicionais separados.
- O cálculo `valorComJuros` continua existindo apenas pra exibir o "Total a cobrar" no card resumo e pra usar no `installment_value` da cobrança Asaas — não polui mais o lançamento.
- Resultado: ao sincronizar pra ADVBox, `amount` = valor digitado puro.

### 2. Multa e juros no popover "Gerar boleto/PIX" (`AsaasChargeActions.tsx`)

Adicionar dois campos opcionais no popover, abaixo de "Forma de pagamento":

- **Multa (%)** — input numérico, placeholder "2,00", padrão vazio
- **Juros ao mês (%)** — input numérico, placeholder "1,00", padrão vazio
- Texto auxiliar pequeno: "Aplicados pelo Asaas após o vencimento."

Esses valores são repassados ao hook `useGerarCobrancaParaLancamento` → edge function `asaas-create-charge` via os campos já existentes `interest_percent` e `fine_percent`. Nenhuma alteração na edge function.

### 3. Atualizar hook `useAsaasCharge.ts`

Estender `GerarCobrancaInput` com `multa_percent?: number` e `juros_percent?: number` e mapear pros campos `fine_percent` / `interest_percent` no `invoke`.

### 4. Validações

- Multa e juros aceitam vírgula ou ponto, convertem pra Number, ignorados se vazio/0/inválido.
- Bloquear push pra ADVBox se `valor <= 0` (já existe no NovoLancamentoDialog, manter).

---

## Fora de escopo (NÃO fazer)

- Não criar tela "Configurações Asaas" em `/financeiro/cobrancas-asaas` (descartado pela resposta do usuário — ele preferiu campos no popover).
- Não tocar no cálculo de multa por dia de atraso do pseudocódigo: o Asaas calcula isso server-side a partir dos %.
- Não mexer na edge function `asaas-create-charge` (já aceita os campos).
- Não mexer no `EditarLancamentoDialog` (não tem cálculo de multa/juros lá).

---

## Detalhes técnicos

**Arquivos editados:**
- `src/components/financeiro/NovoLancamentoDialog.tsx` — desacoplar `valorComJuros` do payload do `fin_lancamentos`; manter cálculo só pra Asaas e display.
- `src/components/financeiro/AsaasChargeActions.tsx` — 2 inputs novos (multa%, juros%) no popover; passar pro hook.
- `src/hooks/useAsaasCharge.ts` — adicionar `multa_percent` e `juros_percent` na interface e no `body` do invoke.

**Sem migration de banco** — colunas já existentes (`valor`, `valor_juros` se aplicável) são suficientes. Se `valor_juros` não existe e for necessário pra exibir total no resumo, manter cálculo só client-side (não persistir).

**Validação do fix do Bug 1:** após salvar um lançamento com 99,97 e juros desligados, conferir no console do `push-advbox-transaction` que `payload.amount === 99.97`.