# Integração ADVBOX na Intranet ScD Advocacia

## Resumo

Criar um novo menu "ADVBOX" na barra lateral da intranet com submenus para acessar Clientes, Processos, Aniversariantes, Movimentacoes e Transacoes financeiras, todos consumindo dados em tempo real da API do ADVBOX atraves de uma funcao backend segura.

## O que sera construido

### 1. Menu lateral "ADVBOX"

Um novo item expansivel na sidebar com os seguintes submenus:

- **Clientes** (`/advbox/clientes`) - Lista e busca de contatos
- **Processos** (`/advbox/processos`) - Lista e detalhes de processos judiciais
- **Aniversariantes** (`/advbox/aniversariantes`) - Aniversariantes do mes
- **Movimentacoes** (`/advbox/movimentacoes`) - Ultimas movimentacoes processuais
- **Transacoes** (`/advbox/transacoes`) - Transacoes financeiras

### 2. Paginas do Frontend

**Clientes ADVBOX** (`/advbox/clientes`)

- Tabela paginada com nome, CPF/CNPJ, email, telefone, cidade, estado
- Filtros por nome, email, CPF/CNPJ, telefone
- Clique em cliente para ver detalhes completos em modal

**Processos ADVBOX** (`/advbox/processos`)

- Tabela paginada com numero do processo, nome do cliente, tipo, fase, responsavel, status
- Filtros por nome, numero do processo, tipo, fase, responsavel
- Clique em processo para ver detalhes (historico, movimentacoes, publicacoes)

**Aniversariantes** (`/advbox/aniversariantes`)

- Lista de aniversariantes do mes atual
- Seletor de mes, semana e dia para consultar os clientes de cada mês, semana e dia que fazem aniversário
- Exibe nome, data de nascimento, telefone, email

**Ultimas Movimentacoes** (`/advbox/movimentacoes`)

- Lista das ultimas movimentacoes processuais do escritorio
- Filtros por periodo

**Transacoes Financeiras** (`/advbox/transacoes`)

- Tabela paginada com descricao, valor, data, categoria, responsavel, status
- Filtros por periodo, categoria, responsavel, tipo (receita/despesa)

### 3. Funcao Backend (Edge Function)

Uma unica Edge Function `advbox-proxy` que faz proxy seguro das chamadas a API do ADVBOX, evitando expor o token no frontend e contornando restricoes de CORS.

**Endpoints suportados:**

- `GET /customers` - Listar contatos
- `GET /customers/{id}` - Detalhes de contato
- `GET /customers/birthdays` - Aniversariantes
- `GET /lawsuits` - Listar processos
- `GET /lawsuits/{id}` - Detalhes de processo
- `GET /history/{lawsuit_id}` - Historico do processo
- `GET /movements/{lawsuit_id}` - Movimentacoes de um processo
- `GET /last_movements` - Ultimas movimentacoes
- `GET /publications/{lawsuit_id}` - Publicacoes de um processo
- `GET /transactions` - Listar transacoes
- `GET /settings` - Configuracoes (usuarios, tipos, fases)

### 4. Armazenamento seguro da chave de API

O token Bearer do ADVBOX sera armazenado como um secret seguro no backend, acessivel apenas pela Edge Function. Voce sera solicitado a informar sua chave de API antes da implementacao.

---

## Detalhes Tecnicos

### Arquivos a criar

- `supabase/functions/advbox-proxy/index.ts` - Edge Function proxy
- `src/hooks/useAdvbox.ts` - Hook com React Query para cada endpoint
- `src/pages/advbox/AdvboxClientes.tsx` - Pagina de clientes
- `src/pages/advbox/AdvboxProcessos.tsx` - Pagina de processos
- `src/pages/advbox/AdvboxProcessoDetalhes.tsx` - Detalhes de processo
- `src/pages/advbox/AdvboxAniversariantes.tsx` - Pagina de aniversariantes
- `src/pages/advbox/AdvboxMovimentacoes.tsx` - Ultimas movimentacoes
- `src/pages/advbox/AdvboxTransacoes.tsx` - Pagina de transacoes

### Arquivos a editar

- `src/components/layout/AppSidebar.tsx` - Adicionar menu ADVBOX
- `src/App.tsx` - Registrar novas rotas
- `supabase/config.toml` - Registrar Edge Function com `verify_jwt = false`

### Edge Function (`advbox-proxy`)

- Recebe parametro `endpoint` e `params` via query string
- Valida autenticacao do usuario via JWT (getClaims)
- Faz a chamada a `https://app.advbox.com.br/api/v1/{endpoint}` usando o token armazenado no secret `ADVBOX_API_TOKEN`
- Retorna a resposta da API ao frontend
- Inclui CORS headers para funcionar no navegador

### Hook `useAdvbox`

- Funcoes com React Query para cada recurso (clientes, processos, etc.)
- Paginacao e filtros como parametros
- Chamadas via `supabase.functions.invoke('advbox-proxy', ...)`

### Seguranca

- Token ADVBOX nunca exposto no frontend
- Todas as chamadas passam pela Edge Function autenticada
- Apenas usuarios logados conseguem acessar os dados