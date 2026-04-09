

## Plano: Performance do Menu Tarefas + Filtro por Colaborador

### Problema Central

O sistema faz **centenas de chamadas sequenciais** à API ADVBOX (`/history/{lawsuit_id}` para cada processo). Com ~500+ processos, isso leva 2+ minutos. Cada vez que o usuário abre a tela, refaz tudo.

### Solução: Cache Local + Sync em Background

Em vez de buscar da API toda vez, armazenar as tarefas num cache local (tabela no banco) e sincronizar em background.

```text
Fluxo atual (lento):
  Abrir tela → Buscar todos processos → Para CADA processo, chamar /history → Montar lista

Fluxo novo (rápido):
  Abrir tela → SELECT da tabela local → Exibir instantaneamente
  Sync (background) → Edge function busca da ADVBOX → Grava no banco
```

### Etapas

**1. Criar tabela `advbox_tarefas_cache`**
- Campos: `id`, `lawsuit_id`, `process_number`, `task`, `comments`, `local`, `start`, `date_deadline`, `created_at_advbox`, `author`, `responsible`, `customers`, `status`, `synced_at`
- RLS: leitura para autenticados
- Isso elimina a necessidade de centenas de chamadas à API

**2. Criar Edge Function `advbox-sync-history`**
- Busca todos os processos da ADVBOX
- Para cada um, chama `/history/{id}`
- Faz upsert na tabela `advbox_tarefas_cache`
- Retorna imediatamente com status 202 (async)
- O cliente pode chamar essa function e depois polling ou simplesmente recarregar

**3. Refatorar `Tarefas.tsx`**
- Trocar `useAdvboxAllHistory` por query direta na tabela `advbox_tarefas_cache`
- Carregamento instantâneo (SELECT simples)
- Botão "Sincronizar" dispara a edge function em background
- Adicionar **dropdown de colaboradores** no filtro (lista de nomes distintos do campo `responsible`)
- Manter filtros existentes (status, busca, paginação)

**4. Filtro por Colaborador**
- Dropdown com nomes extraídos da coluna `responsible` (DISTINCT)
- Seleção filtra a lista localmente
- Busca por nome parcial

### Arquivos Modificados

| Arquivo | Mudança |
|---|---|
| Nova migração SQL | Criar `advbox_tarefas_cache` + RLS |
| `supabase/functions/advbox-sync-history/index.ts` | Nova edge function de sync |
| `src/pages/juridico/Tarefas.tsx` | Ler do cache local + filtro colaborador |
| `src/hooks/useAdvbox.ts` | Novo hook `useAdvboxCachedTasks` |

### Resultado Esperado
- Abertura da tela: **< 1 segundo** (query local)
- Sync em background: não bloqueia a interface
- Filtro por colaborador funcional

