## Diagnóstico

O Drive global **está conectado de verdade** no banco:
- `system_integrations.provider = 'google_drive'`
- conta: `advadvocacia82@gmail.com`
- `refresh_token` presente, atualizado em 22/05 19:18

Mas a tela `/arquivos-escritorio` mostra "não conectado" / "peça ao admin", porque o endpoint `google-drive-auth?action=status` está **sempre retornando `connected: false`**, independentemente de quem chame.

### Causa raiz

A RPC `get_drive_connection_status()` é `SECURITY DEFINER` e usa `auth.uid()` internamente para checar `is_approved(auth.uid())`. Porém a edge function chama essa RPC via `adminClient()` (Service Role) **sem repassar o JWT do usuário**. Resultado: dentro da função `auth.uid()` é `NULL` → `is_approved(NULL)` é `false` → a RPC retorna `(connected=false, email=null, folder_id=null)` para todo mundo. Confirmei rodando a RPC com service role: retorna `f, NULL, NULL`.

Por isso ninguém — nem admin, nem colaborador — consegue "ver" o Drive como conectado, mesmo a conexão global existindo.

Já a lógica de **compartilhamento global** em si está OK: o proxy (`google-drive-proxy`) usa `getGlobalDriveAccessToken()` com service role lendo direto de `system_integrations`, então uma vez que o status volte `true` todos os usuários aprovados passam a enxergar o mesmo Drive sem cada um precisar logar no Google. Não precisa mexer no proxy.

## Plano de correção

1. **Edge function `google-drive-auth` (action=status)** — parar de depender da RPC e calcular status diretamente:
   - Validar JWT do usuário (já faz via `getUserId`).
   - Checar `is_approved(userId)` via service role passando o `userId` como argumento (`sb.rpc('is_approved', { _user_id: userId })`). Se não aprovado → `{ connected: false }`.
   - Buscar `system_integrations` (provider=`google_drive`) com service role e devolver `{ connected: !!refresh_token, email: connected_email, folder_id, is_admin }`.
   - Isso elimina a dependência de `auth.uid()` dentro da RPC.

2. **Função SQL `get_drive_connection_status`** — corrigir para aceitar opcionalmente `_user_id uuid` como parâmetro (mantém o approve-check funcionando quando for chamada do front com JWT do usuário). Manter compatibilidade: sem argumento usa `auth.uid()` como antes. Esse passo é defensivo — a edge function corrigida não vai mais precisar dela, mas se algum outro consumidor chamar a RPC com service role + userId, vai funcionar.

3. **Deploy** das funções `google-drive-auth` e, por garantia, `google-drive-proxy` (sem alterações de lógica, só revalidar).

4. **Verificação pós-correção**:
   - Rodar a RPC nova com userId da Sueli (admin) e de um colaborador comum → ambos devem retornar `connected=true`.
   - Recarregar `/arquivos-escritorio` logada como admin → ver banner verde "Drive conectado (global) · advadvocacia82@gmail.com" + lista de arquivos.
   - Confirmar que um usuário **não-admin aprovado** também vê os arquivos (sem botão Conectar/Desconectar — só o admin enxerga esses).

### Comportamento final garantido

- 1 admin conecta uma única vez → token salvo em `system_integrations`.
- Qualquer usuário aprovado (admin, advogado, assistente, estagiário, staff) que abrir `/arquivos-escritorio` vê automaticamente o mesmo Drive, sem popup do Google, sem OAuth individual.
- Botões "Conectar / Desconectar / Trocar conta" continuam restritos a admin.

## Detalhes técnicos

- Arquivos editados:
  - `supabase/functions/google-drive-auth/index.ts` (bloco `action === "status"`)
  - `supabase/migrations/<novo>.sql` (atualizar `get_drive_connection_status` para aceitar `_user_id uuid DEFAULT NULL`)
- Sem mudanças no front (`useGoogleDrive.ts` / `ArquivosEscritorio.tsx`) — a interface já está correta, só estava recebendo `false` indevidamente.
- Sem mudanças no proxy de leitura/escrita do Drive.
