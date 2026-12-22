-- MYDIGI Store Cashfree hosted checkout migration.
-- Run ONCE in the separate MYDIGI Store Supabase project.
-- Does not modify Admin catalogue tables or existing products.
alter table public.orders
  add column if not exists payment_provider text,
  add column if not exists cf_order_id text,
  add column if not exists cf_payment_session_id text,
  add column if not exists cf_payment_id text;

create unique index if not exists orders_cf_order_id_unique
  on public.orders (cf_order_id)
  where cf_order_id is not null;

create index if not exists orders_payment_status_created_at_idx
  on public.orders (payment_status, created_at desc);

comment on column public.orders.cf_order_id is 'Cashfree order ID; set only by the trusted server-side Edge Function.';
comment on column public.orders.cf_payment_session_id is 'Cashfree hosted checkout session; never expose Cashfree secret credentials.';
comment on column public.orders.cf_payment_id is 'Cashfree successful payment reference.';
