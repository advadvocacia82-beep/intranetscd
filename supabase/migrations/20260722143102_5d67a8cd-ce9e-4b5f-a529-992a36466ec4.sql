
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

ALTER TABLE public.portal_movimentacoes
  ADD COLUMN IF NOT EXISTS explicacao_cliente text,
  ADD COLUMN IF NOT EXISTS explicacao_status text NOT NULL DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS explicacao_gerada_em timestamptz,
  ADD COLUMN IF NOT EXISTS explicacao_tentativas int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS texto_hash text;

CREATE INDEX IF NOT EXISTS idx_pm_explicacao_status ON public.portal_movimentacoes(explicacao_status);
CREATE INDEX IF NOT EXISTS idx_pm_texto_hash ON public.portal_movimentacoes(texto_hash);

CREATE TABLE IF NOT EXISTS public.explicacoes_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  texto_hash text NOT NULL UNIQUE,
  texto_original text,
  explicacao text NOT NULL,
  criada_em timestamptz NOT NULL DEFAULT now(),
  usos int NOT NULL DEFAULT 1
);

GRANT SELECT ON public.explicacoes_cache TO authenticated;
GRANT ALL ON public.explicacoes_cache TO service_role;
ALTER TABLE public.explicacoes_cache ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cache_admin_read" ON public.explicacoes_cache;
CREATE POLICY "cache_admin_read" ON public.explicacoes_cache
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.fin_texto_hash_movimentacao(p_texto text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, extensions
AS $$
  SELECT encode(extensions.digest(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          lower(public.unaccent(coalesce(p_texto, ''))),
          '\d{7}-?\d{2}\.?\d{4}\.?\d{1}\.?\d{2}\.?\d{4}', ' ', 'g'
        ),
        '\d+', ' ', 'g'
      ),
      '\s+', ' ', 'g'
    )::bytea,
    'sha256'::text
  ), 'hex');
$$;

CREATE OR REPLACE FUNCTION public.trg_pm_set_texto_hash()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.texto_original IS NOT NULL THEN
    NEW.texto_hash := public.fin_texto_hash_movimentacao(NEW.texto_original);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pm_set_texto_hash ON public.portal_movimentacoes;
CREATE TRIGGER pm_set_texto_hash
BEFORE INSERT OR UPDATE OF texto_original ON public.portal_movimentacoes
FOR EACH ROW EXECUTE FUNCTION public.trg_pm_set_texto_hash();

UPDATE public.portal_movimentacoes
SET texto_hash = public.fin_texto_hash_movimentacao(texto_original)
WHERE texto_hash IS NULL AND texto_original IS NOT NULL;

UPDATE public.portal_movimentacoes
SET explicacao_cliente = COALESCE(explicacao_cliente,
      NULLIF(concat_ws(E'\n\n', o_que_aconteceu, o_que_significa, o_que_acontece_agora), '')),
    explicacao_status = CASE
      WHEN o_que_aconteceu IS NOT NULL AND length(trim(o_que_aconteceu)) > 20 THEN 'ok'
      WHEN status_traducao = 'erro' THEN 'erro'
      ELSE 'pendente'
    END,
    explicacao_gerada_em = COALESCE(explicacao_gerada_em, traducao_atualizada_em),
    explicacao_tentativas = COALESCE(traducao_tentativas, 0);
