
-- 1. colaboradores_advbox
CREATE TABLE public.colaboradores_advbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_user_id int UNIQUE,
  nome text,
  email text,
  setor text,
  cargo text,
  whatsapp text,
  ativo boolean DEFAULT true,
  receber_alertas boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.colaboradores_advbox ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view colaboradores" ON public.colaboradores_advbox FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert colaboradores" ON public.colaboradores_advbox FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update colaboradores" ON public.colaboradores_advbox FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete colaboradores" ON public.colaboradores_advbox FOR DELETE TO authenticated USING (true);

CREATE TRIGGER update_colaboradores_advbox_updated_at
  BEFORE UPDATE ON public.colaboradores_advbox
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. tarefas_whatsapp_envios
CREATE TABLE public.tarefas_whatsapp_envios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_post_id int NOT NULL,
  colaborador_id uuid REFERENCES public.colaboradores_advbox(id) ON DELETE SET NULL,
  numero_whatsapp text,
  mensagem text,
  status_envio text DEFAULT 'pendente',
  retorno_api jsonb,
  erro_envio text,
  enviado_por uuid,
  sent_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.tarefas_whatsapp_envios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view envios" ON public.tarefas_whatsapp_envios FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert envios" ON public.tarefas_whatsapp_envios FOR INSERT TO authenticated WITH CHECK (true);

-- 3. tarefas_historico
CREATE TABLE public.tarefas_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_post_id int NOT NULL,
  tipo_evento text NOT NULL,
  descricao text,
  usuario_id uuid,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.tarefas_historico ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view historico" ON public.tarefas_historico FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert historico" ON public.tarefas_historico FOR INSERT TO authenticated WITH CHECK (true);

-- 4. tarefas_observacoes
CREATE TABLE public.tarefas_observacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  advbox_post_id int NOT NULL,
  texto text NOT NULL,
  usuario_id uuid,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.tarefas_observacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view observacoes" ON public.tarefas_observacoes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert observacoes" ON public.tarefas_observacoes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update observacoes" ON public.tarefas_observacoes FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete observacoes" ON public.tarefas_observacoes FOR DELETE TO authenticated USING (true);
