-- MYDIGI Store initial schema. Apply only in the NEW, separate Supabase project.
-- This creates the data foundation; it does not activate checkout or supplier fulfilment.
create extension if not exists pgcrypto;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website text,
  integration_type text not null default 'manual' check (integration_type in ('manual','api','csv')),
  is_active boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  image_url text,
  selling_price numeric(12,2) not null check (selling_price >= 0),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.supplier_products (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  supplier_sku text,
  supplier_cost numeric(12,2) check (supplier_cost >= 0),
  supplier_stock integer check (supplier_stock >= 0),
  supplier_product_url text,
  last_synced_at timestamptz,
  unique (supplier_id, product_id)
);

create table if not exists public.customers (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references auth.users(id) on delete set null,
  order_number text not null unique,
  status text not null default 'pending' check (status in ('pending','payment_pending','paid','processing','partially_fulfilled','shipped','delivered','cancelled','refunded')),
  currency text not null default 'INR',
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  shipping_amount numeric(12,2) not null default 0 check (shipping_amount >= 0),
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  shipping_address jsonb,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending','paid','failed','refunded')),
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  supplier_id uuid references public.suppliers(id) on delete set null
);

create table if not exists public.supplier_fulfilments (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id),
  supplier_order_reference text,
  status text not null default 'not_submitted' check (status in ('not_submitted','submitted','accepted','dispatched','delivered','failed','cancelled')),
  tracking_number text,
  tracking_url text,
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.suppliers enable row level security;
alter table public.supplier_products enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.supplier_fulfilments enable row level security;

-- Public visitors may read active categories and published products only.
create policy "Public can read active categories" on public.categories
for select using (is_active = true);
create policy "Public can read published products" on public.products
for select using (is_published = true);

-- No public/anon policies are created for suppliers, supplier costs, orders,
-- customer data, payment data or fulfilment. Implement authenticated customer
-- and admin policies only after the account/role model is designed and tested.
