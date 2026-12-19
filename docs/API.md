# API Specification — `/api/v1`

All endpoints require an authenticated session unless noted (webhooks use HMAC signature verification) and resolve tenant context via `X-Organization-Id` header or active user organization cookie/selection verified against `organization_users`.

## Endpoints
- **Businesses:** `GET/POST /api/v1/businesses`, `GET/PATCH /api/v1/businesses/current`, `GET /api/v1/businesses/current/members`, `POST /api/v1/businesses/current/invitations`
- **Products & Categories:** `GET/POST /api/v1/products`, `GET/PATCH/DELETE /api/v1/products/:id`, `GET/POST /api/v1/categories`
- **Customers & Suppliers:** `GET/POST /api/v1/customers`, `GET/PATCH /api/v1/customers/:id`, `GET/POST /api/v1/suppliers`, `GET/PATCH /api/v1/suppliers/:id`
- **Invoices:** `GET/POST /api/v1/invoices`, `GET/PATCH /api/v1/invoices/:id`, `POST /api/v1/invoices/:id/finalize`, `POST /api/v1/invoices/:id/cancel`, `GET /api/v1/invoices/:id/pdf`
- **Inventory:** `GET /api/v1/inventory`, `GET /api/v1/inventory/movements`, `POST /api/v1/inventory/adjustments`, `POST /api/v1/inventory/transfers`
- **Purchases, Payments & Expenses:** `GET/POST /api/v1/purchases`, `GET/POST /api/v1/payments`, `POST /api/v1/payments/:id/allocate`, `GET/POST /api/v1/expenses`
- **Reports:** `GET /api/v1/reports/sales`, `GET /api/v1/reports/purchases`, `GET /api/v1/reports/profit-loss`, `GET /api/v1/reports/inventory`, `GET /api/v1/reports/gst`
- **Subscriptions & Webhooks:** `GET /api/v1/subscriptions/current`, `POST /api/v1/subscriptions/checkout`, `POST /api/v1/subscriptions/verify`, `POST /api/v1/webhooks/razorpay`, `GET/POST /api/v1/webhooks/whatsapp`
