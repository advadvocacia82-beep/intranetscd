
-- Bucket privado para cachear PDFs de carnê do Asaas por installment_id
insert into storage.buckets (id, name, public)
values ('asaas-booklets', 'asaas-booklets', false)
on conflict (id) do nothing;

-- Leitura: usuários aprovados podem ler os PDFs em cache
create policy "Approved users can read asaas booklets"
on storage.objects for select
to authenticated
using (
  bucket_id = 'asaas-booklets'
  and public.is_approved(auth.uid())
);
