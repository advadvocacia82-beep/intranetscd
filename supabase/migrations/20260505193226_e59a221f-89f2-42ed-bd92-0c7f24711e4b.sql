-- 1. Mapping tables
CREATE TABLE public.advbox_categories_map (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  advbox_id BIGINT,
  tipo TEXT CHECK (tipo IN ('receita','despesa')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.advbox_cost_centers_map (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  advbox_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.advbox_bank_accounts_map (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  advbox_id BIGINT,
  fin_conta_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.advbox_users_map (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  advbox_id BIGINT,
  user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Enable RLS
ALTER TABLE public.advbox_categories_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advbox_cost_centers_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advbox_bank_accounts_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advbox_users_map ENABLE ROW LEVEL SECURITY;

-- 3. RLS policies — admin or financial manager
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY['advbox_categories_map','advbox_cost_centers_map','advbox_bank_accounts_map','advbox_users_map'])
  LOOP
    EXECUTE format('CREATE POLICY "manage_%1$s_admin" ON public.%1$s FOR ALL TO authenticated USING (public.has_role(auth.uid(),''admin''::app_role) OR public.get_financial_role(auth.uid()) = ''manager'') WITH CHECK (public.has_role(auth.uid(),''admin''::app_role) OR public.get_financial_role(auth.uid()) = ''manager'');', t);
    EXECUTE format('CREATE POLICY "read_%1$s_finance" ON public.%1$s FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));', t);
  END LOOP;
END $$;

-- 4. Triggers updated_at
CREATE TRIGGER trg_advbox_cat_map_updated BEFORE UPDATE ON public.advbox_categories_map FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_advbox_cc_map_updated BEFORE UPDATE ON public.advbox_cost_centers_map FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_advbox_bank_map_updated BEFORE UPDATE ON public.advbox_bank_accounts_map FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_advbox_users_map_updated BEFORE UPDATE ON public.advbox_users_map FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 5. Status columns on fin_lancamentos
ALTER TABLE public.fin_lancamentos
  ADD COLUMN IF NOT EXISTS pendente_sync_advbox BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sync_error TEXT,
  ADD COLUMN IF NOT EXISTS sync_attempted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_fin_lanc_pendente_advbox ON public.fin_lancamentos (pendente_sync_advbox) WHERE pendente_sync_advbox = true;

-- 6. Pre-populate maps from existing advbox data (names only, IDs stay null)
INSERT INTO public.advbox_categories_map (nome, tipo)
SELECT DISTINCT categoria, NULL
FROM public.fin_lancamentos
WHERE categoria IS NOT NULL AND categoria <> ''
ON CONFLICT (nome) DO NOTHING;

INSERT INTO public.advbox_cost_centers_map (nome)
SELECT DISTINCT raw->>'cost_center'
FROM public.advbox_lawsuits
WHERE raw->>'cost_center' IS NOT NULL AND raw->>'cost_center' <> ''
ON CONFLICT (nome) DO NOTHING;

INSERT INTO public.advbox_bank_accounts_map (nome)
SELECT DISTINCT nome FROM public.fin_contas WHERE nome IS NOT NULL
ON CONFLICT (nome) DO NOTHING;

INSERT INTO public.advbox_users_map (nome)
SELECT DISTINCT responsible_name FROM public.advbox_lawsuits WHERE responsible_name IS NOT NULL AND responsible_name <> ''
ON CONFLICT (nome) DO NOTHING;