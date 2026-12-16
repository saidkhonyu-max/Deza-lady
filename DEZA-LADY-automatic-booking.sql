-- DEZA LADY: automatic booking, individual master schedules and conflict-safe reservations.
create extension if not exists pgcrypto;

create table if not exists public.deza_booking_masters (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  specialty text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.deza_booking_services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  duration_minutes integer not null default 60 check (duration_minutes between 15 and 600),
  active boolean not null default true
);

create table if not exists public.deza_master_working_hours (
  id uuid primary key default gen_random_uuid(),
  master_id uuid not null references public.deza_booking_masters(id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6),
  is_working boolean not null default true,
  start_time time not null default '09:00',
  end_time time not null default '20:00',
  break_start time,
  break_end time,
  unique(master_id, weekday),
  check (end_time > start_time),
  check ((break_start is null and break_end is null) or (break_start is not null and break_end is not null and break_end > break_start))
);

create table if not exists public.deza_master_time_off (
  id uuid primary key default gen_random_uuid(),
  master_id uuid not null references public.deza_booking_masters(id) on delete cascade,
  off_date date not null,
  start_time time,
  end_time time,
  note text not null default '',
  check ((start_time is null and end_time is null) or (start_time is not null and end_time is not null and end_time > start_time))
);

alter table public.bookings add column if not exists master_id uuid references public.deza_booking_masters(id) on delete set null;
alter table public.bookings add column if not exists duration_minutes integer;
alter table public.bookings add column if not exists customer_note text not null default '';

-- Remove only a legacy global date+time uniqueness rule; availability is now per master.
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid='public.bookings'::regclass
      and contype='u'
      and replace(pg_get_constraintdef(oid),' ','') ilike 'UNIQUE(booking_date,booking_time)%'
  loop
    execute format('alter table public.bookings drop constraint %I',r.conname);
  end loop;
  for r in
    select indexname from pg_indexes
    where schemaname='public' and tablename='bookings'
      and indexdef ilike '%UNIQUE%'
      and replace(indexdef,' ','') ilike '%(booking_date,booking_time)%'
  loop
    execute format('drop index if exists public.%I',r.indexname);
  end loop;
end $$;

create index if not exists deza_booking_master_date_idx on public.bookings(master_id, booking_date, booking_time)
where status in ('pending','confirmed');
create index if not exists deza_time_off_date_idx on public.deza_master_time_off(master_id, off_date);

alter table public.deza_booking_masters enable row level security;
alter table public.deza_booking_services enable row level security;
alter table public.deza_master_working_hours enable row level security;
alter table public.deza_master_time_off enable row level security;

grant select on public.deza_booking_masters, public.deza_booking_services to anon, authenticated;
grant select, insert, update, delete on public.deza_booking_masters, public.deza_booking_services, public.deza_master_working_hours, public.deza_master_time_off to authenticated;

drop policy if exists "Public read active booking masters" on public.deza_booking_masters;
create policy "Public read active booking masters" on public.deza_booking_masters for select to anon, authenticated using (active);
drop policy if exists "Admin manages booking masters" on public.deza_booking_masters;
create policy "Admin manages booking masters" on public.deza_booking_masters for all to authenticated using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);

drop policy if exists "Public read active booking services" on public.deza_booking_services;
create policy "Public read active booking services" on public.deza_booking_services for select to anon, authenticated using (active);
drop policy if exists "Admin manages booking services" on public.deza_booking_services;
create policy "Admin manages booking services" on public.deza_booking_services for all to authenticated using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);

drop policy if exists "Admin manages master working hours" on public.deza_master_working_hours;
create policy "Admin manages master working hours" on public.deza_master_working_hours for all to authenticated using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);
drop policy if exists "Admin manages master time off" on public.deza_master_time_off;
create policy "Admin manages master time off" on public.deza_master_time_off for all to authenticated using (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid) with check (auth.uid()='fd0ade73-3c0e-4651-8172-8adc698b4b94'::uuid);

-- Migrate current public team cards into the booking roster when names are available.
insert into public.deza_booking_masters(name, specialty)
select distinct trim(item.master_json->>'name'), coalesce(item.master_json->>'specialty','')
from public.site_content sc
cross join lateral jsonb_array_elements(case when jsonb_typeof(sc.value)='array' then sc.value else '[]'::jsonb end) as item(master_json)
where sc.id='masters' and nullif(trim(item.master_json->>'name'),'') is not null
on conflict (name) do update set specialty=excluded.specialty;

-- Seed service durations from the current site catalogue. Admin can edit these later.
insert into public.deza_booking_services(name,duration_minutes) values
 ('Маникюр',45),('Маникюр + покрытие',90),('Педикюр',60),('Стрижка',60),
 ('Укладка волос',60),('Окрашивание волос',120),('Коррекция бровей',30),
 ('Ламинирование ресниц',60),('Макияж',75),('Чистка лица',90)
on conflict (name) do nothing;

-- Default weekly hours for each current master: Monday-Saturday, 09:00-20:00; Sunday off.
insert into public.deza_master_working_hours(master_id,weekday,is_working,start_time,end_time)
select m.id,d.weekday,d.weekday<>0,'09:00','20:00'
from public.deza_booking_masters m
cross join generate_series(0,6) as d(weekday)
on conflict (master_id,weekday) do nothing;

create or replace function public.deza_available_slots(
  p_date date,
  p_service text,
  p_master_id uuid default null
)
returns table(slot_time time, master_id uuid, master_name text)
language sql
security definer
set search_path=public
stable
as $$
  with duration as (
    select coalesce((select s.duration_minutes from public.deza_booking_services s where s.name=p_service and s.active),60) as minutes
  ),
  candidates as (
    select m.id as mid,m.name as mname,w.start_time,w.end_time,w.break_start,w.break_end,d.minutes,
           (p_date + w.start_time) as work_start,
           (p_date + w.end_time) as work_end
    from public.deza_booking_masters m
    join public.deza_master_working_hours w on w.master_id=m.id
    cross join duration d
    where m.active and w.is_working and w.weekday=extract(dow from p_date)::integer
      and (p_master_id is null or m.id=p_master_id)
  ),
  slots as (
    select c.*, g.slot_start as starts_at, g.slot_start + make_interval(mins=>c.minutes) as ends_at
    from candidates c
    cross join lateral generate_series(
      c.work_start,
      c.work_end - make_interval(mins=>c.minutes),
      interval '15 minutes'
    ) as g(slot_start)
    where p_date >= (now() at time zone 'Asia/Tashkent')::date
      and (p_date > (now() at time zone 'Asia/Tashkent')::date or g.slot_start::time > (now() at time zone 'Asia/Tashkent')::time)
  )
  select s.starts_at::time,s.mid,s.mname
  from slots s
  where (s.break_start is null or not (s.starts_at::time < s.break_end and s.ends_at::time > s.break_start))
    and not exists (
      select 1 from public.deza_master_time_off t
      where t.master_id=s.mid and t.off_date=p_date
        and (t.start_time is null or (s.starts_at::time < t.end_time and s.ends_at::time > t.start_time))
    )
    and not exists (
      select 1 from public.bookings b
      where b.booking_date=p_date and b.status in ('pending','confirmed')
        and (b.master_id=s.mid or b.master_id is null)
        and s.starts_at::time < b.booking_time + make_interval(mins=>coalesce(
          b.duration_minutes,
          (select sv.duration_minutes from public.deza_booking_services sv where sv.name=b.service),
          60
        ))
        and s.ends_at::time > b.booking_time
    )
  order by s.starts_at,s.mname;
$$;

create or replace function public.deza_create_booking(
  p_customer_name text,
  p_phone text,
  p_service text,
  p_date date,
  p_time time,
  p_master_id uuid,
  p_customer_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  v_master_name text;
  v_duration integer;
  v_id uuid;
begin
  if length(trim(coalesce(p_customer_name,''))) not between 2 and 100
     or length(trim(coalesce(p_phone,''))) not between 5 and 40 then
    raise exception 'Проверьте имя и номер телефона.';
  end if;
  select name into v_master_name from public.deza_booking_masters where id=p_master_id and active;
  if v_master_name is null then raise exception 'Мастер больше не доступен.'; end if;
  select duration_minutes into v_duration from public.deza_booking_services where name=p_service and active;
  if v_duration is null then raise exception 'Услуга не найдена.'; end if;
  perform pg_advisory_xact_lock(hashtext(p_master_id::text), hashtext(p_date::text));
  if not exists (
    select 1 from public.deza_available_slots(p_date,p_service,p_master_id) a
    where a.slot_time=p_time
  ) then
    raise exception 'Это время уже занято или мастер не работает. Выберите другое время.';
  end if;
  insert into public.bookings(customer_name,phone,service,booking_date,booking_time,master,master_id,duration_minutes,customer_note,status,customer_id)
  values(trim(p_customer_name),trim(p_phone),p_service,p_date,p_time,v_master_name,p_master_id,v_duration,coalesce(p_customer_note,''),'pending',auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

grant execute on function public.deza_available_slots(date,text,uuid) to anon, authenticated;
revoke insert on public.bookings from anon, authenticated;
grant execute on function public.deza_create_booking(text,text,text,date,time,uuid,text) to anon, authenticated;
