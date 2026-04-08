

## Plano: Refatorar Jurídico > Tarefas — ADVBOX + WhatsApp + Produtividade

### Resumo

Expandir o módulo existente `AdvboxTarefas` (que já consome a API ADVBOX via `useAdvboxPosts`) para incluir: colaboradores com WhatsApp cadastrado, envio de alertas via Z-API, histórico de envios, histórico de movimentações da tarefa, tela de detalhe completa, dashboard de produtividade e exportações.

---

### 1. Banco de Dados (4 tabelas novas)

**`colaboradores_advbox`** — cache local de colaboradores com campo WhatsApp
- `id` uuid PK, `advbox_user_id` int UNIQUE, `nome` text, `email` text, `setor` text, `cargo` text, `whatsapp` text, `ativo` boolean default true, `receber_alertas` boolean default true, `created_at`, `updated_at`
- RLS: authenticated CRUD

**`tarefas_whatsapp_envios`** — log de mensagens enviadas
- `id` uuid PK, `advbox_post_id` int, `colaborador_id` uuid FK, `numero_whatsapp` text, `mensagem` text, `status_envio` text, `retorno_api` jsonb, `erro_envio` text, `enviado_por` uuid FK auth.users, `sent_at` timestamptz default now(), `created_at`
- RLS: authenticated read/insert

**`tarefas_historico`** — timeline de eventos da tarefa
- `id` uuid PK, `advbox_post_id` int, `tipo_evento` text, `descricao` text, `usuario_id` uuid, `created_at`
- RLS: authenticated read/insert

**`tarefas_observacoes`** — comentários internos
- `id` uuid PK, `advbox_post_id` int, `texto` text, `usuario_id` uuid, `created_at`
- RLS: authenticated CRUD

Trigger `update_updated_at_column` em `colaboradores_advbox`.

---

### 2. Sincronizar Colaboradores do ADVBOX

- Hook `useColaboradoresAdvbox` que:
  - Carrega dados de `colaboradores_advbox` (Supabase)
  - Tem função `sincronizar()` que busca `useAdvboxUsers()` (settings) e faz upsert no banco local
  - Permite editar `whatsapp`, `setor`, `cargo`, `ativo`, `receber_alertas`

---

### 3. Refatorar a Página Principal (3 abas)

Transformar `src/pages/juridico/Tarefas.tsx` (que já aponta para AdvboxTarefas) em página com **3 abas**:

**Aba 1: Tarefas** (listagem principal)
- Manter consumo da API ADVBOX via `useAdvboxPosts`
- Expandir colunas: Status, Tarefa, Processo, Responsável(eis), Enviado por, Início, Prazo, Prioridade, Flags, WhatsApp enviado, Ações
- Cruzar responsáveis com `colaboradores_advbox` para saber se tem WhatsApp
- Filtros: busca texto, status (pendente/concluída), prioridade (urgente/importante), responsável, atrasadas
- Ações por tarefa: Ver Detalhes (drawer), Enviar WhatsApp, Marcar concluída
- Paginação existente mantida
- Botão "Sincronizar" para refresh

**Aba 2: Colaboradores**
- Tabela de `colaboradores_advbox`
- Botão "Sincronizar com ADVBOX"
- Edição inline de WhatsApp, setor, cargo
- Toggle ativo/receber alertas
- Indicador visual de quem tem WhatsApp cadastrado

**Aba 3: Produtividade**
- KPI cards: total tarefas, concluídas, pendentes, atrasadas, % no prazo
- Gráfico por status (pizza/donut)
- Gráfico por colaborador (barras horizontais)
- Ranking de produtividade (tabela)
- Dados calculados a partir dos posts ADVBOX carregados

---

### 4. Drawer de Detalhe da Tarefa

Componente `TarefaDetalheDrawer` com:
- Dados completos da tarefa ADVBOX
- Remetente e responsável(eis) com badge
- Prazo com indicador de atraso
- Botão "Enviar WhatsApp" (para cada responsável com WhatsApp)
- Botão "Marcar Concluída"
- Botão "Adicionar Observação"
- Timeline do histórico (`tarefas_historico`)
- Histórico de mensagens WhatsApp (`tarefas_whatsapp_envios`)

---

### 5. Envio de WhatsApp

- Reutilizar edge function existente `zapi-send-message` (action send-text)
- No frontend, ao clicar "Enviar WhatsApp":
  1. Buscar colaborador no banco local
  2. Verificar se tem WhatsApp — se não, alertar
  3. Montar mensagem com template (título, processo, descrição, prazo, remetente)
  4. Invocar `zapi-send-message` via `supabase.functions.invoke`
  5. Salvar registro em `tarefas_whatsapp_envios`
  6. Salvar evento em `tarefas_historico`
- Hook `useTarefaWhatsapp` para encapsular essa lógica

---

### 6. Exportações

- CSV da lista de tarefas (já existe `ExportButtons`)
- CSV do histórico de envios
- CSV da produtividade

---

### 7. Hooks Novos

| Hook | Função |
|------|--------|
| `useColaboradoresAdvbox` | CRUD colaboradores + sync ADVBOX |
| `useTarefaWhatsapp` | Envio WhatsApp + log |
| `useTarefaHistorico` | Read/insert histórico |
| `useTarefaObservacoes` | CRUD observações |

---

### 8. Arquivos

| Arquivo | Ação |
|---------|------|
| Migration SQL | Criar 4 tabelas + RLS + trigger |
| `src/hooks/useColaboradoresAdvbox.ts` | Criar |
| `src/hooks/useTarefaWhatsapp.ts` | Criar |
| `src/hooks/useTarefaHistorico.ts` | Criar |
| `src/hooks/useTarefaObservacoes.ts` | Criar |
| `src/pages/advbox/AdvboxTarefas.tsx` | Refatorar completamente (3 abas + drawer) |
| `src/components/juridico/TarefaDetalheDrawer.tsx` | Criar |

A rota em `App.tsx` e o sidebar **não precisam mudar** — já apontam corretamente para este componente.

