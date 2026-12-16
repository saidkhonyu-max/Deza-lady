-- DEZA LADY: Telegram notification delivery marker
alter table public.bookings
add column if not exists admin_notified_at timestamptz;
