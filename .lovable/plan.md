
# Rodada 40 — Unificar KPIs financeiros e consertar tooltips

## Diagnóstico

**Divergência de valores (Receitas do mês 132k vs Recebido 16k):**

Cada tela usa uma regra diferente sobre a MESMA fonte (`fin_view_unificada`):

- **`TransacoesPage` — "Total recebido no mês" = R$ 16.335,77**
  Só soma `tipo = receita` **AND** `status = recebido` cuja competência (`data_pagamento || data_vencimento || data_lancamento`) cai no mês. Correto.

- **`VisaoPorClientePage` — "Receitas (mês)" = R$ 132.161,80**
  Soma TODAS as receitas do mês independente do status (pendentes + atrasadas + recebidas). O rótulo diz "Receitas" mas o comportamento é "faturado + pendente". Isso é o que gera a divergência que a Suzane apontou.

- **"Despesas (mês)" e "Saldo (mês)"** têm o mesmo problema conceitual (misturam pagas + pendentes).

- **"Inadimplência"** é acumulada de TODOS os clientes (não é do mês), o que também confunde.

**Tooltips não abrem:**
O componente `src/components/ui/HelpTip.tsx` usa apenas o atributo HTML nativo `title`. Isso:
- só aparece em hover longo (~700ms) no desktop;
- não abre no clique;
- não funciona em mobile/touch.
Por isso "clico no ? e não abre nada".

## Fonte da verdade

A tela **Transações** é a fonte oficial (já é a origem dos relatórios PDF e a que a Suzane usa como referência). "Visão por Cliente" precisa reproduzir exatamente a mesma matemática.

## Mudanças

### 1) `src/pages/financeiro/VisaoPorClientePage.tsx` — reescrever `kpisMes`

Substituir os 4 KPIs por 5 alinhados com Transações, usando as mesmas regras:

- **Recebido no mês** — `tipo=receita`, `status ∈ {recebido, pago}`, competência dentro do mês (mesma função `calcCompetencia` da TransacoesPage).
- **Pendente no mês** — `tipo=receita`, `status ∈ {pendente, atrasado}`, `data_vencimento` no mês. Subtítulo pequeno com o histórico total (idêntico ao card de Transações "Histórico: R$ …").
- **Despesas pagas no mês** — `tipo=despesa`, `status ∈ {pago, recebido}`, competência no mês.
- **Saldo do mês** — `recebido_mes − despesas_pagas_mes` (a mesma conta que aparece nos relatórios).
- **Inadimplência (acumulada)** — mantém, mas com rótulo esclarecendo que é acumulada.

Extrair a lógica de competência/status para pequenos helpers locais (`inMonthCompetencia`, `normalizeStatus`) — copiar de `TransacoesPage.tsx` (linhas 121-138) para evitar dependência circular.

### 2) Substituir `HelpTip` por Popover clicável

Reescrever `src/components/ui/HelpTip.tsx` para usar `@/components/ui/popover` (shadcn) — abre no clique, funciona em touch, fecha ao clicar fora:

```tsx
<Popover>
  <PopoverTrigger asChild>
    <button type="button" aria-label={text}
      className="inline-flex cursor-pointer text-muted-foreground hover:text-foreground">
      <HelpCircle className="h-3.5 w-3.5" />
    </button>
  </PopoverTrigger>
  <PopoverContent side="top" className="max-w-xs text-xs leading-relaxed">
    {text}
  </PopoverContent>
</Popover>
```

Mantém a assinatura `<HelpTip text="…" />` → não precisa alterar chamadores. Também continua funcionando em hover (Radix Popover permite trigger por clique; hover no ícone segue mostrando cursor-help).

### 3) Textos dos tooltips atualizados

Reescrever os `text=` dos 5 cards para deixar claro exatamente o que cada valor significa e por que ele bate com Transações, ex.:
- "Recebido no mês — soma dos pagamentos confirmados (status Recebido) com data de pagamento dentro do mês atual. Igual ao card 'Total recebido no mês' da tela Transações."

## Validação

1. Abrir `/financeiro/visao-por-cliente` e `/financeiro/transacoes` lado a lado com Mês=07 Ano=2026:
   - "Recebido no mês" (Visão por Cliente) === "Total recebido no mês" (Transações) === **R$ 16.335,77**.
   - "Pendente no mês" === **R$ 97.866,54** com subtítulo "Histórico: R$ 627.435,85".
   - "Despesas pagas no mês" === **R$ 25.177,40**.
   - "Saldo" === 16.335,77 − 25.177,40 = **−R$ 8.841,63** (bate com o valor que já aparecia).
2. Clicar em cada `?` dos 5 cards → popover abre com o texto explicativo. Clicar fora fecha.
3. Repetir em mobile (viewport < 768px) — popover funciona por toque.
4. Rodar `tsgo` para garantir tipos.

## Fora de escopo

Sem mudanças em queries SQL, sem migrations, sem alteração em Transações, Painel, Boletos, Inadimplência. Nenhuma regressão nas rodadas 31–39.
