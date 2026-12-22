# Techmithra GST Billing

**Smart Billing. Simple Business.** Techmithra is a GST billing and business management app for Indian businesses. The repository contains a Next.js web app, shared TypeScript packages, and Supabase schema assets. The Android app is planned for a later phase.

## Requirements

- Node.js 22 or later
- npm (the repository includes `package-lock.json`)

## Run locally

From the repository root:

```bash
npm install
npm run dev:web
```

Open [http://localhost:3000](http://localhost:3000). Without Supabase environment variables, the web app uses its standalone local workspace and stores data in `apps/web/.local-data/techmithra-store.json`. This mode is for local development and evaluation; it is not a shared or production database. Do not use real customer or financial data in it.

## Connect Supabase

To use a Supabase project, copy `.env.example` to `apps/web/.env.local` and set at least:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Apply the SQL migrations in `supabase/migrations/`. If the base schema is already installed, apply `0005_company_logos.sql` to enable logo uploads. For email/password signup and login without an email-confirmation step, open **Authentication → Sign In / Providers → Email** in Supabase and turn off **Confirm email**. Hosted Supabase projects enable it by default; without this setting, Supabase will not create a sign-in session after signup. Disabling confirmation allows people to register with an email address they do not own, so do not use email ownership as an authorization check. Optional email, Razorpay, and WhatsApp integrations need their own credentials; keep server secrets out of `NEXT_PUBLIC_*` variables. See [docs/SECURITY.md](docs/SECURITY.md), [docs/DATABASE.md](docs/DATABASE.md), and [docs/API.md](docs/API.md).

## Useful commands

```bash
npm run build:web
npm run typecheck
npm run lint
npm test
```

## Repository structure

```text
apps/web/             Next.js App Router application
apps/android/         Phase 2 notes; app implementation is not present yet
packages/             Shared types, validation, GST engine, billing helpers, design tokens
supabase/migrations/  PostgreSQL schema, policies, triggers, and RPCs
supabase/tests/       SQL tenant-isolation checks
docs/                 Product, architecture, security, database, and API notes
```

The product requirements document describes the broader roadmap. A feature listed there is not necessarily implemented; integrations such as payment processing, WhatsApp, printing, and Android require separate implementation and configuration before production use.
