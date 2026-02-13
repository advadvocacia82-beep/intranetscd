
-- Tabela de decisões favoráveis
CREATE TABLE public.decisoes_favoraveis (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  titulo TEXT NOT NULL,
  numero_processo TEXT NOT NULL,
  area_direito TEXT NOT NULL,
  tipo_acao TEXT NOT NULL,
  tribunal TEXT NOT NULL,
  instancia TEXT,
  data_decisao DATE NOT NULL,
  ementa TEXT NOT NULL,
  estrategias TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de anexos de decisões
CREATE TABLE public.decisao_anexos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  decisao_id UUID NOT NULL REFERENCES public.decisoes_favoraveis(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_size INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Tabela de compartilhamentos
CREATE TABLE public.decisao_compartilhamentos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  decisao_id UUID NOT NULL REFERENCES public.decisoes_favoraveis(id) ON DELETE CASCADE,
  remetente_id UUID NOT NULL,
  destinatario_id UUID NOT NULL,
  mensagem TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.decisoes_favoraveis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decisao_anexos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decisao_compartilhamentos ENABLE ROW LEVEL SECURITY;

-- RLS policies for decisoes_favoraveis (all authenticated users can view/manage)
CREATE POLICY "Authenticated users can view decisoes" ON public.decisoes_favoraveis FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated users can create decisoes" ON public.decisoes_favoraveis FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Creator can update decisoes" ON public.decisoes_favoraveis FOR UPDATE USING (auth.uid() = created_by);
CREATE POLICY "Creator can delete decisoes" ON public.decisoes_favoraveis FOR DELETE USING (auth.uid() = created_by);

-- RLS for anexos
CREATE POLICY "Authenticated users can view anexos" ON public.decisao_anexos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated users can insert anexos" ON public.decisao_anexos FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated users can delete anexos" ON public.decisao_anexos FOR DELETE USING (auth.uid() IS NOT NULL);

-- RLS for compartilhamentos
CREATE POLICY "Users can view their compartilhamentos" ON public.decisao_compartilhamentos FOR SELECT USING (auth.uid() = remetente_id OR auth.uid() = destinatario_id);
CREATE POLICY "Users can create compartilhamentos" ON public.decisao_compartilhamentos FOR INSERT WITH CHECK (auth.uid() = remetente_id);

-- Trigger for updated_at
CREATE TRIGGER update_decisoes_favoraveis_updated_at
  BEFORE UPDATE ON public.decisoes_favoraveis
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
