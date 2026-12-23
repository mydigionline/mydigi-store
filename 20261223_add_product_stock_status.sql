-- MYDIGI Store Step 2: explicit stock status.
-- Existing offer date columns are retained for compatibility; pricing no longer uses them.
alter table public.products
  add column if not exists stock_status text not null default 'in_stock';

alter table public.products
  drop constraint if exists products_stock_status_check;

alter table public.products
  add constraint products_stock_status_check
  check (stock_status in ('in_stock', 'out_of_stock'));

update public.products
set stock_status = 'in_stock'
where stock_status is null;
