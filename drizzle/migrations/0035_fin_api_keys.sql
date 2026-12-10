-- Chaves de API do Financeiro (para a CLI `scd-fin` e integrações com o Claude).
-- A chave em texto aparece UMA vez para o usuário; aqui fica só o hash SHA-256 (hex).
-- Quem cria, valida e registra uso é a edge function `fin-api` (service role). O usuário só lê/revoga as suas.
CREATE TABLE IF NOT EXISTS public.fin_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 80),
  prefixo text NOT NULL,
  hash text NOT NULL UNIQUE,
  criado_em timestamptz NOT NULL DEFAULT now(),
  expira_em timestamptz,
  ultimo_uso_em timestamptz,
  revogado_em timestamptz
);

CREATE INDEX IF NOT EXISTS fin_api_keys_user_idx ON public.fin_api_keys (user_id, criado_em DESC);

ALTER TABLE public.fin_api_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "API key: dono le" ON public.fin_api_keys;
DROP POLICY IF EXISTS "API key: dono revoga" ON public.fin_api_keys;

-- Ler as próprias chaves (sem o texto da chave, que nunca é gravado).
CREATE POLICY "API key: dono le" ON public.fin_api_keys
  FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Revogar a própria chave (único UPDATE permitido pela tela). Criação é só pela edge function.
CREATE POLICY "API key: dono revoga" ON public.fin_api_keys
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

REVOKE INSERT, UPDATE, DELETE ON public.fin_api_keys FROM authenticated, anon;
GRANT SELECT, UPDATE (revogado_em) ON public.fin_api_keys TO authenticated;
GRANT ALL ON public.fin_api_keys TO service_role;
