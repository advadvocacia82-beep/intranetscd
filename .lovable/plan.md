
# Correção Definitiva: Mensagens WhatsApp + Multi-instância Z-API

## Diagnóstico Definitivo (baseado na análise do banco de dados)

### O que foi descoberto

Após análise minuciosa:

1. **O webhook funciona perfeitamente** — Um teste direto confirmou: ao enviar um payload para o `zapi-webhook`, a mensagem foi salva corretamente no `user_id` certo (`39b3c288...`). O código está correto.

2. **O Z-API real nunca entregou nenhum webhook** — O banco tem apenas 4 registros em `whatsapp_webhook_logs`, todos de testes manuais. Nenhuma mensagem real chegou. Isso indica que a **URL do webhook no Z-API estava incorreta ou desatualizada**.

3. **A mensagem "falsa" que aparece** — Vem do `zapi-sync-history`, que usa `limit(1)` sem `ORDER BY created_at`, capturando o admin errado (`1d96955d`) e criando conversas/mensagens duplicadas no user_id errado.

4. **O webhook foi reconfigurado agora** — Ao executar `zapi-setup-webhook`, o Z-API respondeu `allOk: true`, confirmando que a URL `https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/zapi-webhook` foi registrada com sucesso em todos os endpoints relevantes.

### Causa das mensagens "fantasmas"

O `zapi-sync-history` tem este código problemático:

```ts
const { data: roleData } = await supabase
  .from("user_roles")
  .select("user_id")
  .eq("role", "admin")
  .limit(1)
  .single(); // ← sem ORDER BY, pega qualquer admin
```

Isso cria conversas e mensagens atribuídas ao admin errado, que aparecem como mensagens "não enviadas" por você.

---

## O que será feito

### Parte 1 — Correção dos problemas de mensagem

**1a. Corrigir `zapi-sync-history/index.ts`**
Usar a mesma lógica do webhook: priorizar `ai_assistant_config` ativo, depois admin mais recente.

**1b. Limpar dados duplicados no banco**
Migration SQL para:
- Excluir conversas e mensagens criadas com o `user_id` errado (`1d96955d...`) que não têm histórico real
- Manter apenas as conversas do user_id correto (`39b3c288...`)

**1c. Garantir realtime nas tabelas** 
Verificar e ativar `supabase_realtime` para `whatsapp_conversations` e `whatsapp_messages` se ainda não estiver ativo.

---

### Parte 2 — Multi-instância Z-API

A tabela `whatsapp_agents` já existe com as colunas certas:
- `zapi_instance_id`, `zapi_token`, `phone_number`, `is_default`, etc.

O que precisa ser construído:

**2a. Migration SQL — adicionar `client_token` aos agentes**
A Z-API exige 3 credenciais: `instance_id`, `token` e `client_token`. A tabela atual não tem `client_token`.

```sql
ALTER TABLE whatsapp_agents ADD COLUMN IF NOT EXISTS zapi_client_token text;
ALTER TABLE whatsapp_agents ADD COLUMN IF NOT EXISTS webhook_configured boolean DEFAULT false;
ALTER TABLE whatsapp_agents ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;
```

**2b. Nova edge function `zapi-multi-webhook/index.ts`**
Uma nova função de webhook que:
- Recebe o payload
- Identifica qual agente/instância enviou (por header ou parâmetro `instanceId` na URL)
- Resolve o `user_id` pelo `whatsapp_agents` table
- Roteia o evento para os handlers corretos

```
URL do webhook por agente:
https://.../functions/v1/zapi-multi-webhook?instanceId=XXXXX
```

**2c. Nova edge function `zapi-agent-setup/index.ts`**
Para configurar o webhook de um agente específico usando as credenciais dele.

**2d. UI — Nova aba "Instâncias" em ConfiguracoesTab**
Permite adicionar/editar agentes com seus respectivos:
- Nome do agente
- Instance ID da Z-API
- Token da Z-API
- Client Token da Z-API
- Número de telefone
- Botão "Configurar Webhook" para aquela instância específica

**2e. Conversas vinculadas ao agente**
Cada conversa pode ter um `agent_id` (já existe na tabela). O painel de conversas filtra ou mostra por agente quando houver múltiplos.

---

## Arquivos a criar/modificar

### Correções imediatas (Parte 1):
1. **`supabase/functions/zapi-sync-history/index.ts`** — Corrigir resolução do `adminUserId`
2. **Migration SQL** — Limpar dados duplicados do `user_id` errado e ativar realtime

### Multi-instância (Parte 2):
3. **Migration SQL** — Adicionar colunas `zapi_client_token`, `is_active`, `webhook_configured` à tabela `whatsapp_agents`
4. **`supabase/functions/zapi-multi-webhook/index.ts`** — Nova função de webhook por agente
5. **`supabase/functions/zapi-agent-setup/index.ts`** — Configurar webhook de um agente específico
6. **`src/pages/whatsapp/ConfiguracoesTab.tsx`** — Nova aba "Instâncias" com formulário para gerenciar agentes/instâncias Z-API
7. **`src/hooks/useWhatsapp.ts`** — Atualizar `useAgents` para incluir as novas colunas

## Resultado esperado

- Mensagens reais chegam imediatamente via Z-API webhook
- Não há mais mensagens fantasma de user_id errado
- É possível adicionar múltiplos números WhatsApp, cada um com sua instância Z-API e agente de IA dedicado
- Cada instância tem seu próprio webhook configurável individualmente
