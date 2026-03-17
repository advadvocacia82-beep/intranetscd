

## Plano: Correção ADVBOX + Andamentos Simples + Dashboard Fintech

### Diagnóstico

Analisei o código e as requisições de rede. A integração ADVBOX **está funcionando** (status 200). O problema dos "37 processos" é que `useAdvboxLawsuits` busca apenas `limit: 50`. O `totalCount` retornado pela API contém o total real, mas o KPI mostra apenas os filtrados localmente. Precisa paginar ou usar `totalCount` diretamente.

---

### Parte 1 — Corrigir contagem real de processos

**Problema**: `processosAtivos` é calculado filtrando `advboxLawsuits` (max 50 registros). O campo `totalCount` da API já tem o total real.

**Solução**:
- Criar `useAdvboxAllLawsuits` no hook que pagina (similar ao `useAdvboxAllTransactions` existente) para buscar TODOS os processos
- Usar esse hook no Dashboard para KPIs e distribuições
- Manter `useAdvboxLawsuits` com limit=50 para listagens rápidas

**Arquivo**: `src/hooks/useAdvbox.ts`

---

### Parte 2 — Andamentos com linguagem simples

**Solução**:
- Criar `src/lib/traduzir-andamento.ts` com dicionário de termos jurídicos → linguagem simples
- Incluir ~30 termos comuns (conclusos para sentença, despacho, intimação, citação, etc.)
- Fallback genérico para termos não mapeados
- Atualizar `Andamentos.tsx` para exibir: nome do cliente, número, descrição original + tradução simplificada em destaque

**Arquivos**: `src/lib/traduzir-andamento.ts` (criar), `src/pages/juridico/Andamentos.tsx` (editar)

---

### Parte 3 — Novo gráfico de linha interativo (Fintech)

**Solução**:
- Criar `src/components/dashboard/FinancialLineChart.tsx` — novo componente com:
  - LineChart (Recharts) com curvas suaves (`type="monotone"`)
  - Linhas: Receita (verde), Despesa (vermelho), Saldo (azul/destaque)
  - Gradiente sob as linhas (`linearGradient` + `<Area>`)
  - Botões de filtro: 1 mês, 6 meses, 1 ano
  - Tooltip customizado estilo fintech
- Usar `useAdvboxAllTransactions` para dados completos

**Arquivo**: `src/components/dashboard/FinancialLineChart.tsx` (criar)

---

### Parte 4 — Melhorar gráfico de barras existente

- Atualizar `FinancialChart.tsx`:
  - Bordas mais arredondadas (`radius={[6,6,0,0]}`)
  - Cores modernas com gradiente
  - Animação suave

**Arquivo**: `src/components/dashboard/FinancialChart.tsx` (editar)

---

### Parte 5 — Dashboard visual fintech

- **KpiCard**: sombra suave (`shadow-sm`), bordas `rounded-2xl`, transição hover mais fluida, indicador de variação (seta up/down)
- **Dashboard.tsx**: Adicionar `FinancialLineChart` acima do grid de barras, saldo destacado nos KPIs, layout mais espaçado
- **RecentProcesses**: bordas `rounded-2xl`, hover mais suave

**Arquivos**: `src/components/dashboard/KpiCard.tsx`, `src/pages/Dashboard.tsx`, `src/components/dashboard/RecentProcesses.tsx`

---

### Resumo de arquivos

| Ação | Arquivo |
|------|---------|
| Editar | `src/hooks/useAdvbox.ts` — adicionar `useAdvboxAllLawsuits` |
| Criar | `src/lib/traduzir-andamento.ts` — dicionário jurídico → simples |
| Editar | `src/pages/juridico/Andamentos.tsx` — tradução + nome do cliente |
| Criar | `src/components/dashboard/FinancialLineChart.tsx` — gráfico de linha fintech |
| Editar | `src/components/dashboard/FinancialChart.tsx` — visual melhorado |
| Editar | `src/components/dashboard/KpiCard.tsx` — estilo fintech |
| Editar | `src/pages/Dashboard.tsx` — novo layout + line chart + all lawsuits |
| Editar | `src/components/dashboard/RecentProcesses.tsx` — visual fintech |

