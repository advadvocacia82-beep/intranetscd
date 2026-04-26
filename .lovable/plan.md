## Plano: Finalizar Sistema de Mensagens Internas

### O que já está pronto ✅
- Tabelas (`conversations`, `conversation_participants`, `messages`, `message_deliveries`, `message_favorites`, `internal_message_templates`)
- Bucket `internal-messages` (privado) + RLS
- Hook `useMessaging` (CRUD, realtime, reply, edit, delete, grupos)
- Hook `useUnreadMessages` (contador global)
- Página `/comunicacao/mensagens` completa (1240 linhas) — áudio, anexos, templates, favoritos, busca, gerenciamento de grupo, status ✓/✓✓/✓✓ azul

### O que falta — esta etapa

---

### 1. Badge de não lidas no menu lateral

**Arquivo:** `src/components/layout/AppSidebar.tsx`

- Importar `useUnreadMessages`
- Adicionar prop `badge?: number` na interface dos children
- No item `{ label: "Mensagens", path: "/comunicacao/mensagens" }` exibir bolinha verde com o contador quando `total > 0`
- Renderizar a bolinha tanto no item filho quanto no header do grupo "Comunicação" (somando todas as não lidas)

---

### 2. Dropdown "Mensagens internas" no sino do TopBar

**Arquivo:** `src/components/layout/TopBar.tsx`

- Hoje o sino só mostra WhatsApp. Vou transformar o popover em **2 abas** (`Internas` | `WhatsApp`)
- Aba "Internas" usa `useUnreadMessages.perConversation` — lista as conversas com não lidas (avatar/iniciais, nome, contador, "há X minutos")
- Clicar em uma conversa → `navigate("/comunicacao/mensagens", { state: { openConversation: id } })` (a página já trata esse state)
- Badge vermelho/verde no sino soma WhatsApp + Internas
- Botão "Ver todas as mensagens" no rodapé da aba Internas

---

### 3. Notificações nativas do navegador (sem VAPID)

**Arquivo novo:** `src/hooks/useBrowserNotifications.tsx`

- Usa a **Web Notifications API nativa** (`Notification.requestPermission()` + `new Notification(...)`)
- Não precisa de VAPID, service worker nem secrets — funciona quando a aba está aberta (mesmo em background)
- No primeiro acesso à página de Mensagens, pergunta a permissão uma vez (e guarda flag em localStorage para não insistir)
- Inscreve em realtime de `messages` filtrando `sender_id != user.id` e dispara:
  - `Notification` nativa com nome do remetente + preview do conteúdo
  - Som curto (data URI `audio/wav`, sem precisar de arquivo extra)
  - Toast `sonner` se a aba estiver visível
- Clique na notificação → foca a aba e abre a conversa

**Integração:** chamar o hook em `AppLayout.tsx` (uma vez por sessão autenticada).

---

### 4. Título da aba com contador

**Arquivo novo:** `src/hooks/useDocumentTitleUnread.tsx`

- Quando `total > 0`, prefixa `document.title` com `(N) `
- Restaura o título original quando zera
- Usado em `AppLayout.tsx`

---

### 5. Geração de mensagens com IA (sem API key do usuário)

**Edge function nova:** `supabase/functions/ai-suggest-message/index.ts`

- Usa **Lovable AI Gateway** (`LOVABLE_API_KEY` já está nos secrets) com modelo `google/gemini-2.5-flash` — **gratuito e sem precisar de API key do usuário**
- Recebe: `{ context: string, tone: 'formal'|'casual'|'curto'|'detalhado', conversationHistory?: string[] }`
- Valida JWT em código, monta prompt em pt-BR ("Você é um assistente que sugere mensagens curtas para chat interno de um escritório jurídico...")
- Retorna `{ suggestion: string }`
- Trata 429 (rate limit) e 402 (créditos) com mensagens claras

**UI na página de Mensagens:**
- Botão **Sparkles** (✨) novo na barra de input, ao lado do botão de templates
- Popover com:
  - Textarea "Descreva o que você quer dizer..."
  - Select de tom (Formal / Casual / Curto / Detalhado)
  - Botão "Gerar sugestão" → preenche `newMessage` com o resultado (usuário ainda pode editar antes de enviar)
  - Botão "Refazer" para gerar outra versão
- Loader durante geração

---

### 6. Verificação de bugs nos recursos já implementados

Vou rodar uma varredura final em `Mensagens.tsx` e `useMessaging.tsx` checando:
- Subscription realtime sem leak (cleanup correto)
- `last_read_at` atualiza ao abrir conversa
- `message_deliveries` insere ao receber mensagem (✓✓)
- Edição/deleção respeitam regras (autor + admin, janela de 3h)
- Áudio: cleanup do MediaRecorder e do stream do microfone
- Upload: nomes sanitizados, content-type correto
- RLS: já validei nas migrações

Se encontrar problema, corrijo na mesma execução.

---

### 7. Arquivos afetados

| Arquivo | Ação |
|---|---|
| `src/components/layout/AppSidebar.tsx` | Badge no item Mensagens |
| `src/components/layout/TopBar.tsx` | Dropdown com 2 abas (Internas + WhatsApp) |
| `src/components/layout/AppLayout.tsx` | Montar hooks de notificação + título |
| `src/hooks/useBrowserNotifications.tsx` | **Novo** — Notification API nativa + som |
| `src/hooks/useDocumentTitleUnread.tsx` | **Novo** — prefixo `(N)` no title |
| `src/pages/comunicacao/Mensagens.tsx` | Botão IA na barra de input + popover |
| `supabase/functions/ai-suggest-message/index.ts` | **Nova edge function** com Lovable AI Gateway |

---

### 8. O que **não** entra (por enquanto)

- **Web Push real (VAPID + Service Worker)**: exige gerar par de chaves VAPID, configurar service worker, registrar subscription por dispositivo no banco e enviar via `web-push` na edge function. Não exige API key paga, mas é uma feature grande (~3 arquivos novos + migração de tabela `push_subscriptions`). A solução com **Notification API nativa** já cobre 90% dos casos (notifica enquanto a aba está aberta, mesmo em background ou outra janela). 
  - Posso adicionar VAPID em uma segunda etapa se quiser notificação **com a aba fechada** — me avise depois.

- **Caixinha de Desabafo** (era separado do chat no projeto de referência) — não foi pedido.