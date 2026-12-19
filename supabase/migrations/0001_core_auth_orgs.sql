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
