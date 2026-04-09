

## Plano: Corrigir Dashboard Completa + Bugs do Sistema

### Problemas Identificados

1. **Dashboard Principal — "Prazos esta Semana"**: Usa `usePrazos()` que lê da tabela `prazos_processuais` local (0 registros). Deveria usar dados reais do ADVBOX.

2. **Dashboard Principal — "Tarefas Urgentes"**: Usa `useTarefas()` que lê da tabela `tarefas_processuais` local (0 registros). Deveria usar `advbox_tarefas_cache` (60 registros).

3. **ActivityFeed**: Completamente estático — mostra "Nenhuma atividade recente" sempre. Precisa consumir dados reais (últimas movimentações ADVBOX ou tarefas recentes do cache).

4. **DeadlinesWidget**: Já usa ADVBOX, mas não ordena por urgência real. Funciona razoavelmente.

5. **RecentProcesses**: Mostra os 5 primeiros da lista (não ordenados por data). Deveria ordenar por `created_at` para mostrar os mais recentes.

6. **Dashboard Comercial**: Funciona, mas processos mostram "Sem título" quando deveria mostrar `process_number`. Já corrigido no código atual — verificar se `created_at` vem da API.

7. **AdvboxClientes**: Console error — `Function components cannot be given refs` no Dialog e Badge. Bug de ref forwarding.

8. **Andamentos**: Funciona mas depende da API DataJud externa. Sem bugs estruturais.

### Etapas de Implementação

**1. Dashboard Principal — KPI "Prazos" com dados reais**
- Remover dependência de `usePrazos()` (tabela vazia)
- Calcular prazos pendentes a partir dos processos ADVBOX ativos (já carregados via `useAdvboxAllLawsuits`)
- Usar `process_date` dos processos ativos como referência de prazo

**2. Dashboard Principal — KPI "Tarefas Urgentes" com dados reais**
- Remover dependência de `useTarefas()` (tabela vazia)
- Buscar tarefas do `advbox_tarefas_cache` via query Supabase
- Filtrar tarefas pendentes com deadline nos próximos 3 dias

**3. ActivityFeed — Mostrar atividades reais**
- Refatorar para receber dados via props (últimas tarefas do cache ou últimas movimentações)
- Mostrar as 5 tarefas mais recentes do `advbox_tarefas_cache` com autor, tarefa e data

**4. RecentProcesses — Ordenar por data**
- Ordenar `lawsuits` por `created_at` decrescente antes de fazer `.slice(0, 5)`

**5. Corrigir bug ref no AdvboxClientes**
- O `Dialog` e `Badge` estão recebendo refs sem `forwardRef`. Ajustar uso dos componentes.

### Arquivos Modificados

| Arquivo | Mudança |
|---|---|
| `src/pages/Dashboard.tsx` | Remover `usePrazos`/`useTarefas`, usar ADVBOX cache + calcular KPIs reais |
| `src/components/dashboard/ActivityFeed.tsx` | Refatorar para mostrar últimas tarefas do cache |
| `src/components/dashboard/RecentProcesses.tsx` | Ordenar por `created_at` decrescente |
| `src/pages/advbox/AdvboxClientes.tsx` | Corrigir bug de ref no Dialog/Badge |

### Resultado
- Todos os widgets da Dashboard com dados reais do ADVBOX
- Atividades recentes funcionando com tarefas do cache
- KPIs de prazos e tarefas baseados em dados reais
- Bug de console corrigido no AdvboxClientes

