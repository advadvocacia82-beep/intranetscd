-- Pix das cobranças: guarda a validade do QR Code e quando ele foi gerado.
-- Aditivo e idempotente; nenhuma linha existente é alterada.
ALTER TABLE public.asaas_charges
  ADD COLUMN IF NOT EXISTS pix_expiration_date timestamptz,
  ADD COLUMN IF NOT EXISTS pix_gerado_em timestamptz;

COMMENT ON COLUMN public.asaas_charges.pix_expiration_date IS 'Validade do QR Code Pix devolvida pelo Asaas na última geração';
COMMENT ON COLUMN public.asaas_charges.pix_gerado_em IS 'Quando o QR Code Pix foi buscado no Asaas pela última vez';
