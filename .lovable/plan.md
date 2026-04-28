# Corrigir erro `supabase.auth.getClaims is not a function`

## Causa

As edge functions criadas/editadas no fluxo recente importam `@supabase/supabase-js@2.45.0`, versão que **não possui** o método `auth.getClaims()`. Quando o frontend chama `voice-to-text` (transcrição) ou `ai-suggest-message` (geração), a função quebra com:

```
supabase.auth.getClaims is not a function
```

Por isso o popover "Sugestão por IA" exibe esse erro ao tentar gerar.

## Funções afetadas (todas com o mesmo padrão)

- `supabase/functions/voice-to-text/index.ts` (linha 26)
- `supabase/functions/ai-suggest-message/index.ts` (linha 32)
- `supabase/functions/analyze-viability/index.ts` (linha 123)

## Correção

Em cada arquivo, substituir:

```ts
const { data: claims, error: authErr } = await supabase.auth.getClaims(
  authHeader.replace("Bearer ", "")
);
if (authErr || !claims?.claims) { /* 401 */ }
```

por:

```ts
const { data: userData, error: authErr } = await supabase.auth.getUser(
  authHeader.replace("Bearer ", "")
);
if (authErr || !userData?.user) { /* 401 */ }
```

`getUser` está disponível na versão usada e cumpre o mesmo papel: validar o JWT do chamador.

Onde o `claims` for usado depois (ex.: `analyze-viability` referencia `claims.claims.sub`), trocar para `userData.user.id`.

## Resultado

Após o redeploy automático das edge functions, o botão "Gerar" do popover de Sugestão por IA das mensagens internas (e a transcrição via áudio) voltará a funcionar normalmente. A análise de viabilidade também fica consertada de quebra.
