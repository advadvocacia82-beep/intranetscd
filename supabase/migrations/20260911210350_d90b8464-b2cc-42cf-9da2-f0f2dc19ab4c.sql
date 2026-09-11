-- 1) Mapa LID -> telefone/nome (aditivo)
CREATE TABLE IF NOT EXISTS public.whatsapp_lid_map (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sector text NOT NULL,
  lid text NOT NULL,
  phone text,
  name text,
  source text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sector, lid)
);

GRANT SELECT ON public.whatsapp_lid_map TO authenticated;
GRANT ALL ON public.whatsapp_lid_map TO service_role;

ALTER TABLE public.whatsapp_lid_map ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Aprovados leem mapa de LID" ON public.whatsapp_lid_map;
CREATE POLICY "Aprovados leem mapa de LID"
ON public.whatsapp_lid_map FOR SELECT TO authenticated
USING (public.is_approved(auth.uid()));

DROP TRIGGER IF EXISTS trg_whatsapp_lid_map_updated_at ON public.whatsapp_lid_map;
CREATE TRIGGER trg_whatsapp_lid_map_updated_at
BEFORE UPDATE ON public.whatsapp_lid_map
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_whatsapp_lid_map_phone ON public.whatsapp_lid_map (sector, phone);

-- 2) Reclassificar grupos gravados como contato individual
UPDATE public.whatsapp_conversations
SET is_group = true,
    group_id = COALESCE(group_id, contact_phone),
    canonical_chat_id = COALESCE(canonical_chat_id, 'group:' || contact_phone || '-group')
WHERE COALESCE(is_group, false) = false
  AND contact_phone ~ '^120363[0-9]+$';

-- 3) LIDs gravados no campo de telefone: registrar no campo proprio
--    (contact_phone e NOT NULL; a fusao com a conversa real e feita pelo reparo)
UPDATE public.whatsapp_conversations
SET contact_lid = COALESCE(contact_lid, contact_phone),
    canonical_chat_id = COALESCE(canonical_chat_id, 'lid:' || contact_phone)
WHERE COALESCE(is_group, false) = false
  AND contact_phone ~ '^[0-9]{14,}$';

-- 4) Nome que era apenas o codigo interno deixa de ser exibido como nome
UPDATE public.whatsapp_conversations
SET contact_name = NULL
WHERE COALESCE(is_group, false) = false
  AND contact_name ~ '^[0-9]{13,}$';

-- 5) Semear o mapa com vinculos ja conhecidos
INSERT INTO public.whatsapp_lid_map (sector, lid, phone, name, source)
SELECT sector, contact_lid, contact_phone, contact_name, 'backfill_conversas'
FROM public.whatsapp_conversations
WHERE contact_lid IS NOT NULL
  AND contact_lid <> ''
  AND COALESCE(is_group, false) = false
  AND sector IS NOT NULL
ON CONFLICT (sector, lid) DO UPDATE
SET phone = COALESCE(public.whatsapp_lid_map.phone, EXCLUDED.phone),
    name = COALESCE(public.whatsapp_lid_map.name, EXCLUDED.name);

-- 6) Indices de apoio
CREATE INDEX IF NOT EXISTS idx_wa_conv_sector_phone
  ON public.whatsapp_conversations (sector, contact_phone);
CREATE INDEX IF NOT EXISTS idx_wa_conv_sector_lid
  ON public.whatsapp_conversations (sector, contact_lid);