# Architecture — Techmithra GST Billing

## High-Level Layers
- **Clients:** Next.js Web App (`apps/web`) first; React Native Expo Android App (`apps/android`) second.
- **Shared Packages (`packages/*`):**
  - `@techmithra/shared-types`: Database-aligned domain types, roles, permissions, API DTOs.
  - `@techmithra/validation`: Zod schemas for GSTIN, Indian mobile numbers, HSN/SAC, products, customers, invoices, payments.
  - `@techmithra/gst-engine`: Decimal-arithmetic (`decimal.js`) GST engine — single source of truth for CGST/SGST/IGST/Cess, inclusive/exclusive tax, discounts, and rounding.
  - `@techmithra/billing-core`: Financial year helpers, invoice workflow state machine, Indian currency formatting, role permission matrices.
  - `@techmithra/design-tokens`: Shared color, spacing, and typography tokens across web and future Android app.
- **Backend & Data Layer:**
  - Next.js Route Handlers (`/api/v1/*`) + Server Actions using `@supabase/ssr`.
  - Supabase PostgreSQL with Row Level Security (RLS) enforcing strict `organization_id` tenant isolation.
  - Atomic PL/pgSQL RPCs (`finalize_invoice`, `record_inventory_movement`, `allocate_payment`, `create_organization_with_owner`) inside serializable/row-locked database transactions.

## Non-Negotiable Architectural Rules
1. Never use JS floating-point math as the authoritative financial calculation.
2. Finalized invoices are immutable at both API and PostgreSQL trigger/RLS levels.
3. Inventory quantities only change via `inventory_movements` ledger entries.
4. Invoice numbering uses `SELECT ... FOR UPDATE` on `invoice_sequences` inside a transaction.
5. Never expose `SUPABASE_SERVICE_ROLE_KEY` to clients.
