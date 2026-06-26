UPDATE public.whatsapp_conversations
SET contact_name = NULL, profile_picture_url = NULL
WHERE contact_name ILIKE 'Advocacia Dra. Sueli%'
   OR contact_name ILIKE 'Sueli Pereira Dias%'
   OR contact_name ILIKE '%ScD Advocacia%'
   OR contact_name ILIKE '%Atendimentos%';

UPDATE public.whatsapp_contacts
SET name = NULL, profile_picture_url = NULL
WHERE name ILIKE 'Advocacia Dra. Sueli%'
   OR name ILIKE 'Sueli Pereira Dias%'
   OR name ILIKE '%ScD Advocacia%'
   OR name ILIKE '%Atendimentos%';