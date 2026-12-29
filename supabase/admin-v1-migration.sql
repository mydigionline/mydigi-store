-- MYDIGI Store Admin V1 compatibility and authorization migration.
-- Apply only after reviewing against the target Supabase project's live schema.
-- This file does not create or grant any admin user. Bootstrap an admin manually
-- from Supabase SQL Editor after creating/confirming that user's Auth account.
begin;

create extension if not exists pgcrypto;

-- Fields consumed by the current storefront and Admin UI.
alter table public.products
  add column if not exists product_type text not null default 'international',
  add column if not exists offer_price numeric(12,2),
  add column if not exists offer_enabled boolean not null default false,
  add column if not exists stock_status text not null default 'in_stock',
  add column if not exists gallery_urls jsonb not null default '[]'::jsonb;

alter table public.products
  drop constraint if exists products_product_type_check;
alter table public.products
  add constraint products_product_type_check
  check (product_type in ('domestic','international'));

alter table public.products
  drop constraint if exists products_stock_status_check;
alter table public.products
  add constraint products_stock_status_check
  check (stock_status in ('in_stock','out_of_stock'));

alter table public.products
  drop constraint if exists products_offer_price_check;
alter table public.products
  add constraint products_offer_price_check
  check (offer_price is null or offer_price > 0);

alter table public.products
  drop constraint if exists products_gallery_urls_array_check;
alter table public.products
  add constraint products_gallery_urls_array_check
  check (jsonb_typeof(gallery_urls) = 'array');

-- Product colour/variant options used by the public catalogue.
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_name text not null,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint product_variants_product_name_unique unique (product_id, variant_name)
);
create index if not exists product_variants_product_active_idx
  on public.product_variants(product_id, is_active);

-- Explicit allow-list of Supabase Auth users permitted to administer the store.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.product_variants enable row level security;

-- SECURITY DEFINER avoids recursive RLS evaluation when checking admin_users.
-- The function returns only a boolean and is not a general-purpose data reader.
create or replace function public.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_store_admin() from public;
grant execute on function public.is_store_admin() to authenticated;

-- Admin users can read only their own membership row. There is deliberately
-- no client INSERT/UPDATE/DELETE policy; grants must be done by trusted SQL.
drop policy if exists "Admins can read own membership" on public.admin_users;
create policy "Admins can read own membership"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

-- Admin CRUD policies. Existing public SELECT policies remain in place, so
-- anonymous visitors continue to see only published products/active categories.
drop policy if exists "Store admins manage categories" on public.categories;
create policy "Store admins manage categories"
  on public.categories for all to authenticated
  using ((select public.is_store_admin()))
  with check ((select public.is_store_admin()));

drop policy if exists "Store admins manage products" on public.products;
create policy "Store admins manage products"
  on public.products for all to authenticated
  using ((select public.is_store_admin()))
  with check ((select public.is_store_admin()));

drop policy if exists "Public can read active product variants" on public.product_variants;
create policy "Public can read active product variants"
  on public.product_variants for select to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1 from public.products p
      where p.id = product_variants.product_id
        and p.is_published = true
    )
  );

drop policy if exists "Store admins manage product variants" on public.product_variants;
create policy "Store admins manage product variants"
  on public.product_variants for all to authenticated
  using ((select public.is_store_admin()))
  with check ((select public.is_store_admin()));

commit;

-- MANUAL ADMIN BOOTSTRAP (run separately; replace with the intended Auth UUID):
-- insert into public.admin_users (user_id)
-- values ('00000000-0000-0000-0000-000000000000');
--
-- IMPORTANT:
-- 1. Review the target project's existing policies before applying.
-- 2. This migration does not change supplier, order, customer or payment policies.
-- 3. Do not grant admin membership to an unverified user.
-- 4. Never place service-role or Cashfree secrets in browser config.
