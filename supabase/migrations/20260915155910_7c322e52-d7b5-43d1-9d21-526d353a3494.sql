create schema if not exists wa_backup;
revoke all on schema wa_backup from anon, authenticated;

create table if not exists wa_backup.conversations_escritorio_20260915 as
  select * from public.whatsapp_conversations where sector = 'atendimento';

create table if not exists wa_backup.messages_escritorio_20260915 as
  select m.* from public.whatsapp_messages m
  where m.sector = 'atendimento'
     or m.conversation_id in (select id from public.whatsapp_conversations where sector = 'atendimento');