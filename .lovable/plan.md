## Objetivo

Tornar `/financeiro/painel-advbox` apenas uma nova interface visual sobre **exatamente os mesmos dados, hook e cálculos** do Financeiro Principal (`/financeiro` → `src/pages/financeiro/Financeiro.tsx`). Zero base paralela, zero reclassificação, zero duplicidade.

---

## Etapa 1 — Mapeamento da fonte do Financeiro Principal

Confirmado no código:

```text
Página          : src/pages/financeiro/Financeiro.tsx
Hook            : useFinLancamentos (src/hooks/useFinanceiroLocal.ts)
View consultada : public.fin_view_unificada
                  (já consolida fin_lancamentos + asaas via trigger;
                   transações ADVBOX entram via origem='advbox' em fin_lancamentos)
Filtro período  : FinancePeriodFilter + getPeriodRange → competenciaStart/End
Dialog criação  : NovoLancamentoDialog (escreve em fin_lancamentos)
Resolução nome  : useCustomerNameMaps + resolveCustomerName
```

Painel ADVBOX hoje usa `usePainelAdvboxData` (consome a mesma view, mas com filtro e KPIs próprios). Vamos **substituir** isso pelo mesmo hook do Principal.

---

## Etapa 2 — KPIs idênticos ao Financeiro Principal

Trocar os 4 cards atuais por 4 KPIs derivados **exatamente** da mesma fórmula de `Financeiro.tsx` (linhas 90-120), apenas com rótulos no estilo ADVBOX:

```text
Saldo do Período    = Recebido(período) − DespesasPagas(período)
                      verde se ≥ 0, vermelho se < 0
Receita Prevista    = receitas ativas com status ≠ pago/recebido
Despesa Prevista    = todas despesas ativas (status ≠ cancelado)
Pagamentos Atrasados= receitas com vencimento < hoje e não pagas
```

Sem reescalonar valor, sem reclassificar tipo. O que vier da view é a verdade.

---

## Etapa 3 — Tabela de lançamentos na Dashboard

Abaixo do gráfico, renderizar a **mesma tabela** do `LancamentosTab` do Principal (mesmas colunas, mesma resolução de nome via `useCustomerNameMaps`), limitada a 300 linhas e ordenada por data. Colunas: Vencimento · Pagamento · Tipo · Cliente · Descrição · Categoria · Valor · Status · Origem · Boleto/Pix (botão quando houver `asaas_charge_id`).

---

## Etapa 4 — Aba "Novo lançamento"

Substituir o placeholder atual por:

1. Botão "Novo Lançamento" → abre `NovoLancamentoDialog` (mesmo do Principal).
2. Lista dos lançamentos do período filtrado (mesma fonte da Dashboard), com filtros básicos (tipo, status, busca).
3. Como o dialog grava em `fin_lancamentos`, o registro aparece imediatamente aqui, na Dashboard, na aba Transações e no Financeiro Principal (via React Query invalidation já presente no hook).

---

## Etapa 5 — Aba "Transações"

Refatorar `TransacoesTab` para consumir `useFinLancamentos()` (sem filtros) com os mesmos filtros visuais pedidos (Todos / Receitas / Despesas, período, cliente, categoria, conta, centro de custo, status). Remover qualquer leitura direta de `asaas_charges`/`advbox_*` que produza linhas extras — boleto/PIX continua exibido como botão a partir dos campos já presentes na view (`asaas_charge_id`) buscando `asaas_charges` só para metadados do botão, não para gerar linhas.

---

## Etapa 6 — Deduplicação

A view `fin_view_unificada` já é o ponto único de verdade. Manter dedupe defensivo por `id` no client (não por chaves compostas — não vamos inventar registros). Remover do `consolidarLancamentos` qualquer caminho que possa duplicar (já está neutralizado, conferir).

---

## Etapa 7 — Bloco de auditoria temporário

No rodapé da Dashboard, adicionar Card "Auditoria — Painel × Financeiro Principal":

```text
Painel ADVBOX (período X)     Financeiro Principal (período X)
Receitas    : …                Receitas    : …
Despesas    : …                Despesas    : …
Recebido    : …                Recebido    : …
Pago        : …                Pago        : …
Saldo       : …                Saldo       : …
Qtd lanç.   : …                Qtd lanç.   : …
Diferença   : 0,00 ✅ / X ❌
```

Ambos os lados chamam `useFinLancamentos` com o **mesmo `competenciaStart/End`** e aplicam a **mesma função de KPI** (extraída para `src/lib/finKpis.ts` para garantir reuso literal). Diferença só pode ser zero.

---

## Etapa 8 — Validação final

Checklist a confirmar com o usuário após deploy:

- [ ] Saldo / Receita / Despesa / Recebido / Pago batem byte a byte com `/financeiro` no mesmo período
- [ ] Tabela da Dashboard mostra lançamentos reais
- [ ] "Novo lançamento" cria registro que aparece nas 3 telas
- [ ] "Transações" mostra exatamente os mesmos `id`s da view
- [ ] Nenhuma linha duplicada (contagem = `count(distinct id)` da view no período)
- [ ] Bloco de auditoria mostra "Diferença 0,00 ✅"

---

## Arquivos a alterar

- `src/pages/financeiro/PainelAdvbox.tsx` — trocar hook por `useFinLancamentos`, KPIs via helper compartilhado, adicionar tabela de lançamentos, conteúdo real na aba Novo, bloco de auditoria.
- `src/components/financeiro/painel/TransacoesTab.tsx` — consumir `useFinLancamentos`, filtros pedidos.
- `src/lib/finKpis.ts` *(novo)* — função única `computeFinKpis(lancs)` usada por `Financeiro.tsx` e por `PainelAdvbox.tsx`.
- `src/pages/financeiro/Financeiro.tsx` — passar a usar `computeFinKpis` (mesmo cálculo de hoje, só extraído) para garantir paridade futura.
- `src/hooks/usePainelAdvboxData.ts` — pode ser removido depois (não usar mais); manter por ora se a aba Sincronização depender.

Nada será alterado em RPV, Precatório, Cobranças Asaas, Financeiro Legado, schema ou triggers.
