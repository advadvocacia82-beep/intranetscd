
-- 1) fin_lancamentos: trocar is_approved -> has_financial_access
DROP POLICY IF EXISTS "fin_lancamentos: leitura com sigilo" ON public.fin_lancamentos;
CREATE POLICY "fin_lancamentos: leitura com sigilo"
ON public.fin_lancamentos FOR SELECT
USING (
  public.has_financial_access(auth.uid())
  AND ((sigilo IS NOT TRUE) OR public.has_role(auth.uid(), 'admin'::app_role))
);

-- 2) Remover SELECT amplo das tabelas financeiras (sobra fin_access_select)
DROP POLICY IF EXISTS "Auth users can view contas" ON public.contas_financeiras;
DROP POLICY IF EXISTS "Auth users can view faturas" ON public.faturas;
DROP POLICY IF EXISTS "Auth users can view negociacoes" ON public.negociacoes;
DROP POLICY IF EXISTS "Auth users can view cobrancas" ON public.cobrancas;
DROP POLICY IF EXISTS "Auth users can view cobranca_contatos" ON public.cobranca_contatos;
DROP POLICY IF EXISTS "Auth users can view fatura_itens" ON public.fatura_itens;
DROP POLICY IF EXISTS "Auth users can view custas_despesas" ON public.custas_despesas;

-- fatura_itens e custas_despesas não têm fin_access_select — criar
CREATE POLICY "fin_access_select_fatura_itens"
ON public.fatura_itens FOR SELECT
USING (public.has_financial_access(auth.uid()));

CREATE POLICY "fin_access_select_custas"
ON public.custas_despesas FOR SELECT
USING (public.has_financial_access(auth.uid()));

-- 3) timesheet_registros: restringir SELECT ao dono + admin
DROP POLICY IF EXISTS "Auth users can view timesheet" ON public.timesheet_registros;
CREATE POLICY "Timesheet: dono ou admin lê"
ON public.timesheet_registros FOR SELECT
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'::app_role));

-- 4) Storage: ai-training-files — restringir a staff (admin/advogado/administrativo/assistente/estagiario)
DROP POLICY IF EXISTS "Authenticated can read training files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload training files" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their training files" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their training files" ON storage.objects;

CREATE POLICY "Staff lê ai-training-files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'ai-training-files'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'advogado'::app_role)
    OR public.has_role(auth.uid(), 'administrativo'::app_role)
    OR public.has_role(auth.uid(), 'assistente_juridico'::app_role)
    OR public.has_role(auth.uid(), 'estagiario'::app_role)
  )
);
CREATE POLICY "Staff envia ai-training-files"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'ai-training-files'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'advogado'::app_role)
    OR public.has_role(auth.uid(), 'administrativo'::app_role)
    OR public.has_role(auth.uid(), 'assistente_juridico'::app_role)
  )
);
CREATE POLICY "Staff atualiza ai-training-files"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'ai-training-files'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'advogado'::app_role)
    OR public.has_role(auth.uid(), 'administrativo'::app_role)
  )
);
CREATE POLICY "Admin/staff deleta ai-training-files"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'ai-training-files'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'administrativo'::app_role)
  )
);

-- 5) Storage: documentos-biblioteca — restringir a staff
DROP POLICY IF EXISTS "Auth users can read doc library" ON storage.objects;
DROP POLICY IF EXISTS "Auth users can upload to doc library" ON storage.objects;
DROP POLICY IF EXISTS "Auth users can delete from doc library" ON storage.objects;

CREATE POLICY "Staff lê documentos-biblioteca"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'documentos-biblioteca'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'advogado'::app_role)
    OR public.has_role(auth.uid(), 'administrativo'::app_role)
    OR public.has_role(auth.uid(), 'assistente_juridico'::app_role)
    OR public.has_role(auth.uid(), 'estagiario'::app_role)
  )
);
CREATE POLICY "Staff envia documentos-biblioteca"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'documentos-biblioteca'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'advogado'::app_role)
    OR public.has_role(auth.uid(), 'administrativo'::app_role)
    OR public.has_role(auth.uid(), 'assistente_juridico'::app_role)
  )
);
CREATE POLICY "Admin/staff deleta documentos-biblioteca"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'documentos-biblioteca'
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'administrativo'::app_role)
  )
);
