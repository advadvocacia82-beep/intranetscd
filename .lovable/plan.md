# Plano — WhatsApp Comercial em Tempo Real + Agente Automático + Sync CRM

Escopo focado em `/comercial/whatsapp`. Reaproveita infraestrutura existente (`whatsapp_messages`, `whatsapp_conversations`, `crm_leads`, edge functions Z-API) em vez de criar tabelas paralelas — evita duplicação e quebra do que já funciona.

## 1. Tempo real (sem reload)

- Supabase Realtime channel em `whatsapp_messages` filtrado por `conversation.sector='comercial'` dentro de `ComercialWhatsApp.tsx`.
- Append incremental no estado local da conversa ativa (sem refetch da lista inteira).
- Atualizar `last_message_at` + `unread_count` da conversa via trigger já existente; UI escuta `whatsapp_conversations` UPDATE para reordenar sidebar.
- Cleanup do channel em unmount (regra do projeto sobre Realtime leak).

## 2. Persistência / logs

Reusar tabelas atuais — NÃO criar `commercial_wa_messages`/`commercial_wa_conversations` (duplicaria dados, quebraria webhooks Z-API, CRM, IA). Garantir que:

- `whatsapp_conversations.sector='comercial'` quando vier da instância comercial (já isolado).
- `whatsapp_conversations.contact_name`, `crm_lead_id` (novo campo) preenchidos pelo agente.
- `whatsapp_messages` segue como log único (direction = `is_from_contact`).

Migration mínima:

- `ALTER TABLE whatsapp_conversations ADD COLUMN crm_lead_id uuid REFERENCES crm_leads(id)`.
- `ALTER PUBLICATION supabase_realtime ADD TABLE whatsapp_messages, whatsapp_conversations` (se ainda não estiverem).

## 3. Agente automático 24/7

- Edge function nova `comercial-auto-agent` (verify_jwt=false) acionada por:
  - Trigger DB `trg_comercial_auto_agent` em INSERT de `whatsapp_messages` com `is_from_contact=true` e conversa do setor comercial — chama via `net.http_post` (mesmo padrão do `trg_comercial_auto_qualify`).
- Toggle global em `system_settings.key='comercial_auto_agent'` (ON/OFF) já controlado pelo header.
- Lógica:
  1. Se `conversation.contact_name` vazio E nenhuma mensagem outbound anterior → envia boas-vindas:
    "Olá! Seja bem-vindo ao escritório Dra. Sueli Pereira Dias. 😊 Posso te ajudar melhor? Qual seu nome, por favor?"  
     marca `conversation_state.awaiting_name=true`.
  2. Se `awaiting_name=true` na próxima inbound → extrai nome via Lovable AI (`google/gemini-3-flash-preview`), atualiza `contact_name`, limpa flag, dispara sync CRM, encaminha para `comercial-auto-qualify` existente.
  3. Envio via `zapi-send-message` (instância comercial) — reusa secrets `ZAPI_*_COMERCIAL`.

## 4. Sync CRM

- Helper SQL/edge `upsert_crm_lead_from_conversation(conversation_id)`:
  - Procura `crm_leads` por telefone; se inexistente cria com `origem='whatsapp_comercial'`, `status='novo'`.
  - Atualiza `nome`, `telefone`, `ultimo_contato=now()`.
  - Salva `crm_lead_id` na conversa.
- Chamado:
  - Quando nome é capturado.
  - Após cada mensagem outbound/inbound (atualiza `ultimo_contato`) — via trigger leve.
- Registra interação em `crm_lead_interacoes` (`tipo='whatsapp'`, snippet da mensagem).

## 5. Botão "Sincronizar mensagens"

- Botão no header do chat ativo → chama edge function `comercial-sync-messages`:
  - GET `/chat-messages-metadata` Z-API com paginação até cobrir últimas 50 msgs.
  - Upsert em `whatsapp_messages` por `external_id` (sem duplicar).
  - Retorna count inserido; UI mostra toast.

## 6. Arquivos a tocar

- `supabase/migrations/<ts>_comercial_realtime.sql` — coluna + publication + trigger.
- `supabase/functions/comercial-auto-agent/index.ts` — novo.
- `supabase/functions/comercial-sync-messages/index.ts` — novo.
- `supabase/functions/_shared/crm-upsert.ts` — helper compartilhado.
- `src/pages/comercial/ComercialWhatsApp.tsx` — realtime subscribe, botão sync, append incremental, mostrar `lead_name` capturado.
- `src/hooks/useComercialRealtime.ts` — novo hook isolado.

## 7. Segurança / regras do projeto

- RLS: novas colunas herdam policies existentes; nada novo a abrir.
- Realtime channel cleanup obrigatório (memo de billing).
- Não tocar em `/whatsapp` (atendimento Sueli) — isolamento por `sector`.
- Logs do agente em `whatsapp_ai_audit_log` (já existe).

## Entregável final

- Mensagens chegam em < 2s sem reload.
- Primeira inbound dispara boas-vindas automática se toggle ON.
- Nome capturado vira `contact_name` + cria/atualiza lead no CRM com `crm_lead_id` vinculado.
- Botão "Sincronizar" funcional sem duplicatas.
- Nada do `/whatsapp` Sueli é alterado.

Confirma que posso aplicar?