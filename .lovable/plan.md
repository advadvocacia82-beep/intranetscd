## Plano: Revisão Completa do Sistema — Correção de Crashes e Dados

### Problema Principal (Crash)

O erro que derruba o sistema inteiro é:

```
A <Select.Item /> must have a value prop that is not an empty string.
```

Radix UI Select não permite `<SelectItem value="">`. Isso está presente em **8 arquivos** e causa crash em cascata pelo ErrorBoundary — quando qualquer página com esse padrão renderiza, todo o app quebra.

### Arquivos Afetados pelo Crash


| Arquivo                                         | Ocorrências |
| ----------------------------------------------- | ----------- |
| `src/pages/financeiro/TimeSheet.tsx`            | 1           |
| `src/pages/financeiro/CustasDespesas.tsx`       | 2           |
| `src/pages/financeiro/Faturamento.tsx`          | 1           |
| `src/pages/financeiro/LancamentoDespesas.tsx`   | 1           |
| `src/components/financeiro/ContaFormDialog.tsx` | 2           |
| `src/pages/rh/Vagas.tsx`                        | 1           |
| `src/pages/rh/Colaboradores.tsx`                | 1           |
| `src/pages/advbox/AdvboxTarefas.tsx`            | 1           |


**Correção**: Trocar todos `value=""` por `value="__all__"` ou `value="__none__"` e ajustar a lógica de filtragem para tratar esses valores como "sem filtro".

### Ajustes Adicionais

1. **Prazos (ADVBOX)** — Atualmente `usePrazos.ts` puxa dados da tabela local `prazos_processuais`. Será adicionada uma aba/seção que puxa prazos diretamente do ADVBOX (via `useAdvboxAllLawsuits` ou endpoint de tarefas), mantendo a aba local existente.
2. **Dashboard Comercial** — Já mostra clientes novos por mês e nomes dos últimos cadastrados. Será garantido que os dados reflitam corretamente os campos `date_created`/`created_at` do ADVBOX e que os 10 últimos clientes (não 5) sejam listados com nome e data.
3. **Dashboard Principal** — Já filtra KPIs pelo mês atual. Será revisado para garantir que `startOfMonth`/`endOfMonth` inclua corretamente os limites (usando `>=` e `<=` em vez de `isAfter`/`isBefore` estritos).
4. **Financeiro (dados)** — Revisar filtro de período na Visão Geral para usar comparação inclusiva nas datas de início/fim do período (mesmo padrão do FluxoCaixa).

### Etapas de Implementação

1. **Fix SelectItem value=""** em todos os 8 arquivos — substituir por valor sentinela e ajustar lógica
2. **Fix filtro de datas inclusivo** no Dashboard e Visão Geral do Financeiro
3. **Expandir Dashboard Comercial** para mostrar 10 últimos clientes
4. **Adicionar prazos ADVBOX** ao menu Prazos (aba complementar)

### Resultado

Sistema sem crashes, todas as páginas acessíveis, dados consistentes entre Dashboard/Financeiro/Comercial, prazos puxando do ADVBOX.  
Ajustar o sistema para usar apenas dados reais da ADVBOX:

- Dashboard principal: corrigir cálculo do saldo do mês atual (deve bater com ADVBOX)

- Mostrar últimos clientes cadastrados (dados reais ADVBOX)

- Mostrar últimos processos criados (dados reais ADVBOX)

- Garantir sincronização correta (sem divergência de dados)

- Ajustar financeiro, prazos e comercial para refletirem exatamente os dados da ADVBOX

Objetivo: sistema 100% sincronizado com a ADVBOX, sem dados inconsistentes.