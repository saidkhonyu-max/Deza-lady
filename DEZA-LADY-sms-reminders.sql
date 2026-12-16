-- DEZA LADY: SMS consent and automated appointment reminders.
-- Run this migration in Supabase SQL Editor before deploying send-sms-reminders.

alter table public.bookings
  add column if not exists sms_consent boolean not null default false,
  add column if not exists sms_24h_sent_at timestamptz,
  add column if not exists sms_2h_sent_at timestamptz,
  add column if not exists sms_last_error text;

-- Replace the existing RPC with a version that stores the customer's explicit SMS consent.
drop function if exists public.deza_create_booking(text,text,text,date,time,uuid,text);

create function public.deza_create_booking(
  p_customer_name text,
  p_phone text,
  p_service text,
  p_date date,
  p_time time,
  p_master_id uuid,
  p_customer_note text default '',
  p_sms_consent boolean default false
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

  select name into v_master_name
  from public.deza_booking_masters
  where id=p_master_id and active;

  if v_master_name is null then
    raise exception 'Мастер больше не доступен.';
  end if;

  select duration_minutes into v_duration
  from public.deza_booking_services
  where name=p_service and active;

  if v_duration is null then
    raise exception 'Услуга не найдена.';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_master_id::text), hashtext(p_date::text));

  if not exists (
    select 1
    from public.deza_available_slots(p_date,p_service,p_master_id) a
    where a.slot_time=p_time
  ) then
    raise exception 'Это время уже занято или мастер не работает. Выберите другое время.';
  end if;

  insert into public.bookings(
    customer_name,phone,service,booking_date,booking_time,master,master_id,
    duration_minutes,customer_note,status,customer_id,sms_consent
  )
  values(
    trim(p_customer_name),trim(p_phone),p_service,p_date,p_time,v_master_name,
    p_master_id,v_duration,coalesce(p_customer_note,''),'pending',auth.uid(),
    coalesce(p_sms_consent,false)
  )
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.deza_create_booking(text,text,text,date,time,uuid,text,boolean)
  to anon, authenticated;

create index if not exists bookings_sms_reminders_idx
  on public.bookings(status, booking_date, booking_time)
  where status='confirmed' and sms_consent=true;

