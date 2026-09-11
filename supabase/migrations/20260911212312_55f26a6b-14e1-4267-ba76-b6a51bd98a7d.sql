UPDATE public.whatsapp_lid_map
SET phone = NULL, updated_at = now()
WHERE phone IS NOT NULL
  AND (regexp_replace(phone, '\D', '', 'g') = lid
       OR length(regexp_replace(phone, '\D', '', 'g')) >= 14);

ALTER TABLE public.whatsapp_lid_map
  ADD CONSTRAINT whatsapp_lid_map_phone_nao_e_lid
  CHECK (
    phone IS NULL
    OR (regexp_replace(phone, '\D', '', 'g') <> lid
        AND length(regexp_replace(phone, '\D', '', 'g')) BETWEEN 8 AND 13)
  );