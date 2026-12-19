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
