
CREATE TABLE IF NOT EXISTS public.advbox_birthdays (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  advbox_id BIGINT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  birth_date DATE,
  birth_date_raw TEXT,
  phone TEXT,
  whatsapp TEXT,
  email TEXT,
  status TEXT,
  created_at_advbox TIMESTAMPTZ,
  updated_at_advbox TIMESTAMPTZ,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_advbox_birthdays_birth_date ON public.advbox_birthdays(birth_date);
CREATE INDEX IF NOT EXISTS idx_advbox_birthdays_birth_md ON public.advbox_birthdays(EXTRACT(MONTH FROM birth_date), EXTRACT(DAY FROM birth_date));

ALTER TABLE public.advbox_birthdays ENABLE ROW LEVEL SECURITY;

CREATE POLICY "advbox_birthdays_select_auth" ON public.advbox_birthdays
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "advbox_birthdays_admin_write" ON public.advbox_birthdays
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_advbox_birthdays_updated
BEFORE UPDATE ON public.advbox_birthdays
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
