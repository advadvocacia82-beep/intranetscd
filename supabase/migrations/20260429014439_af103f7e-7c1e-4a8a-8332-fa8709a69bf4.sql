-- Tabela de advogados monitorados pelo módulo DJE
CREATE TABLE IF NOT EXISTS public.dje_advogados_monitorados (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  oab TEXT,
  tribunais TEXT[] NOT NULL DEFAULT '{}',
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.dje_advogados_monitorados ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read DJE advogados"
  ON public.dje_advogados_monitorados FOR SELECT
  TO authenticated USING (true);

CREATE POLICY "Admins can insert DJE advogados"
  ON public.dje_advogados_monitorados FOR INSERT
  TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update DJE advogados"
  ON public.dje_advogados_monitorados FOR UPDATE
  TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete DJE advogados"
  ON public.dje_advogados_monitorados FOR DELETE
  TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_dje_advogados_updated_at
  BEFORE UPDATE ON public.dje_advogados_monitorados
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed com Sueli Pereira Dias
INSERT INTO public.dje_advogados_monitorados (nome, oab, tribunais, ativo)
VALUES ('Sueli Pereira Dias', 'MA 6834', ARRAY['TJMA','TRF1','TRT16'], true)
ON CONFLICT DO NOTHING;