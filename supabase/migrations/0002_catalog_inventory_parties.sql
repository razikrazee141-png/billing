-- ============================================================================
-- Migration 0002: Products, Categories, Units, Inventory Ledger, Customers, Suppliers
-- ============================================================================

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create index categories_org_id_idx on public.categories (organization_id);
alter table public.categories enable row level security;

create table public.units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  symbol text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, symbol)
);

create index units_org_id_idx on public.units (organization_id);
alter table public.units enable row level security;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category_id uuid,
  unit_id uuid,
  name text not null,
  sku text,
  barcode text,
  description text,
  brand text,
  hsn_sac text,
  gst_rate numeric(5,2) not null default 18.00 check (gst_rate >= 0 and gst_rate <= 100),
  cess_rate numeric(5,2) not null default 0.00 check (cess_rate >= 0 and cess_rate <= 100),
  tax_inclusive boolean not null default false,
  purchase_price numeric(14,2) not null default 0.00 check (purchase_price >= 0),
  selling_price numeric(14,2) not null default 0.00 check (selling_price >= 0),
  mrp numeric(14,2) check (mrp is null or mrp >= 0),
  min_stock numeric(14,4) not null default 0,
  track_inventory boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, category_id) references public.categories(organization_id, id) on delete set null,
  foreign key (organization_id, unit_id) references public.units(organization_id, id) on delete set null
);

create index products_org_id_idx on public.products (organization_id);
create index products_org_name_idx on public.products (organization_id, name);
create index products_org_barcode_idx on public.products (organization_id, barcode) where barcode is not null;
alter table public.products enable row level security;

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null,
  sku text,
  barcode text,
  attributes jsonb not null default '{}'::jsonb,
  selling_price numeric(14,2) check (selling_price is null or selling_price >= 0),
  purchase_price numeric(14,2) check (purchase_price is null or purchase_price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, product_id) references public.products(organization_id, id) on delete cascade
);

create index product_variants_org_product_idx on public.product_variants (organization_id, product_id);
alter table public.product_variants enable row level security;

-- Ledger-based inventory movements (source of truth for stock)
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null,
  variant_id uuid,
  warehouse_id uuid not null,
  movement_type text not null check (
    movement_type in (
      'opening_stock', 'purchase_in', 'sale_out',
      'sale_return_in', 'purchase_return_out',
      'adjustment_in', 'adjustment_out',
      'transfer_out', 'transfer_in'
    )
  ),
  quantity_delta numeric(14,4) not null check (quantity_delta <> 0),
  unit_cost numeric(14,2),
  reference_type text,
  reference_id uuid,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (organization_id, product_id) references public.products(organization_id, id) on delete restrict,
  foreign key (organization_id, warehouse_id) references public.warehouses(organization_id, id) on delete restrict
);

create index inventory_movements_org_prod_idx on public.inventory_movements (organization_id, product_id, created_at desc);
create index inventory_movements_org_wh_idx on public.inventory_movements (organization_id, warehouse_id);
alter table public.inventory_movements enable row level security;

create table public.stock_balances (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null,
  warehouse_id uuid not null,
  quantity numeric(14,4) not null default 0,
  updated_at timestamptz not null default now(),
  unique (organization_id, product_id, warehouse_id),
  foreign key (organization_id, product_id) references public.products(organization_id, id) on delete cascade,
  foreign key (organization_id, warehouse_id) references public.warehouses(organization_id, id) on delete cascade
);

create index stock_balances_org_idx on public.stock_balances (organization_id);
alter table public.stock_balances enable row level security;

create table public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  source_warehouse_id uuid not null,
  destination_warehouse_id uuid not null,
  status text not null default 'completed' check (status in ('draft', 'completed', 'cancelled')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (source_warehouse_id <> destination_warehouse_id),
  foreign key (organization_id, source_warehouse_id) references public.warehouses(organization_id, id),
  foreign key (organization_id, destination_warehouse_id) references public.warehouses(organization_id, id)
);

create index stock_transfers_org_idx on public.stock_transfers (organization_id);
alter table public.stock_transfers enable row level security;

-- Customers & Suppliers
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  gstin text,
  state_code char(2) not null,
  billing_address text,
  shipping_address text,
  credit_limit numeric(14,2) not null default 0.00,
  opening_balance numeric(14,2) not null default 0.00,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create index customers_org_name_idx on public.customers (organization_id, name);
alter table public.customers enable row level security;

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  gstin text,
  state_code char(2) not null,
  address text,
  opening_balance numeric(14,2) not null default 0.00,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create index suppliers_org_name_idx on public.suppliers (organization_id, name);
alter table public.suppliers enable row level security;

-- RLS Policies
create policy categories_select on public.categories for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy categories_write on public.categories for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])));

create policy units_select on public.units for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy units_write on public.units for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])));

create policy products_select on public.products for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy products_write on public.products for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])));

create policy variants_select on public.product_variants for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy variants_write on public.product_variants for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])));

create policy inv_movements_select on public.inventory_movements for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy inv_movements_insert on public.inventory_movements for insert to authenticated
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager', 'cashier', 'salesperson'])));

create policy stock_balances_select on public.stock_balances for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy stock_balances_write on public.stock_balances for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager', 'cashier', 'salesperson'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager', 'cashier', 'salesperson'])));

create policy stock_transfers_select on public.stock_transfers for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy stock_transfers_write on public.stock_transfers for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])));

create policy customers_select on public.customers for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy customers_write on public.customers for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])));

create policy suppliers_select on public.suppliers for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy suppliers_write on public.suppliers for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'inventory_manager'])));
