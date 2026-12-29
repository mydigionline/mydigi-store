-- MYDIGI Store: Qikink apparel product drafts.
-- Safe to run after the Admin V1 and Qikink migrations are applied.
-- Products remain unpublished and Qikink dispatch remains disabled until the
-- live Qikink request format has been verified and the owner approves launch.

begin;

with apparel_category as (
  insert into public.categories (name, slug, is_active)
  values ('Apparel', 'apparel', true)
  on conflict (slug) do update set name = excluded.name
  returning id
),
product_rows as (
  insert into public.products (
    category_id, name, slug, description, image_url, selling_price,
    offer_price, offer_enabled, stock_status, product_type,
    qikink_enabled, is_published
  )
  select id, 'Women''s AOP Bomber Jacket', 'womens-aop-bomber-jacket',
    'All-over-print bomber jacket in White. Available in sizes L and XL.',
    'https://qikink-assets.s3.ap-south-1.amazonaws.com/clients/691496/clientProducts/32632035/images/default.jpg',
    1199, null, false, 'in_stock', 'domestic', false, false
  from apparel_category
  on conflict (slug) do update set
    category_id = excluded.category_id,
    name = excluded.name,
    description = excluded.description,
    image_url = excluded.image_url,
    selling_price = excluded.selling_price,
    offer_price = null,
    offer_enabled = false,
    stock_status = 'in_stock',
    product_type = 'domestic',
    qikink_enabled = false,
    is_published = false
  returning id, slug
),
hoodie_product as (
  select id from product_rows where slug = 'womens-aop-bomber-jacket'
),
hoodie_upsert as (
  insert into public.products (
    category_id, name, slug, description, image_url, selling_price,
    offer_price, offer_enabled, stock_status, product_type,
    qikink_enabled, is_published
  )
  select id, 'TriLayer Comfort Acid Wash Hoodie', 'trilayer-comfort-acid-wash-hoodie',
    'TriLayer Comfort Acid Wash Hoodie in Maroon. Available in sizes L, XL and XXL.',
    'https://qikink-assets.s3.ap-south-1.amazonaws.com/clients/691496/clientProducts/32631992/images/default.jpg',
    1299, null, false, 'in_stock', 'domestic', false, false
  from apparel_category
  on conflict (slug) do update set
    category_id = excluded.category_id,
    name = excluded.name,
    description = excluded.description,
    image_url = excluded.image_url,
    selling_price = excluded.selling_price,
    offer_price = null,
    offer_enabled = false,
    stock_status = 'in_stock',
    product_type = 'domestic',
    qikink_enabled = false,
    is_published = false
  returning id, slug
),
variant_rows as (
  insert into public.product_variants (product_id, variant_name, is_active, qikink_sku)
  select p.id, v.variant_name, true, v.qikink_sku
  from (
    select id, slug from product_rows
    union all
    select id, 'trilayer-comfort-acid-wash-hoodie' from hoodie_upsert
  ) p
  join (values
    ('womens-aop-bomber-jacket', 'White / L', 'FAopWBrJac-Wh-L'),
    ('womens-aop-bomber-jacket', 'White / XL', 'FAopWBrJac-Wh-XL'),
    ('trilayer-comfort-acid-wash-hoodie', 'Maroon / L', 'UAHD-Mn-L'),
    ('trilayer-comfort-acid-wash-hoodie', 'Maroon / XL', 'UAHD-Mn-XL'),
    ('trilayer-comfort-acid-wash-hoodie', 'Maroon / XXL', 'UAHD-Mn-XXL')
  ) as v(product_slug, variant_name, qikink_sku)
    on v.product_slug = p.slug
  on conflict (product_id, variant_name) do update set
    qikink_sku = excluded.qikink_sku,
    is_active = true
  returning id
)
select
  (select count(*) from product_rows) as bomber_upserted,
  (select count(*) from hoodie_upsert) as hoodie_upserted,
  (select count(*) from variant_rows) as variants_upserted;

commit;

-- Before launch:
-- 1. Verify the Qikink Custom API token and order payload against official docs.
-- 2. Run sandbox tests; do not use live credentials for test orders.
-- 3. Review product images and descriptions.
-- 4. Only then enable Qikink on these products and publish them in Admin.
