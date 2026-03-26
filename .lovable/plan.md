

## Plano: Submenu "INSS Administrativo" no Jurídico

### Resumo

Criar módulo completo para gestão de processos administrativos do INSS dentro do Jurídico, com 3 tabelas no banco, página com 2 abas (Registros + Configurações), automação de lembretes semanais e integração no sidebar/router.

### 1. Banco de Dados (3 migrações)

**Tabela `inss_administrativo`**
- `id` uuid PK, `user_id` uuid NOT NULL, `cliente` text NOT NULL, `cpf` text NOT NULL, `numero_protocolo` text NOT NULL, `pedido` text NOT NULL, `status` text NOT NULL default 'Aguardando análise', `observacoes` text, `created_at` timestamptz default now(), `updated_at` timestamptz default now()
- RLS: authenticated users can CRUD on own records; admins can see all
- Trigger `update_updated_at_column` on update

**Tabela `inss_alerta_config`**
- `id` uuid PK, `mensagem_automatica` text NOT NULL default 'Olá! Lembrete semanal: verificar os processos do INSS Administrativo pendentes e atualizar os status no sistema.', `envio_ativo` boolean default false, `dia_envio` text default 'terça-feira', `updated_at` timestamptz default now()
- Single row config, RLS for authenticated

**Tabela `inss_alerta_destinatarios`**
- `id` uuid PK, `nome` text NOT NULL, `telefone` text NOT NULL, `ativo` boolean default true, `created_at` timestamptz default now()
- RLS for authenticated, max 10 enforced in frontend

### 2. Hook `useInssAdministrativo.ts`

Hook com React Query para CRUD na tabela `inss_administrativo` (query, create, update, delete mutations), seguindo padrão existente do `usePrazos.ts`.

### 3. Hook `useInssAlertaConfig.ts`

Hook para gerenciar config de alerta (mensagem, ativo/inativo) e destinatários (CRUD com limite de 10).

### 4. Página `src/pages/juridico/InssAdministrativo.tsx`

**Aba Registros:**
- Tabela com colunas: Cliente, CPF, Protocolo, Pedido, Status, Data Cadastro, Ações
- Busca por nome/CPF/protocolo
- Filtros por pedido e status (selects)
- Dialog para criar/editar com campos: cliente, CPF (máscara), protocolo, pedido (select com opções definidas), status (select), observações
- Ações: editar, excluir (com confirmação)
- Validação de CPF no frontend

**Aba Configurações:**
- Textarea para mensagem automática
- Lista de destinatários (nome + telefone com máscara) com add/edit/remove, limite 10
- Toggle ativar/desativar automação
- Botões: Salvar, Enviar Teste, Enviar Agora

### 5. Edge Function `send-inss-reminder/index.ts`

- Recebe body com `{ test?: boolean, destinatarioId?: string }`
- Busca config e destinatários ativos
- Envia mensagem via Z-API (mesmo padrão do `zapi-send-message`)
- Registra log de envio
- Usado manualmente e pelo cron

### 6. Cron Job (pg_cron + pg_net)

- Agendar chamada semanal toda terça-feira às 09:00 BRT para `send-inss-reminder`

### 7. Integração no Sistema

- **Sidebar** (`AppSidebar.tsx`): adicionar `{ label: "INSS Administrativo", path: "/juridico/inss-administrativo" }` nos children do Jurídico
- **Router** (`App.tsx`): adicionar rota `/juridico/inss-administrativo` → `InssAdministrativo`

### Arquivos

| Arquivo | Ação |
|---------|------|
| Migration SQL | Criar 3 tabelas + RLS + trigger |
| `src/hooks/useInssAdministrativo.ts` | Criar hook CRUD |
| `src/hooks/useInssAlertaConfig.ts` | Criar hook config + destinatários |
| `src/pages/juridico/InssAdministrativo.tsx` | Criar página completa com 2 abas |
| `supabase/functions/send-inss-reminder/index.ts` | Edge function para envio Z-API |
| `src/components/layout/AppSidebar.tsx` | Adicionar item no menu Jurídico |
| `src/App.tsx` | Adicionar rota |
| pg_cron job (insert tool) | Agendar envio semanal |

