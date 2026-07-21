
CREATE TABLE public.portal_clientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text NOT NULL,
  cpf text NOT NULL UNIQUE,
  whatsapp text NOT NULL,
  advbox_client_id text,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('pendente','ativo','bloqueado')),
  last_login_at timestamptz,
  ip_ultimo_acesso text,
  consentimento_lgpd boolean NOT NULL DEFAULT false,
  consentimento_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_clientes TO authenticated;
GRANT ALL ON public.portal_clientes TO service_role;
ALTER TABLE public.portal_clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pc_cliente_ve_proprio" ON public.portal_clientes FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()));
CREATE POLICY "pc_cliente_atualiza_proprio" ON public.portal_clientes FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE POLICY "pc_admin_gerencia" ON public.portal_clientes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.portal_verificacao_codigos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cpf text NOT NULL,
  whatsapp text NOT NULL,
  code_hash text NOT NULL,
  finalidade text NOT NULL DEFAULT 'cadastro' CHECK (finalidade IN ('cadastro','recuperacao')),
  expires_at timestamptz NOT NULL,
  tentativas int NOT NULL DEFAULT 0,
  usado boolean NOT NULL DEFAULT false,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.portal_verificacao_codigos TO service_role;
ALTER TABLE public.portal_verificacao_codigos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pvc_admin_ve" ON public.portal_verificacao_codigos FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX ON public.portal_verificacao_codigos (cpf, finalidade, usado);

CREATE TABLE public.portal_processos_vinculados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_cliente_id uuid NOT NULL REFERENCES public.portal_clientes(id) ON DELETE CASCADE,
  advbox_process_id text NOT NULL,
  advbox_client_id text,
  numero_processo text,
  nome_simples text,
  tipo_acao text,
  tribunal text,
  vara text,
  comarca text,
  parte_contraria text,
  advogado_responsavel text,
  status text,
  ultima_atualizacao timestamptz,
  dados jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (portal_cliente_id, advbox_process_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_processos_vinculados TO authenticated;
GRANT ALL ON public.portal_processos_vinculados TO service_role;
ALTER TABLE public.portal_processos_vinculados ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ppv_cliente_ve" ON public.portal_processos_vinculados FOR SELECT TO authenticated
  USING (
    portal_cliente_id IN (SELECT id FROM public.portal_clientes WHERE user_id = auth.uid())
    OR public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid())
  );
CREATE POLICY "ppv_admin_all" ON public.portal_processos_vinculados FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()));

CREATE TABLE public.portal_movimentacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processo_id uuid NOT NULL REFERENCES public.portal_processos_vinculados(id) ON DELETE CASCADE,
  advbox_movement_id text UNIQUE,
  data_movimentacao timestamptz,
  texto_original text,
  texto_traduzido text,
  o_que_aconteceu text,
  o_que_significa text,
  precisa_acao boolean DEFAULT false,
  proximo_passo text,
  importante boolean DEFAULT false,
  enviada_whatsapp boolean DEFAULT false,
  status_whatsapp text,
  enviada_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_movimentacoes TO authenticated;
GRANT ALL ON public.portal_movimentacoes TO service_role;
ALTER TABLE public.portal_movimentacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pm_cliente_ve" ON public.portal_movimentacoes FOR SELECT TO authenticated
  USING (
    processo_id IN (
      SELECT p.id FROM public.portal_processos_vinculados p
      JOIN public.portal_clientes c ON c.id = p.portal_cliente_id
      WHERE c.user_id = auth.uid()
    )
    OR public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid())
  );
CREATE POLICY "pm_admin_all" ON public.portal_movimentacoes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()));

CREATE TABLE public.portal_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_cliente_id uuid NOT NULL REFERENCES public.portal_clientes(id) ON DELETE CASCADE,
  processo_id uuid REFERENCES public.portal_processos_vinculados(id) ON DELETE SET NULL,
  nome text NOT NULL,
  storage_path text NOT NULL,
  mime_type text,
  origem text NOT NULL DEFAULT 'cliente' CHECK (origem IN ('cliente','escritorio')),
  autorizado boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_documentos TO authenticated;
GRANT ALL ON public.portal_documentos TO service_role;
ALTER TABLE public.portal_documentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pd_cliente_ve" ON public.portal_documentos FOR SELECT TO authenticated
  USING (
    (portal_cliente_id IN (SELECT id FROM public.portal_clientes WHERE user_id = auth.uid()) AND autorizado = true)
    OR public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid())
  );
CREATE POLICY "pd_cliente_envia" ON public.portal_documentos FOR INSERT TO authenticated
  WITH CHECK (
    portal_cliente_id IN (SELECT id FROM public.portal_clientes WHERE user_id = auth.uid())
    AND origem = 'cliente'
  );
CREATE POLICY "pd_admin_all" ON public.portal_documentos FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()));

CREATE TABLE public.portal_convites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cpf text NOT NULL,
  whatsapp text,
  nome text,
  token text UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(16),'hex'),
  status text NOT NULL DEFAULT 'nao_enviado' CHECK (status IN ('nao_enviado','enviado','iniciado','concluido','bloqueado')),
  enviado_at timestamptz,
  criado_por uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_convites TO authenticated;
GRANT ALL ON public.portal_convites TO service_role;
ALTER TABLE public.portal_convites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pconv_admin_all" ON public.portal_convites FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()));

CREATE TABLE public.portal_notif_prefs (
  portal_cliente_id uuid PRIMARY KEY REFERENCES public.portal_clientes(id) ON DELETE CASCADE,
  receber_todas boolean DEFAULT true,
  so_importantes boolean DEFAULT false,
  audiencias boolean DEFAULT true,
  documentos boolean DEFAULT true,
  pagamento boolean DEFAULT true,
  silenciar_informativas boolean DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_notif_prefs TO authenticated;
GRANT ALL ON public.portal_notif_prefs TO service_role;
ALTER TABLE public.portal_notif_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pnp_cliente_all" ON public.portal_notif_prefs FOR ALL TO authenticated
  USING (portal_cliente_id IN (SELECT id FROM public.portal_clientes WHERE user_id = auth.uid()) OR public.has_role(auth.uid(),'admin'))
  WITH CHECK (portal_cliente_id IN (SELECT id FROM public.portal_clientes WHERE user_id = auth.uid()) OR public.has_role(auth.uid(),'admin'));

CREATE TABLE public.portal_duvidas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_cliente_id uuid NOT NULL REFERENCES public.portal_clientes(id) ON DELETE CASCADE,
  processo_id uuid REFERENCES public.portal_processos_vinculados(id) ON DELETE SET NULL,
  texto text NOT NULL,
  respondida boolean DEFAULT false,
  resposta text,
  respondida_por uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  respondida_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_duvidas TO authenticated;
GRANT ALL ON public.portal_duvidas TO service_role;
ALTER TABLE public.portal_duvidas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pdu_cliente_ve" ON public.portal_duvidas FOR SELECT TO authenticated
  USING (portal_cliente_id IN (SELECT id FROM public.portal_clientes WHERE user_id = auth.uid()) OR public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()));
CREATE POLICY "pdu_cliente_envia" ON public.portal_duvidas FOR INSERT TO authenticated
  WITH CHECK (portal_cliente_id IN (SELECT id FROM public.portal_clientes WHERE user_id = auth.uid()));
CREATE POLICY "pdu_admin_upd" ON public.portal_duvidas FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()));

CREATE TABLE public.portal_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_cliente_id uuid REFERENCES public.portal_clientes(id) ON DELETE SET NULL,
  acao text NOT NULL,
  detalhes jsonb,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.portal_logs TO authenticated;
GRANT ALL ON public.portal_logs TO service_role;
ALTER TABLE public.portal_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plog_admin_ve" ON public.portal_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid()));
CREATE POLICY "plog_ins" ON public.portal_logs FOR INSERT TO authenticated WITH CHECK (true);

CREATE TRIGGER portal_clientes_upd BEFORE UPDATE ON public.portal_clientes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER portal_processos_upd BEFORE UPDATE ON public.portal_processos_vinculados FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER portal_prefs_upd BEFORE UPDATE ON public.portal_notif_prefs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Storage policies (bucket já criado)
CREATE POLICY "portal_docs_ve" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'portal-documentos' AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid())
  ));
CREATE POLICY "portal_docs_cliente_up" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'portal-documentos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "portal_docs_admin_all" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'portal-documentos' AND (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid())))
  WITH CHECK (bucket_id = 'portal-documentos' AND (public.has_role(auth.uid(),'admin') OR public.is_approved(auth.uid())));
