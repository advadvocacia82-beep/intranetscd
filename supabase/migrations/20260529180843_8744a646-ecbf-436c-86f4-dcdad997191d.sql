
-- (1) internal_settings
CREATE TABLE IF NOT EXISTS public.internal_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
GRANT ALL ON public.internal_settings TO service_role;
ALTER TABLE public.internal_settings ENABLE ROW LEVEL SECURITY;
DROP TRIGGER IF EXISTS trg_internal_settings_updated_at ON public.internal_settings;
CREATE TRIGGER trg_internal_settings_updated_at
BEFORE UPDATE ON public.internal_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- (2) whatsapp_message_send_log
CREATE TABLE IF NOT EXISTS public.whatsapp_message_send_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid REFERENCES public.whatsapp_messages(id) ON DELETE SET NULL,
  queue_id uuid REFERENCES public.whatsapp_send_queue(id) ON DELETE SET NULL,
  instance_agent_id uuid REFERENCES public.whatsapp_agents(id) ON DELETE SET NULL,
  phone_to text,
  payload jsonb,
  zapi_response jsonb,
  status_http int,
  latency_ms int,
  error_text text,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.whatsapp_message_send_log TO authenticated;
GRANT ALL ON public.whatsapp_message_send_log TO service_role;
CREATE INDEX IF NOT EXISTS idx_wa_send_log_attempted ON public.whatsapp_message_send_log(attempted_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_send_log_instance ON public.whatsapp_message_send_log(instance_agent_id, attempted_at DESC);
CREATE INDEX IF NOT EXISTS idx_wa_send_log_status ON public.whatsapp_message_send_log(status_http) WHERE status_http >= 400;
ALTER TABLE public.whatsapp_message_send_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS send_log_select ON public.whatsapp_message_send_log;
CREATE POLICY send_log_select ON public.whatsapp_message_send_log
  FOR SELECT USING (public.has_role(auth.uid(),'admin'::app_role));
DROP POLICY IF EXISTS send_log_insert_service ON public.whatsapp_message_send_log;
CREATE POLICY send_log_insert_service ON public.whatsapp_message_send_log
  FOR INSERT WITH CHECK (false);

-- (3) whatsapp_agents_public view
DROP VIEW IF EXISTS public.whatsapp_agents_public CASCADE;
CREATE VIEW public.whatsapp_agents_public WITH (security_invoker=true) AS
SELECT id, name, description, sector, phone_number, is_active, is_default, webhook_configured, created_at
FROM public.whatsapp_agents;
GRANT SELECT ON public.whatsapp_agents_public TO authenticated;

-- (4) claim_queue_items
CREATE OR REPLACE FUNCTION public.claim_queue_items(_limit int DEFAULT 10)
RETURNS SETOF public.whatsapp_send_queue
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.whatsapp_send_queue q
  SET status='processing', updated_at=now()
  WHERE q.id IN (
    SELECT id FROM public.whatsapp_send_queue
    WHERE status='pending'
      AND (scheduled_at IS NULL OR scheduled_at <= now())
    ORDER BY scheduled_at NULLS FIRST, created_at ASC
    LIMIT _limit
    FOR UPDATE SKIP LOCKED
  )
  RETURNING q.*;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_queue_items(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_queue_items(int) TO service_role;
