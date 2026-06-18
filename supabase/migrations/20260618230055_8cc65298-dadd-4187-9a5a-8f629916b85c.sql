ALTER TABLE public.advbox_clients
  ADD COLUMN IF NOT EXISTS cpf text,
  ADD COLUMN IF NOT EXISTS cnpj text,
  ADD COLUMN IF NOT EXISTS person_type text;
CREATE INDEX IF NOT EXISTS idx_advbox_clients_cpf ON public.advbox_clients(cpf);
CREATE INDEX IF NOT EXISTS idx_advbox_clients_cnpj ON public.advbox_clients(cnpj);