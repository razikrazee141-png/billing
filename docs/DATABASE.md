# Database Design — Techmithra GST Billing

## Multi-Tenancy & Isolation
- Every tenant-owned table includes `organization_id UUID NOT NULL REFERENCES public.organizations(id)`.
- Row Level Security (RLS) is enabled and enforced on all tables in `public`.
- Composite foreign keys and triggers prevent cross-tenant references.
- Membership helper functions live in the non-exposed `private` schema (`private.is_org_member`, `private.has_org_role`).

## Core Table Groups
1. **Auth & Organizations:** `profiles`, `organizations`, `organization_users`, `branches`, `warehouses`, `invitations`
2. **Products & Inventory:** `categories`, `units`, `products`, `product_variants`, `inventory_movements`, `stock_balances`, `stock_transfers`
3. **Parties:** `customers`, `customer_addresses`, `suppliers`, `supplier_addresses`
4. **Sales & Invoicing:** `invoice_sequences`, `invoices`, `invoice_items`, `invoice_tax_lines`, `credit_notes`, `debit_notes`, `quotations`
5. **Purchases, Payments & Accounting:** `purchases`, `purchase_items`, `payments`, `payment_allocations`, `expense_categories`, `expenses`, `financial_accounts`, `journal_entries`, `journal_lines`
6. **SaaS & Compliance:** `plans`, `subscriptions`, `subscription_payments`, `usage_records`, `platform_admins`, `audit_logs`, `notifications`, `integrations`, `integration_credentials`, `gst_configurations`, `gst_return_summaries`, `gst_reconciliations`, `einvoice_records`, `ewaybill_records`, `gst_api_jobs`

## Monetary & Timestamp Conventions
- All monetary values use `NUMERIC(14,2)` (or `NUMERIC(14,4)` for unit rates/quantities).
- All timestamps use `TIMESTAMPTZ` stored in UTC (`now()`).
