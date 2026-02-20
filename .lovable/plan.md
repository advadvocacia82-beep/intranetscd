
# Diagnóstico e Correção: Mensagens WhatsApp salvas no user_id errado

## Causa Raiz Encontrada

O webhook `zapi-webhook` busca o `adminUserId` assim:

```ts
const { data: roleData } = await supabase
  .from("user_roles")
  .select("user_id")
  .eq("role", "admin")
  .limit(1)
  .single();
```

Existem **3 admins** no banco. O `limit(1)` sem `ORDER BY` retorna o **primeiro inserido** (`1d96955d...`). Mas você está logado como `39b3c288...`. As mensagens chegam, são salvas no banco, mas ficam invisíveis porque o RLS filtra por `user_id`.

Confirmado pelo banco: a conversa de teste que criei salvou com `user_id: 1d96955d...`, que não é o seu.

---

## Solução

### Correção 1 — `zapi-webhook/index.ts`: Resolver o user_id correto

Em vez de pegar "qualquer admin", o webhook vai resolver o proprietário correto **nessa ordem de prioridade**:

1. Buscar o `user_id` que tem `ai_assistant_config` ativo (tabela `ai_assistant_config` com `is_active = true`) — esse é o dono que configurou o WhatsApp
2. Se não encontrar, usar o admin com maior data de criação (`ORDER BY created_at DESC LIMIT 1`) — o mais recente, que provavelmente é o que está usando o sistema

```ts
// Prioridade 1: dono da configuração ativa do WhatsApp
const { data: aiConfig } = await supabase
  .from("ai_assistant_config")
  .select("user_id")
  .eq("is_active", true)
  .order("created_at", { ascending: false })
  .limit(1)
  .maybeSingle();

if (aiConfig?.user_id) {
  adminUserId = aiConfig.user_id;
} else {
  // Prioridade 2: admin mais recente
  const { data: roleData } = await supabase
    .from("user_roles")
    .select("user_id, created_at")
    .eq("role", "admin")
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  adminUserId = roleData.user_id;
}
```

### Correção 2 — Migration SQL: Mover conversas para o user_id correto

Todas as conversas e mensagens existentes estão salvas no `user_id` errado (`1d96955d...`). Precisamos migrar para o seu user_id (`39b3c288...`):

```sql
-- Atualizar conversas do admin antigo para o admin correto
UPDATE whatsapp_conversations 
SET user_id = '39b3c288-87df-46f1-acbb-c833c92b56f2'
WHERE user_id = '1d96955d-58cf-4060-8e7f-0803e2399bcd';

-- Atualizar mensagens
UPDATE whatsapp_messages
SET user_id = '39b3c288-87df-46f1-acbb-c833c92b56f2'
WHERE user_id = '1d96955d-58cf-4060-8e7f-0803e2399bcd';

-- Atualizar contatos
UPDATE whatsapp_contacts
SET user_id = '39b3c288-87df-46f1-acbb-c833c92b56f2'
WHERE user_id = '1d96955d-58cf-4060-8e7f-0803e2399bcd';
```

### Correção 3 — `ai_assistant_config`: Garantir que a config está no user_id correto

Verificar e corrigir o `ai_assistant_config` para também estar associado ao user_id correto, para que a Correção 1 funcione na próxima mensagem.

### Correção 4 — `useWhatsapp.ts`: Usar `refetchInterval` para polling de segurança

Adicionar um `refetchInterval` de 15 segundos como fallback no hook `useConversations` e `useMessages`, para garantir que mesmo se o realtime falhar, as mensagens apareçam dentro de 15 segundos.

---

## Arquivos a modificar

1. **`supabase/functions/zapi-webhook/index.ts`** — Resolver user_id pelo ai_assistant_config ativo, não pelo "primeiro admin"
2. **Migration SQL** — Migrar conversas/mensagens/contatos do user_id errado para o correto
3. **`src/hooks/useWhatsapp.ts`** — Adicionar `refetchInterval: 15000` como safety net

## Resultado esperado

- Mensagens chegam e aparecem imediatamente para o usuário correto
- Conversas existentes ficam visíveis
- Futuras mensagens sempre associadas ao dono do sistema WhatsApp
