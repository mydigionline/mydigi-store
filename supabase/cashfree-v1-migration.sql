-- MYDIGI Store Cashfree hosted checkout V1.
-- Review against the target project's live schema before applying once.
-- This migration adds only payment identifiers and variant references used by
-- the Edge Functions. It does not enable stock deduction or supplier fulfilment.

begin;

alter table public.orders
  add column if not exists payment_provider text,
  add column if not exists cf_order_id text,
  add column if not exists cf_payment_session_id text,
  add column if not exists cf_payment_id text,
  add column if not exists customer_name text,
  add column if not exists customer_email text,
  add column if not exists customer_phone text;

create unique index if not exists orders_cf_order_id_unique
  on public.orders (cf_order_id)
  where cf_order_id is not null;

create index if not exists orders_payment_status_created_at_idx
  on public.orders (payment_status, created_at desc);

alter table public.order_items
  add column if not exists product_variant_id uuid
    references public.product_variants(id) on delete set null;

create index if not exists order_items_product_variant_id_idx
  on public.order_items (product_variant_id);

comment on column public.orders.cf_order_id is
  'Cashfree order ID, set only by the trusted server-side Edge Function.';
comment on column public.orders.cf_payment_session_id is
  'Cashfree hosted checkout session ID. Never store Cashfree secret credentials here.';
comment on column public.orders.cf_payment_id is
  'Cashfree successful payment reference, set only after server-side verification.';

commit;

-- No anon/authenticated policies are added for orders or order_items.
-- Edge Functions use the Supabase service-role key server-side. Never expose it
-- in config.js or browser code. Admin/customer access policies are a separate task.
