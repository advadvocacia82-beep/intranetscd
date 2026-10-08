CREATE TABLE public.form_advbox_cadastros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resposta_id uuid NOT NULL REFERENCES public.form_respostas(id) ON DELETE CASCADE,
  acao text NOT NULL,
  resultado text NOT NULL,
  advbox_customer_id bigint,
  cpf_digits text,
  mensagem text,
  user_id uuid,
  user_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX form_advbox_cadastros_resposta_idx ON public.form_advbox_cadastros(resposta_id, created_at DESC);
CREATE UNIQUE INDEX form_advbox_cadastros_criado_cpf_uq ON public.form_advbox_cadastros(cpf_digits) WHERE acao = 'criado' AND resultado = 'sucesso';
GRANT SELECT ON public.form_advbox_cadastros TO authenticated;
GRANT ALL ON public.form_advbox_cadastros TO service_role;
ALTER TABLE public.form_advbox_cadastros ENABLE ROW LEVEL SECURITY;
CREATE POLICY form_advbox_cadastros_ler ON public.form_advbox_cadastros FOR SELECT TO authenticated USING (public.is_approved(auth.uid()));