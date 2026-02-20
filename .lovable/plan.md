
# Central de Atendimento WhatsApp (Z-API)

## Visão Geral

Implementação completa de um sistema de atendimento via WhatsApp integrado à intranet, utilizando a API Z-API para envio/recebimento de mensagens, Lovable AI (google/gemini-2.5-flash) como IA de atendimento, e Lovable Cloud para persistência de dados em tempo real.

---

## Antes de começar: Secrets necessários

Antes de implementar as edge functions, será necessário configurar três secrets no ambiente:

- `ZAPI_INSTANCE_ID` — ID da instância Z-API (ex: `3A...`)
- `ZAPI_TOKEN` — Token da instância Z-API
- `ZAPI_CLIENT_TOKEN` — Token de segurança da conta Z-API (Account Security Token)

O `LOVABLE_API_KEY` já está disponível automaticamente.

---

## Etapa 1 — Banco de Dados (10 tabelas com RLS)

Criar uma migration SQL com todas as tabelas descritas:

**Tabelas a criar:**
- `whatsapp_conversations` — conversas por contato/canal
- `whatsapp_messages` — mensagens de cada conversa
- `whatsapp_contacts` — cadastro de contatos
- `ai_assistant_config` — configuração do agente de IA
- `ai_training_documents` — base de conhecimento da IA
- `ai_intents` — intenções/gatilhos automáticos
- `message_templates` — templates de mensagens
- `quick_responses` — atalhos de resposta rápida
- `scheduled_messages` — mensagens agendadas
- `conversation_assignees` — responsáveis por conversa

**Políticas RLS (Row Level Security):**
Todas as tabelas terão RLS habilitado. As políticas seguirão o padrão: o usuário autenticado acessa apenas seus próprios dados (`user_id = auth.uid()`). O admin (via `has_role`) terá acesso irrestrito.

**Realtime:**
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_conversations;
```

---

## Etapa 2 — Edge Functions (6 funções)

### `zapi-webhook`
- Recebe eventos do Z-API via POST
- Identifica contato por LID primeiro, depois por telefone
- Cria/atualiza `whatsapp_conversations` e `whatsapp_messages`
- Detecta áudio (campo `audio` ou `ptt`) e salva URL
- Detecta pedido de atendimento humano e desativa bot
- Deduplicação por `zapi_message_id`
- Chama `zapi-ai-respond` para mensagens recebidas (quando IA ativa)
- `verify_jwt = false` (webhook público do Z-API)

### `zapi-send-message`
- Envia texto, imagem, documento e áudio
- Suporta envio por LID ou telefone
- Usa `Client-Token` no header para autenticar no Z-API
- Salva mensagem enviada no banco (`is_from_contact = false`)
- `verify_jwt = false`

### `zapi-ai-respond`
- Cooldown de 5s para evitar duplicatas
- Transcreve áudio via Lovable AI (gemini-2.5-flash)
- Busca treinamentos, intenções e histórico das últimas 10 mensagens
- Chama Lovable AI com contexto completo (max_tokens: 450)
- Divide respostas longas (>900 chars) com delay de 1s entre blocos
- Anti-repetição de saudações em conversas em andamento
- Salva resposta e envia via `zapi-send-message`
- `verify_jwt = false`

### `zapi-setup-webhook`
- Configura automaticamente os webhooks no Z-API via PUT
- Retorna a URL configurada para exibição na UI
- `verify_jwt = false`

### `zapi-sync-history`
- Importa histórico de conversas e mensagens do Z-API
- Deduplicação por `zapi_message_id`
- Retorna contagem de itens importados

### `send-scheduled-messages`
- Cron: busca mensagens com `status='pending'` e `scheduled_at <= now()`
- Envia via `zapi-send-message` e atualiza status

**Atualização no `supabase/config.toml`:**
```toml
[functions.zapi-webhook]
verify_jwt = false

[functions.zapi-send-message]
verify_jwt = false

[functions.zapi-ai-respond]
verify_jwt = false

[functions.zapi-setup-webhook]
verify_jwt = false

[functions.zapi-sync-history]
verify_jwt = false

[functions.send-scheduled-messages]
verify_jwt = false
```

---

## Etapa 3 — Hook de dados: `useWhatsapp.ts`

Centralizar toda a lógica de dados em `src/hooks/useWhatsapp.ts`:

- `useConversations(channel?)` — lista conversas com realtime
- `useMessages(conversationId)` — mensagens com realtime
- `useContacts()` — CRUD de contatos
- `useAiConfig()` — config da IA
- `useTrainingDocs()` — CRUD de documentos de treinamento
- `useIntents()` — CRUD de intenções
- `useTemplates()` — CRUD de templates
- `useQuickResponses()` — CRUD de atalhos
- `useScheduledMessages()` — agendamentos
- `useSendMessage()` — mutation que chama `zapi-send-message`
- `useAssignees(conversationId)` — responsáveis

---

## Etapa 4 — Página Principal: `/whatsapp`

**Arquivo:** `src/pages/whatsapp/CentralAtendimento.tsx`

### Estrutura de abas (6 abas principais):

```text
[Conversas] [Inteligência Artificial] [Contatos] [Analytics] [Canais] [Configurações]
```

---

### Aba 1 — Conversas

Layout de 3 colunas (lista | chat | detalhes):

**Lista de Conversas (280px):**
- Sub-abas WhatsApp / Instagram
- Avatar (foto ou inicial)
- Nome, preview última mensagem, timestamp relativo
- Badge de não lidas, ícone do canal
- Estrela para favoritar, tags
- Filtro: busca, responsável, favoritos
- Botão "Nova Conversa" (dialog com telefone + mensagem)
- Botão "Sincronizar Leads" (importa leads do CRM)
- Botão "Sincronizar Histórico" (chama `zapi-sync-history`)

**Painel de Mensagens:**
- Header: nome, foto, telefone, status online, tags
- Histórico com scroll automático
- Mensagens do contato à esquerda (bg muted), enviadas à direita (bg primary)
- Badge "IA" em mensagens automatizadas
- Suporte a "Ver mais / Ver menos" em mensagens longas
- Player de áudio para mensagens de voz
- Área de composição:
  - Input texto (Enter = enviar)
  - Botão microfone (gravar OGG/WebM → base64)
  - Botão anexar (imagem/documento)
  - Dropdown de templates
  - Botão enviar

**Sidebar de Detalhes (colapsável):**
- Nome editável, telefone, lead vinculado
- Toggle IA ativa/desativada para esta conversa
- Responsáveis (assignees)
- Tags
- Notas

**Mobile:** lista e painel nunca aparecem juntos; botão "Voltar" no painel.

---

### Aba 2 — Inteligência Artificial (4 sub-abas)

**Perfil:** nome do agente, empresa, descrição, propósito, estilo de comunicação

**Trabalho:** toggle ativar/desativar globalmente, delay, digitando, assinar nome, emojis, dividir mensagens longas, timeout de inatividade

**Treinamentos:** lista de documentos de conhecimento com CRUD; upload de PDF/TXT

**Intenções:** criar ações automáticas por palavras-chave (enviar mensagem ou abrir link)

---

### Aba 3 — Contatos

- Lista com busca, add/edit/delete
- Tags, toggle "Bot desativado", notas
- Botão "Iniciar Conversa"

---

### Aba 4 — Analytics

- KPIs: total conversas, mensagens, taxa de resposta IA
- Gráfico de mensagens por dia (últimos 30 dias) via Recharts
- Divisão por canal (WhatsApp vs Instagram)

---

### Aba 5 — Canais

- Instagram DM e Facebook Messenger
- Token de acesso, Page ID, toggle ativo

---

### Aba 6 — Configurações (6 sub-abas)

- **Geral:** nome da empresa, logo, fuso horário
- **Avançado:** limites, timeouts
- **Respostas Rápidas:** CRUD de atalhos (`/oi`, `/tchau` etc.)
- **Templates:** CRUD de templates com tipo de arquivo
- **Agendamentos:** lista de mensagens agendadas, criar/cancelar
- **Webhook:** URL do webhook, botão "Configurar Automaticamente" (chama `zapi-setup-webhook`), status de conexão Z-API

---

## Etapa 5 — Navegação e Roteamento

**Sidebar (`AppSidebar.tsx`):**
Adicionar novo item antes de "Autenticador":
```
{ label: "WhatsApp", icon: MessageCircle, path: "/whatsapp" }
```

**`App.tsx`:**
```tsx
<Route path="/whatsapp" element={<CentralAtendimento />} />
```

---

## Arquivos a criar/modificar

**Criar:**
- `supabase/migrations/[timestamp]_whatsapp_system.sql`
- `supabase/functions/zapi-webhook/index.ts`
- `supabase/functions/zapi-send-message/index.ts`
- `supabase/functions/zapi-ai-respond/index.ts`
- `supabase/functions/zapi-setup-webhook/index.ts`
- `supabase/functions/zapi-sync-history/index.ts`
- `supabase/functions/send-scheduled-messages/index.ts`
- `src/hooks/useWhatsapp.ts`
- `src/pages/whatsapp/CentralAtendimento.tsx`

**Modificar:**
- `supabase/config.toml` (adicionar 6 novas funções)
- `src/App.tsx` (adicionar rota `/whatsapp`)
- `src/components/layout/AppSidebar.tsx` (adicionar item WhatsApp)

---

## Detalhes Técnicos Importantes

**Identificação por LID:**
O Z-API retorna `sender` no formato `5511999999999@s.whatsapp.net` ou `xxxxx@lid`. A lógica de busca de conversas verifica LID primeiro (`contact_lid = ?`), depois telefone (`contact_phone = ?`), garantindo que conversas não se dupliquem.

**Envio de Áudio:**
O frontend grava em WebM via `MediaRecorder`, converte para base64 e envia para `zapi-send-message` que chama o endpoint `/send-audio` do Z-API.

**Realtime:**
Mensagens e conversas têm subscriptions realtime que atualizam automaticamente a UI sem polling, via canal `postgres_changes` do Supabase.

**Anti-repetição de IA:**
O `zapi-ai-respond` verifica se já existe uma mensagem com `is_ai_response=true` para o mesmo `zapi_message_id` antes de responder, e implementa um lock via variável em memória com TTL de 5s.

**RLS para Webhook:**
O `zapi-webhook` usa o service role key (via `SUPABASE_SERVICE_ROLE_KEY`) para operações no banco, pois não há sessão de usuário — é uma chamada externa do Z-API.

**Sequência de implementação:**
1. Migration SQL (banco + RLS + realtime)
2. Edge functions (webhook, send, AI, setup, sync, cron)
3. Hook `useWhatsapp.ts`
4. Página `CentralAtendimento.tsx`
5. Sidebar + roteamento
