
-- Helper: is_approved
CREATE OR REPLACE FUNCTION public.is_approved(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE user_id = _user_id AND approved = true
  ) OR public.has_role(_user_id, 'admin');
$$;

-- Profiles: notification + ui prefs
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notify_email boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_whatsapp boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notify_push boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS theme_preference text DEFAULT 'system',
  ADD COLUMN IF NOT EXISTS language_preference text DEFAULT 'pt-BR';

-- escritorio_config (single row)
CREATE TABLE IF NOT EXISTS public.escritorio_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL DEFAULT 'ScD Advocacia',
  cnpj text,
  endereco text,
  telefone text,
  email text,
  site text,
  logo_url text,
  descricao text,
  missao text,
  visao text,
  valores text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.escritorio_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "escritorio_config view approved" ON public.escritorio_config FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "escritorio_config admin write" ON public.escritorio_config FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_escritorio_config_updated BEFORE UPDATE ON public.escritorio_config FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- escritorio_historia
CREATE TABLE IF NOT EXISTS public.escritorio_historia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conteudo_md text NOT NULL DEFAULT '',
  fundacao_ano integer,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.escritorio_historia ENABLE ROW LEVEL SECURITY;
CREATE POLICY "historia view approved" ON public.escritorio_historia FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "historia admin write" ON public.escritorio_historia FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_historia_updated BEFORE UPDATE ON public.escritorio_historia FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- escritorio_premios
CREATE TABLE IF NOT EXISTS public.escritorio_premios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  descricao text,
  ano integer,
  foto_url text,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.escritorio_premios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "premios view approved" ON public.escritorio_premios FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "premios admin write" ON public.escritorio_premios FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_premios_updated BEFORE UPDATE ON public.escritorio_premios FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- mural_posts
CREATE TABLE IF NOT EXISTS public.mural_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  conteudo_md text NOT NULL DEFAULT '',
  autor_id uuid NOT NULL,
  prioridade text NOT NULL DEFAULT 'normal' CHECK (prioridade IN ('baixa','normal','alta','urgente')),
  visibilidade text NOT NULL DEFAULT 'todos' CHECK (visibilidade IN ('todos','staff','admin')),
  pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mural_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mural view approved" ON public.mural_posts FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "mural admin write" ON public.mural_posts FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER trg_mural_posts_updated BEFORE UPDATE ON public.mural_posts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX IF NOT EXISTS idx_mural_posts_created ON public.mural_posts(created_at DESC);

-- mural_comentarios
CREATE TABLE IF NOT EXISTS public.mural_comentarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.mural_posts(id) ON DELETE CASCADE,
  autor_id uuid NOT NULL,
  conteudo text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mural_comentarios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mural_com view approved" ON public.mural_comentarios FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));
CREATE POLICY "mural_com insert own" ON public.mural_comentarios FOR INSERT TO authenticated WITH CHECK (autor_id = auth.uid() AND public.is_approved(auth.uid()));
CREATE POLICY "mural_com delete own or admin" ON public.mural_comentarios FOR DELETE TO authenticated USING (autor_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE INDEX IF NOT EXISTS idx_mural_com_post ON public.mural_comentarios(post_id);

-- backup_logs
CREATE TABLE IF NOT EXISTS public.backup_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL CHECK (tipo IN ('manual','automatico')),
  status text NOT NULL CHECK (status IN ('em_andamento','sucesso','falha')) DEFAULT 'em_andamento',
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  size_bytes bigint,
  location_url text,
  triggered_by uuid,
  error_msg text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.backup_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "backup_logs admin only" ON public.backup_logs FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE INDEX IF NOT EXISTS idx_backup_logs_started ON public.backup_logs(started_at DESC);

-- Seed escritorio_config single row
INSERT INTO public.escritorio_config (nome) SELECT 'ScD Advocacia' WHERE NOT EXISTS (SELECT 1 FROM public.escritorio_config);
INSERT INTO public.escritorio_historia (conteudo_md) SELECT '' WHERE NOT EXISTS (SELECT 1 FROM public.escritorio_historia);
