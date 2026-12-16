-- DEZA LADY: editable masters and salon banner
create table if not exists public.site_content (
 id text primary key,
 value jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;
grant select on public.site_content to anon, authenticated;
grant insert, update, delete on public.site_content to authenticated;
drop policy if exists "Public can read site content" on public.site_content;
create policy "Public can read site content" on public.site_content for select to anon, authenticated using (true);
drop policy if exists "DEZA admin manages site content" on public.site_content;
create policy "DEZA admin manages site content" on public.site_content for all to authenticated
using (auth.uid() = 'fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid)
with check (auth.uid() = 'fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('site-media','site-media',true,12582912,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set public=true,file_size_limit=12582912,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/avif'];
drop policy if exists "Public can view DEZA media" on storage.objects;
create policy "Public can view DEZA media" on storage.objects for select to anon,authenticated using (bucket_id='site-media');
drop policy if exists "DEZA admin uploads media" on storage.objects;
create policy "DEZA admin uploads media" on storage.objects for insert to authenticated with check (bucket_id='site-media' and auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "DEZA admin updates media" on storage.objects;
create policy "DEZA admin updates media" on storage.objects for update to authenticated using (bucket_id='site-media' and auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (bucket_id='site-media' and auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "DEZA admin deletes media" on storage.objects;
create policy "DEZA admin deletes media" on storage.objects for delete to authenticated using (bucket_id='site-media' and auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
