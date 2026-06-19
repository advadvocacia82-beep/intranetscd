## Diagnóstico

Tabela `public.intranet_agents` e fluxo em `src/pages/ia/AgentesIA.tsx`:

- **RLS INSERT** já permite qualquer usuário autenticado criar (`owner_id = auth.uid()`). ✅
- **RLS SELECT** mostra: agentes públicos+ativos, OU do próprio dono, OU para admin.
- **UI bloqueia indevidamente**: o switch "Público para todos" só aparece para admin, e no `handleSubmit` o código força `is_public: editing.is_public && isAdmin`. Resultado: usuários comuns só conseguem criar agentes privados (visíveis só para eles), o que dá a sensação de "não consegui criar / sumiu".
- **Erros silenciosos**: `toast.error(e.message)` não mostra `details/hint/code` do Postgres, dificultando diagnóstico real de falhas (RLS, NOT NULL, etc.).
- **`ai_training_documents`** (arquivos do agente) tem RLS por `user_id = auth.uid()`. Logo, se um usuário criar um agente "público" e anexar arquivos, **outros usuários não conseguem ler os arquivos** desse agente (o chat fica sem contexto). Precisa permitir leitura quando o `agent_id` pertence a um agente visível para o leitor.
- **GRANTs** estão OK via PUBLIC (verificado por `has_table_privilege`), mas vamos reforçar explicitamente para `authenticated`/`service_role`.

## Mudanças

### 1. Banco (migration)
- Reescrever política SELECT de `ai_training_documents` para incluir:
  - `user_id = auth.uid()` (mantém)
  - OR `agent_id IN (SELECT id FROM intranet_agents WHERE is_public AND is_active)` (qualquer um pode ler arquivos de agente público)
  - OR `agent_id IN (SELECT id FROM intranet_agents WHERE owner_id = auth.uid())` (dono do agente)
  - OR `has_role(auth.uid(),'admin')`
- Reforçar GRANTs explícitos em `intranet_agents` e `ai_training_documents` para `authenticated` e `service_role`.
- Garantir que `intranet_agents.tags` default `'{}'` e `max_tokens` default `4096` continuam (já estão).

### 2. UI — `src/pages/ia/AgentesIA.tsx`
- Mostrar o seletor de **Visibilidade para todos os usuários** (não só admin):
  - "Privado (somente eu)" — default
  - "Compartilhado com a equipe" (público)
- Remover o gate `&& isAdmin` em `is_public` no submit.
- Mensagem clara: "Qualquer usuário pode criar agentes. Agentes compartilhados ficam visíveis para toda a equipe."
- Melhorar `onError` da mutation para mostrar `error.message + error.details + error.hint + error.code`, para diagnóstico real quando algum usuário relatar falha.
- Após criar, mostrar toast com instrução: "Agente criado. Abra-o pela lista para conversar ou anexar documentos."

### 3. Validação
- Conferir que um usuário não-admin consegue:
  - Criar agente privado → aparece para ele.
  - Criar agente compartilhado → aparece para todos.
  - Anexar arquivos e que outro usuário consegue conversar com o agente compartilhado usando o contexto dos arquivos.
- Logs detalhados de erro caso algum usuário ainda falhe, para próxima iteração.

## Fora de escopo
- Não alterar lógica de chat (`AgenteChat.tsx`), edge functions, ou estilos globais.
- Não mexer em `whatsapp_agents` nem nos packs.
