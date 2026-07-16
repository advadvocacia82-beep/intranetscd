
CREATE TABLE public.humanizador_historico (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  texto_original TEXT NOT NULL,
  texto_humanizado TEXT NOT NULL,
  tipo_texto TEXT,
  tom TEXT,
  nivel_alteracao TEXT,
  tamanho TEXT,
  modelo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.humanizador_historico TO authenticated;
GRANT ALL ON public.humanizador_historico TO service_role;
ALTER TABLE public.humanizador_historico ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own humanizador history"
  ON public.humanizador_historico FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
CREATE INDEX humanizador_historico_user_created_idx
  ON public.humanizador_historico(user_id, created_at DESC);
