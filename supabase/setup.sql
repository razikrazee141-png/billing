-- Techmithra Supabase setup script
-- Run once in the Supabase SQL Editor for a new/empty project.
-- Includes schema migrations 0001-0004 and subscription plan seed data.
begin;

-- >>> 0001_core_auth_orgs.sql >>>

-- ============================================================================
-- Migration 0001: Core Auth, Organizations, Branches, Warehouses & RBAC
-- ============================================================================

create extension if not exists "pgcrypto";

-- Non-exposed schema for internal RLS security-definer helpers
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ----------------------------------------------------------------------------
-- 1. Profiles (1:1 with auth.users)
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text not null,
  phone text,
  avatar_url text,
  active_organization_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- ----------------------------------------------------------------------------
-- 2. Organizations (Tenants)
-- ----------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text,
  business_category text not null check (
    business_category in (
      'retail', 'wholesale', 'clothing', 'electronics', 'supermarket',
      'hardware', 'distributor', 'manufacturing', 'service', 'restaurant'
    )
  ),
  gst_registration_type text not null default 'regular' check (
    gst_registration_type in ('regular', 'composition', 'unregistered', 'sez')
  ),
  gstin text,
  pan text,
  state_code char(2) not null,
  address_line1 text,
  address_line2 text,
  city text,
  pincode text,
  phone text,
  email text,
  logo_url text,
  invoice_prefix text not null default 'TM',
  financial_year_start_month int not null default 4 check (financial_year_start_month between 1 and 12),
  bank_name text,
  bank_account_number text,
  bank_ifsc text,
  upi_id text,
  terms_and_conditions text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.organizations enable row level security;

alter table public.profiles
  add constraint profiles_active_org_fkey
  foreign key (active_organization_id)
  references public.organizations(id)
  on delete set null;

-- ----------------------------------------------------------------------------
-- 3. Organization Users (Memberships & Roles)
-- ----------------------------------------------------------------------------
create table public.organization_users (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (
    role in (
      'owner', 'admin', 'manager', 'accountant',
      'salesperson', 'cashier', 'inventory_manager', 'viewer'
    )
  ),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index organization_users_user_id_idx on public.organization_users (user_id);
create index organization_users_org_id_idx on public.organization_users (organization_id);

alter table public.organization_users enable row level security;

-- ----------------------------------------------------------------------------
-- 4. Branches & Warehouses
-- ----------------------------------------------------------------------------
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  code text not null default 'MAIN',
  address text,
  state_code char(2) not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organization_id, id)
);

create index branches_org_id_idx on public.branches (organization_id);
alter table public.branches enable row level security;

create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null,
  name text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete cascade
);

create index warehouses_org_id_idx on public.warehouses (organization_id);
alter table public.warehouses enable row level security;

-- ----------------------------------------------------------------------------
-- 5. Staff Invitations
-- ----------------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role text not null check (
    role in ('admin', 'manager', 'accountant', 'salesperson', 'cashier', 'inventory_manager', 'viewer')
  ),
  token uuid not null default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now(),
  unique (token)
);

create index invitations_org_id_idx on public.invitations (organization_id);
alter table public.invitations enable row level security;

-- ----------------------------------------------------------------------------
-- 6. Private RLS Membership Helper Functions
-- ----------------------------------------------------------------------------
create or replace function private.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_users ou
    where ou.organization_id = p_org_id
      and ou.user_id = (select auth.uid())
      and ou.is_active = true
  );
$$;

create or replace function private.has_org_role(p_org_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_users ou
    where ou.organization_id = p_org_id
      and ou.user_id = (select auth.uid())
      and ou.is_active = true
      and ou.role = any(p_roles)
  );
$$;

revoke all on function private.is_org_member(uuid) from public, anon;
revoke all on function private.has_org_role(uuid, text[]) from public, anon;
grant execute on function private.is_org_member(uuid) to authenticated;
grant execute on function private.has_org_role(uuid, text[]) to authenticated;

-- ----------------------------------------------------------------------------
-- 7. Profile Signup Trigger
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 8. RLS Policies for Core Auth & Organization Tables
-- ----------------------------------------------------------------------------
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy organizations_select_member on public.organizations
  for select to authenticated
  using ((select private.is_org_member(id)));

create policy organizations_insert_authenticated on public.organizations
  for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy organizations_update_admin on public.organizations
  for update to authenticated
  using ((select private.has_org_role(id, array['owner', 'admin'])))
  with check ((select private.has_org_role(id, array['owner', 'admin'])));

create policy org_users_select_member on public.organization_users
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy org_users_manage_admin on public.organization_users
  for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin'])));

create policy branches_select_member on public.branches
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy branches_manage_admin on public.branches
  for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager'])));

create policy warehouses_select_member on public.warehouses
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy warehouses_manage_admin on public.warehouses
  for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'inventory_manager'])));

create policy invitations_select_admin on public.invitations
  for select to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin'])));

create policy invitations_manage_admin on public.invitations
  for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin'])));


-- >>> 0002_catalog_inventory_parties.sql >>>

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


-- >>> 0003_invoicing_payments_saas.sql >>>

-- ============================================================================
-- Migration 0003: Invoices, Purchases, Payments, Expenses, SaaS & Audit Logs
-- ============================================================================

create table public.invoice_sequences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null,
  financial_year text not null,
  invoice_type text not null default 'tax_invoice',
  prefix text not null default 'TM',
  next_number bigint not null default 1 check (next_number >= 1),
  updated_at timestamptz not null default now(),
  unique (organization_id, branch_id, financial_year, invoice_type),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete cascade
);

alter table public.invoice_sequences enable row level security;

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null,
  warehouse_id uuid,
  customer_id uuid,
  invoice_number text,
  invoice_type text not null default 'tax_invoice' check (
    invoice_type in ('tax_invoice', 'bill_of_supply', 'non_gst', 'proforma', 'credit_note', 'debit_note')
  ),
  status text not null default 'draft' check (
    status in ('draft', 'validated', 'finalized', 'partially_paid', 'paid', 'overdue', 'cancelled')
  ),
  invoice_date date not null default current_date,
  due_date date,
  supplier_state_code char(2) not null,
  place_of_supply_state_code char(2) not null,
  is_inter_state boolean not null default false,
  tax_mode text not null default 'exclusive' check (tax_mode in ('exclusive', 'inclusive')),
  invoice_discount_type text not null default 'flat' check (invoice_discount_type in ('percentage', 'flat')),
  invoice_discount_value numeric(14,2) not null default 0.00,
  rounding_mode text not null default 'nearest_rupee' check (rounding_mode in ('nearest_rupee', 'none', 'round_up', 'round_down')),
  subtotal numeric(14,2) not null default 0.00,
  discount_amount numeric(14,2) not null default 0.00,
  taxable_amount numeric(14,2) not null default 0.00,
  cgst_amount numeric(14,2) not null default 0.00,
  sgst_amount numeric(14,2) not null default 0.00,
  igst_amount numeric(14,2) not null default 0.00,
  cess_amount numeric(14,2) not null default 0.00,
  round_off numeric(14,2) not null default 0.00,
  total_amount numeric(14,2) not null default 0.00,
  paid_amount numeric(14,2) not null default 0.00,
  balance_amount numeric(14,2) not null default 0.00,
  customer_snapshot jsonb not null default '{}'::jsonb,
  business_snapshot jsonb not null default '{}'::jsonb,
  notes text,
  terms_and_conditions text,
  gst_engine_version text not null default '1.0.0',
  created_by uuid references auth.users(id) on delete set null,
  finalized_by uuid references auth.users(id) on delete set null,
  finalized_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete restrict,
  foreign key (organization_id, warehouse_id) references public.warehouses(organization_id, id) on delete set null,
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete set null
);

create unique index invoices_unique_final_number_idx
  on public.invoices (organization_id, invoice_number)
  where invoice_number is not null;
create index invoices_org_date_idx on public.invoices (organization_id, invoice_date desc);
create index invoices_org_status_idx on public.invoices (organization_id, status);
create index invoices_org_customer_idx on public.invoices (organization_id, customer_id);
alter table public.invoices enable row level security;

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null,
  product_id uuid,
  line_index int not null default 0,
  description text not null,
  hsn_sac text,
  quantity numeric(14,4) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  discount_type text not null default 'flat' check (discount_type in ('percentage', 'flat')),
  discount_value numeric(14,2) not null default 0.00,
  tax_mode text not null default 'exclusive' check (tax_mode in ('exclusive', 'inclusive')),
  gross_amount numeric(14,2) not null default 0.00,
  line_discount_amount numeric(14,2) not null default 0.00,
  invoice_discount_share numeric(14,2) not null default 0.00,
  taxable_value numeric(14,2) not null default 0.00,
  gst_rate numeric(5,2) not null default 0.00,
  cess_rate numeric(5,2) not null default 0.00,
  cgst_amount numeric(14,2) not null default 0.00,
  sgst_amount numeric(14,2) not null default 0.00,
  igst_amount numeric(14,2) not null default 0.00,
  cess_amount numeric(14,2) not null default 0.00,
  total_tax_amount numeric(14,2) not null default 0.00,
  line_total numeric(14,2) not null default 0.00,
  unique (organization_id, id),
  foreign key (organization_id, invoice_id) references public.invoices(organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products(organization_id, id) on delete set null
);

create index invoice_items_org_invoice_idx on public.invoice_items (organization_id, invoice_id);
alter table public.invoice_items enable row level security;

create table public.invoice_tax_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null,
  invoice_item_id uuid not null,
  tax_type text not null check (tax_type in ('CGST', 'SGST', 'IGST', 'CESS')),
  rate numeric(5,2) not null,
  amount numeric(14,2) not null,
  foreign key (organization_id, invoice_id) references public.invoices(organization_id, id) on delete cascade,
  foreign key (organization_id, invoice_item_id) references public.invoice_items(organization_id, id) on delete cascade
);

create index invoice_tax_lines_org_inv_idx on public.invoice_tax_lines (organization_id, invoice_id);
alter table public.invoice_tax_lines enable row level security;

create table public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null,
  note_number text not null,
  note_date date not null default current_date,
  reason text not null,
  total_amount numeric(14,2) not null check (total_amount >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, note_number),
  foreign key (organization_id, invoice_id) references public.invoices(organization_id, id) on delete restrict
);

alter table public.credit_notes enable row level security;

-- Purchases
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  supplier_id uuid,
  warehouse_id uuid,
  purchase_number text not null,
  supplier_invoice_number text,
  purchase_date date not null default current_date,
  status text not null default 'recorded' check (status in ('draft', 'recorded', 'partially_paid', 'paid', 'cancelled')),
  taxable_amount numeric(14,2) not null default 0.00,
  cgst_amount numeric(14,2) not null default 0.00,
  sgst_amount numeric(14,2) not null default 0.00,
  igst_amount numeric(14,2) not null default 0.00,
  total_amount numeric(14,2) not null default 0.00,
  paid_amount numeric(14,2) not null default 0.00,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, supplier_id) references public.suppliers(organization_id, id) on delete set null,
  foreign key (organization_id, warehouse_id) references public.warehouses(organization_id, id) on delete set null
);

create index purchases_org_date_idx on public.purchases (organization_id, purchase_date desc);
alter table public.purchases enable row level security;

create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  purchase_id uuid not null,
  product_id uuid,
  description text not null,
  quantity numeric(14,4) not null check (quantity > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  gst_rate numeric(5,2) not null default 0.00,
  taxable_value numeric(14,2) not null default 0.00,
  tax_amount numeric(14,2) not null default 0.00,
  line_total numeric(14,2) not null default 0.00,
  foreign key (organization_id, purchase_id) references public.purchases(organization_id, id) on delete cascade,
  foreign key (organization_id, product_id) references public.products(organization_id, id) on delete set null
);

alter table public.purchase_items enable row level security;

-- Payments & Allocations
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  party_type text not null check (party_type in ('customer', 'supplier')),
  customer_id uuid,
  supplier_id uuid,
  payment_date date not null default current_date,
  payment_method text not null check (payment_method in ('cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other')),
  amount numeric(14,2) not null check (amount > 0),
  allocated_amount numeric(14,2) not null default 0.00 check (allocated_amount >= 0),
  reference text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  check (allocated_amount <= amount),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete set null,
  foreign key (organization_id, supplier_id) references public.suppliers(organization_id, id) on delete set null
);

create index payments_org_date_idx on public.payments (organization_id, payment_date desc);
alter table public.payments enable row level security;

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  payment_id uuid not null,
  invoice_id uuid,
  purchase_id uuid,
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  foreign key (organization_id, payment_id) references public.payments(organization_id, id) on delete cascade,
  foreign key (organization_id, invoice_id) references public.invoices(organization_id, id) on delete restrict,
  foreign key (organization_id, purchase_id) references public.purchases(organization_id, id) on delete restrict
);

alter table public.payment_allocations enable row level security;

-- Expenses
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  unique (organization_id, id),
  unique (organization_id, name)
);

alter table public.expense_categories enable row level security;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category_id uuid,
  expense_date date not null default current_date,
  payment_method text not null default 'cash' check (payment_method in ('cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other')),
  amount numeric(14,2) not null check (amount > 0),
  description text not null,
  reference text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (organization_id, category_id) references public.expense_categories(organization_id, id) on delete set null
);

create index expenses_org_date_idx on public.expenses (organization_id, expense_date desc);
alter table public.expenses enable row level security;

-- SaaS Plans, Subscriptions & Audit Logs
create table public.plans (
  id text primary key,
  name text not null,
  annual_price_inr numeric(10,2) not null,
  max_invoices_per_month int,
  max_users int,
  max_branches int,
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true
);

alter table public.plans enable row level security;
create policy plans_read_all on public.plans for select to authenticated using (true);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  plan_id text not null references public.plans(id),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'cancelled', 'expired')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz,
  razorpay_subscription_id text,
  updated_at timestamptz not null default now(),
  unique (organization_id)
);

alter table public.subscriptions enable row level security;

create table public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  plan_id text not null references public.plans(id),
  gateway text not null default 'razorpay',
  gateway_order_id text,
  gateway_payment_id text,
  amount numeric(10,2) not null,
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created', 'verified', 'failed', 'refunded')),
  created_at timestamptz not null default now()
);

alter table public.subscription_payments enable row level security;

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
alter table public.audit_logs enable row level security;

-- RLS Policies for Sales, Purchases, Payments, Expenses & SaaS
create policy invoice_sequences_select on public.invoice_sequences for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy invoices_select on public.invoices for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy invoices_insert on public.invoices for insert to authenticated
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])));
create policy invoices_update_draft on public.invoices for update to authenticated
  using (
    (select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier']))
    and status in ('draft', 'validated')
  )
  with check (
    (select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier']))
    and status in ('draft', 'validated')
  );
create policy invoices_delete_draft on public.invoices for delete to authenticated
  using (
    (select private.has_org_role(organization_id, array['owner', 'admin', 'manager']))
    and status = 'draft'
  );

create policy invoice_items_select on public.invoice_items for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy invoice_items_write on public.invoice_items for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])));

create policy invoice_tax_lines_select on public.invoice_tax_lines for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy invoice_tax_lines_write on public.invoice_tax_lines for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])));

create policy credit_notes_select on public.credit_notes for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy purchases_select on public.purchases for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy purchases_write on public.purchases for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'inventory_manager'])));

create policy purchase_items_select on public.purchase_items for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy purchase_items_write on public.purchase_items for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'inventory_manager'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'inventory_manager'])));

create policy payments_select on public.payments for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy payments_write on public.payments for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier'])));

create policy payment_allocations_select on public.payment_allocations for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy expense_categories_select on public.expense_categories for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy expense_categories_write on public.expense_categories for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant'])));

create policy expenses_select on public.expenses for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy expenses_write on public.expenses for all to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant'])))
  with check ((select private.has_org_role(organization_id, array['owner', 'admin', 'manager', 'accountant'])));

create policy subscriptions_select on public.subscriptions for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy subscription_payments_select on public.subscription_payments for select to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin'])));

create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select private.has_org_role(organization_id, array['owner', 'admin', 'accountant'])));


-- >>> 0004_triggers_and_rpcs.sql >>>

-- ============================================================================
-- Migration 0004: Immutability Triggers & Transaction-Safe Atomic RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Immutability Guard for Finalized Invoices & Their Line Items
-- ----------------------------------------------------------------------------
create or replace function public.enforce_invoice_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_allow_status_update text;
begin
  v_allow_status_update := current_setting('app.allow_invoice_status_update', true);

  if tg_op = 'DELETE' then
    if old.status not in ('draft', 'validated') then
      raise exception 'Finalized or cancelled invoices cannot be deleted. Use a credit note or cancellation workflow.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.status not in ('draft', 'validated') then
      if v_allow_status_update = 'true' then
        -- Only payment status/amounts or cancellation metadata may change under RPC guard
        if new.total_amount <> old.total_amount
          or new.taxable_amount <> old.taxable_amount
          or new.invoice_number is distinct from old.invoice_number
          or new.invoice_date <> old.invoice_date
          or new.customer_id is distinct from old.customer_id then
          raise exception 'Cannot alter financial amounts, date, customer, or number on a finalized invoice.';
        end if;
        return new;
      end if;
      raise exception 'Finalized invoices are immutable. Create a credit note or cancel instead.';
    end if;
    return new;
  end if;

  return new;
end;
$$;

create trigger trg_invoices_immutability
  before update or delete on public.invoices
  for each row execute function public.enforce_invoice_immutability();

create or replace function public.enforce_invoice_items_immutability()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_invoice_id uuid;
  v_status text;
begin
  v_invoice_id := coalesce(new.invoice_id, old.invoice_id);
  select status into v_status from public.invoices where id = v_invoice_id;

  if v_status is not null and v_status not in ('draft', 'validated') then
    raise exception 'Cannot modify or delete line items of a finalized invoice.';
  end if;

  return coalesce(new, old);
end;
$$;

create trigger trg_invoice_items_immutability
  before insert or update or delete on public.invoice_items
  for each row execute function public.enforce_invoice_items_immutability();

-- ----------------------------------------------------------------------------
-- 2. Atomic Organization Onboarding RPC
-- ----------------------------------------------------------------------------
create or replace function public.create_organization_with_owner(
  p_name text,
  p_legal_name text,
  p_business_category text,
  p_gst_registration_type text,
  p_gstin text,
  p_state_code char(2),
  p_address_line1 text,
  p_city text,
  p_pincode text,
  p_phone text,
  p_email text,
  p_invoice_prefix text default 'TM',
  p_fy_start_month int default 4,
  p_branch_name text default 'Main Branch',
  p_warehouse_name text default 'Main Warehouse'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_org_id uuid;
  v_branch_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.organizations (
    name, legal_name, business_category, gst_registration_type,
    gstin, state_code, address_line1, city, pincode, phone, email,
    invoice_prefix, financial_year_start_month, created_by
  )
  values (
    p_name, p_legal_name, p_business_category, p_gst_registration_type,
    nullif(trim(coalesce(p_gstin, '')), ''), p_state_code, p_address_line1,
    p_city, p_pincode, p_phone, p_email,
    coalesce(nullif(trim(p_invoice_prefix), ''), 'TM'),
    coalesce(p_fy_start_month, 4),
    v_user_id
  )
  returning id into v_org_id;

  insert into public.organization_users (organization_id, user_id, role)
  values (v_org_id, v_user_id, 'owner');

  insert into public.branches (organization_id, name, code, state_code, is_default)
  values (v_org_id, coalesce(nullif(trim(p_branch_name), ''), 'Main Branch'), 'MAIN', p_state_code, true)
  returning id into v_branch_id;

  insert into public.warehouses (organization_id, branch_id, name, is_default)
  values (v_org_id, v_branch_id, coalesce(nullif(trim(p_warehouse_name), ''), 'Main Warehouse'), true);

  -- Default Indian GST units & expense categories
  insert into public.units (organization_id, name, symbol) values
    (v_org_id, 'Pieces', 'PCS'),
    (v_org_id, 'Kilograms', 'KG'),
    (v_org_id, 'Litres', 'LTR'),
    (v_org_id, 'Boxes', 'BOX'),
    (v_org_id, 'Services', 'NOS');

  insert into public.expense_categories (organization_id, name) values
    (v_org_id, 'Rent & Utilities'),
    (v_org_id, 'Staff Salaries'),
    (v_org_id, 'Transport & Logistics'),
    (v_org_id, 'Office Supplies'),
    (v_org_id, 'Marketing');

  -- Default Free Subscription
  insert into public.subscriptions (organization_id, plan_id, status)
  values (v_org_id, 'free', 'active');

  update public.profiles
  set active_organization_id = v_org_id,
      updated_at = now()
  where id = v_user_id;

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (v_org_id, v_user_id, 'organization.created', 'organization', v_org_id::text, jsonb_build_object('name', p_name));

  return v_org_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Ledger-Safe Inventory Movement RPC
-- ----------------------------------------------------------------------------
create or replace function public.record_inventory_movement(
  p_org_id uuid,
  p_product_id uuid,
  p_warehouse_id uuid,
  p_movement_type text,
  p_quantity_delta numeric,
  p_unit_cost numeric default null,
  p_reference_type text default null,
  p_reference_id uuid default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_movement_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not private.has_org_role(p_org_id, array['owner', 'admin', 'manager', 'inventory_manager', 'cashier', 'salesperson']) then
    raise exception 'Unauthorized inventory operation';
  end if;

  insert into public.inventory_movements (
    organization_id, product_id, warehouse_id, movement_type,
    quantity_delta, unit_cost, reference_type, reference_id, notes, created_by
  )
  values (
    p_org_id, p_product_id, p_warehouse_id, p_movement_type,
    p_quantity_delta, p_unit_cost, p_reference_type, p_reference_id, p_notes, v_user_id
  )
  returning id into v_movement_id;

  insert into public.stock_balances (organization_id, product_id, warehouse_id, quantity, updated_at)
  values (p_org_id, p_product_id, p_warehouse_id, p_quantity_delta, now())
  on conflict (organization_id, product_id, warehouse_id)
  do update set
    quantity = public.stock_balances.quantity + excluded.quantity,
    updated_at = now();

  return v_movement_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Transaction-Safe Invoice Finalization + Row-Locked Numbering RPC
-- ----------------------------------------------------------------------------
create or replace function public.finalize_invoice(p_invoice_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_inv public.invoices%rowtype;
  v_prefix text;
  v_fy_start int;
  v_yr int;
  v_mo int;
  v_start_yr int;
  v_fy_label text;
  v_seq_num bigint;
  v_invoice_number text;
  v_item record;
  v_warehouse_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_inv
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Invoice not found';
  end if;

  if not private.has_org_role(v_inv.organization_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier']) then
    raise exception 'Insufficient permissions to finalize invoice';
  end if;

  if v_inv.status not in ('draft', 'validated') then
    raise exception 'Invoice is already finalized or cancelled (status: %)', v_inv.status;
  end if;

  if not exists (select 1 from public.invoice_items where invoice_id = p_invoice_id) then
    raise exception 'Cannot finalize an invoice with zero line items';
  end if;

  select invoice_prefix, financial_year_start_month
  into v_prefix, v_fy_start
  from public.organizations
  where id = v_inv.organization_id;

  v_yr := extract(year from v_inv.invoice_date)::int;
  v_mo := extract(month from v_inv.invoice_date)::int;
  v_start_yr := case when v_mo >= v_fy_start then v_yr else v_yr - 1 end;
  v_fy_label := v_start_yr::text || '-' || lpad(((v_start_yr + 1) % 100)::text, 2, '0');

  -- Ensure sequence row exists then lock it FOR UPDATE to prevent duplicate numbers
  insert into public.invoice_sequences (organization_id, branch_id, financial_year, invoice_type, prefix, next_number)
  values (v_inv.organization_id, v_inv.branch_id, v_fy_label, v_inv.invoice_type, v_prefix, 1)
  on conflict (organization_id, branch_id, financial_year, invoice_type) do nothing;

  select next_number, prefix into v_seq_num, v_prefix
  from public.invoice_sequences
  where organization_id = v_inv.organization_id
    and branch_id = v_inv.branch_id
    and financial_year = v_fy_label
    and invoice_type = v_inv.invoice_type
  for update;

  v_invoice_number := v_prefix || '/' || v_fy_label || '/' || lpad(v_seq_num::text, 5, '0');

  update public.invoice_sequences
  set next_number = v_seq_num + 1,
      updated_at = now()
  where organization_id = v_inv.organization_id
    and branch_id = v_inv.branch_id
    and financial_year = v_fy_label
    and invoice_type = v_inv.invoice_type;

  -- Deduct inventory for tracked products (skip proforma quotes)
  if v_inv.invoice_type in ('tax_invoice', 'bill_of_supply', 'non_gst') then
    v_warehouse_id := v_inv.warehouse_id;
    if v_warehouse_id is null then
      select id into v_warehouse_id
      from public.warehouses
      where organization_id = v_inv.organization_id and is_default = true
      limit 1;
    end if;

    if v_warehouse_id is not null then
      for v_item in
        select ii.product_id, ii.quantity
        from public.invoice_items ii
        join public.products p on p.id = ii.product_id and p.organization_id = v_inv.organization_id
        where ii.invoice_id = p_invoice_id
          and ii.product_id is not null
          and p.track_inventory = true
      loop
        perform public.record_inventory_movement(
          v_inv.organization_id,
          v_item.product_id,
          v_warehouse_id,
          'sale_out',
          -v_item.quantity,
          null,
          'invoice',
          p_invoice_id,
          'Finalized invoice ' || v_invoice_number
        );
      end loop;
    end if;
  end if;

  update public.invoices
  set invoice_number = v_invoice_number,
      status = 'finalized',
      balance_amount = greatest(total_amount - paid_amount, 0),
      finalized_by = v_user_id,
      finalized_at = now(),
      updated_at = now()
  where id = p_invoice_id;

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (
    v_inv.organization_id,
    v_user_id,
    'invoice.finalized',
    'invoice',
    p_invoice_id::text,
    jsonb_build_object('invoice_number', v_invoice_number, 'total_amount', v_inv.total_amount)
  );

  return v_invoice_number;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Atomic Payment Recording & Allocation RPC
-- ----------------------------------------------------------------------------
create or replace function public.record_and_allocate_payment(
  p_org_id uuid,
  p_party_type text,
  p_customer_id uuid,
  p_supplier_id uuid,
  p_invoice_id uuid,
  p_payment_date date,
  p_payment_method text,
  p_amount numeric,
  p_reference text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_payment_id uuid;
  v_inv public.invoices%rowtype;
  v_alloc_amount numeric(14,2) := 0;
  v_new_paid numeric(14,2);
  v_new_balance numeric(14,2);
  v_new_status text;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not private.has_org_role(p_org_id, array['owner', 'admin', 'manager', 'accountant', 'salesperson', 'cashier']) then
    raise exception 'Insufficient permissions to record payment';
  end if;

  if p_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  insert into public.payments (
    organization_id, party_type, customer_id, supplier_id,
    payment_date, payment_method, amount, allocated_amount, reference, notes, created_by
  )
  values (
    p_org_id, p_party_type, p_customer_id, p_supplier_id,
    p_payment_date, p_payment_method, p_amount, 0, p_reference, p_notes, v_user_id
  )
  returning id into v_payment_id;

  if p_invoice_id is not null then
    select * into v_inv
    from public.invoices
    where id = p_invoice_id and organization_id = p_org_id
    for update;

    if not found then
      raise exception 'Target invoice not found in organization';
    end if;

    if v_inv.status in ('draft', 'validated', 'cancelled') then
      raise exception 'Payments can only be allocated to finalized invoices';
    end if;

    v_alloc_amount := least(p_amount, v_inv.balance_amount);
    if v_alloc_amount > 0 then
      insert into public.payment_allocations (organization_id, payment_id, invoice_id, amount)
      values (p_org_id, v_payment_id, p_invoice_id, v_alloc_amount);

      update public.payments
      set allocated_amount = v_alloc_amount
      where id = v_payment_id;

      v_new_paid := v_inv.paid_amount + v_alloc_amount;
      v_new_balance := greatest(v_inv.total_amount - v_new_paid, 0);
      v_new_status := case when v_new_balance = 0 then 'paid' else 'partially_paid' end;

      perform set_config('app.allow_invoice_status_update', 'true', true);
      update public.invoices
      set paid_amount = v_new_paid,
          balance_amount = v_new_balance,
          status = v_new_status,
          updated_at = now()
      where id = p_invoice_id;
    end if;
  end if;

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (
    p_org_id,
    v_user_id,
    'payment.recorded',
    'payment',
    v_payment_id::text,
    jsonb_build_object('amount', p_amount, 'method', p_payment_method, 'invoice_id', p_invoice_id)
  );

  return v_payment_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. Invoice Cancellation + Credit Note + Stock Reversal RPC
-- ----------------------------------------------------------------------------
create or replace function public.cancel_invoice_with_credit_note(
  p_invoice_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_inv public.invoices%rowtype;
  v_credit_note_id uuid;
  v_note_number text;
  v_item record;
  v_warehouse_id uuid;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_inv
  from public.invoices
  where id = p_invoice_id
  for update;

  if not found then
    raise exception 'Invoice not found';
  end if;

  if not private.has_org_role(v_inv.organization_id, array['owner', 'admin', 'manager']) then
    raise exception 'Only owner, admin, or manager can cancel finalized invoices';
  end if;

  if v_inv.status = 'cancelled' then
    raise exception 'Invoice is already cancelled';
  end if;

  if v_inv.status in ('draft', 'validated') then
    raise exception 'Draft invoices can be edited or deleted directly';
  end if;

  v_note_number := 'CN-' || coalesce(v_inv.invoice_number, left(v_inv.id::text, 8));

  insert into public.credit_notes (
    organization_id, invoice_id, note_number, note_date, reason, total_amount, created_by
  )
  values (
    v_inv.organization_id, v_inv.id, v_note_number, current_date,
    coalesce(nullif(trim(p_reason), ''), 'Invoice cancelled'),
    v_inv.total_amount, v_user_id
  )
  returning id into v_credit_note_id;

  -- Restore stock for tracked items
  if v_inv.invoice_type in ('tax_invoice', 'bill_of_supply', 'non_gst') then
    v_warehouse_id := coalesce(
      v_inv.warehouse_id,
      (select id from public.warehouses where organization_id = v_inv.organization_id and is_default = true limit 1)
    );

    if v_warehouse_id is not null then
      for v_item in
        select ii.product_id, ii.quantity
        from public.invoice_items ii
        join public.products p on p.id = ii.product_id and p.organization_id = v_inv.organization_id
        where ii.invoice_id = p_invoice_id
          and ii.product_id is not null
          and p.track_inventory = true
      loop
        perform public.record_inventory_movement(
          v_inv.organization_id,
          v_item.product_id,
          v_warehouse_id,
          'sale_return_in',
          v_item.quantity,
          null,
          'credit_note',
          v_credit_note_id,
          'Cancelled invoice ' || coalesce(v_inv.invoice_number, '')
        );
      end loop;
    end if;
  end if;

  perform set_config('app.allow_invoice_status_update', 'true', true);
  update public.invoices
  set status = 'cancelled',
      balance_amount = 0,
      cancelled_by = v_user_id,
      cancelled_at = now(),
      cancellation_reason = p_reason,
      updated_at = now()
  where id = p_invoice_id;

  insert into public.audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  values (
    v_inv.organization_id,
    v_user_id,
    'invoice.cancelled',
    'invoice',
    p_invoice_id::text,
    jsonb_build_object('credit_note_id', v_credit_note_id, 'reason', p_reason)
  );

  return v_credit_note_id;
end;
$$;

-- Restrict RPC execute permissions strictly to authenticated users
revoke all on function public.create_organization_with_owner(text, text, text, text, text, char, text, text, text, text, text, text, int, text, text) from public, anon;
grant execute on function public.create_organization_with_owner(text, text, text, text, text, char, text, text, text, text, text, text, int, text, text) to authenticated;

revoke all on function public.record_inventory_movement(uuid, uuid, uuid, text, numeric, numeric, text, uuid, text) from public, anon;
grant execute on function public.record_inventory_movement(uuid, uuid, uuid, text, numeric, numeric, text, uuid, text) to authenticated;

revoke all on function public.finalize_invoice(uuid) from public, anon;
grant execute on function public.finalize_invoice(uuid) to authenticated;

revoke all on function public.record_and_allocate_payment(uuid, text, uuid, uuid, uuid, date, text, numeric, text, text) from public, anon;
grant execute on function public.record_and_allocate_payment(uuid, text, uuid, uuid, uuid, date, text, numeric, text, text) to authenticated;

revoke all on function public.cancel_invoice_with_credit_note(uuid, text) from public, anon;
grant execute on function public.cancel_invoice_with_credit_note(uuid, text) to authenticated;


-- >>> seed.sql >>>

-- ============================================================================
-- Seed Data: Techmithra SaaS Subscription Plans (INR / Annual)
-- ============================================================================

insert into public.plans (id, name, annual_price_inr, max_invoices_per_month, max_users, max_branches, features, is_active)
values
  (
    'free',
    'Free',
    0.00,
    50,
    1,
    1,
    '{"gst_invoicing": true, "pdf_export": true, "inventory": false, "whatsapp": false}'::jsonb,
    true
  ),
  (
    'starter',
    'Starter',
    999.00,
    500,
    3,
    1,
    '{"gst_invoicing": true, "pdf_export": true, "inventory": true, "whatsapp": false}'::jsonb,
    true
  ),
  (
    'business',
    'Business',
    1999.00,
    null,
    10,
    5,
    '{"gst_invoicing": true, "pdf_export": true, "inventory": true, "whatsapp": true, "multi_warehouse": true}'::jsonb,
    true
  ),
  (
    'enterprise',
    'Enterprise',
    3999.00,
    null,
    null,
    null,
    '{"gst_invoicing": true, "pdf_export": true, "inventory": true, "whatsapp": true, "multi_warehouse": true, "api_access": true}'::jsonb,
    true
  )
on conflict (id) do update
  set name = excluded.name,
      annual_price_inr = excluded.annual_price_inr,
      max_invoices_per_month = excluded.max_invoices_per_month,
      max_users = excluded.max_users,
      max_branches = excluded.max_branches,
      features = excluded.features;

commit;

-- Company logos: public read for invoices, owner/admin writes within their tenant.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'organization-logos',
  'organization-logos',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Organization logos are publicly readable" on storage.objects;
create policy "Organization logos are publicly readable"
on storage.objects for select
to public
using (bucket_id = 'organization-logos');

drop policy if exists "Business admins can upload organization logos" on storage.objects;
create policy "Business admins can upload organization logos"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'organization-logos'
  and exists (
    select 1 from public.organization_users membership
    where membership.user_id = auth.uid()
      and membership.organization_id::text = (storage.foldername(name))[1]
      and membership.is_active
      and membership.role in ('owner', 'admin')
  )
);

drop policy if exists "Business admins can update organization logos" on storage.objects;
create policy "Business admins can update organization logos"
on storage.objects for update
to authenticated
using (
  bucket_id = 'organization-logos'
  and exists (
    select 1 from public.organization_users membership
    where membership.user_id = auth.uid()
      and membership.organization_id::text = (storage.foldername(name))[1]
      and membership.is_active
      and membership.role in ('owner', 'admin')
  )
)
with check (
  bucket_id = 'organization-logos'
  and exists (
    select 1 from public.organization_users membership
    where membership.user_id = auth.uid()
      and membership.organization_id::text = (storage.foldername(name))[1]
      and membership.is_active
      and membership.role in ('owner', 'admin')
  )
);

drop policy if exists "Business admins can delete organization logos" on storage.objects;
create policy "Business admins can delete organization logos"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'organization-logos'
  and exists (
    select 1 from public.organization_users membership
    where membership.user_id = auth.uid()
      and membership.organization_id::text = (storage.foldername(name))[1]
      and membership.is_active
      and membership.role in ('owner', 'admin')
  )
);
