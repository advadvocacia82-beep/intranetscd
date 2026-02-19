
# Melhorias no Modulo ADVBOX

## Resumo

Quatro melhorias no modulo ADVBOX: (1) coluna de status ativo/inativo nos processos, (2) exportacao de relatorios em PDF e planilha em todos os submenus, (3) movimentacoes com dados completos do processo e opcao de editar, (4) novo submenu de Tarefas consumindo a API de posts/tarefas do ADVBOX.

---

## 1. Coluna "Status" na tabela de Processos

Na pagina `AdvboxProcessos.tsx`, adicionar uma nova coluna "Status" na tabela que exibe se o processo esta **Ativo** ou **Inativo**, baseado no campo `status_closure` retornado pela API do ADVBOX:
- Se `status_closure` for `null` -> Badge verde "Ativo"
- Se `status_closure` tiver data -> Badge cinza "Inativo" (encerrado)

Tambem sera possivel filtrar por status (Todos / Ativo / Inativo).

---

## 2. Exportacao de Relatorios (PDF e Planilha)

Adicionar botoes "Exportar PDF" e "Exportar Excel" em todas as 5 paginas ADVBOX existentes:
- **Clientes** - exporta tabela filtrada de clientes
- **Processos** - exporta tabela filtrada de processos (incluindo novo status)
- **Aniversariantes** - exporta lista filtrada de aniversariantes
- **Movimentacoes** - exporta lista de movimentacoes com dados completos
- **Transacoes** - exporta tabela filtrada de transacoes

A exportacao sera feita no frontend usando:
- **CSV/Excel**: gerar arquivo CSV com os dados filtrados da tabela atual (download direto, sem dependencia externa)
- **PDF**: gerar uma tabela HTML formatada e usar `window.print()` com CSS de impressao dedicado, ou gerar via uma funcao utilitaria que converte os dados em PDF basico

Sera criado um componente reutilizavel `ExportButtons` que recebe os dados e colunas e gera os arquivos.

---

## 3. Movimentacoes com dados completos

A API `GET /last_movements` ja retorna campos ricos que nao estao sendo exibidos. Reescrever a pagina `AdvboxMovimentacoes.tsx` para exibir uma tabela com:
- **Data** da movimentacao
- **Titulo** da movimentacao
- **Tribunal/Header** (ex: "TJSP - Tribunal de Justica de Sao Paulo")
- **Numero do Processo**
- **Protocolo**
- **Cliente(s)** (campo `customers`)

Tambem sera adicionado:
- Filtros por numero de processo, intervalo de datas
- Paginacao
- Clique para expandir detalhes ou navegar para o processo
- Botao de "Criar Movimentacao" usando a API `POST /movements` (permite adicionar movimentacao manual a um processo)

---

## 4. Novo submenu: Tarefas ADVBOX

Criar pagina `AdvboxTarefas.tsx` em `/advbox/tarefas` consumindo a API `GET /posts` e `POST /posts`:

**Listagem de Tarefas:**
- Tabela com colunas: Tarefa, Processo (numero), Cliente, Responsavel(eis), Data, Prazo, Status (pendente/concluida), Urgente, Importante, Pontuacao (reward)
- Filtros: por usuario, por processo, por periodo, por status (pendente/concluida)
- Paginacao

**Criar Tarefa (modal):**
- Campos: Tipo de tarefa (dropdown carregado de `/settings` campo `tasks`), Processo (busca), Responsaveis (multi-select carregado de `/settings` campo `users`), Data inicio, Hora inicio, Data fim, Hora fim, Prazo, Local, Observacoes, Urgente, Importante
- Envia `POST /posts`

**Detalhes da Tarefa:**
- Ao clicar, expande card com dados completos (notas, local, processo vinculado, usuarios e seus status individuais)

---

## Detalhes Tecnicos

### Arquivos a criar
- `src/lib/export-utils.ts` - Funcoes utilitarias de exportacao (CSV e PDF)
- `src/components/advbox/ExportButtons.tsx` - Componente reutilizavel com botoes de exportacao
- `src/pages/advbox/AdvboxTarefas.tsx` - Nova pagina de tarefas

### Arquivos a editar
- `src/hooks/useAdvbox.ts` - Adicionar hooks `useAdvboxPosts`, `useAdvboxCreatePost`, `useAdvboxCreateMovement`; adicionar suporte a POST no `advboxFetch`
- `supabase/functions/advbox-proxy/index.ts` - Garantir que o proxy suporte metodo POST para endpoints `posts` e `movements`
- `src/pages/advbox/AdvboxProcessos.tsx` - Adicionar coluna Status + filtro + botoes de exportacao
- `src/pages/advbox/AdvboxMovimentacoes.tsx` - Reescrever com tabela completa + filtros + paginacao + criar movimentacao + exportacao
- `src/pages/advbox/AdvboxClientes.tsx` - Adicionar botoes de exportacao
- `src/pages/advbox/AdvboxAniversariantes.tsx` - Adicionar botoes de exportacao
- `src/pages/advbox/AdvboxTransacoes.tsx` - Adicionar botoes de exportacao
- `src/components/layout/AppSidebar.tsx` - Adicionar "Tarefas" no menu ADVBOX
- `src/App.tsx` - Registrar rota `/advbox/tarefas`

### Edge Function
O proxy `advbox-proxy` ja suporta POST (linhas 89-96 do index.ts), apenas precisa garantir que o endpoint `posts` esta na whitelist (ja esta na linha 70).

### Exportacao
- **CSV**: Funcao pura que recebe array de objetos + mapeamento de colunas, gera string CSV e dispara download via `Blob` + `URL.createObjectURL`
- **PDF**: Gera documento HTML com tabela estilizada e abre em nova janela com `window.print()` para o usuario salvar como PDF

### Sequencia de implementacao
1. Criar utilitarios de exportacao (`export-utils.ts` + `ExportButtons.tsx`)
2. Adicionar coluna Status + exportacao em Processos
3. Reescrever Movimentacoes com dados completos + exportacao
4. Adicionar exportacao nas demais paginas (Clientes, Aniversariantes, Transacoes)
5. Criar hooks de tarefas no `useAdvbox.ts`
6. Criar pagina de Tarefas + registrar rota e menu
