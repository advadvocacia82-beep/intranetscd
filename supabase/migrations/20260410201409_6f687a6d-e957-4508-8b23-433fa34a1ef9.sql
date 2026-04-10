
-- 1. Create financial_permissions table
CREATE TABLE public.financial_permissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  financial_access BOOLEAN NOT NULL DEFAULT false,
  financial_role TEXT NOT NULL DEFAULT 'none' CHECK (financial_role IN ('none', 'viewer', 'operator', 'manager')),
  granted_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.financial_permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "fp_select_own" ON public.financial_permissions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "fp_select_admin" ON public.financial_permissions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "fp_insert_admin" ON public.financial_permissions FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "fp_update_admin" ON public.financial_permissions FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "fp_delete_admin" ON public.financial_permissions FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_financial_permissions_updated_at
  BEFORE UPDATE ON public.financial_permissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Helper functions
CREATE OR REPLACE FUNCTION public.has_financial_access(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.has_role(_user_id, 'admin') THEN
    RETURN true;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.financial_permissions
    WHERE user_id = _user_id AND financial_access = true AND financial_role != 'none'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_financial_role(_user_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _role TEXT;
BEGIN
  IF public.has_role(_user_id, 'admin') THEN
    RETURN 'manager';
  END IF;
  SELECT financial_role INTO _role FROM public.financial_permissions WHERE user_id = _user_id AND financial_access = true;
  RETURN COALESCE(_role, 'none');
END;
$$;

-- 3. Update RLS on financial tables
-- contas_financeiras
DROP POLICY IF EXISTS "Authenticated users can manage contas" ON public.contas_financeiras;
DROP POLICY IF EXISTS "Authenticated users can view contas" ON public.contas_financeiras;
DROP POLICY IF EXISTS "Authenticated users can insert contas" ON public.contas_financeiras;
DROP POLICY IF EXISTS "Authenticated users can update contas" ON public.contas_financeiras;
DROP POLICY IF EXISTS "Authenticated users can delete contas" ON public.contas_financeiras;
DROP POLICY IF EXISTS "Users can view own contas" ON public.contas_financeiras;
DROP POLICY IF EXISTS "Users can manage own contas" ON public.contas_financeiras;
DROP POLICY IF EXISTS "Enable all for authenticated" ON public.contas_financeiras;
DROP POLICY IF EXISTS "contas_financeiras_select" ON public.contas_financeiras;
DROP POLICY IF EXISTS "contas_financeiras_insert" ON public.contas_financeiras;
DROP POLICY IF EXISTS "contas_financeiras_update" ON public.contas_financeiras;
DROP POLICY IF EXISTS "contas_financeiras_delete" ON public.contas_financeiras;
CREATE POLICY "fin_access_select" ON public.contas_financeiras FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_insert" ON public.contas_financeiras FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_update" ON public.contas_financeiras FOR UPDATE TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_delete" ON public.contas_financeiras FOR DELETE TO authenticated USING (public.has_financial_access(auth.uid()));

-- centros_custo
DROP POLICY IF EXISTS "Enable all for authenticated" ON public.centros_custo;
DROP POLICY IF EXISTS "centros_custo_select" ON public.centros_custo;
DROP POLICY IF EXISTS "centros_custo_insert" ON public.centros_custo;
DROP POLICY IF EXISTS "centros_custo_update" ON public.centros_custo;
DROP POLICY IF EXISTS "centros_custo_delete" ON public.centros_custo;
CREATE POLICY "fin_access_select" ON public.centros_custo FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_insert" ON public.centros_custo FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_update" ON public.centros_custo FOR UPDATE TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_delete" ON public.centros_custo FOR DELETE TO authenticated USING (public.has_financial_access(auth.uid()));

-- cobrancas
DROP POLICY IF EXISTS "Enable all for authenticated" ON public.cobrancas;
DROP POLICY IF EXISTS "cobrancas_select" ON public.cobrancas;
DROP POLICY IF EXISTS "cobrancas_insert" ON public.cobrancas;
DROP POLICY IF EXISTS "cobrancas_update" ON public.cobrancas;
DROP POLICY IF EXISTS "cobrancas_delete" ON public.cobrancas;
CREATE POLICY "fin_access_select" ON public.cobrancas FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_insert" ON public.cobrancas FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_update" ON public.cobrancas FOR UPDATE TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_delete" ON public.cobrancas FOR DELETE TO authenticated USING (public.has_financial_access(auth.uid()));

-- cobranca_contatos
DROP POLICY IF EXISTS "Enable all for authenticated" ON public.cobranca_contatos;
DROP POLICY IF EXISTS "cobranca_contatos_select" ON public.cobranca_contatos;
DROP POLICY IF EXISTS "cobranca_contatos_insert" ON public.cobranca_contatos;
CREATE POLICY "fin_access_select" ON public.cobranca_contatos FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_insert" ON public.cobranca_contatos FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));

-- negociacoes
DROP POLICY IF EXISTS "Enable all for authenticated" ON public.negociacoes;
DROP POLICY IF EXISTS "negociacoes_select" ON public.negociacoes;
DROP POLICY IF EXISTS "negociacoes_insert" ON public.negociacoes;
DROP POLICY IF EXISTS "negociacoes_update" ON public.negociacoes;
DROP POLICY IF EXISTS "negociacoes_delete" ON public.negociacoes;
CREATE POLICY "fin_access_select" ON public.negociacoes FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_insert" ON public.negociacoes FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_update" ON public.negociacoes FOR UPDATE TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_delete" ON public.negociacoes FOR DELETE TO authenticated USING (public.has_financial_access(auth.uid()));

-- rpvs
DROP POLICY IF EXISTS "rpvs_select" ON public.rpvs;
DROP POLICY IF EXISTS "rpvs_insert" ON public.rpvs;
DROP POLICY IF EXISTS "rpvs_update" ON public.rpvs;
DROP POLICY IF EXISTS "rpvs_delete" ON public.rpvs;
DROP POLICY IF EXISTS "Enable all for authenticated" ON public.rpvs;
CREATE POLICY "fin_access_select" ON public.rpvs FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_insert" ON public.rpvs FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_update" ON public.rpvs FOR UPDATE TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_delete" ON public.rpvs FOR DELETE TO authenticated USING (public.has_financial_access(auth.uid()));

-- precatorios
DROP POLICY IF EXISTS "precatorios_select" ON public.precatorios;
DROP POLICY IF EXISTS "precatorios_insert" ON public.precatorios;
DROP POLICY IF EXISTS "precatorios_update" ON public.precatorios;
DROP POLICY IF EXISTS "precatorios_delete" ON public.precatorios;
DROP POLICY IF EXISTS "Enable all for authenticated" ON public.precatorios;
CREATE POLICY "fin_access_select" ON public.precatorios FOR SELECT TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_insert" ON public.precatorios FOR INSERT TO authenticated WITH CHECK (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_update" ON public.precatorios FOR UPDATE TO authenticated USING (public.has_financial_access(auth.uid()));
CREATE POLICY "fin_access_delete" ON public.precatorios FOR DELETE TO authenticated USING (public.has_financial_access(auth.uid()));
