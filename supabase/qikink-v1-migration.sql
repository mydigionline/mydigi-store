-- MYDIGI Store Qikink Open API integration.
-- Apply after admin-v1-migration.sql and cashfree-v1-migration.sql.
begin;

alter table public.product_variants
  add column if not exists qikink_sku text;

alter table public.products
  add column if not exists qikink_enabled boolean not null default false;

alter table public.orders
  add column if not exists qikink_order_number text,
  add column if not exists qikink_order_id text,
  add column if not exists qikink_status text not null default 'not_submitted',
  add column if not exists qikink_response jsonb,
  add column if not exists qikink_submitted_at timestamptz;

alter table public.orders
  drop constraint if exists orders_qikink_status_check;
alter table public.orders
  add constraint orders_qikink_status_check
  check (qikink_status in ('not_submitted','dispatching','submitted','needs_review'));

create unique index if not exists orders_qikink_order_number_unique
  on public.orders(qikink_order_number)
  where qikink_order_number is not null;

create index if not exists orders_qikink_status_idx
  on public.orders(qikink_status, created_at desc);

comment on column public.product_variants.qikink_sku is
  'Exact, case-sensitive Qikink Store SKU for this colour/size variant.';
comment on column public.orders.qikink_status is
  'Supplier dispatch state. needs_review is intentionally not automatically retried to avoid duplicate print jobs.';

commit;
