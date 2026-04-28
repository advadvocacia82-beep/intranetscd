# Novo Módulo: "Arquivos do Escritório" — Google Drive OAuth

Reaproveita o mesmo padrão do Google Calendar já existente no projeto (`google-calendar-auth` + `/auth/google/callback`), apenas trocando escopos e tabela de tokens. As credenciais `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` já estão configuradas — não será necessário pedir nada novo.

## Redirect URI a configurar no Google Cloud

Vamos usar uma rota dedicada para evitar conflito com o callback do Calendar:

```
https://intranetscd.lovable.app/auth/google/drive/callback
```

(Em preview, o Google também aceita esta URL fixa porque a troca do `code` é feita no backend; o front só precisa cair nela depois do consent.)

Você precisa adicionar essa URL em **Google Cloud Console → APIs & Services → Credentials → seu OAuth Client → Authorized redirect URIs**, e habilitar a **Google Drive API** no projeto.

Escopo OAuth solicitado: `https://www.googleapis.com/auth/drive` (acesso completo — necessário para criar pastas, renomear, mover, excluir e fazer upload).

---

## 1. Backend (Supabase)

### Migração — nova tabela `google_drive_tokens`
```sql
CREATE TABLE public.google_drive_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  scope text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.google_drive_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Usuário lê seus próprios tokens" ON public.google_drive_tokens
  FOR SELECT TO authenticated USING (user_id = auth.uid());
-- Sem policies de INSERT/UPDATE/DELETE: somente service role grava (via Edge Functions)
CREATE TRIGGER trg_google_drive_tokens_updated
  BEFORE UPDATE ON public.google_drive_tokens
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
```

### Edge Functions (todas com `verify_jwt` padrão, validando JWT em código com `auth.getUser`)

1. **`google-drive-auth`** — espelha a função do Calendar:
   - `?action=authorize` → devolve URL de consent (escopo Drive, `access_type=offline`, `prompt=consent`).
   - `?action=callback` → troca `code` por tokens e faz upsert em `google_drive_tokens` via service role.
   - `?action=status` → retorna `{ connected: boolean }`.
   - `?action=disconnect` → revoga e apaga o registro do usuário.

2. **`google-drive-proxy`** — proxy autenticado, único endpoint para todas as operações do Drive (mantém `client_secret` no servidor):
   - Helper `getValidAccessToken(userId)`: lê o registro, e se `expires_at <= now()+60s`, faz POST em `oauth2.googleapis.com/token` com `grant_type=refresh_token` e atualiza a linha. **Renovação automática.**
   - Aceita `{ op, params }` no body. Operações:
     - `list({ folderId='root', q?, mimeType?, pageToken? })` — `GET files?q='<folderId>' in parents and trashed=false ...&fields=...`
     - `search({ query, mimeType? })`
     - `recent()` — `orderBy=viewedByMeTime desc`
     - `trash()` — `q=trashed=true`
     - `createFolder({ name, parentId })`
     - `rename({ fileId, name })`
     - `move({ fileId, addParents, removeParents })`
     - `delete({ fileId })` (move para lixeira: PATCH `trashed=true`)
     - `restore({ fileId })`
     - `emptyTrash()`
     - `getDownloadUrl({ fileId })` — retorna URL temporária autenticada (proxy faz `?alt=media` e devolve stream/base64) ou link `webContentLink`.
     - `webViewLink({ fileId })` — para "Abrir no Drive".
     - **`createClientFolder({ clientName, cpf })`** — cria pasta `"<Nome> - <CPF>"` em `parentId` (raiz ou pasta-mãe configurável) e dentro dela cria as subpastas: **Contratos, Procuração, Documentos, Processo, Petições, Sentenças, Recursos, Financeiro**. Retorna o id da pasta-mãe.

3. **`google-drive-upload`** — função separada para `multipart/form-data` (arquivo binário):
   - Recebe `file` + `parentId`, valida JWT, pega token e faz upload `multipart` em `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`.

> Todas as funções nunca expõem `client_secret` ou `access_token` ao cliente — o front só conversa com nossas Edge Functions.

---

## 2. Frontend

### Rotas e menu
- Adicionar rota `/auth/google/drive/callback` em `App.tsx` apontando para nova página `GoogleDriveCallback.tsx` (cópia adaptada de `GoogleCallback.tsx`, chamando `google-drive-auth?action=callback`).
- Adicionar item **"Arquivos do Escritório"** (ícone `FolderOpen`) na sidebar (`AppSidebar.tsx`) e no `system_modules` para respeitar a regra de toggles administrativos. Rota: `/arquivos-escritorio`.

### Páginas/Componentes (em `src/pages/arquivos/`)
- **`ArquivosEscritorio.tsx`** — página principal com layout em 3 áreas:
  - **Sidebar interna** (esquerda): Arquivos, Recentes, Pastas (favoritas), Lixeira.
  - **Topbar**: campo de busca, filtro por tipo (Todos / PDF / Word / Imagem / Planilha), botões **Nova pasta**, **Nova pasta de cliente**, **Upload**, alternância grid/lista.
  - **Conteúdo central**: breadcrumbs de navegação + grid/lista de pastas e arquivos com ações por item (Abrir no Drive, Baixar, Renomear, Mover, Excluir).
- **`ConectarDriveCard.tsx`** — exibido quando `status.connected === false`. Botão "Conectar Google Drive" → chama `google-drive-auth?action=authorize`, abre URL retornada na própria janela.
- **Diálogos**: `NovaPastaDialog`, `NovaPastaClienteDialog` (campos Nome + CPF com máscara), `RenomearDialog`, `MoverDialog` (árvore de pastas), `ConfirmDeleteDialog`, `UploadDialog` (drag & drop, múltiplos arquivos, barra de progresso).

### Hook `useGoogleDrive`
- React Query: `useDriveStatus`, `useDriveList(folderId, filters)`, `useDriveRecent`, `useDriveTrash`, `useDriveSearch(query)`.
- Mutations: `createFolder`, `createClientFolder`, `rename`, `move`, `trash`, `restore`, `emptyTrash`, `upload`, `disconnect`.
- Todas usam `supabase.functions.invoke('google-drive-proxy', { body })` — exceto upload que vai em `google-drive-upload`.
- Invalida cache da pasta atual após mutações.

### Filtros por tipo (mimeType)
- PDF: `application/pdf`
- Word: `application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/msword`
- Imagem: `image/`
- Planilha: `application/vnd.spreadsheet*, ...sheet`

---

## 3. Segurança
- `client_secret` somente em `Deno.env` das Edge Functions.
- Tokens só na tabela `google_drive_tokens` com RLS (somente leitura do dono); escrita exclusiva via service role.
- Cada chamada à Edge Function valida JWT do usuário e usa **somente o token do próprio `user_id`** — impossível um usuário acessar Drive de outro.
- `access_token` nunca é enviado ao browser; o front sempre passa pelo proxy.
- Refresh automático (margem de 60s antes de expirar).

---

## 4. Passo a passo para testar
1. No Google Cloud, **habilitar Google Drive API** e adicionar `https://intranetscd.lovable.app/auth/google/drive/callback` em Authorized redirect URIs do mesmo OAuth Client já usado pelo Calendar.
2. Abrir a intranet → menu lateral → **Arquivos do Escritório**.
3. Clicar **Conectar Google Drive** → consentir no Google → você volta para a página com a lista de arquivos da raiz.
4. Testar: **Nova pasta**, **Upload** (arrastar PDF), **Buscar**, **Filtro PDF**, **Nova pasta de cliente** (preencher Nome + CPF; conferir se as 8 subpastas foram criadas), **Renomear**, **Mover**, **Excluir** (vai pra Lixeira), abrir **Lixeira** e **Restaurar/Esvaziar**, **Abrir no Drive**, **Baixar**.
5. Forçar expiração: aguardar >1h ou apagar `expires_at`; a próxima ação deve disparar refresh transparente.

---

## Arquivos a criar/editar
- **Migração**: nova tabela `google_drive_tokens` + RLS + trigger.
- **Edge Functions**: `supabase/functions/google-drive-auth/index.ts`, `google-drive-proxy/index.ts`, `google-drive-upload/index.ts`.
- **Frontend**:
  - `src/pages/auth/GoogleDriveCallback.tsx`
  - `src/pages/arquivos/ArquivosEscritorio.tsx`
  - `src/pages/arquivos/components/*` (cards, dialogs, sidebar interna)
  - `src/hooks/useGoogleDrive.ts`
  - `src/App.tsx` (nova rota)
  - `src/components/layout/AppSidebar.tsx` (novo item)
  - Inserção em `system_modules` para o toggle administrativo
