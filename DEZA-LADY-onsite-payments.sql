-- DEZA LADY: record in-salon Payme payments against bookings.
-- This does NOT charge a card or verify a Payme transaction.
-- Admin records payment only after checking receipt in the official Payme Business app/terminal.
alter table public.payments
  add column if not exists booking_id uuid references public.bookings(id) on delete set null;

create index if not exists payments_booking_id_idx
  on public.payments(booking_id)
  where booking_id is not null;

-- The existing "Admin manages payments" RLS policy from
-- DEZA-LADY-customer-features.sql is retained.
