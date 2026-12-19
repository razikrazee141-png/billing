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
