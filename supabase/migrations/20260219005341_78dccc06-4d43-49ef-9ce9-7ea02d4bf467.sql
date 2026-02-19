
-- ============================================================
-- Reservas de Salas
-- ============================================================
CREATE TABLE public.salas_reuniao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  capacidade INT NOT NULL DEFAULT 10,
  recursos TEXT[] DEFAULT '{}',
  localizacao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.salas_reuniao ENABLE ROW LEVEL SECURITY;
CREATE POLICY "All authenticated can view salas" ON public.salas_reuniao FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admin can manage salas" ON public.salas_reuniao FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- Insert default rooms
INSERT INTO public.salas_reuniao (nome, capacidade, recursos, localizacao) VALUES
  ('Sala Alpha', 10, ARRAY['Projetor','TV','Videoconferência'], 'Andar 1'),
  ('Sala Beta', 6, ARRAY['TV','Whiteboard'], 'Andar 1'),
  ('Sala Gamma', 4, ARRAY['Whiteboard'], 'Andar 2'),
  ('Auditório', 30, ARRAY['Projetor','Sistema de Som','Videoconferência'], 'Térreo');

CREATE TABLE public.reservas_salas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sala_id UUID NOT NULL REFERENCES public.salas_reuniao(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  assunto TEXT NOT NULL,
  data_reserva DATE NOT NULL,
  hora_inicio TIME NOT NULL,
  hora_fim TIME NOT NULL,
  participantes TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'ativa',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.reservas_salas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view all reservas" ON public.reservas_salas FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Users can insert own reservas" ON public.reservas_salas FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own or admin all" ON public.reservas_salas FOR UPDATE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can delete own or admin all" ON public.reservas_salas FOR DELETE USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_reservas_salas_updated_at
  BEFORE UPDATE ON public.reservas_salas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- Controle de Patrimônio
-- ============================================================
CREATE TABLE public.patrimonio_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'equipamento',
  numero_serie TEXT,
  localizacao TEXT,
  responsavel_id UUID,
  status TEXT NOT NULL DEFAULT 'ativo',
  data_aquisicao DATE,
  valor NUMERIC(12,2),
  observacoes TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.patrimonio_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "All authenticated can view patrimonio" ON public.patrimonio_itens FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated can insert patrimonio" ON public.patrimonio_itens FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Owner or admin can update patrimonio" ON public.patrimonio_itens FOR UPDATE USING (auth.uid() = created_by OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin can delete patrimonio" ON public.patrimonio_itens FOR DELETE USING (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_patrimonio_itens_updated_at
  BEFORE UPDATE ON public.patrimonio_itens
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.patrimonio_manutencoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.patrimonio_itens(id) ON DELETE CASCADE,
  data_manutencao DATE NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'preventiva',
  descricao TEXT,
  custo NUMERIC(10,2),
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.patrimonio_manutencoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "All authenticated can view manutencoes" ON public.patrimonio_manutencoes FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated can insert manutencoes" ON public.patrimonio_manutencoes FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Admin can manage manutencoes" ON public.patrimonio_manutencoes FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- ============================================================
-- Base de Conhecimento
-- ============================================================
CREATE TABLE public.wiki_categorias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  descricao TEXT,
  parent_id UUID REFERENCES public.wiki_categorias(id) ON DELETE SET NULL,
  ordem INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.wiki_categorias ENABLE ROW LEVEL SECURITY;
CREATE POLICY "All authenticated can view categorias" ON public.wiki_categorias FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admin can manage categorias" ON public.wiki_categorias FOR ALL USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.wiki_categorias (nome, descricao, ordem) VALUES
  ('Procedimentos', 'Procedimentos operacionais padrão', 1),
  ('Políticas', 'Políticas internas do escritório', 2),
  ('Manuais', 'Manuais de sistemas e ferramentas', 3),
  ('Jurídico', 'Guias e referências jurídicas', 4);

CREATE TABLE public.wiki_artigos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo TEXT NOT NULL,
  conteudo TEXT NOT NULL DEFAULT '',
  categoria_id UUID REFERENCES public.wiki_categorias(id) ON DELETE SET NULL,
  tags TEXT[] DEFAULT '{}',
  autor_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'publicado',
  visualizacoes INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.wiki_artigos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "All authenticated can view artigos" ON public.wiki_artigos FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Authenticated can insert artigos" ON public.wiki_artigos FOR INSERT WITH CHECK (auth.uid() = autor_id);
CREATE POLICY "Author or admin can update artigos" ON public.wiki_artigos FOR UPDATE USING (auth.uid() = autor_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Author or admin can delete artigos" ON public.wiki_artigos FOR DELETE USING (auth.uid() = autor_id OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_wiki_artigos_updated_at
  BEFORE UPDATE ON public.wiki_artigos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
