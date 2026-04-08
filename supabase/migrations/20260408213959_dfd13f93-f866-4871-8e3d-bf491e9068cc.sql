-- Drop the unique constraint that blocks multiple send attempts per client per day
ALTER TABLE public.birthday_greetings_log
  DROP CONSTRAINT IF EXISTS birthday_greetings_log_client_id_sent_date_key;

-- Add a non-unique index for performance on lookups by client_id + sent_date
CREATE INDEX IF NOT EXISTS idx_birthday_log_client_date
  ON public.birthday_greetings_log (client_id, sent_date);

-- Add index for ordering by created_at (used by history panel)
CREATE INDEX IF NOT EXISTS idx_birthday_log_created_at
  ON public.birthday_greetings_log (created_at DESC);

-- Add UPDATE policy so edge functions (service role) and authenticated users can update logs
CREATE POLICY "Authenticated users can update birthday logs"
  ON public.birthday_greetings_log
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);