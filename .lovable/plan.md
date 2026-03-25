

## Plano: Refatorar Dashboards com Dados Reais do ADVBOX

### Problemas Identificados

1. **Dashboard Comercial** — usa `useCrmOportunidades` (banco local) e tem dados simulados com `Math.random()` nas metas
2. **Dashboard Executivo** — usa `useProcessos`/`useCrmClientes` (banco local), tem dados RH hardcoded (17 colaboradores, turnover 5.8%) e financeiros simulados com `Math.random()`
3. **Dashboard Principal** — já usa ADVBOX mas mantém fallbacks locais desnecessários

### Alterações

#### 1. `src/pages/dashboard/DashboardComercial.tsx` — Reescrever com ADVBOX

Substituir `useCrmOportunidades` por hooks do ADVBOX:
- **KPIs**: Total de clientes (`useAdvboxCustomers`), novos clientes no mês (filtrar por `created_at`), total de processos novos no período (`useAdvboxAllLawsuits` filtrado por data), processos ativos
- **Gráfico "Clientes por Mês"**: Agrupar clientes do ADVBOX por mês de criação (dados reais, sem `Math.random()`)
- **Gráfico "Processos Novos por Mês"**: Agrupar lawsuits por `created_at` mensal
- **Lista "Últimos Clientes"**: Mostrar os 5 clientes mais recentes do ADVBOX
- Remover completamente `useCrmOportunidades`, `metasData` simulado, e dados de pipeline falsos
- Adicionar loading skeleton e tratamento de erro

#### 2. `src/pages/dashboard/DashboardExecutivo.tsx` — Reescrever com ADVBOX

Substituir `useProcessos`/`useCrmClientes`/`useCrmOportunidades` por:
- **Financeiro**: `useAdvboxAllTransactions` para receitas/despesas/lucro reais (mesmo cálculo do Dashboard Principal)
- **Processual**: `useAdvboxAllLawsuits` para processos ativos vs inativos (`status_closure`), distribuição por tipo/área (PieChart)
- **Comercial**: `useAdvboxCustomers` para total de clientes reais
- **Gráfico Evolução Mensal**: Agrupar transações ADVBOX por mês (dados reais)
- Remover seção RH com dados hardcoded (17 colaboradores, turnover)
- Remover `Math.random()` e dados simulados
- Adicionar loading skeleton

#### 3. `src/pages/Dashboard.tsx` — Limpar e adicionar refresh

- Manter hooks ADVBOX já existentes (está correto)
- Adicionar botão "Atualizar Dados" que invalida queries do React Query
- Adicionar `console.log` para debug dos dados carregados
- Melhorar loading state com Skeleton components nos KPIs

### Hooks ADVBOX reutilizados (já existem)

| Hook | Dados |
|------|-------|
| `useAdvboxAllLawsuits` | Todos os processos com paginação |
| `useAdvboxAllTransactions` | Todas as transações financeiras |
| `useAdvboxCustomers` | Clientes |
| `useAdvboxPosts` | Tarefas/posts |
| `useAdvboxLastMovements` | Últimas movimentações |

### Arquivos Modificados

| Arquivo | Ação |
|---------|------|
| `src/pages/dashboard/DashboardComercial.tsx` | Reescrever com dados ADVBOX |
| `src/pages/dashboard/DashboardExecutivo.tsx` | Reescrever com dados ADVBOX |
| `src/pages/Dashboard.tsx` | Adicionar botão refresh e melhorar loading |

