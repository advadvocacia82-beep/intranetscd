## Diagnóstico

Confirmei no banco: `whatsapp_conversations` tem **936 linhas em `sector='atendimento'` e 0 em `sector='comercial'`**. A página `/comercial/whatsapp` filtra por `sector='comercial'`, por isso aparece "Nenhuma conversa".

Três causas independentes:

1. **Webhook da instância Comercial não foi registrado na Z-API.** Existe `zapi-setup-webhook` que aceita `{sector:"comercial"}` e configura os 7 callbacks apontando pro `zapi-multi-webhook?instanceId=<COMERCIAL>`, mas nunca foi chamado para essa instância. Sem isso, **nenhuma mensagem nova entra** — nem aparece em tempo real, nem cria conversa.
2. **`comercial-sync-messages` só puxa histórico de conversas que JÁ existem em `whatsapp_conversations` com `sector='comercial'`.** Como nenhuma existe, o botão "Sincronizar" não traz nada do WhatsApp. Falta um passo "listar chats da Z-API Comercial → criar conversas".
3. **Auto-resposta ignora o "Agente IA" selecionado no header.** O trigger `trg_comercial_auto_agent` chama `comercial-auto-agent`, que só manda boas-vindas fixas + extrai nome. Nunca usa o agente escolhido no dropdown nem responde de fato com Gemini ao restante da conversa.

## Plano (3 fixes)

### Fix 1 — Registrar webhook da Z-API Comercial automaticamente
- Adicionar botão **"Configurar webhook"** no header de `/comercial/whatsapp` (ao lado de "Testar conexão") que invoca `zapi-setup-webhook` com `{ sector: "comercial" }` e mostra dialog com `persisted_count/7`.
- Rodar a chamada uma vez no momento da implementação para já deixar configurado.
- Resultado: toda mensagem nova entrante na instância Comercial passa a chegar em `zapi-multi-webhook`, que já cria a conversa com `sector='comercial'` e insere a mensagem (lógica já existe e está correta).

### Fix 2 — Backfill de conversas + mensagens históricas
Estender `comercial-sync-messages` (mesma função, mesmo botão "Sincronizar") para:
1. Antes do loop atual, chamar `GET /chats?page=1&pageSize=50` da Z-API Comercial.
2. Para cada chat retornado, fazer `upsert` em `whatsapp_conversations` com `sector='comercial'`, `contact_phone`, `contact_name` (do `name`/`pushName`) e `last_message_at`.
3. Depois, para cada conversa (novas + já existentes), continuar o fluxo atual de `GET /chat-messages/{phone}` e upsert em `whatsapp_messages` por `zapi_message_id`.
4. Retornar `{ chats_imported, conversations_touched, messages_imported }`.

Realtime do front já invalida queries — assim que rodar o "Sincronizar", a lista popula sem reload.

### Fix 3 — Auto-agent usando o agente selecionado (Gemini)
Reescrever `comercial-auto-agent` para:
1. Ler `system_settings.comercial_auto_agent` (toggle on/off) **e** `system_settings.comercial_auto_qualify.agent_id` (agente escolhido no dropdown do header).
2. Manter passo de boas-vindas + captura de nome quando `contact_name` estiver vazio.
3. Para mensagens seguintes, buscar o agente em `whatsapp_ai_agents_pack` pelo `agent_id`, montar prompt com `system_prompt` + últimas 10 mensagens da conversa, chamar `https://ai.gateway.lovable.dev/v1/chat/completions` com `model: google/gemini-3-flash-preview`, enviar resposta via Z-API Comercial e registrar como `is_ai_response=true`.
4. Se nenhum `agent_id` selecionado → apenas captura nome e para (comportamento atual), com log claro.

Trigger DB `trg_comercial_auto_agent_ins` já dispara em todo `INSERT` inbound do setor — não precisa mexer.

## Detalhes técnicos

- Arquivos editados:
  - `src/pages/comercial/ComercialWhatsApp.tsx` — botão "Configurar webhook" + dialog de resultado.
  - `supabase/functions/comercial-sync-messages/index.ts` — adicionar etapa `/chats` antes do loop atual.
  - `supabase/functions/comercial-auto-agent/index.ts` — usar agente selecionado + Gemini para responder.
- Sem mudanças em schema, RLS ou rotas. Sem tocar `/whatsapp` (Sueli/atendimento).
- Validação: após deploy, clicar "Configurar webhook" (esperar `persisted_count: 7`), depois "Sincronizar" (esperar `messages_imported > 0`), depois mandar uma mensagem real no número Comercial e ver chegando em tempo real + resposta automática do agente.

## Entregáveis
1. Webhook Comercial registrado e persistido nos 7 callbacks da Z-API.
2. Conversas e mensagens históricas aparecendo em `/comercial/whatsapp`.
3. Mensagens novas chegando em tempo real e sendo respondidas pelo agente selecionado via Gemini.