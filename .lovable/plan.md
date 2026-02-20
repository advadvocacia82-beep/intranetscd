
# Correção: Intranet não deve recarregar ao voltar para a aba

## Causa raiz

O `QueryClient` em `src/App.tsx` está sendo criado sem nenhuma configuração:

```ts
const queryClient = new QueryClient();
```

O comportamento **padrão** do React Query é:
- `refetchOnWindowFocus: true` — refaz TODAS as queries quando o usuário volta para a aba/janela
- `refetchOnMount: true` — refaz queries sempre que um componente remonta
- `staleTime: 0` — considera todos os dados imediatamente "stale" (desatualizados)

Isso provoca o comportamento relatado: ao voltar para a aba da intranet, todos os dados são recarregados simultaneamente, causando spinners, flickering e perda de estado visual.

## O que será corrigido

### `src/App.tsx` — configurar o `QueryClient` com padrões adequados

```ts
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,   // NÃO recarrega ao voltar para a aba
      refetchOnMount: false,         // NÃO recarrega ao remontar componentes
      staleTime: 1000 * 60 * 5,     // Dados ficam "frescos" por 5 minutos
      retry: 1,                     // Tenta 1 vez em caso de falha (não 3)
    },
  },
});
```

**`refetchOnWindowFocus: false`** — essa é a correção principal. Remove o comportamento de refetch ao focar a janela.

**`staleTime: 5 minutos`** — impede refetches desnecessários logo após o carregamento inicial. Dados carregados há menos de 5 minutos não são re-buscados.

**`refetchOnMount: false`** — evita que ao navegar entre páginas e voltar, tudo seja recarregado do zero.

**`retry: 1`** — mantém alguma resiliência a falhas de rede sem travar a UI com 3 tentativas.

### Dados em tempo real continuam funcionando

Os hooks que usam **Realtime do Supabase** (como `useConversations`, `useMessages`) não são afetados por essa mudança — eles recebem atualizações via WebSocket e invalidam as queries manualmente quando chegam novos dados. Essa é a forma correta de manter dados atualizados sem depender do `refetchOnWindowFocus`.

## Arquivo a modificar

Apenas **`src/App.tsx`**: alterar a linha 166 onde o `QueryClient` é instanciado para incluir as opções padrão acima.

## Resultado esperado

- Ao abrir outra janela/aba e voltar para a intranet, **nada recarrega**
- A página permanece exatamente no estado em que estava (formulários preenchidos, scroll mantido, dados visíveis)
- Atualizações em tempo real (WhatsApp, notificações) continuam chegando via WebSocket normalmente
- Navegação entre páginas permanece rápida (cache utilizado)
