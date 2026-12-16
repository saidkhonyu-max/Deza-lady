-- DEZA LADY: profile photos and searchable customer account directory
alter table public.profiles add column if not exists email text not null default '';
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Backfill email and basic details for accounts that already existed before this feature.
update public.profiles p
set email=coalesce(nullif(p.email,''),u.email,''),
    full_name=case when p.full_name='' then coalesce(u.raw_user_meta_data->>'full_name','') else p.full_name end,
    phone=case when p.phone='' then coalesce(u.raw_user_meta_data->>'phone','') else p.phone end
from auth.users u
where u.id=p.id;

-- Keep profile rows in sync with Supabase Auth for new registrations.
create or replace function public.deza_sync_profile_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
 insert into public.profiles(id,email,full_name,phone)
 values(
  new.id,
  coalesce(new.email,''),
  coalesce(new.raw_user_meta_data->>'full_name',''),
  coalesce(new.raw_user_meta_data->>'phone','')
 )
 on conflict(id) do update set
  email=excluded.email,
  full_name=case when public.profiles.full_name='' then excluded.full_name else public.profiles.full_name end,
  phone=case when public.profiles.phone='' then excluded.phone else public.profiles.phone end;
 return new;
end;
$$;

drop trigger if exists deza_auth_profile_sync on auth.users;
create trigger deza_auth_profile_sync
after insert or update of email, raw_user_meta_data on auth.users
for each row execute procedure public.deza_sync_profile_from_auth();

-- Admin can read the complete directory; clients still read and edit only their own profile.
drop policy if exists "Admin reads all customer profiles" on public.profiles;
create policy "Admin reads all customer profiles"
on public.profiles for select to authenticated
using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);

-- Public avatar URLs are safe to display; each signed-in client can manage only their own folder.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('avatars','avatars',true,8388608,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict(id) do update set public=true,file_size_limit=8388608,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Users upload own avatar" on storage.objects;
create policy "Users upload own avatar"
on storage.objects for insert to authenticated
with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "Users update own avatar" on storage.objects;
create policy "Users update own avatar"
on storage.objects for update to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "Users delete own avatar" on storage.objects;
create policy "Users delete own avatar"
on storage.objects for delete to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "Public reads avatars" on storage.objects;
create policy "Public reads avatars"
on storage.objects for select to anon,authenticated
using (bucket_id='avatars');
