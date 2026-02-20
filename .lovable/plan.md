
# Correção: Mensagens WhatsApp não aparecem + Webhook + Duplicatas

## Diagnóstico realizado

### 1. Webhook (causa principal das mensagens não chegando)
O webhook da Z-API estava desconfigurado — acabei de reconfigurá-lo diretamente pelo sistema e todos os endpoints voltaram a funcionar corretamente. A URL `https://txopfbocqaznnirfvbvh.supabase.co/functions/v1/zapi-webhook` está ativa para receber mensagens, entregas e status.

### 2. Mensagens não aparecem ao selecionar conversa
A configuração `refetchOnMount: false` aplicada anteriormente no `QueryClient` impediu a correção do flickering — mas criou um novo problema: quando o usuário clica numa conversa para abrir o chat, o React Query **não busca** as mensagens porque considera que já foi montado antes. A query fica com `data: []` sem nunca ir ao banco buscar o histórico.

**Causa técnica:** `refetchOnMount: false` + `staleTime: 5 minutos` = se a query `["whatsapp_messages", convId]` já existiu antes (para outro convId), o React Query a trata como "fresh" e não faz novo fetch.

### 3. Duplicatas de conversas no banco
O banco tem múltiplas conversas para o mesmo número (ex: `559881252814` aparece 3x, `WhatsApp` com phone `0` aparece 4x). Isso ocorre porque o webhook cria uma nova conversa a cada mensagem quando não consegue fazer o match correto.

---

## O que será corrigido

### Correção A — `src/hooks/useWhatsapp.ts`: Corrigir `useMessages` para sempre buscar ao montar

O hook `useMessages` precisa de `staleTime: 0` e `refetchOnMount: true` **sobrepondo** os defaults globais, porque mensagens precisam ser sempre atualizadas quando uma conversa é aberta:

```ts
export function useMessages(conversationId: string | null) {
  const query = useQuery({
    queryKey: ["whatsapp_messages", conversationId],
    queryFn: async () => { ... },
    enabled: !!conversationId && !!user,
    staleTime: 0,           // sempre busca quando necessário
    refetchOnMount: true,   // busca sempre ao abrir uma conversa
  });
  // ...
}
```

Isso garante que ao clicar em qualquer conversa, as mensagens sejam carregadas imediatamente, independente do cache global.

### Correção B — `src/hooks/useWhatsapp.ts`: Realtime também escuta UPDATE além de INSERT

Atualmente o realtime só escuta `INSERT`. Quando o status de uma mensagem muda (enviada → entregue → lida), o banco faz `UPDATE` mas a tela não atualiza. Corrigir para escutar todos os eventos:

```ts
.on("postgres_changes", {
  event: "*",   // era "INSERT", agora captura INSERT, UPDATE, DELETE
  ...
})
```

### Correção C — `src/hooks/useWhatsapp.ts`: `useConversations` com staleTime menor

As conversas também precisam de staleTime menor para refletir novas mensagens chegando:

```ts
staleTime: 30 * 1000, // 30 segundos (era herdado dos 5 min globais)
```

### Correção D — Webhook: Adicionar botão "Reconfigurar Webhook" nas Configurações

Para que o usuário possa reconfigurar o webhook sempre que necessário (ex: após mudança de instância Z-API), adicionar um botão na aba Configurações que chama `zapi-setup-webhook` com feedback visual de sucesso/erro.

Atualmente o webhook foi reconfigurado manualmente mas o usuário não tem forma de fazer isso pela interface. Isso deve ser acessível.

**Arquivo:** `src/pages/whatsapp/ConfiguracoesTab.tsx`

### Correção E — Banco: Migration para remover conversas duplicadas

Limpar as duplicatas do banco consolidando conversas com o mesmo número. Para isso, a migration vai:
1. Manter apenas 1 conversa por número (a mais recente)
2. Remover as conversas duplicadas com phone `0` e nome `WhatsApp` que foram criadas incorretamente

### Correção F — Webhook: Melhorar deduplicação de conversas

No `zapi-webhook/index.ts`, a função `handleIncomingMessage` busca conversa existente por LID e depois por phone. O problema é que às vezes o `phone` vem como `0` quando a mensagem é do próprio número (fromMe). Adicionar guarda para não criar conversa com phone `0`:

```ts
// Não criar conversa se phone for "0" ou vazio e não houver LID
if (!phone || phone === "0") {
  if (!lid) return null;
}
```

---

## Arquivos a modificar

1. **`src/hooks/useWhatsapp.ts`** — `useMessages` com `staleTime: 0` + `refetchOnMount: true` + realtime `event: "*"`; `useConversations` com `staleTime: 30s`
2. **`src/pages/whatsapp/ConfiguracoesTab.tsx`** — Adicionar botão "Reconfigurar Webhook Z-API" com feedback
3. **`supabase/functions/zapi-webhook/index.ts`** — Guarda para não criar conversa com phone `0`
4. **Migration SQL** — Limpar conversas duplicadas/inválidas do banco

## Resultado esperado

- Mensagens aparecem imediatamente ao clicar em qualquer conversa
- Novas mensagens chegam em tempo real sem precisar recarregar
- Botão para reconfigurar o webhook na interface de Configurações
- Conversas duplicadas removidas e novas duplicatas prevenidas
