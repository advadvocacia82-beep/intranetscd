
-- Backfill media_url/media_mime/message_type from webhook payload
WITH src AS (
  SELECT
    (payload->>'messageId') AS msgid,
    COALESCE(payload->'image'->>'imageUrl', payload->'image'->>'url',
             payload->'audio'->>'audioUrl', payload->'audio'->>'url',
             payload->'ptt'->>'audioUrl',
             payload->'video'->>'videoUrl', payload->'video'->>'url',
             payload->'document'->>'documentUrl', payload->'document'->>'url',
             payload->'sticker'->>'stickerUrl') AS url,
    COALESCE(payload->'image'->>'mimeType', payload->'audio'->>'mimeType',
             payload->'ptt'->>'mimeType', payload->'video'->>'mimeType',
             payload->'document'->>'mimeType', payload->'sticker'->>'mimeType') AS mime,
    CASE
      WHEN payload ? 'image' THEN 'image'
      WHEN payload ? 'audio' OR payload ? 'ptt' THEN 'audio'
      WHEN payload ? 'video' THEN 'video'
      WHEN payload ? 'document' THEN 'document'
      WHEN payload ? 'sticker' THEN 'sticker'
      ELSE NULL
    END AS mtype
  FROM whatsapp_webhook_logs
  WHERE event_type='message'
)
UPDATE whatsapp_messages m
SET media_url = src.url,
    media_mime = src.mime,
    message_type = src.mtype
FROM src
WHERE m.zapi_message_id = src.msgid
  AND src.url IS NOT NULL
  AND src.mtype IS NOT NULL
  AND (m.media_url IS NULL OR m.message_type='text');
