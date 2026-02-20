
# Correção definitiva: Mensagens WhatsApp + Botão flutuante

## Causa raiz encontrada

### Problema 1: Mensagens descartadas pelo webhook (principal)

A função `detectEventType()` em `zapi-webhook/index.ts` tem uma condição problemática:

```ts
// BUGADA — dispara antes de verificar se é mensagem real
if (payload.type === "MessageStatusCallback" || payload.status !== undefined && payload.messageId) return "message_status";
```

O operador `&&` tem precedência maior que `||`, então isso é interpretado como:
```ts
if (payload.type === "MessageStatusCallback" || (payload.status !== undefined && payload.messageId))
```

Mas o problema maior é a ordem das verificações. Quando o Z-API envia uma mensagem real, o payload tem estrutura como:
```json
{
  "momType": "text",
  "phone": "5531991891251",
  "text": { "message": "Olá" },
  "fromMe": false
}
```

A função `detectEventType` percorre as condições em ordem e pode classificar erroneamente o evento. O payload real do Z-API não inclui um campo `type` na mensagem — apenas nas callbacks de status. A lógica atual verifica `payload.type === "DeliveryCallback"` etc., mas **não tem a condição correta para mensagens recebidas** sem um campo `type`.

**Correção**: Reescrever `detectEventType` colocando a verificação de mensagem **no início**, checando campos que indicam claramente uma mensagem recebida (`momType` ou `text.message` ou `image` ou `audio`).

```ts
function detectEventType(payload: any): string {
  // 1. Mensagem de texto/mídia — verificar PRIMEIRO antes de qualquer outra coisa
  if (payload.momType || payload.text?.message || payload.image || payload.audio || 
      payload.video || payload.document || payload.sticker || payload.ptt) {
    // Confirmar que não é um status de entrega disfarçado
    if (!payload.type || payload.type === "chat") return "message";
  }
  
  // 2. Status/delivery callbacks — têm campo `type` explícito
  if (payload.type === "DeliveryCallback" || payload.type === "ReceivedCallback") return "delivery";
  if (payload.type === "MessageStatusCallback") return "message_status";
  // ... resto das verificações
}
```

### Problema 2: Botão flutuante sobrepõe UI do WhatsApp

O `ChatWidget` é renderizado em `AppLayout` para **todas as rotas**. Na página `/whatsapp`, ele cobre o botão de enviar mensagem (visível na screenshot).

**Correção**: Em `AppLayout.tsx`, verificar a rota atual e ocultar o `ChatWidget` quando estiver em `/whatsapp`.

```tsx
import { useLocation } from "react-router-dom";

export default function AppLayout() {
  const location = useLocation();
  const isWhatsappPage = location.pathname.startsWith("/whatsapp");
  
  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar />
        <main className="flex-1 p-6 overflow-auto">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      {!isWhatsappPage && <ChatWidget />}
    </div>
  );
}
```

## Arquivos a modificar

### 1. `supabase/functions/zapi-webhook/index.ts`
- Reescrever `detectEventType()` para detectar mensagens reais **primeiro** (antes das callbacks)
- A nova lógica: se o payload tiver `momType`, `text.message`, `image`, `audio`, `video`, `document`, `ptt`, `sticker` → é `"message"`, ponto final
- Só depois verificar campos de status/callback

### 2. `src/components/layout/AppLayout.tsx`
- Importar `useLocation` do `react-router-dom`
- Verificar se a rota começa com `/whatsapp`
- Suprimir o `<ChatWidget />` nessa rota

## Resultado esperado

- Mensagens enviadas para o número da instância aparecerão em tempo real na Central de Atendimento
- O botão flutuante de IA não aparece mais na página do WhatsApp, liberando o botão de envio
- Todas as outras páginas continuam com o ChatWidget normalmente
