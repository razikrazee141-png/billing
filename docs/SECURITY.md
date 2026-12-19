# Security Architecture — Techmithra GST Billing

1. **Authentication:** Supabase Auth with `@supabase/ssr` HTTP-only cookies on Web, secure token store on Android. Never trust `user_metadata` for authorization decisions.
2. **Tenant Isolation:** RLS enabled on all `public` tables; policies scoped `TO authenticated` using `(select auth.uid())` and `organization_users` membership.
3. **Server-Side Authorization:** API routes verify authenticated user via `supabase.auth.getUser()`, resolve active `organization_id`, check RBAC role permissions, and validate inputs with Zod.
4. **Immutability & Auditability:** Database trigger blocks `UPDATE`/`DELETE` on finalized/cancelled invoices (except controlled payment status updates via payment allocation RPC). Sensitive mutations write to `audit_logs`.
5. **Webhooks & Secrets:** Razorpay and Meta WhatsApp webhook signatures verified server-side via HMAC-SHA256 before updating subscription or message records. Paid plans never activate solely from client callbacks.
