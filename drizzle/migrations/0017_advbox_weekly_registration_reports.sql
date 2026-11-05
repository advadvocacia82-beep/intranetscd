CREATE TABLE public.advbox_registration_report_config (
 id text PRIMARY KEY DEFAULT 'secretaria' CHECK (id = 'secretaria'),
 group_id text, group_name text, updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.advbox_registration_report_config TO authenticated;
GRANT ALL ON public.advbox_registration_report_config TO service_role;
ALTER TABLE public.advbox_registration_report_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_registration_config ON public.advbox_registration_report_config FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TABLE public.advbox_registration_report_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 week_start date NOT NULL, week_end date NOT NULL,
 group_id text NOT NULL, group_name text,
 status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending','sent','failed','uncertain')),
 message_id text, error_message text,
 clients_count integer NOT NULL, processes_count integer NOT NULL, tasks_count integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), created_by uuid NOT NULL DEFAULT auth.uid(),
 UNIQUE (week_start, week_end, group_id)
);
GRANT SELECT, INSERT, UPDATE ON public.advbox_registration_report_logs TO authenticated;
GRANT ALL ON public.advbox_registration_report_logs TO service_role;
ALTER TABLE public.advbox_registration_report_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_registration_logs ON public.advbox_registration_report_logs FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE OR REPLACE FUNCTION public.advbox_registration_report_data()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Apenas administradores podem consultar o relatório'; END IF;
 RETURN jsonb_build_object(
 'clients', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',advbox_id,'name',name,'created',raw->>'created_at')) FROM public.advbox_clients),'[]'::jsonb),
 'processes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',advbox_id,'number',COALESCE(NULLIF(number,''),raw->>'process_number'),'name',COALESCE(raw->>'type',name),'created',raw->>'created_at','clientIds',COALESCE((SELECT jsonb_agg(c->'customer_id') FROM jsonb_array_elements(CASE WHEN jsonb_typeof(raw->'customers')='array' THEN raw->'customers' ELSE '[]'::jsonb END) c),'[]'::jsonb))) FROM public.advbox_lawsuits),'[]'::jsonb),
 'tasks', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',advbox_task_id,'processId',lawsuit_id,'title',task,'status',status,'responsible',responsible,'created',created_at_advbox,'syncedAt',synced_at)) FROM (SELECT DISTINCT ON (advbox_task_id) * FROM public.advbox_tarefas_cache ORDER BY advbox_task_id,synced_at DESC) t),'[]'::jsonb),
 'syncedAt',(SELECT min(updated_at) FROM (SELECT max(updated_at) updated_at FROM public.advbox_clients UNION ALL SELECT max(updated_at) FROM public.advbox_lawsuits UNION ALL SELECT max(synced_at) FROM public.advbox_tarefas_cache) freshness)
 );
END;
$$;
REVOKE ALL ON FUNCTION public.advbox_registration_report_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advbox_registration_report_data() TO authenticated;
