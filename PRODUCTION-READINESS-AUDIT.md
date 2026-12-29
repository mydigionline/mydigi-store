# MYDIGI Store — Production Readiness Audit

**Audit date:** 2026-12-29  
**Audited branch:** `main`  
**Audit-only branch:** `codex/production-readiness-audit`

This audit records repository-level findings. It does not claim that the live Supabase project, Cashfree account, or Cloudflare deployment has been tested.

## Executive summary

The repository contains a static storefront, a Supabase-backed catalogue/admin UI, Cashfree checkout client calls, SQL files, and setup notes. It is **not yet verified as production-ready**. The highest-risk gap is that the browser calls three Supabase Edge Functions, but their source files are absent from the repository.

## Findings

### P0 — Payment backend source is missing

- `app.js` calls `/functions/v1/cashfree-create-order` and `/functions/v1/cashfree-verify-payment`.
- `CASHFREE-SETUP.txt` also instructs deployment of `cashfree-webhook`.
- The current tracked tree contains only `supabase/config.toml`; none of the three function source files exist.
- Payment creation, server-side price/stock validation, Cashfree signature verification, webhook idempotency, and order status transitions therefore cannot be reviewed or reproduced from this repository.
- Do not enable live payments until the backend source is restored/implemented and sandbox-tested.

### P0 — Admin authorization database setup is incomplete in this repository

- `admin.js` and `admin-product-photos.js` query `public.admin_users`.
- `schema.sql` does not create `admin_users` or define admin RLS policies.
- `ADMIN-SETUP.txt` refers to `supabase/admin-v1-migration.sql`, but that file is not present in the tracked tree.
- Client-side admin checks are not a security boundary by themselves; all privileged writes and reads must be protected by database RLS and least-privilege policies.

### P0 — Base schema does not match the current application

The checked-in root `schema.sql` does not define several fields/tables used by the current application, including:
- Product fields: `product_type`, `offer_price`, `offer_enabled`, `stock_status`, and `gallery_urls`.
- Table: `product_variants`.
- Admin-related tables/policies such as `admin_users` and `product_costs` (the latter is described in setup notes).

Separate SQL files add stock and Cashfree order columns, but the repository does not include the complete migration chain that makes the current storefront/admin schema reproducible.

### P1 — Product photo storage setup is undocumented/incomplete

- `admin-product-photos.js` uploads to the Supabase Storage bucket `product-images` and updates `products.gallery_urls`.
- No bucket creation or Storage access policies are present in the tracked SQL/configuration.
- The upload path, file cleanup, and public-read policy need review before enabling uploads.

### P1 — Documentation is inconsistent

- `README.md` describes a cart-only storefront with no order submission, while `app.js` now contains Cashfree checkout calls.
- `CASHFREE-SETUP.txt` and `ADMIN-SETUP.txt` refer to files under `supabase/` that are absent from the current tree.
- Deployment and migration instructions should be rewritten to match the actual, version-controlled implementation.

### P1 — Checkout and order lifecycle are not verified

The client submits product IDs and quantities (a good pattern if the server validates them), but the server implementation is missing. The repository alone cannot confirm:
- Authoritative pricing and offer calculations.
- Stock reservation/deduction and concurrent purchase handling.
- Variant validation.
- Payment/webhook idempotency and signature checks.
- Correct order/address persistence and customer data handling.
- Refund, cancellation, shipping, and fulfilment workflows.

COD currently opens a WhatsApp enquiry and explicitly tells the customer it is not an order confirmation. It is not an order-management workflow.

## Safe next steps

1. Recover or implement the missing SQL migrations and Edge Function sources in this repository.
2. Reconcile the base schema with the exact columns and tables used by storefront/admin code.
3. Add tested RLS policies for public catalogue reads, admin-only catalogue mutations, private order/customer data, and Storage.
4. Add automated checks for SQL/function consistency and frontend JavaScript syntax.
5. Test end-to-end in Cashfree sandbox and a non-production Supabase environment.
6. Verify Cloudflare deployment and domain/SEO configuration.
7. Only then prepare a reviewed pull request for production deployment.

## Scope limitations

This audit is based on the tracked GitHub repository at the time of inspection. It does not access Supabase project settings, live database schema/data, Edge Function deployments/secrets, Cashfree dashboard/webhooks, Cloudflare configuration, or customer transactions. No live service configuration was changed.
