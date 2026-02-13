-- Add client user link to processos
ALTER TABLE public.processos ADD COLUMN IF NOT EXISTS cliente_user_id UUID;

-- Table for documents shared with clients via portal
CREATE TABLE public.client_documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  processo_id UUID REFERENCES public.processos(id) ON DELETE CASCADE NOT NULL,
  uploaded_by UUID NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_type TEXT,
  file_size BIGINT,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.client_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can insert client documents"
ON public.client_documents FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));

CREATE POLICY "Staff can update client documents"
ON public.client_documents FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));

CREATE POLICY "Staff can delete client documents"
ON public.client_documents FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Staff can view all client documents"
ON public.client_documents FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role));

CREATE POLICY "Clients can view their own process documents"
ON public.client_documents FOR SELECT
USING (
  has_role(auth.uid(), 'cliente'::app_role)
  AND processo_id IN (
    SELECT id FROM public.processos WHERE cliente_user_id = auth.uid()
  )
);

-- Table for client messages (ticket-like)
CREATE TABLE public.client_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  processo_id UUID REFERENCES public.processos(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  sender_type TEXT NOT NULL DEFAULT 'cliente',
  content TEXT NOT NULL,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.client_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert messages"
ON public.client_messages FOR INSERT
WITH CHECK (
  auth.uid() = sender_id
  AND (
    has_role(auth.uid(), 'cliente'::app_role)
    OR has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'advogado'::app_role)
  )
);

CREATE POLICY "Staff can view all messages"
ON public.client_messages FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role) OR has_role(auth.uid(), 'assistente_juridico'::app_role));

CREATE POLICY "Clients can view their own messages"
ON public.client_messages FOR SELECT
USING (
  has_role(auth.uid(), 'cliente'::app_role)
  AND (
    sender_id = auth.uid()
    OR processo_id IN (SELECT id FROM public.processos WHERE cliente_user_id = auth.uid())
  )
);

CREATE POLICY "Staff can update messages"
ON public.client_messages FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role));

-- Clients can view their own processes
CREATE POLICY "Clients can view their own processes"
ON public.processos FOR SELECT
USING (has_role(auth.uid(), 'cliente'::app_role) AND cliente_user_id = auth.uid());

-- Storage bucket for client documents
INSERT INTO storage.buckets (id, name, public) VALUES ('client-documents', 'client-documents', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Staff can upload client documents"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'client-documents' AND (
  has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'advogado'::app_role)
));

CREATE POLICY "Authenticated can view client documents"
ON storage.objects FOR SELECT
USING (bucket_id = 'client-documents' AND auth.uid() IS NOT NULL);

CREATE POLICY "Staff can delete client document files"
ON storage.objects FOR DELETE
USING (bucket_id = 'client-documents' AND has_role(auth.uid(), 'admin'::app_role));

-- Enable realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.client_messages;
