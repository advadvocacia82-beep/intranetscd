
-- Table: inss_administrativo
CREATE TABLE public.inss_administrativo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  cliente text NOT NULL,
  cpf text NOT NULL,
  numero_protocolo text NOT NULL,
  pedido text NOT NULL,
  status text NOT NULL DEFAULT 'Aguardando análise',
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inss_administrativo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own inss records" ON public.inss_administrativo
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can insert own inss records" ON public.inss_administrativo
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own inss records" ON public.inss_administrativo
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can delete own inss records" ON public.inss_administrativo
  FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_inss_administrativo_updated_at
  BEFORE UPDATE ON public.inss_administrativo
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Table: inss_alerta_config
CREATE TABLE public.inss_alerta_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mensagem_automatica text NOT NULL DEFAULT 'Olá! Lembrete semanal: verificar os processos do INSS Administrativo pendentes e atualizar os status no sistema.',
  envio_ativo boolean NOT NULL DEFAULT false,
  dia_envio text NOT NULL DEFAULT 'terça-feira',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inss_alerta_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view inss config" ON public.inss_alerta_config
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated can update inss config" ON public.inss_alerta_config
  FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Authenticated can insert inss config" ON public.inss_alerta_config
  FOR INSERT TO authenticated WITH CHECK (true);

-- Insert default config row
INSERT INTO public.inss_alerta_config (mensagem_automatica, envio_ativo) VALUES (
  'Olá! Lembrete semanal: verificar os processos do INSS Administrativo pendentes e atualizar os status no sistema.',
  false
);

-- Table: inss_alerta_destinatarios
CREATE TABLE public.inss_alerta_destinatarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  telefone text NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inss_alerta_destinatarios ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can view inss destinatarios" ON public.inss_alerta_destinatarios
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated can insert inss destinatarios" ON public.inss_alerta_destinatarios
  FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Authenticated can update inss destinatarios" ON public.inss_alerta_destinatarios
  FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Authenticated can delete inss destinatarios" ON public.inss_alerta_destinatarios
  FOR DELETE TO authenticated USING (true);
