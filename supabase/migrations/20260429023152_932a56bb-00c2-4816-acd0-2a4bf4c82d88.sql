-- 1. Relaxar o check de tipo_comunicacao para aceitar variações vindas do ComunicaPJe
ALTER TABLE public.publicacoes_dje
  DROP CONSTRAINT IF EXISTS publicacoes_dje_tipo_comunicacao_check;

ALTER TABLE public.publicacoes_dje
  ADD CONSTRAINT publicacoes_dje_tipo_comunicacao_check
  CHECK (
    tipo_comunicacao IS NULL
    OR upper(tipo_comunicacao) IN (
      'CI','IN','NT',
      'CITACAO','CITAÇÃO',
      'INTIMACAO','INTIMAÇÃO',
      'NOTIFICACAO','NOTIFICAÇÃO',
      'COMUNICACAO','COMUNICAÇÃO'
    )
  );

-- 2. Permitir insert de histórico também para usuários autenticados (a página grava buscas manuais)
DROP POLICY IF EXISTS "Authenticated can insert sync history" ON public.dje_sync_historico;
CREATE POLICY "Authenticated can insert sync history"
  ON public.dje_sync_historico
  FOR INSERT
  TO authenticated
  WITH CHECK (true);
