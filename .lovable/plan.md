

## Plano: Unificação Jurídico + ADVBOX com API 100%

### Situacao Atual

- **Menu Jurídico** (6 submenus): Processos, Prazos, Tarefas, Decisoes Favoraveis, Analytics, Calculadora — todos usam tabelas locais do banco (processos, prazos_processuais, tarefas_processuais, decisoes_favoraveis)
- **Menu ADVBOX** (6 submenus): Clientes, Processos, Aniversariantes, Movimentacoes, Transacoes, Tarefas — todos usam API ADVBOX real
- Duplicacao: Processos e Tarefas existem nos dois menus com fontes de dados diferentes

### Estrutura Final do Menu Unificado

O menu "ADVBOX" sera removido. O menu "Juridico" sera expandido para conter todos os submenus, consumindo 100% da API ADVBOX:

```text
Jurídico
├── Clientes          (ADVBOX API - página existente AdvboxClientes)
├── Processos         (ADVBOX API - página existente AdvboxProcessos)
├── Andamentos        (ADVBOX API - nova página usando useAdvboxLastMovements)
├── Prazos            (mantém página local - não existe endpoint de prazos na API ADVBOX)
├── Tarefas           (ADVBOX API - página existente AdvboxTarefas)
├── Movimentações     (ADVBOX API - página existente AdvboxMovimentacoes)
├── Aniversariantes   (ADVBOX API - página existente AdvboxAniversariantes)
├── Transações        (ADVBOX API - página existente AdvboxTransacoes)
├── Decisões Favoráveis (mantém local - recurso interno sem equivalente ADVBOX)
├── Analytics         (mantém - usa dados ADVBOX já integrados)
└── Calculadora       (mantém - ferramenta local)
```

### Alteracoes por Arquivo

#### 1. `src/components/layout/AppSidebar.tsx`
- Remover seção "ADVBOX" inteira
- Expandir seção "Jurídico" com todos os submenus unificados
- Rotas `/advbox/*` migram para `/juridico/*` (ou mantêm como alias)

#### 2. `src/App.tsx`
- Redirecionar rotas: `/juridico/processos` -> componente `AdvboxProcessos`
- Redirecionar `/juridico/tarefas` -> componente `AdvboxTarefas`
- Adicionar rota `/juridico/clientes` -> `AdvboxClientes`
- Adicionar rota `/juridico/andamentos` -> nova página de andamentos
- Adicionar rota `/juridico/movimentacoes` -> `AdvboxMovimentacoes`
- Adicionar rota `/juridico/aniversariantes` -> `AdvboxAniversariantes`
- Adicionar rota `/juridico/transacoes` -> `AdvboxTransacoes`
- Manter rotas `/advbox/*` como aliases para compatibilidade

#### 3. Nova Pagina: `src/pages/juridico/Andamentos.tsx`
- Lista todos os andamentos processuais via `useAdvboxLastMovements`
- Filtros por processo, periodo
- Exibe data, descricao, movimentacao
- Atualizacao automatica

#### 4. Paginas Juridico existentes que mudam de fonte
- `Processos.tsx` (`/juridico/processos`): Trocar para usar `AdvboxProcessos` (ou redirecionar rota)
- `Tarefas.tsx` (`/juridico/tarefas`): Trocar para usar `AdvboxTarefas` (ou redirecionar rota)

#### 5. Paginas que permanecem inalteradas
- `Prazos.tsx` — recurso local (ADVBOX nao tem endpoint de prazos separado)
- `DecisoesFavoraveis.tsx` — banco interno de decisoes
- `Analytics.tsx`, `Calculadora.tsx` — ferramentas locais

### Nota sobre Prazos e Decisoes Favoraveis
A API ADVBOX nao possui endpoints dedicados para prazos processuais nem decisoes favoraveis. Esses submenus continuam usando as tabelas locais do banco de dados, que sao recursos internos do escritorio.

### Resumo de Impacto
- 1 arquivo novo (Andamentos)
- 2 arquivos editados (AppSidebar, App.tsx)
- 0 submenus removidos
- Menu ADVBOX eliminado (conteudo migrado para Juridico)

