-- Run in the Supabase SQL editor. Then create your user in Authentication > Users.
-- Run the administrator INSERT at the bottom with that user's UUID.
create table if not exists public.portfolio_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.portfolio_admins enable row level security;
revoke all on public.portfolio_admins from anon, authenticated;
grant select on public.portfolio_admins to authenticated;
create policy "Admins can see their own membership" on public.portfolio_admins
  for select to authenticated using (user_id = (select auth.uid()));

create table if not exists public.portfolio (
  id integer primary key check (id = 1),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.portfolio enable row level security;
revoke all on public.portfolio from anon, authenticated;
grant select on public.portfolio to anon, authenticated;
grant insert, update on public.portfolio to authenticated;
create policy "Public can read portfolio" on public.portfolio for select using (true);
create policy "Allowlisted admins can insert" on public.portfolio for insert to authenticated
  with check (exists (select 1 from public.portfolio_admins where user_id = (select auth.uid())));
create policy "Allowlisted admins can update" on public.portfolio for update to authenticated
  using (exists (select 1 from public.portfolio_admins where user_id = (select auth.uid())))
  with check (exists (select 1 from public.portfolio_admins where user_id = (select auth.uid())));

-- Project images. The bucket is public, so anyone can view an image by its URL; only allowlisted admins can upload
-- or delete. The editor deletes images the published portfolio no longer uses, which needs select and delete.
-- The editor shrinks images before upload; the limits here are the server-side backstop.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio', 'portfolio', true, 10485760, array['image/webp', 'image/jpeg', 'image/png', 'image/gif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Allowlisted admins can upload portfolio images" on storage.objects;
create policy "Allowlisted admins can upload portfolio images" on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio' and exists (select 1 from public.portfolio_admins where user_id = (select auth.uid())));
drop policy if exists "Allowlisted admins can see portfolio images" on storage.objects;
create policy "Allowlisted admins can see portfolio images" on storage.objects for select to authenticated
  using (bucket_id = 'portfolio' and exists (select 1 from public.portfolio_admins where user_id = (select auth.uid())));
drop policy if exists "Allowlisted admins can delete portfolio images" on storage.objects;
create policy "Allowlisted admins can delete portfolio images" on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio' and exists (select 1 from public.portfolio_admins where user_id = (select auth.uid())));

-- Replace the UUID and uncomment before running this statement separately:
-- insert into public.portfolio_admins (user_id) values ('YOUR-USER-UUID');
