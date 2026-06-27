## Causa raiz

Z-API envia `phone: "<lid>@lid"` (ex: `221423364796483@lid`) em mensagens `fromMe=true` originadas pelo WhatsApp Business companion (celular). O webhook só strippa não-dígitos, gera um "telefone" de 15 dígitos e cria uma **conversa nova** separada da real (`559884641079`). Resultado:

- 2 cards "Leonardo" no `/comercial/whatsapp` (real + fantasma `@lid`)
- Mensagens enviadas pelo celular caem no fantasma; mensagens recebidas caem na real → painel direito aparece sem histórico coerente
- `crm-analyze-lead` lê só uma das conversas → pipeline fica fora de etapa

## Correções

### 1. `supabase/functions/zapi-multi-webhook/index.ts` — não criar conversa por `@lid`
- Detectar `payload.phone` terminado em `@lid` (ou `payload.chatLid` presente sem phone real).
- Quando for `@lid`:
  - Extrair `lidDigits` do `phone`.
  - Tentar resolver a conversa real, em ordem:
    1. `whatsapp_conversations` onde `chat_lid = lidDigits` (nova coluna; ver passo 2).
    2. Mesma `sector`, `contact_name` igual a `payload.chatName`/`senderName` (case-insensitive, trim), pegando a mais recente com `contact_phone` ≠ lid.
    3. Última conversa do setor com qualquer mensagem inbound nas últimas 24 h cujo `chatName` bata.
  - Se resolveu: salvar a mensagem nessa conversa e **gravar `chat_lid = lidDigits`** para acelerar próximas resoluções.
  - Se não resolveu: **NÃO criar conversa nova**; logar `skipped: lid_unresolved` e retornar 200.
- Mesma regra para `MessageStatusCallback` com `phone` `@lid`: ignorar update de status se não houver conversa correspondente.

### 2. Migration: coluna `chat_lid`
- `ALTER TABLE whatsapp_conversations ADD COLUMN chat_lid text;`
- Índice parcial `CREATE INDEX ... ON whatsapp_conversations(chat_lid) WHERE chat_lid IS NOT NULL;`
- Sem mudança de RLS/grants (já cobertos pela policy existente).

### 3. Migration de merge dos fantasmas existentes
- Para cada par `(real, fantasma)` no mesmo `sector` onde `fantasma.contact_phone` tem ≥ 15 dígitos e `real.contact_phone` < 15 dígitos com mesmo `contact_name`:
  - `UPDATE whatsapp_messages SET conversation_id = real.id WHERE conversation_id = fantasma.id;`
  - Mover `whatsapp_chat_internal_notes`, `whatsapp_conversation_assignees`, `whatsapp_conversation_summaries` para a conversa real.
  - `UPDATE whatsapp_conversations SET chat_lid = fantasma.contact_phone, last_message_at = GREATEST(...) WHERE id = real.id;`
  - `DELETE FROM whatsapp_conversations WHERE id = fantasma.id;`
- Caso específico atual: merge `bed5fc03-…` (LID `221423364796483`) → `2d2180fb-…` (`559884641079`).

### 4. `supabase/functions/zapi-send-message/index.ts` — gravar outbound imediatamente
- Confirmar que ao enviar do front, a função insere a row em `whatsapp_messages` com `conversation_id` correto e `is_from_contact=false` antes de chamar a Z-API (não depender só do webhook). Se já faz, manter; se não, adicionar — assim a UI mostra a mensagem na hora e o `@lid` que volta no callback fica como no-op por `zapi_message_id` duplicado.

### 5. Realtime / UI
- Garantir `ALTER PUBLICATION supabase_realtime ADD TABLE whatsapp_messages, whatsapp_conversations;` (idempotente).
- Em `src/pages/whatsapp/ConversasTab.tsx`: revalidar a query do painel ao receber evento Realtime de `whatsapp_messages` filtrado pelo `conversation_id` selecionado (se ainda não estiver).

### 6. Pipeline (`crm-analyze-lead`)
- Nenhuma mudança de lógica: depois do merge ele passa a ler o histórico completo da conversa única e reclassifica corretamente. Disparar uma reanálise pontual para o lead do Leonardo após o merge (chamar `crm-analyze-lead` com o `lead.id`).

## Validação

1. Após merge: `/comercial/whatsapp` mostra **1 card** Leonardo com todas as mensagens (recebidas + enviadas) no painel direito, ordem cronológica.
2. Mandar nova mensagem do celular do escritório → webhook recebe `@lid`, resolve para a conversa existente, NÃO cria fantasma; mensagem aparece no painel em < 2 s.
3. Cliente responde → mesma conversa, sem duplicar.
4. `/comercial/crm` mostra o lead na etapa correta (`agendamento_marcado` ou `em_atendimento`, conforme última troca).
5. `SELECT COUNT(*) FROM whatsapp_conversations WHERE sector='comercial' AND contact_name ILIKE 'leonardo%'` retorna `1`.
