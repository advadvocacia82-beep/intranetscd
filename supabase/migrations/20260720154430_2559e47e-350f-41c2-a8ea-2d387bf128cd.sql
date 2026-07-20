
DO $$ BEGIN
  CREATE TYPE public.tipo_recebimento_enum AS ENUM ('PRECATORIO','RPV','ALVARA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.fin_lancamentos
  ADD COLUMN IF NOT EXISTS tipo_recebimento public.tipo_recebimento_enum;

CREATE OR REPLACE FUNCTION public.detectar_tipo_recebimento(_categoria text, _descricao text)
RETURNS public.tipo_recebimento_enum
LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE s text;
BEGIN
  s := lower(coalesce(_categoria,'') || ' ' || coalesce(_descricao,''));
  s := translate(s, 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC');
  IF s ~ 'precatori' THEN RETURN 'PRECATORIO'; END IF;
  IF s ~ '\mrpv\M' OR s ~ 'requisicao de pequeno valor' THEN RETURN 'RPV'; END IF;
  IF s ~ 'alvara' THEN RETURN 'ALVARA'; END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.trg_fin_lancamentos_tipo_recebimento()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.tipo_recebimento IS NULL THEN
    NEW.tipo_recebimento := public.detectar_tipo_recebimento(NEW.categoria, NEW.descricao);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS fin_lancamentos_tipo_recebimento ON public.fin_lancamentos;
CREATE TRIGGER fin_lancamentos_tipo_recebimento
  BEFORE INSERT OR UPDATE OF categoria, descricao ON public.fin_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.trg_fin_lancamentos_tipo_recebimento();

-- Backfill existente
UPDATE public.fin_lancamentos
SET tipo_recebimento = public.detectar_tipo_recebimento(categoria, descricao)
WHERE tipo_recebimento IS NULL
  AND public.detectar_tipo_recebimento(categoria, descricao) IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_tipo_recebimento
  ON public.fin_lancamentos(tipo_recebimento) WHERE tipo_recebimento IS NOT NULL;
