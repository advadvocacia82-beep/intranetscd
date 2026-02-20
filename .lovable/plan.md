
# Correção de Dois Problemas: Recarregamento e Mensagens WhatsApp

## Problema 1 — Página recarrega ao voltar para a aba

### Causa raiz real

O `refetchOnWindowFocus: false` foi aplicado corretamente no React Query, mas o problema **não está no React Query**. Está no hook `useUserRole` que usa `useState` + `useEffect` puros (sem React Query).

O fluxo do problema é:
1. Usuário sai da aba
2. Supabase Auth detecta o retorno e dispara `onAuthStateChange`
3. O `user` no `AuthContext` é atualizado (mesmo valor, mas nova referência de objeto)
4. O `useEffect` do `useUserRole` depende de `user` — é re-executado
5. `setLoading(true)` é chamado → o `ProtectedRoute` exibe o spinner de "Carregando..."
6. Duas requisições ao banco são feitas (roles + approval)
7. `setLoading(false)` → a página volta a aparecer

Isso causa o **efeito de "piscar"** que o usuário vê como "recarregamento".

### Solução

Migrar o `useUserRole` para usar **React Query** com `staleTime: Infinity` e `refetchOnWindowFocus: false`, eliminando o `useEffect` que dispara ao mudar de aba. Os dados de role/approval raramente mudam, não precisam ser re-buscados a cada foco.

**`src/hooks/useUserRole.tsx`** — reescrever para usar `useQuery`:
```tsx
export function useUserRole() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["user_role_approval", user?.id],
    queryFn: async () => {
      const [rolesResult, profileResult] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user!.id),
        supabase.from("profiles").select("approved").eq("user_id", user!.id).single(),
      ]);
      const isAdmin = rolesResult.data?.some((r) => r.role === "admin") ?? false;
      const approved = profileResult.data?.approved ?? false;
      return { isAdmin, approved };
    },
    enabled: !!user,
    staleTime: Infinity,        // nunca marca como stale automaticamente
    refetchOnWindowFocus: false, // não recarrega ao voltar para a aba
    refetchOnMount: false,       // não recarrega ao remontar
  });

  return {
    isAdmin: data?.isAdmin ?? false,
    approved: data?.approved ?? false,
    loading: isLoading,
  };
}
```

Com isso: quando a janela ganha foco, o React Query **não** refaz essa query (staleTime: Infinity + refetchOnWindowFocus: false). O spinner desaparece e a página não pisca mais.

---

## Problema 2 — Mensagens enviadas não aparecem no WhatsApp

### Causa raiz real

Há dois problemas combinados:

**Problema 2a — `userId` não está sendo passado ao enviar mensagem:**
Em `MessageComposer`, o `sendMsg.mutateAsync` para mensagens de texto chama:
```ts
await sendMsg.mutateAsync({
  conversationId: conv.id,
  phone: conv.contact_phone,
  lid: conv.contact_lid,
  content: text,
  // userId NÃO é passado aqui!
});
```
A edge function `zapi-send-message` só salva a mensagem no banco **se `conversationId` E `userId` forem fornecidos**:
```ts
if (conversationId && userId) {
  await supabase.from("whatsapp_messages").insert(...)
}
```
Sem `userId`, a mensagem é enviada pelo WhatsApp mas **nunca salva no banco**, então nunca aparece na tela.

**Problema 2b — `selectedConv` é um snapshot estático:**
Em `ConversasTab`, quando o usuário clica numa conversa:
```tsx
onClick={() => setSelectedConv(conv)}
```
O `conv` é capturado como snapshot. Quando novas mensagens chegam e a lista é atualizada via realtime, `selectedConv` não é atualizado automaticamente. Isso causa que o `ChatPanel` receba dados desatualizados da conversa.

### Solução

**`src/pages/whatsapp/ConversasTab.tsx`:**
1. Passar `userId` em todas as chamadas `sendMsg.mutateAsync` dentro de `MessageComposer`
2. Manter `selectedConv` sempre sincronizado com os dados mais recentes da lista:
```tsx
// Deriva o conv atualizado da lista em vez de usar snapshot
const activeConv = convs.find(c => c.id === selectedConvId) ?? null;
```
Em vez de `setSelectedConv(conv)` com o objeto completo, guardar apenas o `selectedConvId` e derivar o objeto atual da lista de conversas em tempo real.

---

## Arquivos a modificar

1. **`src/hooks/useUserRole.tsx`** — migrar de `useState/useEffect` para `useQuery` com `staleTime: Infinity`
2. **`src/pages/whatsapp/ConversasTab.tsx`** — corrigir envio de `userId` + sincronizar `selectedConv` com dados em tempo real

## Resultado esperado

- A intranet **não pisca nem "recarrega"** ao voltar para a aba — garantido pela eliminação do useEffect baseado em `user`
- Mensagens enviadas pelo sistema **aparecem imediatamente** na conversa após envio
- A lista de conversas e o chat sempre mostram dados atualizados via realtime
