ALTER TABLE public.fin_contratos ADD COLUMN tipo_honorario text NOT NULL DEFAULT 'fixo' CHECK (tipo_honorario IN ('fixo','percentual','misto')), ADD COLUMN percentual numeric(5,2), ADD COLUMN base_percentual text;
ALTER TABLE public.fin_contratos ALTER COLUMN valor_total DROP NOT NULL;
ALTER TABLE public.fin_contratos DROP CONSTRAINT fin_contratos_valor_total_check;
ALTER TABLE public.fin_contratos ADD CONSTRAINT fin_contratos_honorario_check CHECK ((tipo_honorario = 'fixo' AND valor_total IS NOT NULL AND valor_total > 0) OR (tipo_honorario = 'percentual' AND percentual IS NOT NULL AND percentual > 0) OR (tipo_honorario = 'misto' AND valor_total IS NOT NULL AND valor_total > 0 AND percentual IS NOT NULL AND percentual > 0));
ALTER TABLE public.fin_contrato_lancamentos ADD COLUMN modo text NOT NULL DEFAULT 'manual' CHECK (modo IN ('manual','excluido'));
ALTER TABLE public.fin_contrato_lancamentos ALTER COLUMN contrato_id DROP NOT NULL;
ALTER TABLE public.fin_contrato_lancamentos ADD CONSTRAINT fin_contrato_lancamentos_destino_check CHECK ((modo = 'manual' AND contrato_id IS NOT NULL) OR (modo = 'excluido' AND contrato_id IS NULL));
CREATE POLICY "fin_contrato_lanc update" ON public.fin_contrato_lancamentos FOR UPDATE TO authenticated USING (public.has_financial_access(auth.uid())) WITH CHECK (public.has_financial_access(auth.uid()));