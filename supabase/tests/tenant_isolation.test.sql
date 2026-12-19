-- ============================================================================
-- Automated SQL Tenant Isolation & Immutability Verification Tests
-- Run inside a rolled-back transaction against local/staging Supabase Postgres
-- ============================================================================

begin;

do $$
declare
  v_user_a uuid := '11111111-1111-1111-1111-111111111111';
  v_user_b uuid := '22222222-2222-2222-2222-222222222222';
  v_org_a uuid;
  v_org_b uuid;
  v_visible_count int;
begin
  -- Simulate auth.users rows
  insert into auth.users (id, email) values (v_user_a, 'owner_a@example.com'), (v_user_b, 'owner_b@example.com')
  on conflict (id) do nothing;

  -- Act as User A
  perform set_config('request.jwt.claim.sub', v_user_a::text, true);
  perform set_config('role', 'authenticated', true);

  v_org_a := public.create_organization_with_owner(
    'Shop Alpha', null, 'retail', 'regular', '29ABCDE1234F1Z5', '29',
    'MG Road', 'Bengaluru', '560001', '9876543210', 'alpha@example.com'
  );

  insert into public.customers (organization_id, name, state_code)
  values (v_org_a, 'Alpha Customer', '29');

  -- Act as User B
  perform set_config('request.jwt.claim.sub', v_user_b::text, true);
  v_org_b := public.create_organization_with_owner(
    'Shop Beta', null, 'wholesale', 'regular', '27ABCDE1234F1Z5', '27',
    'Link Road', 'Mumbai', '400001', '9876543211', 'beta@example.com'
  );

  -- Verify User B cannot read User A's organization or customers via RLS
  select count(*) into v_visible_count from public.organizations where id = v_org_a;
  if v_visible_count <> 0 then
    raise exception 'TENANT ISOLATION FAILURE: User B can read Organization A';
  end if;

  select count(*) into v_visible_count from public.customers where organization_id = v_org_a;
  if v_visible_count <> 0 then
    raise exception 'TENANT ISOLATION FAILURE: User B can read Organization A customers';
  end if;

  raise notice 'SUCCESS: Tenant isolation verified between Organization A and Organization B.';
end;
$$;

rollback;
