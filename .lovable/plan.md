# Correção: "Erro ao criar conversa" nas Mensagens Internas

## Causa raiz

No hook `src/hooks/useMessaging.tsx`, a função `createConversation` faz:

```ts
const { data: conv, error } = await supabase
  .from("conversations")
  .insert({ ... created_by: user.id })
  .select()      // ← força um SELECT após o INSERT
  .single();     // ← exige 1 linha retornada
```

A política RLS de SELECT em `conversations` é:

```
USING: is_conversation_participant(auth.uid(), id)
```

No momento imediatamente após o INSERT da conversa **ainda não existe nenhum participante** (o INSERT em `conversation_participants` só acontece depois). Logo o `SELECT` pós-insert retorna 0 linhas, `.single()` lança erro `PGRST116`, o `catch` dispara `toast.error("Erro ao criar conversa")` e o registro fica órfão (conversa criada sem participantes).

## Correção

Gerar o `id` da conversa no cliente com `crypto.randomUUID()` e inserir sem depender de `.select().single()`. Assim:

1. Não precisamos reler a linha (que é bloqueada pelo RLS).
2. Já temos o `id` para inserir os participantes em seguida.
3. O fluxo completa e o `fetchConversations()` posterior carrega a conversa normalmente (aí o usuário já é participante e o RLS permite SELECT).

### Alteração em `src/hooks/useMessaging.tsx` (função `createConversation`)

Substituir o bloco de criação por:

```ts
const newConvId = crypto.randomUUID();

const { error: convError } = await supabase
  .from("conversations" as any)
  .insert({
    id: newConvId,
    name: isGroup ? name : null,
    is_group: isGroup,
    created_by: user.id,
  } as any);

if (convError) throw convError;

const allParts = [user.id, ...participantIds];
const { error: partError } = await supabase
  .from("conversation_participants" as any)
  .insert(
    allParts.map((uid) => ({
      conversation_id: newConvId,
      user_id: uid,
    })) as any
  );

if (partError) throw partError;

await fetchConversations();
return { id: newConvId, name: isGroup ? name : null, is_group: isGroup, created_by: user.id } as any;
```

Também aplicar o mesmo padrão (sem `.select().single()`) ao trecho de busca de conversa 1-1 existente (linhas 304-308) caso necessário — ali o usuário já é participante, então funciona, mas vamos manter `.maybeSingle()` por segurança.

## Verificação posterior

Após aplicar:
1. Abrir Mensagens → "+" → selecionar usuário → Iniciar conversa.
2. Conferir no console que não há erro `PGRST116`.
3. Confirmar que a nova conversa aparece na lista lateral e permite envio de mensagens.

Nenhuma alteração de RLS, schema ou dados é necessária.
