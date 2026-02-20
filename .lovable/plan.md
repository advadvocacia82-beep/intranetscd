
# Problema: Colaboradores não conseguem fazer login após cadastro

## Causa raiz identificada

O banco de dados confirma o problema: usuários cadastrados por email/senha têm `email_confirmed_at = null`, o que impede o login. O Supabase bloqueia o acesso de usuários com email não confirmado, retornando "Invalid login credentials".

Exemplos reais no banco:
- `leonardoribeirodearaujo264@gmail.com` — cadastrado hoje, `email_confirmed_at: null`, `last_sign_in_at: null`
- `leonardoribeirodearaujo260@gmail.com` — tentativa anterior do mesmo colaborador, mesmo problema

O fluxo atual exige que o colaborador clique em um link de confirmação no email antes de poder logar. Muitos não estão fazendo isso (ou o email vai para spam). O formulário mostra a mensagem "Verifique seu email para confirmar sua conta", mas o erro no login diz apenas "Email ou senha incorretos", o que confunde o usuário.

## O que será corrigido

### 1. Desativar confirmação obrigatória de email (migration SQL)

A intranet já possui um fluxo de aprovação manual pelo administrador — não há necessidade da confirmação de email como barreira extra. Será configurado via `supabase/config.toml` para auto-confirmar emails no signup da intranet.

Como o projeto usa Lovable Cloud, a forma de desabilitar a confirmação de email é via SQL direto, confirmando o email automaticamente no momento do cadastro usando um trigger no `auth.users`:

```sql
-- Ao criar usuário via email, marcar como confirmado automaticamente
CREATE OR REPLACE FUNCTION public.auto_confirm_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Só auto-confirma usuários registrados via email (não OAuth)
  IF NEW.email_confirmed_at IS NULL AND NEW.raw_app_meta_data->>'provider' = 'email' THEN
    UPDATE auth.users SET email_confirmed_at = now() WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_confirm_email
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.auto_confirm_email();
```

> Isso garante que qualquer novo colaborador que se cadastre via email/senha já entre com o email marcado como confirmado, podendo logar imediatamente.

### 2. Confirmar manualmente os usuários já cadastrados com problema

Os usuários que já estão no banco com `email_confirmed_at = null` precisam ter seus emails confirmados retroativamente:

```sql
UPDATE auth.users 
SET email_confirmed_at = now()
WHERE email_confirmed_at IS NULL
  AND raw_app_meta_data->>'provider' = 'email';
```

Isso corrige imediatamente `leonardoribeirodearaujo264@gmail.com` e `leonardoribeirodearaujo260@gmail.com`, permitindo que eles façam login agora.

### 3. Melhorar a mensagem de erro no login (`src/pages/Auth.tsx`)

Atualmente, quando a confirmação de email bloqueia o login, o erro retornado é "Invalid login credentials", que é mapeado para "Email ou senha incorretos" — deixando o usuário confuso.

Será adicionado o tratamento correto para o erro de email não confirmado:

```tsx
// Antes
description: error.message === "Invalid login credentials"
  ? "Email ou senha incorretos."
  : error.message,

// Depois
description: error.message === "Invalid login credentials"
  ? "Email ou senha incorretos."
  : error.message === "Email not confirmed"
  ? "Seu email ainda não foi confirmado. Verifique sua caixa de entrada ou contate o administrador."
  : error.message,
```

### 4. Atualizar o texto de sucesso do cadastro (`src/pages/Auth.tsx`)

O toast atual diz "Verifique seu email para confirmar sua conta", o que não fará mais sentido após desativar a confirmação. Será alterado para orientar o usuário a aguardar aprovação do administrador:

```tsx
// Antes
toast({
  title: "Cadastro realizado!",
  description: "Verifique seu email para confirmar sua conta. Após a verificação, um administrador precisará aprovar seu acesso.",
});

// Depois
toast({
  title: "Cadastro realizado!",
  description: "Seu cadastro foi enviado com sucesso! Aguarde a aprovação do administrador para acessar o sistema.",
});
```

## Arquivos a modificar

1. **Migration SQL** — trigger para auto-confirmar email + update dos usuários já pendentes
2. **`src/pages/Auth.tsx`** — melhorar mensagem de erro no login e mensagem de sucesso no cadastro

## Sequência de implementação

1. Criar migration SQL com: trigger `auto_confirm_email` + UPDATE dos usuários pendentes
2. Atualizar `Auth.tsx` com as duas correções de texto

## Resultado esperado

- Colaboradores que se cadastrarem a partir de agora conseguirão logar imediatamente após o cadastro
- Os dois colaboradores que já estão presos com email não confirmado poderão logar assim que a migration rodar
- O fluxo de aprovação do administrador continua funcionando normalmente como barreira de acesso
