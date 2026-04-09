## Plano: Integração ADVBOX — Prazos, Tarefas, Dashboard e Comercial

### Diagnóstico

1. **Prazos** (`Prazos.tsx`): Usa `useAdvboxPosts` (endpoint `/posts`) que retorna tarefas genéricas. O usuário quer dados do endpoint `/history/{lawsuit_id}` que retorna `task`, `start`, `date_deadline`, `responsible`, `customers`, `process_number`, `comments`, `local`. O problema é que `/history` requer um `lawsuit_id` — precisamos iterar sobre todos os processos.
2. **Tarefas** (`Tarefas.tsx`): Usa apenas dados locais (`useTarefas` do Supabase). Não puxa nenhum dado do ADVBOX. Precisa de uma aba ADVBOX com dados do `/history`.
3. **Dashboard Principal**: Financeiro já usa `useAdvboxAllTransactions` corretamente. O cálculo do saldo filtra por mês atual com `date >= monthStart && date <= monthEnd` — está correto. Verificar se `entry_type === "income"` é o campo correto.  mais nao e saldo e sim receita que tem que puxar receita do mes atual 
4. **Dashboard Comercial**: Exibe processos como "Sem título" porque usa `l.title || l.titulo` — o campo correto do ADVBOX é provavelmente `process_number` ou `customers[].name`. Não mostra o nome do cliente vinculado ao processo. tem que ser ajustado para puxa o nome do cliente so mostra os processos nome com nome do cliente

### Solução

**Abordagem para `/history**`: Como o endpoint requer `lawsuit_id`, criar um hook `useAdvboxAllHistory` que busca todos os processos e, em paralelo, busca o histórico de cada um. Porém isso seria N+1 requests. Alternativa mais prática: usar `/posts` (que já funciona sem ID) e enriquecê-lo com dados que já temos de lawsuits. Se o usuário insiste em `/history`, precisamos de uma abordagem em lote.

**Decisão pragmática**: Criar `useAdvboxAllHistory` que:

1. Busca todos os lawsuits via `useAdvboxAllLawsuits`
2. Para cada lawsuit, busca `/history/{id}` em paralelo (com limite de concorrência)
3. Consolida tudo em uma lista única com `task`, `date_deadline`, `responsible`, `customers`, `process_number`

### Etapas

#### 1. Novo hook `useAdvboxAllHistory`

- Arquivo: `src/hooks/useAdvbox.ts`
- Busca todos os lawsuits, depois faz `Promise.all` de `/history/{id}` para cada um (máx 20 em paralelo)
- Retorna lista consolidada com campos: `task`, `start`, `date_deadline`, `responsible`, `customers`, `process_number`, `comments`, `local`

#### 2. Menu Prazos — Usar `/history` real

- Arquivo: `src/pages/juridico/Prazos.tsx`
- Substituir `useAdvboxPosts` por `useAdvboxAllHistory`
- Filtrar apenas itens com `date_deadline` preenchido
- Exibir colunas: Prazo (`date_deadline`), Tarefa (`task`), Processo (`process_number`), Responsável (`responsible`), Cliente (`customers`), Observações (`comments`)

#### 3. Menu Tarefas — Adicionar aba ADVBOX

- Arquivo: `src/pages/juridico/Tarefas.tsx`
- Adicionar sistema de Tabs: "ADVBOX" e "Locais"
- Aba ADVBOX usa `useAdvboxAllHistory` para listar todas as tarefas
- Exibir: tarefa, responsável, autor, cliente, nº processo, início, deadline, comentários

#### 4. Dashboard Comercial — Mostrar cliente no processo

- Arquivo: `src/pages/dashboard/DashboardComercial.tsx`
- Na lista "Últimos Processos", trocar `l.title || l.titulo || "Sem título"` por `l.process_number || "Sem número"`
- Adicionar linha com nome do cliente: `l.customers?.[0]?.name || "Sem cliente"`
- Garantir ordenação por `created_at` DESC

#### 5. Dashboard Principal — Validar receita

- Arquivo: `src/pages/Dashboard.tsx`
- Manter lógica atual (já correta para mês atual)
- Verificar se campo `entry_type` mapeia corretamente receita vs despesa

### Arquivos Modificados


| Arquivo                                      | Alteração                                         |
| -------------------------------------------- | ------------------------------------------------- |
| `src/hooks/useAdvbox.ts`                     | Novo hook `useAdvboxAllHistory`                   |
| `src/pages/juridico/Prazos.tsx`              | Trocar `useAdvboxPosts` por `useAdvboxAllHistory` |
| `src/pages/juridico/Tarefas.tsx`             | Adicionar aba ADVBOX com dados `/history`         |
| `src/pages/dashboard/DashboardComercial.tsx` | Exibir `process_number` + `customers[0].name`     |
| `src/pages/Dashboard.tsx`                    | Ajustes menores se necessário                     |
