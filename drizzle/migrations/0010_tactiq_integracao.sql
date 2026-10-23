CREATE TABLE public.tactiq_connection (
  id text PRIMARY KEY DEFAULT 'global',
  client_id text NOT NULL,
  redirect_uri text NOT NULL,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  scope text,
  plano_transcricao boolean,
  ultimo_erro text,
  connected_by uuid,
  connected_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
GRANT ALL ON public.tactiq_connection TO service_role;
ALTER TABLE public.tactiq_connection ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.tactiq_oauth_states (
  state text PRIMARY KEY,
  code_verifier text NOT NULL,
  client_id text NOT NULL,
  redirect_uri text NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.tactiq_oauth_states TO service_role;
ALTER TABLE public.tactiq_oauth_states ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.tactiq_clients (
  redirect_uri text PRIMARY KEY,
  client_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.tactiq_clients TO service_role;
ALTER TABLE public.tactiq_clients ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.tactiq_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tactiq_id text NOT NULL UNIQUE,
  titulo text NOT NULL DEFAULT 'Reunião',
  data_reuniao timestamptz,
  duracao_segundos integer,
  participantes jsonb NOT NULL DEFAULT '[]'::jsonb,
  resumo text,
  transcricao_original text,
  tem_transcricao boolean NOT NULL DEFAULT false,
  link text,
  raw jsonb,
  cliente_advbox_id bigint,
  cliente_nome text,
  processo text,
  ata_id uuid,
  imported_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tactiq_meetings_data_idx ON public.tactiq_meetings (data_reuniao DESC);
GRANT SELECT, UPDATE ON public.tactiq_meetings TO authenticated;
GRANT ALL ON public.tactiq_meetings TO service_role;
ALTER TABLE public.tactiq_meetings ENABLE ROW LEVEL SECURITY;
CREATE POLICY tactiq_meetings_select ON public.tactiq_meetings FOR SELECT TO authenticated USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));
CREATE POLICY tactiq_meetings_update ON public.tactiq_meetings FOR UPDATE TO authenticated USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin')) WITH CHECK (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));

-- O texto original importado nunca pode ser alterado pelo navegador
CREATE OR REPLACE FUNCTION public.tactiq_meetings_protect_original()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    NEW.tactiq_id := OLD.tactiq_id;
    NEW.transcricao_original := OLD.transcricao_original;
    NEW.resumo := OLD.resumo;
    NEW.raw := OLD.raw;
    NEW.titulo := OLD.titulo;
    NEW.data_reuniao := OLD.data_reuniao;
    NEW.participantes := OLD.participantes;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_tactiq_meetings_protect BEFORE UPDATE ON public.tactiq_meetings FOR EACH ROW EXECUTE FUNCTION public.tactiq_meetings_protect_original();

CREATE TABLE public.tactiq_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  iniciado_por uuid,
  modo text NOT NULL DEFAULT 'manual',
  status text NOT NULL DEFAULT 'executando',
  encontradas integer NOT NULL DEFAULT 0,
  novas integer NOT NULL DEFAULT 0,
  atualizadas integer NOT NULL DEFAULT 0,
  erros integer NOT NULL DEFAULT 0,
  mensagem text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
GRANT SELECT ON public.tactiq_sync_runs TO authenticated;
GRANT ALL ON public.tactiq_sync_runs TO service_role;
ALTER TABLE public.tactiq_sync_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY tactiq_sync_runs_select ON public.tactiq_sync_runs FOR SELECT TO authenticated USING (public.is_approved(auth.uid()) OR public.has_role(auth.uid(),'admin'));

ALTER TABLE public.atas_reuniao
  ADD COLUMN IF NOT EXISTS tactiq_meeting_id text,
  ADD COLUMN IF NOT EXISTS transcricao_job_id uuid,
  ADD COLUMN IF NOT EXISTS cliente_advbox_id bigint,
  ADD COLUMN IF NOT EXISTS cliente_nome text,
  ADD COLUMN IF NOT EXISTS processo text;