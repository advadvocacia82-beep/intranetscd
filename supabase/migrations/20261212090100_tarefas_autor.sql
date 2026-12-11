-- Quem criou a tarefa: a listagem do ADVBox não informa; o autor é buscado aos poucos no
-- histórico de cada processo (GET /history/{processo}). Esta coluna marca quando o processo
-- da tarefa foi consultado, para a busca seguir em rodízio. Pode rodar mais de uma vez.
ALTER TABLE public.advbox_tarefas_cache
  ADD COLUMN IF NOT EXISTS autor_buscado_em timestamptz;
CREATE INDEX IF NOT EXISTS idx_advbox_tarefas_cache_autor_busca
  ON public.advbox_tarefas_cache (autor_buscado_em NULLS FIRST)
  WHERE status = 'pending';
