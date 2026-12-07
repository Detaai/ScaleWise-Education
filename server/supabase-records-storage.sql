-- Run after supabase-web-admin.sql. This bucket is for private records only.
begin;

insert into storage.buckets (id, name, public, file_size_limit)
values ('scalewise-private-record-files', 'scalewise-private-record-files', false, 52428800)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from storage.buckets
    where id = 'scalewise-private-record-files' and public = false
      and file_size_limit = 52428800
  ) then
    raise exception 'The records bucket already exists with different settings; inspect it before continuing.';
  end if;
end $$;

drop policy if exists "Private record files restricted to admins" on storage.objects;
create policy "Private record files restricted to admins"
  on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id <> 'scalewise-private-record-files' or
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (bucket_id <> 'scalewise-private-record-files' or
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

drop policy if exists "Admins manage private record files" on storage.objects;
create policy "Admins manage private record files"
  on storage.objects for all to authenticated
  using (bucket_id = 'scalewise-private-record-files' and
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (bucket_id = 'scalewise-private-record-files' and
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

commit;
