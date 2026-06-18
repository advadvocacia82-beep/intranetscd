
-- Cache local dos cadastros do ADVBOX

-- 1) Contas / Cartões
CREATE TABLE IF NOT EXISTS public.advbox_accounts_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_id text NOT NULL UNIQUE,
  nome text NOT NULL,
  tipo text,
  is_asaas boolean NOT NULL DEFAULT false,
  dados_json jsonb,
  last_sync_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advbox_accounts_cache TO authenticated;
GRANT ALL ON public.advbox_accounts_cache TO service_role;
ALTER TABLE public.advbox_accounts_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "advbox_accounts_cache read" ON public.advbox_accounts_cache FOR SELECT TO authenticated USING (true);
CREATE POLICY "advbox_accounts_cache write" ON public.advbox_accounts_cache FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE INDEX IF NOT EXISTS idx_advbox_accounts_cache_nome_trgm ON public.advbox_accounts_cache USING gin (nome gin_trgm_ops);
CREATE TRIGGER trg_advbox_accounts_cache_updated BEFORE UPDATE ON public.advbox_accounts_cache FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) Centros de Custo
CREATE TABLE IF NOT EXISTS public.advbox_cost_centers_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_id text NOT NULL UNIQUE,
  nome text NOT NULL,
  dados_json jsonb,
  last_sync_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advbox_cost_centers_cache TO authenticated;
GRANT ALL ON public.advbox_cost_centers_cache TO service_role;
ALTER TABLE public.advbox_cost_centers_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "advbox_cost_centers_cache read" ON public.advbox_cost_centers_cache FOR SELECT TO authenticated USING (true);
CREATE POLICY "advbox_cost_centers_cache write" ON public.advbox_cost_centers_cache FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE INDEX IF NOT EXISTS idx_advbox_cost_centers_cache_nome_trgm ON public.advbox_cost_centers_cache USING gin (nome gin_trgm_ops);
CREATE TRIGGER trg_advbox_cost_centers_cache_updated BEFORE UPDATE ON public.advbox_cost_centers_cache FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) Categorias
CREATE TABLE IF NOT EXISTS public.advbox_categories_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_id text NOT NULL UNIQUE,
  nome text NOT NULL,
  tipo text NOT NULL DEFAULT 'ambos',
  dados_json jsonb,
  last_sync_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advbox_categories_cache TO authenticated;
GRANT ALL ON public.advbox_categories_cache TO service_role;
ALTER TABLE public.advbox_categories_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "advbox_categories_cache read" ON public.advbox_categories_cache FOR SELECT TO authenticated USING (true);
CREATE POLICY "advbox_categories_cache write" ON public.advbox_categories_cache FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE INDEX IF NOT EXISTS idx_advbox_categories_cache_nome_trgm ON public.advbox_categories_cache USING gin (nome gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_advbox_categories_cache_tipo ON public.advbox_categories_cache (tipo);
CREATE TRIGGER trg_advbox_categories_cache_updated BEFORE UPDATE ON public.advbox_categories_cache FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4) Pessoas / Clientes
CREATE TABLE IF NOT EXISTS public.advbox_people_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_id text NOT NULL UNIQUE,
  nome text NOT NULL,
  cpf_cnpj text,
  email text,
  telefone text,
  dados_json jsonb,
  last_sync_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advbox_people_cache TO authenticated;
GRANT ALL ON public.advbox_people_cache TO service_role;
ALTER TABLE public.advbox_people_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "advbox_people_cache read" ON public.advbox_people_cache FOR SELECT TO authenticated USING (true);
CREATE POLICY "advbox_people_cache write" ON public.advbox_people_cache FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE INDEX IF NOT EXISTS idx_advbox_people_cache_nome_trgm ON public.advbox_people_cache USING gin (nome gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_advbox_people_cache_cpfcnpj ON public.advbox_people_cache (cpf_cnpj);
CREATE INDEX IF NOT EXISTS idx_advbox_people_cache_email ON public.advbox_people_cache (email);
CREATE TRIGGER trg_advbox_people_cache_updated BEFORE UPDATE ON public.advbox_people_cache FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
