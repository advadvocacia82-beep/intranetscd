
## Plano: Sistema Completo de Mensagens Internas

Vou portar o sistema completo de mensagens internas do projeto **Intranet Egg Nunes** para esta intranet, mantendo TODAS as funcionalidades:

- ✅ Conversas 1-1 e em grupo
- ✅ Realtime (mensagens chegam instantaneamente)
- ✅ Anexos (imagens, PDFs, documentos)
- ✅ Mensagens de áudio (gravação no microfone, player com 1x/1.5x/2x)
- ✅ Confirmação de entrega e leitura (✓ / ✓✓ / ✓✓ azul tipo WhatsApp)
- ✅ Notificações no sino do TopBar + contador no menu lateral
- ✅ Resposta a mensagens (reply)
- ✅ Editar/excluir mensagens
- ✅ Adicionar/remover participantes em grupos
- ✅ Mensagens favoritas
- ✅ Templates de mensagens reutilizáveis
- ✅ Busca dentro da conversa + filtro de não lidas
- ✅ Indicador online/offline (presença)
- ✅ Sair do grupo / excluir conversa (admin)

---

### 1. Migração SQL

**Tabelas novas:**

- **`conversations`** — id, name (null em 1-1), is_group, created_by, created_at, updated_at
- **`conversation_participants`** — id, conversation_id, user_id, joined_at, last_read_at, UNIQUE(conv, user)
- **`messages`** — id, conversation_id, sender_id, content, reply_to_id, is_edited, created_at, updated_at
- **`message_deliveries`** — message_id, user_id, delivered_at (PK composto) — para "✓✓"
- **`message_favorites`** — id, user_id, message_id, UNIQUE(user, message)
- **`internal_message_templates`** — id, user_id, title, content (separado do `message_templates` do WhatsApp para não conflitar)

**Função SECURITY DEFINER** `is_conversation_participant(_user_id, _conversation_id)` — usada pelas políticas RLS para evitar recursão.

**RLS:**
- `conversations`: SELECT/UPDATE/DELETE só para participantes ou criador; INSERT para autenticados.
- `conversation_participants`: SELECT/INSERT/UPDATE/DELETE com regras de participação e papel de criador.
- `messages`: SELECT/INSERT/UPDATE/DELETE só para participantes; autor edita/deleta o próprio; admin pode deletar tudo.
- `message_deliveries`: usuário insere o próprio; participantes da conversa veem.
- `message_favorites`: cada usuário gerencia os próprios.
- `internal_message_templates`: cada usuário gerencia os próprios.

**Realtime:** publicar `messages`, `message_deliveries`, `conversation_participants`.

**Storage:** criar bucket privado **`internal-messages`** (até 50MB, áudio + documentos + imagens) com policies RLS por `auth.uid()` na pasta.

---

### 2. Hook `src/hooks/useMessaging.tsx`

Porta direta do projeto de referência (~750 linhas), adaptado:

- `fetchConversations()` — busca conversas, dedupa 1-1, calcula unread_count exato.
- `fetchMessages(convId)` — busca + enriquece com sender + reply, marca como entregue (`message_deliveries`) e lido (`last_read_at`).
- `sendMessage(convId, content, replyToId?)` — insere mensagem, atualiza updated_at da conversa, dispara push via edge function.
- `createConversation(userIds, name?, isGroup)` — verifica conversa 1-1 existente antes de criar.
- `deleteConversation`, `editMessage`, `deleteMessage`.
- `addParticipants`, `removeParticipant`.
- **Subscription realtime única** por `user.id`: escuta INSERT em `messages`, `message_deliveries` e UPDATE em `conversation_participants` (para sincronizar leituras dos outros).

---

### 3. Hook `src/hooks/useUnreadMessages.tsx`

Conta total de não lidas de todas as conversas do usuário, com refresh em realtime — usado para badge no menu lateral e no sino do TopBar.

---

### 4. Página `src/pages/comunicacao/Mensagens.tsx`

Substitui o placeholder atual (5 linhas) pela implementação completa (~2400 linhas):

**Layout 2 colunas (com modo mobile):**

- **Coluna esquerda — Lista de conversas:**
  - Busca por nome/grupo
  - Filtro "Apenas não lidas"
  - Botão "Nova conversa" → dialog para selecionar 1+ usuários (1 = 1-1, 2+ = grupo com nome)
  - Cada conversa mostra avatar/iniciais, último texto, timestamp, badge de não lidas, indicador online
  - Menu (3 pontos): excluir conversa (admin/criador)

- **Coluna direita — Chat:**
  - Header com avatar + nome + status online + ações: gerenciar grupo, buscar mensagens, voltar (mobile)
  - Lista de mensagens com bolhas (verde para minhas, cinza para outras), timestamp, autor (em grupos), reply preview
  - Indicador de status (✓ enviada, ✓✓ entregue, ✓✓ azul lida) calculado a partir de `message_deliveries` e `last_read_at` dos outros participantes
  - **Mensagens de áudio**: player customizado com botões 1x/1.5x/2x e ícone Volume2
  - **Anexos**: imagens renderizam com preview + download; documentos com ícone + nome + download
  - Hover: estrela (favoritar), responder, editar (autor até 3h, admin sempre), excluir
  - Ações em massa para admin (limpar conversa)

- **Barra de input:**
  - Textarea (Enter envia, Shift+Enter quebra linha)
  - Botão emoji (já existe `EmojiPicker` no projeto? — caso contrário pulo)
  - Botão **anexar arquivo** (clip) — fila com preview de imagens
  - Botão **gravar áudio** (microfone): aperta para gravar, contador `mm:ss`, parar = envia, X = cancela
  - Botão **templates** (BookMarked) — popover com templates salvos + opção "Salvar como template"
  - Botão **enviar** (Send)
  - Banner "Respondendo a..." com X para cancelar

- **Dialogs:**
  - Nova conversa (lista de usuários ativos/aprovados, checkboxes, nome do grupo se 2+)
  - Gerenciar grupo (adicionar/remover membros, sair do grupo)
  - Salvar template / editar template
  - Confirmar exclusão de conversa/mensagem

---

### 5. Edge function `supabase/functions/notify-internal-message/index.ts`

Porta da função de referência **adaptada para a stack atual**:

- Em vez de Web Push (VAPID) — que requer secrets ainda não configurados — vou disparar notificação via **WhatsApp (Z-API já configurado)** se o destinatário tiver telefone cadastrado E habilitar notificação por WhatsApp em preferências (opcional, nice-to-have), OU simplesmente confiar na realtime + badge in-app + título da aba "(N) Nova mensagem".

- Para esta primeira versão: **somente notificação in-app** (badge no sino do TopBar + favicon/título com contador + toast quando a aba está em background). Sem edge function de push — evita exigir VAPID.

> Se quiser push real no navegador depois, adicionamos VAPID em uma segunda etapa.

---

### 6. Integração com TopBar e Sidebar

- **TopBar (`src/components/layout/TopBar.tsx`)**: adicionar segundo dropdown no sino com aba "Internas" mostrando conversas com não lidas (similar ao já existente para WhatsApp). Clicar leva para `/comunicacao/mensagens` com state `openConversation`.
- **AppSidebar (`src/components/layout/AppSidebar.tsx`)**: badge no item "Mensagens" com total de não lidas (usa `useUnreadMessages`).
- **Title da aba**: hook `useDocumentTitleUnread` que prefixa `(N)` no `document.title` quando há mensagens não lidas.

---

### 7. Arquivos afetados

| Arquivo | Ação |
|---|---|
| Migração SQL | Criar 6 tabelas + função + RLS + realtime + bucket storage |
| `src/hooks/useMessaging.tsx` | Novo (~750 linhas) |
| `src/hooks/useUnreadMessages.tsx` | Novo |
| `src/hooks/usePresence.tsx` | Novo (online/offline simples via realtime presence) |
| `src/hooks/useDocumentTitleUnread.tsx` | Novo |
| `src/pages/comunicacao/Mensagens.tsx` | **Reescrever** (placeholder → implementação completa) |
| `src/components/layout/TopBar.tsx` | Adicionar dropdown de mensagens internas |
| `src/components/layout/AppSidebar.tsx` | Badge de não lidas no item "Mensagens" |

---

### 8. O que **não** será portado nesta etapa (pra evitar escopo gigante)

- **Geração de mensagem por IA** (`generate-chat-message`) e transcrição de áudio para IA (`voice-to-text`) — depende de edge functions extras. Posso adicionar depois se quiser.
- **Caixinha de Desabafo** (`feedback_box`) — é outra feature do projeto de referência, separada do chat. Posso criar como módulo separado se pedir.
- **Web Push real (VAPID)** — fica no roadmap; por ora notificação in-app robusta.

Tudo o resto da lista que você mencionou (mensagens em grupo, notificação, confirmação de leitura, áudio, anexos) está coberto.
