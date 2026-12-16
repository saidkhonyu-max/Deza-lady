-- DEZA LADY booking system
create extension if not exists pgcrypto;

create table if not exists public.deza_appointments (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  service text not null,
  appointment_date date not null,
  appointment_time time not null,
  note text default '',
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.deza_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.deza_is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.deza_admins where user_id = auth.uid());
$$;

create unique index if not exists deza_one_active_booking_per_slot
on public.deza_appointments (appointment_date, appointment_time)
where status in ('pending','confirmed');

alter table public.deza_appointments enable row level security;
alter table public.deza_admins enable row level security;

drop policy if exists "Public can submit bookings" on public.deza_appointments;
create policy "Public can submit bookings"
on public.deza_appointments for insert to anon, authenticated
with check (
  status = 'pending'
  and length(trim(customer_name)) between 2 and 100
  and length(trim(phone)) between 5 and 40
  and length(trim(service)) between 2 and 120
  and appointment_date >= current_date
);

drop policy if exists "Admins can read bookings" on public.deza_appointments;
create policy "Admins can read bookings"
on public.deza_appointments for select to authenticated
using (public.deza_is_admin());

drop policy if exists "Admins can update bookings" on public.deza_appointments;
create policy "Admins can update bookings"
on public.deza_appointments for update to authenticated
using (public.deza_is_admin())
with check (public.deza_is_admin());

drop policy if exists "Admins can read admin list" on public.deza_admins;
create policy "Admins can read admin list"
on public.deza_admins for select to authenticated
using (public.deza_is_admin());

-- After creating the admin user in Supabase Authentication, run:
-- insert into public.deza_admins(user_id) values ('ADMIN-AUTH-USER-UUID');
