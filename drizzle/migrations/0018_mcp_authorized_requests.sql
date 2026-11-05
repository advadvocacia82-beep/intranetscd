CREATE TABLE public.mcp_operation_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requested_by uuid NOT NULL, oauth_client_id text NOT NULL, operation text NOT NULL CHECK (operation IN ('create_charge','cancel_charge','delete_charge','update_charge')), payload jsonb NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','executing','completed','rejected','uncertain')), created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '30 minutes', decided_by uuid, decided_at timestamptz, result jsonb, request_key uuid NOT NULL, UNIQUE(requested_by,oauth_client_id,request_key));
GRANT SELECT ON public.mcp_operation_requests TO authenticated;
GRANT ALL ON public.mcp_operation_requests TO service_role;
ALTER TABLE public.mcp_operation_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY mcp_requests_read ON public.mcp_operation_requests FOR SELECT TO authenticated USING (is_approved(auth.uid()) AND (requested_by=auth.uid() OR has_role(auth.uid(),'admin')));
CREATE TABLE public.mcp_audit_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, client_id text, tool text NOT NULL, outcome text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.mcp_audit_logs TO authenticated;
GRANT ALL ON public.mcp_audit_logs TO service_role;
ALTER TABLE public.mcp_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY mcp_audit_read ON public.mcp_audit_logs FOR SELECT TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE POLICY mcp_audit_insert ON public.mcp_audit_logs FOR INSERT TO authenticated WITH CHECK (user_id=auth.uid() AND is_approved(auth.uid()));
CREATE FUNCTION public.mcp_request_operation(p_operation text,p_payload jsonb,p_request_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_client text := auth.jwt()->>'client_id'; v_id uuid; v_role text;
BEGIN
 IF auth.uid() IS NULL OR v_client IS NULL OR NOT is_approved(auth.uid()) THEN RAISE EXCEPTION 'OAuth approved account required'; END IF;
 v_role:=get_financial_role(auth.uid());
 IF v_role NOT IN ('operator','manager') OR (p_operation IN ('cancel_charge','delete_charge') AND v_role<>'manager') THEN RAISE EXCEPTION 'Financial permission denied'; END IF;
 IF p_operation NOT IN ('create_charge','cancel_charge','delete_charge','update_charge') OR jsonb_typeof(p_payload)<>'object' OR octet_length(p_payload::text)>10000 THEN RAISE EXCEPTION 'Invalid request'; END IF;
 INSERT INTO mcp_operation_requests(requested_by,oauth_client_id,operation,payload,request_key) VALUES(auth.uid(),v_client,p_operation,p_payload,p_request_key) ON CONFLICT(requested_by,oauth_client_id,request_key) DO NOTHING;
 SELECT id INTO v_id FROM mcp_operation_requests WHERE requested_by=auth.uid() AND oauth_client_id=v_client AND request_key=p_request_key AND operation=p_operation AND payload=p_payload;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Request key reused for different input'; END IF;
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.mcp_request_operation(text,jsonb,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mcp_request_operation(text,jsonb,uuid) TO authenticated;
CREATE FUNCTION public.mcp_decide_operation(p_id uuid,p_approve boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_row public.mcp_operation_requests;
BEGIN
 IF auth.uid() IS DISTINCT FROM '1d96955d-58cf-4060-8e7f-0803e2399bcd'::uuid OR NOT has_role(auth.uid(),'admin') OR auth.jwt()->>'client_id' IS NOT NULL THEN RAISE EXCEPTION 'Human master administrator approval required'; END IF;
 SELECT * INTO v_row FROM mcp_operation_requests WHERE id=p_id FOR UPDATE;
 IF v_row.id IS NULL OR v_row.status<>'pending' OR v_row.expires_at<=now() THEN RAISE EXCEPTION 'Request expired or already decided'; END IF;
 IF NOT is_approved(v_row.requested_by) OR get_financial_role(v_row.requested_by) NOT IN ('operator','manager') OR (v_row.operation IN ('cancel_charge','delete_charge') AND get_financial_role(v_row.requested_by)<>'manager') THEN RAISE EXCEPTION 'Requester permission revoked'; END IF;
 UPDATE mcp_operation_requests SET status=CASE WHEN p_approve THEN 'executing' ELSE 'rejected' END,decided_by=auth.uid(),decided_at=now() WHERE id=p_id;
 RETURN jsonb_build_object('id',v_row.id,'operation',v_row.operation,'payload',v_row.payload,'requested_by',v_row.requested_by);
END $$;
REVOKE ALL ON FUNCTION public.mcp_decide_operation(uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mcp_decide_operation(uuid,boolean) TO authenticated;