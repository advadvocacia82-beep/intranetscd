
-- Substabelecimentos
CREATE TABLE public.substabelecimentos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'com_reserva',
  substabelecente_nome TEXT NOT NULL,
  substabelecente_oab TEXT NOT NULL,
  substabelecido_nome TEXT NOT NULL,
  substabelecido_oab TEXT NOT NULL,
  numero_processo TEXT,
  vara TEXT,
  comarca TEXT,
  cliente_nome TEXT,
  cliente_id UUID REFERENCES public.crm_clientes(id),
  poderes_especificos TEXT,
  data_revogacao DATE,
  status TEXT NOT NULL DEFAULT 'gerado',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.substabelecimentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view substabelecimentos" ON public.substabelecimentos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert substabelecimentos" ON public.substabelecimentos FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Staff can update substabelecimentos" ON public.substabelecimentos FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete substabelecimentos" ON public.substabelecimentos FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_substabelecimentos_updated_at BEFORE UPDATE ON public.substabelecimentos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Recibos e Notas
CREATE TABLE public.recibos_notas (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'recibo',
  nome_pagador TEXT NOT NULL,
  cpf_cnpj_pagador TEXT,
  valor NUMERIC NOT NULL DEFAULT 0,
  referente TEXT,
  data_emissao DATE NOT NULL DEFAULT CURRENT_DATE,
  numero_oab TEXT,
  status TEXT NOT NULL DEFAULT 'gerado',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.recibos_notas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view recibos_notas" ON public.recibos_notas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert recibos_notas" ON public.recibos_notas FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'administrativo'::app_role));
CREATE POLICY "Staff can update recibos_notas" ON public.recibos_notas FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete recibos_notas" ON public.recibos_notas FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_recibos_notas_updated_at BEFORE UPDATE ON public.recibos_notas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Templates de Contratos (metadata)
CREATE TABLE public.templates_contratos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  campos JSONB NOT NULL DEFAULT '[]'::jsonb,
  conteudo_template TEXT NOT NULL DEFAULT '',
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.templates_contratos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view templates_contratos" ON public.templates_contratos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admins can manage templates_contratos" ON public.templates_contratos FOR ALL USING (has_role(auth.uid(), 'admin'::app_role));

-- Contratos gerados a partir de templates
CREATE TABLE public.contratos_gerados (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  template_id UUID REFERENCES public.templates_contratos(id),
  template_nome TEXT NOT NULL,
  dados JSONB NOT NULL DEFAULT '{}'::jsonb,
  conteudo_final TEXT,
  status TEXT NOT NULL DEFAULT 'gerado',
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.contratos_gerados ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Auth users can view contratos_gerados" ON public.contratos_gerados FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Staff can insert contratos_gerados" ON public.contratos_gerados FOR INSERT WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));
CREATE POLICY "Staff can update contratos_gerados" ON public.contratos_gerados FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role) OR created_by = auth.uid());
CREATE POLICY "Admins can delete contratos_gerados" ON public.contratos_gerados FOR DELETE USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_contratos_gerados_updated_at BEFORE UPDATE ON public.contratos_gerados FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed default templates
INSERT INTO public.templates_contratos (nome, descricao, campos, conteudo_template, created_by) VALUES
('Contrato de Prestação de Serviços', 'Modelo padrão de prestação de serviços advocatícios', '[{"nome":"contratante_nome","label":"Nome do Contratante","tipo":"text","obrigatorio":true},{"nome":"contratante_cpf_cnpj","label":"CPF/CNPJ do Contratante","tipo":"text","obrigatorio":true},{"nome":"contratante_endereco","label":"Endereço do Contratante","tipo":"text","obrigatorio":false},{"nome":"contratado_nome","label":"Nome do Contratado","tipo":"text","obrigatorio":true},{"nome":"contratado_cpf_cnpj","label":"CPF/CNPJ do Contratado","tipo":"text","obrigatorio":true},{"nome":"contratado_endereco","label":"Endereço do Contratado","tipo":"text","obrigatorio":false},{"nome":"objeto","label":"Objeto do Contrato","tipo":"textarea","obrigatorio":true},{"nome":"valor","label":"Valor","tipo":"number","obrigatorio":true},{"nome":"condicoes_pagamento","label":"Condições de Pagamento","tipo":"text","obrigatorio":false},{"nome":"prazo","label":"Prazo","tipo":"text","obrigatorio":false}]', 'CONTRATO DE PRESTAÇÃO DE SERVIÇOS\n\nCONTRATANTE: {{contratante_nome}}\nCPF/CNPJ: {{contratante_cpf_cnpj}}\nEndereço: {{contratante_endereco}}\n\nCONTRATADO: {{contratado_nome}}\nCPF/CNPJ: {{contratado_cpf_cnpj}}\nEndereço: {{contratado_endereco}}\n\nOBJETO: {{objeto}}\n\nVALOR: R$ {{valor}}\nCONDIÇÕES DE PAGAMENTO: {{condicoes_pagamento}}\nPRAZO: {{prazo}}\n\nAs partes firmam o presente contrato em duas vias de igual teor.\n\nData: {{data}}\n\n_________________________    _________________________\n     CONTRATANTE                    CONTRATADO', '00000000-0000-0000-0000-000000000000'),
('Contrato de Compra e Venda', 'Modelo de contrato de compra e venda de bens', '[{"nome":"vendedor_nome","label":"Nome do Vendedor","tipo":"text","obrigatorio":true},{"nome":"vendedor_cpf_cnpj","label":"CPF/CNPJ do Vendedor","tipo":"text","obrigatorio":true},{"nome":"comprador_nome","label":"Nome do Comprador","tipo":"text","obrigatorio":true},{"nome":"comprador_cpf_cnpj","label":"CPF/CNPJ do Comprador","tipo":"text","obrigatorio":true},{"nome":"objeto","label":"Descrição do Bem","tipo":"textarea","obrigatorio":true},{"nome":"valor","label":"Valor","tipo":"number","obrigatorio":true},{"nome":"condicoes","label":"Condições","tipo":"textarea","obrigatorio":false}]', 'CONTRATO DE COMPRA E VENDA\n\nVENDEDOR: {{vendedor_nome}} - CPF/CNPJ: {{vendedor_cpf_cnpj}}\nCOMPRADOR: {{comprador_nome}} - CPF/CNPJ: {{comprador_cpf_cnpj}}\n\nOBJETO: {{objeto}}\nVALOR: R$ {{valor}}\nCONDIÇÕES: {{condicoes}}\n\nData: {{data}}\n\n_________________________    _________________________\n       VENDEDOR                     COMPRADOR', '00000000-0000-0000-0000-000000000000'),
('Contrato de Locação Residencial', 'Modelo de contrato de locação de imóvel residencial', '[{"nome":"locador_nome","label":"Nome do Locador","tipo":"text","obrigatorio":true},{"nome":"locador_cpf","label":"CPF do Locador","tipo":"text","obrigatorio":true},{"nome":"locatario_nome","label":"Nome do Locatário","tipo":"text","obrigatorio":true},{"nome":"locatario_cpf","label":"CPF do Locatário","tipo":"text","obrigatorio":true},{"nome":"endereco_imovel","label":"Endereço do Imóvel","tipo":"text","obrigatorio":true},{"nome":"valor_aluguel","label":"Valor do Aluguel","tipo":"number","obrigatorio":true},{"nome":"prazo_meses","label":"Prazo (meses)","tipo":"number","obrigatorio":true},{"nome":"dia_vencimento","label":"Dia de Vencimento","tipo":"number","obrigatorio":true}]', 'CONTRATO DE LOCAÇÃO RESIDENCIAL\n\nLOCADOR: {{locador_nome}} - CPF: {{locador_cpf}}\nLOCATÁRIO: {{locatario_nome}} - CPF: {{locatario_cpf}}\n\nIMÓVEL: {{endereco_imovel}}\nVALOR DO ALUGUEL: R$ {{valor_aluguel}}\nPRAZO: {{prazo_meses}} meses\nDIA DE VENCIMENTO: {{dia_vencimento}}\n\nData: {{data}}\n\n_________________________    _________________________\n       LOCADOR                      LOCATÁRIO', '00000000-0000-0000-0000-000000000000');
