# Techmithra GST Billing — Product Requirements Summary

**Tagline:** Smart Billing. Simple Business.<br>
**Target Market:** Indian SMBs (Retail, Wholesale, Clothing, Electronics, Supermarkets, Hardware, Distributors, Manufacturing, Services, Restaurants)

## Delivery Sequence
1. **Web Application First (`apps/web`):** Multi-tenant SaaS web app, GST billing engine, Supabase PostgreSQL + RLS, authentication & onboarding, products, customers, suppliers, invoices (draft -> finalized -> payments/credit notes), inventory ledger, purchases, expenses, reports, subscriptions, and admin overview.
2. **Android Application Second (`apps/android`):** React Native + Expo companion app reusing `packages/*` (`shared-types`, `validation`, `gst-engine`, `billing-core`, `design-tokens`), adding barcode scanning, Bluetooth thermal printing, and offline draft sync.

## Core Modules
- **A. Auth & Onboarding:** Email signup/login, verification, password reset, business profile, GSTIN, business type, FY settings, branches, staff invitations.
- **B. Dashboard:** Server-computed sales, purchases, monthly revenue, receivables/payables, expenses, low stock, recent transactions, payment breakdown.
- **C. Products:** SKU, barcode, HSN/SAC, GST rate, purchase/selling/MRP, variants, units, opening/min stock.
- **D. GST Billing & Invoicing:** Tax invoice, Bill of Supply, Non-GST, Proforma, Credit/Debit Notes; intra-state (CGST+SGST) vs inter-state (IGST), cess, inclusive/exclusive tax, line & invoice discounts, rounding, immutable finalized invoices, atomic numbering.
- **E. PDF & Printing:** A4 and 58mm/80mm thermal layouts, business branding, bank/UPI QR.
- **F–J. Customers, Suppliers, Purchases, Inventory Ledger, Payments & Expenses:** Full ledger-based inventory movements, payment allocations, partial payments, expense categories.
- **K–N. Reports, WhatsApp, Staff/Branches, Subscriptions:** Reconciliation/preparation reports (PDF/CSV), Meta WhatsApp Cloud API, RBAC, Razorpay plans (Free, Starter, Business, Enterprise) with server-side verification.
