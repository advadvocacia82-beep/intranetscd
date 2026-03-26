
-- Table for dynamic status options
CREATE TABLE public.inss_admin_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL UNIQUE,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inss_admin_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read inss_admin_status" ON public.inss_admin_status FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can insert inss_admin_status" ON public.inss_admin_status FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated can update inss_admin_status" ON public.inss_admin_status FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated can delete inss_admin_status" ON public.inss_admin_status FOR DELETE TO authenticated USING (true);

-- Table for dynamic pedido options
CREATE TABLE public.inss_admin_pedidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL UNIQUE,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inss_admin_pedidos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read inss_admin_pedidos" ON public.inss_admin_pedidos FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated can insert inss_admin_pedidos" ON public.inss_admin_pedidos FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated can update inss_admin_pedidos" ON public.inss_admin_pedidos FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated can delete inss_admin_pedidos" ON public.inss_admin_pedidos FOR DELETE TO authenticated USING (true);

-- Seed default status values
INSERT INTO public.inss_admin_status (nome) VALUES
  ('Aguardando análise'),
  ('Em exigência'),
  ('Deferido'),
  ('Indeferido'),
  ('Em recurso'),
  ('Concluído'),
  ('Pendente de envio'),
  ('Acompanhar');

-- Seed default pedido values
INSERT INTO public.inss_admin_pedidos (nome) VALUES
  ('Aposentadoria por idade'),
  ('Auxílio-doença'),
  ('BPC/LOAS'),
  ('Pensão por morte'),
  ('Salário-maternidade'),
  ('Revisão'),
  ('Outro');
