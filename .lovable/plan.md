

## Diagnóstico: Por que o saldo está inflado

Analisei a API, o hook `useAdvboxAllTransactions` e o cálculo dos KPIs. A deduplicação por ID já está implementada e funciona corretamente — não há registros duplicados no array.

**A causa real do saldo inflado é o método de cálculo:**

O código atual soma **TODAS** as 1.344 transações (pagas e não pagas) para calcular o "Saldo Total":
- `totalReceitas` = soma de TODOS os lançamentos `income` (pagos + pendentes + futuros)
- `totalDespesas` = soma de TODOS os lançamentos que não são `income` (pagos + pendentes + futuros)

O ADVBOX calcula o saldo considerando apenas **transações efetivamente pagas** (onde `date_payment` existe). Parcelas futuras e pendentes não entram no saldo real.

Exemplo dos dados da API: um cliente com 6 parcelas de R$ 683,33 — todas as 6 estão sendo somadas na receita, mesmo que apenas 2 tenham sido pagas. Isso infla o saldo em R$ 2.733,32 só nesse caso, multiplicado por centenas de clientes.

---

## Plano de correção

### 1. Corrigir cálculo do Saldo Total (`Financeiro.tsx`)

- **Saldo Total**: somar apenas transações com `date_payment` preenchido (efetivamente realizadas)
- **Receita Mensal Prevista vs Realizada**: manter ambos, mas separar claramente
- **Despesa Mensal Prevista vs Realizada**: manter ambos, mas separar claramente
- Adicionar um KPI extra "Receita Prevista Total" (pendentes) para o usuário não perder visibilidade

### 2. Corrigir Dashboard (`Dashboard.tsx`)

- O Dashboard usa `useAdvboxTransactions` (apenas 500 primeiros registros) — os KPIs financeiros ali também somam tudo sem filtrar por pagamento realizado
- Aplicar o mesmo filtro: receitas/despesas contam apenas `date_payment` preenchido

### 3. Corrigir FinancialChart (`FinancialChart.tsx`)

- Mesma lógica: o gráfico deve mostrar valores realizados (pagos), não previstos

### 4. Corrigir FluxoCaixa (`FluxoCaixa.tsx`)

- Usar `date_payment` como base para o fluxo de caixa (dinheiro que entrou/saiu de fato), não `date_due`

---

### Arquivos a modificar

1. `src/pages/financeiro/Financeiro.tsx` — Saldo = somente transações pagas; separar previsto vs realizado nos KPIs
2. `src/pages/Dashboard.tsx` — Filtrar KPIs financeiros por `date_payment`
3. `src/components/dashboard/FinancialChart.tsx` — Gráfico baseado em transações pagas
4. `src/pages/financeiro/FluxoCaixa.tsx` — Fluxo baseado em `date_payment`

