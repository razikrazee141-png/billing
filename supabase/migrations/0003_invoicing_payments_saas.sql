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
