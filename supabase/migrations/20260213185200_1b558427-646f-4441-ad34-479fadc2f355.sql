
-- Time Sheet Registros
CREATE TABLE public.timesheet_registros (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  processo_id UUID REFERENCES public.processos(id),
  cliente_id UUID REFERENCES public.crm_clientes(id),
  descricao TEXT NOT NULL,
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  hora_inicio TIME NOT NULL,
  hora_fim TIME NOT NULL,
  horas_calculadas NUMERIC GENERATED ALWAYS AS (
    EXTRACT(EPOCH FROM (hora_fim - hora_inicio)) / 3600.0
  ) STORED,
  valor_hora NUMERIC DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.timesheet_registros ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view timesheet" ON public.timesheet_registros FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Users can insert own timesheet" ON public.timesheet_registros FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own timesheet" ON public.timesheet_registros FOR UPDATE USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can delete own timesheet" ON public.timesheet_registros FOR DELETE USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_timesheet_updated_at BEFORE UPDATE ON public.timesheet_registros FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Custas e Despesas
CREATE TABLE public.custas_despesas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'custas_processuais',
  processo_id UUID REFERENCES public.processos(id),
  cliente_id UUID REFERENCES public.crm_clientes(id),
  descricao TEXT NOT NULL,
  valor NUMERIC NOT NULL DEFAULT 0,
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  comprovante_url TEXT,
  comprovante_nome TEXT,
  status TEXT NOT NULL DEFAULT 'pendente',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.custas_despesas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view custas_despesas" ON public.custas_despesas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert custas_despesas" ON public.custas_despesas FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update custas_despesas" ON public.custas_despesas FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete custas_despesas" ON public.custas_despesas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_custas_despesas_updated_at BEFORE UPDATE ON public.custas_despesas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Faturas
CREATE TABLE public.faturas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  numero TEXT NOT NULL DEFAULT 'FAT-' || to_char(now(), 'YYYYMMDD') || '-' || substr(gen_random_uuid()::text, 1, 4),
  cliente_id UUID REFERENCES public.crm_clientes(id),
  cliente_nome TEXT NOT NULL,
  tipo_faturamento TEXT NOT NULL DEFAULT 'avulso',
  valor_total NUMERIC NOT NULL DEFAULT 0,
  data_emissao DATE NOT NULL DEFAULT CURRENT_DATE,
  data_vencimento DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente',
  observacoes TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.faturas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view faturas" ON public.faturas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert faturas" ON public.faturas FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update faturas" ON public.faturas FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Admins can delete faturas" ON public.faturas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_faturas_updated_at BEFORE UPDATE ON public.faturas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Fatura Itens
CREATE TABLE public.fatura_itens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  fatura_id UUID NOT NULL REFERENCES public.faturas(id) ON DELETE CASCADE,
  descricao TEXT NOT NULL,
  quantidade NUMERIC NOT NULL DEFAULT 1,
  valor_unitario NUMERIC NOT NULL DEFAULT 0,
  valor_total NUMERIC GENERATED ALWAYS AS (quantidade * valor_unitario) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fatura_itens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Auth users can view fatura_itens" ON public.fatura_itens FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert fatura_itens" ON public.fatura_itens FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can delete fatura_itens" ON public.fatura_itens FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
