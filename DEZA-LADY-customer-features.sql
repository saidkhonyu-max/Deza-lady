-- DEZA LADY: customer accounts, reviews, gift certificates and payment history
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '',
 phone text not null default '',
 updated_at timestamptz not null default now()
);
alter table public.bookings add column if not exists customer_id uuid references auth.users(id) on delete set null;
create table if not exists public.reviews (
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references auth.users(id) on delete cascade,
 customer_name text not null default 'Клиент DEZA LADY',
 rating int not null check (rating between 1 and 5),
 comment text not null,
 published boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.gift_certificate_requests (
 id uuid primary key default gen_random_uuid(),
 buyer_id uuid not null references auth.users(id) on delete cascade,
 amount int not null check (amount > 0),
 recipient_name text not null,
 note text not null default '',
 status text not null default 'new',
 created_at timestamptz not null default now()
);
create table if not exists public.gift_certificates (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 buyer_id uuid references auth.users(id) on delete set null,
 recipient_name text not null default '',
 amount int not null check (amount > 0),
 balance int not null check (balance >= 0),
 status text not null default 'active',
 created_at timestamptz not null default now()
);
create table if not exists public.payments (
 id uuid primary key default gen_random_uuid(),
 user_id uuid references auth.users(id) on delete set null,
 amount int not null check (amount >= 0),
 description text not null default '',
 status text not null default 'pending',
 method text not null default '',
 provider_reference text,
 created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.reviews enable row level security;
alter table public.gift_certificate_requests enable row level security;
alter table public.gift_certificates enable row level security;
alter table public.payments enable row level security;
grant select,insert,update on public.profiles to authenticated;
grant select,insert,update on public.reviews to authenticated;
grant select on public.reviews to anon;
grant select,insert,update on public.gift_certificate_requests to authenticated;
grant select,insert,update,delete on public.gift_certificates to authenticated;
grant select,insert,update,delete on public.payments to authenticated;
drop policy if exists "Clients read own profile" on public.profiles;
create policy "Clients read own profile" on public.profiles for select to authenticated using (auth.uid()=id);
drop policy if exists "Clients create own profile" on public.profiles;
create policy "Clients create own profile" on public.profiles for insert to authenticated with check (auth.uid()=id);
drop policy if exists "Clients update own profile" on public.profiles;
create policy "Clients update own profile" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id);
drop policy if exists "Public read published reviews" on public.reviews;
create policy "Public read published reviews" on public.reviews for select to anon,authenticated using (published=true or auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid or auth.uid()=customer_id);
drop policy if exists "Clients submit own reviews" on public.reviews;
create policy "Clients submit own reviews" on public.reviews for insert to authenticated with check (auth.uid()=customer_id and published=false);
drop policy if exists "Admin manages reviews" on public.reviews;
create policy "Admin manages reviews" on public.reviews for update to authenticated using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "Clients create gift requests" on public.gift_certificate_requests;
create policy "Clients create gift requests" on public.gift_certificate_requests for insert to authenticated with check (auth.uid()=buyer_id);
drop policy if exists "Clients read own gift requests" on public.gift_certificate_requests;
create policy "Clients read own gift requests" on public.gift_certificate_requests for select to authenticated using (auth.uid()=buyer_id or auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "Admin updates gift requests" on public.gift_certificate_requests;
create policy "Admin updates gift requests" on public.gift_certificate_requests for update to authenticated using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "Clients read own certificates" on public.gift_certificates;
create policy "Clients read own certificates" on public.gift_certificates for select to authenticated using (auth.uid()=buyer_id or auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "Admin manages certificates" on public.gift_certificates;
create policy "Admin manages certificates" on public.gift_certificates for all to authenticated using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "Clients read own payments" on public.payments;
create policy "Clients read own payments" on public.payments for select to authenticated using (auth.uid()=user_id or auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "Admin manages payments" on public.payments;
create policy "Admin manages payments" on public.payments for all to authenticated using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
-- Customer bookings are visible only to their owner; keep existing public booking form policies intact.
drop policy if exists "Clients read own bookings" on public.bookings;
create policy "Clients read own bookings" on public.bookings for select to authenticated using (auth.uid()=customer_id or auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
