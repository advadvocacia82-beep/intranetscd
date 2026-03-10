
CREATE TABLE public.system_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_key TEXT UNIQUE NOT NULL,
  label TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.system_modules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read modules"
  ON public.system_modules FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can update modules"
  ON public.system_modules FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.system_modules (module_key, label, enabled) VALUES
  ('dashboards', 'Dashboards', true),
  ('juridico', 'Jurídico', true),
  ('ia', 'Inteligência Artificial', true),
  ('financeiro', 'Financeiro', true),
  ('crm', 'CRM', true),
  ('rh', 'RH', true),
  ('comunicacao', 'Comunicação', true),
  ('documentos', 'Documentos', true),
  ('projetos', 'Projetos e Tarefas', true),
  ('okrs', 'OKRs e Metas', true),
  ('gestao', 'Gestão', true),
  ('whatsapp', 'WhatsApp', true),
  ('autenticador', 'Autenticador', true),
  ('utilidades', 'Utilidades', true),
  ('integracoes', 'Integrações', true),
  ('seguranca', 'Segurança', true),
  ('configuracoes', 'Configurações', true);
