
CREATE TABLE public.birthday_greetings_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name text NOT NULL,
  client_phone text NOT NULL,
  client_id integer,
  sent_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'sent',
  error_message text,
  sent_by uuid REFERENCES auth.users(id),
  sent_type text NOT NULL DEFAULT 'manual',
  created_at timestamptz DEFAULT now(),
  UNIQUE(client_id, sent_date)
);

ALTER TABLE public.birthday_greetings_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read birthday logs"
  ON public.birthday_greetings_log FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can insert birthday logs"
  ON public.birthday_greetings_log FOR INSERT TO authenticated WITH CHECK (true);
