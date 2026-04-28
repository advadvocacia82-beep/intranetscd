# Correção do menu "Arquivos do Escritório" + nova credencial Google OAuth

## Diagnóstico

Investiguei o sidebar, o banco e o fluxo OAuth. Encontrei **2 problemas reais** e **1 ajuste solicitado**:

### 1. Menu não aparece — causa raiz identificada
- Sidebar (`AppSidebar.tsx` linha 179) usa `moduleKey: "arquivos_escritorio"` (com **underscore**).
- Banco `system_modules` tem o registro como `arquivos-escritorio` (com **hífen**).
- O filtro `enabledModules.has("arquivos_escritorio")` retorna `false` → o item é escondido para todos.
- A rota `/arquivos-escritorio` está corretamente registrada em `App.tsx` (linha 324) e a página existe — só está inacessível pelo menu.

### 2. Posição do menu
Hoje está logo abaixo de "Documentos". Você pediu **abaixo de "Comunicação"** — preciso movê-lo na lista `navSections`.

### 3. Novas credenciais Google OAuth
Você forneceu:
- Client ID: `875448257619-7hqd170lmqt0hudljq6nv9cptp3c72vm.apps.googleusercontent.com`
- Client Secret: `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`

Hoje já existem secrets `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` usados pela função `google-drive-auth`. Vou **atualizar esses dois secrets** com os novos valores. O código da edge function já lê via `Deno.env.get(...)`, então nenhuma URL hard-coded precisa mudar.

A página `ArquivosEscritorio.tsx` já trata o estado "não conectado" mostrando o botão **Conectar Google Drive** (validei: hooks usam `enabled: connected`, então não há erro 500 antes do login). Esse comportamento já está correto.

## O que será feito

### Alterações de código
1. **`src/components/layout/AppSidebar.tsx`**
   - Trocar `moduleKey: "arquivos_escritorio"` → `"arquivos-escritorio"` (alinhar com o banco).
   - Mover o item `Arquivos do Escritório` para imediatamente **abaixo da seção "Comunicação"** (acima de "Documentos").

### Banco de dados
2. Garantir via `INSERT ... ON CONFLICT` que o módulo `arquivos-escritorio` esteja `enabled = true` (já está, mas reforçamos idempotência).

### Secrets (atualizar valores existentes)
3. Atualizar `GOOGLE_CLIENT_ID` para `875448257619-7hqd170lmqt0hudljq6nv9cptp3c72vm.apps.googleusercontent.com`
4. Atualizar `GOOGLE_CLIENT_SECRET` para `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`

> Esses secrets também são usados por `google-calendar-auth`. A nova credencial passará a valer para Drive **e** Calendar — confirmado que é o desejado, já que é a credencial OAuth do mesmo projeto Google.

### Configuração obrigatória do seu lado no Google Cloud Console
No projeto Google que gerou esse Client ID, vá em **APIs & Services → Credentials → seu Client OAuth → Authorized redirect URIs** e adicione **as duas URLs** (preview e produção) — sem isso, o OAuth retorna `redirect_uri_mismatch`:

```
https://intranetscd.lovable.app/auth/google/drive/callback
https://id-preview--9d6623ef-93ac-42f4-83ea-d0729d983bbe.lovable.app/auth/google/drive/callback
https://intranetscd.lovable.app/auth/google/callback
https://id-preview--9d6623ef-93ac-42f4-83ea-d0729d983bbe.lovable.app/auth/google/callback
```

Além disso, em **APIs & Services → Library**, habilite:
- Google Drive API
- Google Calendar API

## Validação após implementação
- Menu "Arquivos do Escritório" visível abaixo de "Comunicação".
- Clique abre `/arquivos-escritorio` — sem login Google ainda, exibe card "Conectar Google Drive".
- Clicar em conectar redireciona ao Google, retorna ao callback e salva o token.
- Listagem de arquivos do Drive carrega após conectar.

## Fora do escopo
Não vou implementar agora a integração Asaas (módulo grande, pendente em paralelo). Se quiser que eu retome o Asaas em seguida, é só me avisar após esta correção.
