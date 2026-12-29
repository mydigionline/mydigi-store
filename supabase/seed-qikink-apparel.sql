-- MYDIGI apparel catalogue seed (review before applying to Supabase).
-- Creates the two agreed Qikink products as UNPUBLISHED drafts.
-- Does not publish products, alter existing gallery photos, dispatch orders, or contact Qikink.
begin;

-- Never silently overwrite an existing live catalogue entry. If either agreed slug
-- is already published, stop the whole transaction for manual review instead.
do $
begin
  if exists (
    select 1 from public.products
    where slug in ('womens-aop-bomber-jacket', 'trilayer-comfort-acid-wash-hoodie')
      and is_published = true
  ) then
    raise exception 'Qikink seed stopped: one or more target product slugs are already published. Review existing products before retrying.';
  end if;
end;
$;

-- Ensure the variant/Qikink mapping fields used by the existing storefront/admin are present.
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_name text not null,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint product_variants_product_name_unique unique (product_id, variant_name)
);
alter table public.product_variants add column if not exists qikink_sku text;
alter table public.products add column if not exists product_type text not null default 'international';
alter table public.products add column if not exists offer_price numeric(12,2);
alter table public.products add column if not exists offer_enabled boolean not null default false;
alter table public.products add column if not exists stock_status text not null default 'in_stock';
alter table public.products add column if not exists qikink_enabled boolean not null default false;

-- Shared category and supplier records.
insert into public.categories (name, slug, is_active)
values ('Apparel', 'apparel', true)
on conflict (slug) do update set name = excluded.name, is_active = true;

insert into public.suppliers (name, website, integration_type, is_active, notes)
select 'Qikink', 'https://qikink.com', 'api', true, 'India print-on-demand supplier'
where not exists (select 1 from public.suppliers where lower(name) = 'qikink');

-- Product records stay unpublished until product photos and fulfilment SKU mappings are checked.
insert into public.products
  (category_id, name, slug, description, image_url, selling_price, is_published,
   product_type, offer_price, offer_enabled, stock_status, qikink_enabled)
select c.id, x.name, x.slug, x.description, x.image_url, x.selling_price, false,
       'domestic', null, false, 'in_stock', true
from public.categories c
cross join (values
  ('Women''s AOP Bomber Jacket', 'womens-aop-bomber-jacket',
   'Qikink print-on-demand apparel. Selected colour: White. Available sizes: L and XL.',
   'https://qikink-assets.s3.ap-south-1.amazonaws.com/clients/691496/clientProducts/32632035/images/default.jpg',
   1199.00::numeric),
  ('TriLayer Comfort Acid Wash Hoodie', 'trilayer-comfort-acid-wash-hoodie',
   'Qikink print-on-demand apparel. Selected colour: Black. Available sizes: L, XL and XXL.',
   'https://qikink-assets.s3.ap-south-1.amazonaws.com/clients/691496/clientProducts/32631992/images/default.jpg',
   1299.00::numeric)
) as x(name, slug, description, image_url, selling_price)
where c.slug = 'apparel'
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  selling_price = excluded.selling_price,
  product_type = 'domestic',
  qikink_enabled = true;

-- Variant labels are colour + size. Jacket SKUs are known; hoodie SKUs remain blank
-- until the exact BLACK Store SKUs are confirmed in Qikink SKU Descriptions.
insert into public.product_variants (product_id, variant_name, qikink_sku, is_active)
select p.id, v.variant_name, v.qikink_sku, true
from public.products p
join (values
  ('womens-aop-bomber-jacket', 'White / L', 'FAopWBrJac-Wh-L'),
  ('womens-aop-bomber-jacket', 'White / XL', 'FAopWBrJac-Wh-XL'),
  ('trilayer-comfort-acid-wash-hoodie', 'Black / L', null::text),
  ('trilayer-comfort-acid-wash-hoodie', 'Black / XL', null::text),
  ('trilayer-comfort-acid-wash-hoodie', 'Black / XXL', null::text)
) as v(slug, variant_name, qikink_sku) on p.slug = v.slug
on conflict (product_id, variant_name) do update set
  qikink_sku = coalesce(excluded.qikink_sku, public.product_variants.qikink_sku),
  is_active = true;

-- Record supplier product references and supplier costs for internal fulfilment tracking.
insert into public.supplier_products (supplier_id, product_id, supplier_sku, supplier_cost)
select s.id, p.id, v.supplier_sku, v.supplier_cost
from public.suppliers s
cross join (values
  ('womens-aop-bomber-jacket', '65264070', 749.70::numeric),
  ('trilayer-comfort-acid-wash-hoodie', '65263984', 821.60::numeric)
) as v(slug, supplier_sku, supplier_cost)
join public.products p on p.slug = v.slug
where lower(s.name) = 'qikink'
on conflict (supplier_id, product_id) do update set
  supplier_sku = excluded.supplier_sku,
  supplier_cost = excluded.supplier_cost;

commit;
