begin;

create table if not exists public.scalewise_page_draft (
  slug text primary key,
  content text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.scalewise_page_published (
  slug text primary key,
  content text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.scalewise_page_draft enable row level security;
alter table public.scalewise_page_published enable row level security;

revoke all on public.scalewise_page_draft from anon, authenticated;
revoke all on public.scalewise_page_published from anon, authenticated;

grant select, insert, update, delete on public.scalewise_page_draft to authenticated;
grant select on public.scalewise_page_published to anon, authenticated;
grant insert, update, delete on public.scalewise_page_published to authenticated;

drop policy if exists "Admins manage page drafts" on public.scalewise_page_draft;
create policy "Admins manage page drafts"
  on public.scalewise_page_draft for all to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

drop policy if exists "Public can read published pages" on public.scalewise_page_published;
create policy "Public can read published pages"
  on public.scalewise_page_published for select to anon, authenticated using (true);

drop policy if exists "Admins publish pages" on public.scalewise_page_published;
create policy "Admins publish pages"
  on public.scalewise_page_published for all to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

commit;
