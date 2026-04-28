## Objetivo

1. Mover **Arquivos do Escritório** para fora de "Documentos" e deixá-lo como item **top-level** no sidebar (com ícone próprio).
2. Corrigir o problema de **conexão com o Google Drive**, que hoje falha por dois motivos identificados.

---

## Diagnóstico dos problemas de conexão

**Problema A — Redirect URI fixo no domínio publicado**
No `google-drive-auth/index.ts` o redirect é hardcoded:
```
REDIRECT_URI = "https://intranetscd.lovable.app/auth/google/drive/callback"
```
Mas você está testando no preview (`id-preview--…lovable.app`). O Google rejeita o consentimento porque a origem não bate, e mesmo no domínio publicado o URI precisa estar **cadastrado no Google Cloud Console** — o que ainda não foi confirmado. Resultado: ou o Google bloqueia, ou o callback redireciona para um domínio onde a sessão não existe.

**Problema B — Queries do Drive disparam sem conexão**
No `ArquivosEscritorio.tsx`, hooks como `useDriveList`, `useDriveRecent`, `useDriveTrash` rodam mesmo quando `useDriveStatus().connected === false`. Isso gera o erro de runtime visível no console: `Edge function returned 500: {"error":"Google Drive não conectado"}`. Ruído + queries inúteis.

---

## Mudanças

### 1. Sidebar — menu independente
Em `src/components/layout/AppSidebar.tsx`:
- Remover a entrada `Arquivos do Escritório` de dentro de `Documentos` (linha 176).
- Adicionar um item top-level próprio, com ícone `HardDrive` (ou `FolderArchive`), `moduleKey: "arquivos_escritorio"`, posicionado logo após `Documentos`.

### 2. Edge function `google-drive-auth` — redirect dinâmico
- Aceitar o `redirect_uri` enviado pelo cliente (origem atual: `window.location.origin + "/auth/google/drive/callback"`) tanto em `authorize` quanto em `callback`, validando contra uma allowlist (`*.lovable.app`, custom domain).
- Persistir o redirect_uri usado em `authorize` para reutilizar no `callback` (via state ou repassado pelo client) — Google exige que os dois sejam idênticos.

### 3. Cliente — passar origem atual
- `useGoogleDrive.ts > startDriveAuth`: enviar `redirect_uri = ${window.location.origin}/auth/google/drive/callback`.
- `GoogleDriveCallback.tsx`: enviar o mesmo `redirect_uri` no POST do `callback`.

### 4. Gatear queries por status de conexão
- `useDriveList`, `useDriveRecent`, `useDriveTrash`, `useDriveSearch`, `useDriveFolderTree` recebem opção `enabled` baseada em `connected`.
- Em `ArquivosEscritorio.tsx`, passar `connected` para os hooks (ou ler `useDriveStatus` dentro deles e respeitar `enabled`). Isso elimina o 500 enquanto desconectado.

### 5. Mensagem ao usuário no Google Cloud Console
Após o deploy, será necessário cadastrar **dois Redirect URIs** no OAuth Client do Google:
- `https://intranetscd.lovable.app/auth/google/drive/callback` (produção)
- `https://id-preview--9d6623ef-93ac-42f4-83ea-d0729d983bbe.lovable.app/auth/google/drive/callback` (preview)

Vou destacar essas URLs ao final da implementação para você colar no Console.

---

## Arquivos afetados
- `src/components/layout/AppSidebar.tsx`
- `src/hooks/useGoogleDrive.ts`
- `src/pages/auth/GoogleDriveCallback.tsx`
- `src/pages/arquivos/ArquivosEscritorio.tsx`
- `supabase/functions/google-drive-auth/index.ts`

Sem mudanças de banco de dados.