ALTER TABLE public.precat_sheet_registros
  ADD COLUMN IF NOT EXISTS client_name_resolution_reason text;

ALTER TABLE public.precat_sheet_registros
  DROP CONSTRAINT IF EXISTS precat_sheet_registros_client_name_source_check;

ALTER TABLE public.precat_sheet_registros
  ADD CONSTRAINT precat_sheet_registros_client_name_source_check
  CHECK (client_name_source IN (
    'sheet',
    'beneficiario',
    'advbox_lawsuit',
    'advbox_client',
    'processos',
    'fin_lancamento',
    'crm_cliente',
    'portal_cliente',
    'asaas_customer',
    'asaas_charge',
    'precat_related',
    'cpf_cnpj',
    'manual',
    'unidentified'
  ));

CREATE INDEX IF NOT EXISTS idx_precat_sheet_cpf_digits
  ON public.precat_sheet_registros ((regexp_replace(coalesce(cpf, ''), '\D', '', 'g')));

CREATE INDEX IF NOT EXISTS idx_precat_sheet_documento_digits
  ON public.precat_sheet_registros ((regexp_replace(coalesce(numero_documento, ''), '\D', '', 'g')));

CREATE INDEX IF NOT EXISTS idx_precat_sheet_processo_digits
  ON public.precat_sheet_registros ((regexp_replace(coalesce(numero_processo, ''), '\D', '', 'g')));