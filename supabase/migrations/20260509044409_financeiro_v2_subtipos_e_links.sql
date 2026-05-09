-- ============================================================================
-- Financeiro v2 — Subtipos, links ADVBox, reembolsável, anexos e sigilo
-- ============================================================================
-- Objetivos:
-- 1) Adicionar subtipo_receita / subtipo_despesa para diferenciar honorários
--    (iniciais, sucumbência, êxito, mensalidade, acordo, alvará, precatório,
--    consultoria, parceria) e tipos de despesa (fixa, variável, processual,
--    reembolsável, salário, imposto, retirada de sócio, associado, operacional).
-- 2) Permitir vínculo opcional FK ao ADVBox (cliente e processo) para
--    cruzamento direto. cliente_nome continua existindo como fallback texto.
-- 3) Flag reembolsavel para despesas pagas em nome do cliente.
-- 4) Anexos (comprovantes/cupons fiscais) como array de URLs.
-- 5) Flag sigilo para retiradas de sócios (só admin vê valor real).
-- 6) Tabela fin_alerts para alertas (mensalidade não recebida, etc.).
-- 7) Seed de fin_categorias normalizadas (sobreescreve duplicatas).
-- ============================================================================

-- 1) Novas colunas em fin_lancamentos -------------------------------------
ALTER TABLE public.fin_lancamentos
  ADD COLUMN IF NOT EXISTS subtipo_receita TEXT
    CHECK (subtipo_receita IS NULL OR subtipo_receita IN (
      'honorarios_iniciais',
      'honorarios_sucumbencia',
      'honorarios_exito',
      'honorarios_mensalidade',
      'honorarios_acordo',
      'honorarios_alvara',
      'honorarios_precatorio',
      'consultoria',
      'parceria'
    )),
  ADD COLUMN IF NOT EXISTS subtipo_despesa TEXT
    CHECK (subtipo_despesa IS NULL OR subtipo_despesa IN (
      'fixa',
      'variavel',
      'processual',
      'reembolsavel_cliente',
      'salario',
      'imposto',
      'retirada_socio',
      'associado',
      'operacional'
    )),
  ADD COLUMN IF NOT EXISTS reembolsavel BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS cliente_advbox_id INTEGER,
  ADD COLUMN IF NOT EXISTS lawsuit_advbox_id INTEGER,
  ADD COLUMN IF NOT EXISTS anexo_urls TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS sigilo BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS reembolsado_em TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS funcionario_nome TEXT;
  -- FKs adicionadas como soft (sem CASCADE) — se o cliente/processo for
  -- removido do ADVBox, o lançamento histórico permanece para auditoria.

-- FK opcional cliente_advbox_id → advbox_clients.advbox_id ------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'fin_lancamentos_cliente_advbox_id_fkey'
      AND table_schema = 'public'
  ) THEN
    ALTER TABLE public.fin_lancamentos
      ADD CONSTRAINT fin_lancamentos_cliente_advbox_id_fkey
      FOREIGN KEY (cliente_advbox_id)
      REFERENCES public.advbox_clients(advbox_id)
      ON DELETE SET NULL;
  END IF;
END$$;

-- FK opcional lawsuit_advbox_id → advbox_lawsuits.advbox_id ----------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'fin_lancamentos_lawsuit_advbox_id_fkey'
      AND table_schema = 'public'
  ) THEN
    ALTER TABLE public.fin_lancamentos
      ADD CONSTRAINT fin_lancamentos_lawsuit_advbox_id_fkey
      FOREIGN KEY (lawsuit_advbox_id)
      REFERENCES public.advbox_lawsuits(advbox_id)
      ON DELETE SET NULL;
  END IF;
END$$;

-- Índices para filtros frequentes ------------------------------------------
CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_subtipo_receita
  ON public.fin_lancamentos(subtipo_receita) WHERE tipo = 'receita';
CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_subtipo_despesa
  ON public.fin_lancamentos(subtipo_despesa) WHERE tipo = 'despesa';
CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_cliente_advbox_id
  ON public.fin_lancamentos(cliente_advbox_id) WHERE cliente_advbox_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_lawsuit_advbox_id
  ON public.fin_lancamentos(lawsuit_advbox_id) WHERE lawsuit_advbox_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_data_vencimento
  ON public.fin_lancamentos(data_vencimento DESC);
CREATE INDEX IF NOT EXISTS idx_fin_lancamentos_reembolsavel
  ON public.fin_lancamentos(reembolsavel) WHERE reembolsavel = true;

-- 2) Tabela fin_alerts (para sinalizar pendências relevantes) -------------
CREATE TABLE IF NOT EXISTS public.fin_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo TEXT NOT NULL CHECK (tipo IN (
    'mensalidade_atrasada',
    'reembolso_pendente',
    'projecao_negativa',
    'meta_nao_atingida',
    'manual'
  )),
  titulo TEXT NOT NULL,
  mensagem TEXT,
  severidade TEXT NOT NULL DEFAULT 'info'
    CHECK (severidade IN ('info','warning','danger')),
  cliente_advbox_id INTEGER REFERENCES public.advbox_clients(advbox_id) ON DELETE CASCADE,
  lancamento_id UUID REFERENCES public.fin_lancamentos(id) ON DELETE CASCADE,
  resolvido BOOLEAN NOT NULL DEFAULT false,
  resolvido_em TIMESTAMP WITH TIME ZONE,
  resolvido_por UUID,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.fin_alerts ENABLE ROW LEVEL SECURITY;

-- Aprovados leem; admin/advogado/financeiro escrevem
CREATE POLICY "fin_alerts: aprovados leem"
  ON public.fin_alerts FOR SELECT TO authenticated
  USING (public.is_approved(auth.uid()));

CREATE POLICY "fin_alerts: admin gerencia"
  ON public.fin_alerts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE INDEX IF NOT EXISTS idx_fin_alerts_resolvido
  ON public.fin_alerts(resolvido, severidade);

-- 3) RLS de sigilo: retiradas de sócio só admin lê -------------------------
-- Política aditiva: usuário não-admin NÃO vê linhas com sigilo=true.
-- Como não dá pra "subtrair" linhas com policy positiva, o padrão é criar
-- uma view ou ajustar a policy SELECT com filtro condicional.
DROP POLICY IF EXISTS "fin_lancamentos: aprovados leem"
  ON public.fin_lancamentos;

CREATE POLICY "fin_lancamentos: leitura com sigilo"
  ON public.fin_lancamentos FOR SELECT TO authenticated
  USING (
    public.is_approved(auth.uid())
    AND (
      sigilo IS NOT TRUE
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
    )
  );

-- 4) Seed: categorias normalizadas em fin_categorias ----------------------
-- Padronizado: nome em minúsculas com underscore. UI mostra friendly_name.
INSERT INTO public.fin_categorias (nome, tipo) VALUES
  ('honorarios_iniciais', 'receita'),
  ('honorarios_sucumbencia', 'receita'),
  ('honorarios_exito', 'receita'),
  ('honorarios_mensalidade', 'receita'),
  ('honorarios_acordo', 'receita'),
  ('honorarios_alvara', 'receita'),
  ('honorarios_precatorio', 'receita'),
  ('consultoria', 'receita'),
  ('parceria', 'receita'),
  ('salarios', 'despesa'),
  ('encargos_trabalhistas', 'despesa'),
  ('impostos', 'despesa'),
  ('combustivel', 'despesa'),
  ('internet_telefone', 'despesa'),
  ('manutencao', 'despesa'),
  ('material_escritorio', 'despesa'),
  ('marketing', 'despesa'),
  ('transporte_viagem', 'despesa'),
  ('alimentacao', 'despesa'),
  ('aluguel', 'despesa'),
  ('agua_luz', 'despesa'),
  ('contador', 'despesa'),
  ('software_assinaturas', 'despesa'),
  ('despesa_processual', 'despesa'),
  ('reembolsavel_cliente', 'despesa'),
  ('retirada_socio', 'despesa'),
  ('associado', 'despesa'),
  ('diaristas', 'despesa'),
  ('outros', 'despesa')
ON CONFLICT (nome) DO NOTHING;

-- 5) View materializável de KPIs por subtipo (cache leve) ------------------
-- Não é materialized view (atualiza em tempo real), mas centraliza a lógica.
CREATE OR REPLACE VIEW public.fin_kpis_subtipo AS
SELECT
  date_trunc('month', COALESCE(data_pagamento, data_vencimento))::date AS mes,
  tipo,
  COALESCE(subtipo_receita, subtipo_despesa, 'sem_subtipo') AS subtipo,
  COUNT(*) AS qtd,
  SUM(valor) AS total,
  SUM(CASE WHEN status IN ('pago','recebido') THEN valor ELSE 0 END) AS realizado,
  SUM(CASE WHEN status NOT IN ('pago','recebido','cancelado') THEN valor ELSE 0 END) AS pendente
FROM public.fin_lancamentos
WHERE COALESCE(data_pagamento, data_vencimento) IS NOT NULL
GROUP BY 1, 2, 3;

-- 6) Função helper: classificação automática de subtipo a partir da
-- categoria + descrição, para inferir subtipo em lançamentos existentes
-- e durante o import histórico.
CREATE OR REPLACE FUNCTION public.fin_inferir_subtipo(
  p_tipo TEXT,
  p_categoria TEXT,
  p_descricao TEXT
) RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_cat TEXT := lower(coalesce(p_categoria, ''));
  v_desc TEXT := lower(coalesce(p_descricao, ''));
BEGIN
  IF p_tipo = 'receita' THEN
    IF v_cat ~ 'sucumb' OR v_desc ~ 'sucumb' THEN RETURN 'honorarios_sucumbencia';
    ELSIF v_cat ~ 'mensalidade' OR v_desc ~ 'mensalidade' THEN RETURN 'honorarios_mensalidade';
    ELSIF v_cat ~ 'acordo' OR v_desc ~ 'acordo' THEN RETURN 'honorarios_acordo';
    ELSIF v_cat ~ 'alvará|alvara' OR v_desc ~ 'alvará|alvara' THEN RETURN 'honorarios_alvara';
    ELSIF v_cat ~ 'precatório|precatorio' OR v_desc ~ 'precatório|precatorio' THEN RETURN 'honorarios_precatorio';
    ELSIF v_cat ~ 'consultoria' OR v_desc ~ 'consultoria' THEN RETURN 'consultoria';
    ELSIF v_cat ~ 'parceria' OR v_desc ~ 'parceria' THEN RETURN 'parceria';
    ELSIF v_cat ~ 'entrada' OR v_desc ~ 'entrada de honor' THEN RETURN 'honorarios_iniciais';
    ELSE RETURN 'honorarios_iniciais'; -- default conservador
    END IF;
  ELSE
    IF v_cat ~ 'salário|salarios|salario' OR v_desc ~ 'salário|salário|salario' THEN RETURN 'salario';
    ELSIF v_cat ~ 'imposto|tributo' OR v_desc ~ 'imposto|fgts|inss|pgdas|simples nacional|receita federal|tributo' THEN RETURN 'imposto';
    ELSIF v_cat ~ 'associado' OR v_desc ~ 'associado' THEN RETURN 'associado';
    ELSIF v_desc ~ 'retirada.*pj.*pf|retira.*pj.*pf|retirada sueli|transferência sueli|transferencia sueli|pix sueli' THEN RETURN 'retirada_socio';
    ELSIF v_cat ~ 'diarista|diária' OR v_desc ~ 'diária|diaria' THEN RETURN 'variavel';
    ELSIF v_cat ~ 'mensal' OR v_cat ~ 'fixa' THEN RETURN 'fixa';
    ELSIF v_cat ~ 'processual' OR v_desc ~ 'custas processuais|perícia' THEN RETURN 'processual';
    ELSE RETURN 'variavel'; -- default conservador
    END IF;
  END IF;
END;
$$;

-- 7) Backfill: inferir subtipo para lançamentos antigos sem subtipo --------
UPDATE public.fin_lancamentos
SET subtipo_receita = public.fin_inferir_subtipo(tipo, categoria, descricao)
WHERE tipo = 'receita' AND subtipo_receita IS NULL;

UPDATE public.fin_lancamentos
SET subtipo_despesa = public.fin_inferir_subtipo(tipo, categoria, descricao)
WHERE tipo = 'despesa' AND subtipo_despesa IS NULL;

-- 8) Marca retiradas de sócio identificadas como sigilo=true ----------
UPDATE public.fin_lancamentos
SET sigilo = true
WHERE subtipo_despesa = 'retirada_socio' AND sigilo IS NOT TRUE;

COMMENT ON COLUMN public.fin_lancamentos.subtipo_receita IS 'Tipo específico da receita (honorários iniciais, sucumbência, êxito, mensalidade, acordo, alvará, precatório, consultoria, parceria)';
COMMENT ON COLUMN public.fin_lancamentos.subtipo_despesa IS 'Classificação da despesa (fixa, variável, processual, reembolsável_cliente, salário, imposto, retirada_sócio, associado, operacional)';
COMMENT ON COLUMN public.fin_lancamentos.reembolsavel IS 'Despesa paga em nome do cliente que será cobrada de volta';
COMMENT ON COLUMN public.fin_lancamentos.sigilo IS 'Quando true, só admin vê este lançamento (ex: retiradas de sócio)';
COMMENT ON COLUMN public.fin_lancamentos.cliente_advbox_id IS 'FK opcional para advbox_clients.advbox_id — preserva cliente_nome como fallback texto livre';
COMMENT ON COLUMN public.fin_lancamentos.lawsuit_advbox_id IS 'FK opcional para advbox_lawsuits.advbox_id';
COMMENT ON COLUMN public.fin_lancamentos.anexo_urls IS 'Array de URLs de anexos (comprovantes, cupons fiscais)';
COMMENT ON COLUMN public.fin_lancamentos.funcionario_nome IS 'Nome do funcionário quando subtipo_despesa=salario';
