-- =====================================================
-- TABELAS DEDICADAS ADVBOX (V16)
-- =====================================================

-- 1. PROCESSOS (lawsuits)
CREATE TABLE IF NOT EXISTS public.advbox_lawsuits (
  advbox_id BIGINT PRIMARY KEY,
  number TEXT,
  name TEXT,
  status TEXT,
  status_id BIGINT,
  phase TEXT,
  phase_id BIGINT,
  area TEXT,
  customer_id BIGINT,
  customer_name TEXT,
  responsible_id BIGINT,
  responsible_name TEXT,
  value NUMERIC(14,2),
  court TEXT,
  distribuicao_at TIMESTAMPTZ,
  encerrado_at TIMESTAMPTZ,
  last_movement_at TIMESTAMPTZ,
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_advbox_lawsuits_status ON public.advbox_lawsuits(status);
CREATE INDEX IF NOT EXISTS idx_advbox_lawsuits_phase ON public.advbox_lawsuits(phase);
CREATE INDEX IF NOT EXISTS idx_advbox_lawsuits_responsible ON public.advbox_lawsuits(responsible_id);
CREATE INDEX IF NOT EXISTS idx_advbox_lawsuits_customer ON public.advbox_lawsuits(customer_id);
CREATE INDEX IF NOT EXISTS idx_advbox_lawsuits_updated_at ON public.advbox_lawsuits(updated_at DESC);

-- 2. MOVIMENTAÇÕES (movements)
CREATE TABLE IF NOT EXISTS public.advbox_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_id TEXT UNIQUE NOT NULL, -- pode ser id real ou composto (lawsuit_id-hash)
  lawsuit_id BIGINT,
  date TIMESTAMPTZ,
  type TEXT,
  description TEXT,
  user_id BIGINT,
  user_name TEXT,
  source TEXT NOT NULL DEFAULT 'last_movements' CHECK (source IN ('last_movements','backfill')),
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_advbox_movements_lawsuit ON public.advbox_movements(lawsuit_id);
CREATE INDEX IF NOT EXISTS idx_advbox_movements_date ON public.advbox_movements(date DESC);
CREATE INDEX IF NOT EXISTS idx_advbox_movements_source ON public.advbox_movements(source);

-- 3. TAREFAS (posts)
CREATE TABLE IF NOT EXISTS public.advbox_tasks (
  advbox_id BIGINT PRIMARY KEY,
  title TEXT,
  status TEXT,
  done BOOLEAN NOT NULL DEFAULT false,
  date_deadline TIMESTAMPTZ,
  start_date TIMESTAMPTZ,
  lawsuit_id BIGINT,
  customer_id BIGINT,
  responsible_id BIGINT,
  responsible_name TEXT,
  priority TEXT,
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_advbox_tasks_done ON public.advbox_tasks(done);
CREATE INDEX IF NOT EXISTS idx_advbox_tasks_responsible ON public.advbox_tasks(responsible_id);
CREATE INDEX IF NOT EXISTS idx_advbox_tasks_deadline ON public.advbox_tasks(date_deadline);

-- 4. CLIENTES (customers)
CREATE TABLE IF NOT EXISTS public.advbox_clients (
  advbox_id BIGINT PRIMARY KEY,
  name TEXT,
  document TEXT,
  email TEXT,
  phone TEXT,
  type TEXT,
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_advbox_clients_name ON public.advbox_clients(name);
CREATE INDEX IF NOT EXISTS idx_advbox_clients_document ON public.advbox_clients(document);

-- 5. DASHBOARD CACHE (singleton)
CREATE TABLE IF NOT EXISTS public.advbox_dashboard_cache (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  lawsuits_count INT DEFAULT 0,
  movements_count INT DEFAULT 0,
  tasks_count INT DEFAULT 0,
  clients_count INT DEFAULT 0,
  last_full_sync_at TIMESTAMPTZ,
  next_movements_offset INT DEFAULT 0,
  backfill_progress JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.advbox_dashboard_cache (id) VALUES ('singleton') ON CONFLICT (id) DO NOTHING;

-- 6. AUDITORIA DE SYNC
CREATE TABLE IF NOT EXISTS public.advbox_sync_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  function_name TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','success','partial','error')),
  records_synced INT DEFAULT 0,
  error_message TEXT,
  payload JSONB
);
CREATE INDEX IF NOT EXISTS idx_advbox_sync_runs_started ON public.advbox_sync_runs(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_advbox_sync_runs_function ON public.advbox_sync_runs(function_name, started_at DESC);

-- =====================================================
-- TRIGGERS DE updated_at
-- =====================================================
DROP TRIGGER IF EXISTS trg_advbox_lawsuits_updated ON public.advbox_lawsuits;
CREATE TRIGGER trg_advbox_lawsuits_updated BEFORE UPDATE ON public.advbox_lawsuits
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_advbox_tasks_updated ON public.advbox_tasks;
CREATE TRIGGER trg_advbox_tasks_updated BEFORE UPDATE ON public.advbox_tasks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_advbox_clients_updated ON public.advbox_clients;
CREATE TRIGGER trg_advbox_clients_updated BEFORE UPDATE ON public.advbox_clients
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_advbox_dashboard_cache_updated ON public.advbox_dashboard_cache;
CREATE TRIGGER trg_advbox_dashboard_cache_updated BEFORE UPDATE ON public.advbox_dashboard_cache
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================
-- RLS — leitura para autenticados, escrita só service_role
-- =====================================================
ALTER TABLE public.advbox_lawsuits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advbox_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advbox_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advbox_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advbox_dashboard_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advbox_sync_runs ENABLE ROW LEVEL SECURITY;

-- LAWSUITS
DROP POLICY IF EXISTS "advbox_lawsuits_select_auth" ON public.advbox_lawsuits;
CREATE POLICY "advbox_lawsuits_select_auth" ON public.advbox_lawsuits FOR SELECT TO authenticated USING (true);

-- MOVEMENTS
DROP POLICY IF EXISTS "advbox_movements_select_auth" ON public.advbox_movements;
CREATE POLICY "advbox_movements_select_auth" ON public.advbox_movements FOR SELECT TO authenticated USING (true);

-- TASKS
DROP POLICY IF EXISTS "advbox_tasks_select_auth" ON public.advbox_tasks;
CREATE POLICY "advbox_tasks_select_auth" ON public.advbox_tasks FOR SELECT TO authenticated USING (true);

-- CLIENTS
DROP POLICY IF EXISTS "advbox_clients_select_auth" ON public.advbox_clients;
CREATE POLICY "advbox_clients_select_auth" ON public.advbox_clients FOR SELECT TO authenticated USING (true);

-- DASHBOARD CACHE
DROP POLICY IF EXISTS "advbox_dashboard_cache_select_auth" ON public.advbox_dashboard_cache;
CREATE POLICY "advbox_dashboard_cache_select_auth" ON public.advbox_dashboard_cache FOR SELECT TO authenticated USING (true);

-- SYNC RUNS
DROP POLICY IF EXISTS "advbox_sync_runs_select_auth" ON public.advbox_sync_runs;
CREATE POLICY "advbox_sync_runs_select_auth" ON public.advbox_sync_runs FOR SELECT TO authenticated USING (true);